#!/usr/bin/env python3
"""Publish four static design files from a pinned main commit. Never restart the services."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import signal
import stat
import subprocess
import sys
import tempfile
from contextlib import ExitStack

DEPLOY = Path('/root/snera-deploy')
ROOT = Path('/var/www/snera/invitations/public')
BASE = 'https://snera.in/invitations/'
GIT = DEPLOY / 'main.git'
LOCKS = (Path('/run/snera-invitations-release.lock'), Path('/run/snera-wedding-release.lock'), DEPLOY / 'lock')
# Stage styles first. The HTML swaps are last, and rollback runs in reverse.
FILES = ('landing.css', 'wedding/studio.css', 'index.html', 'weddings.html')
PREFIX = 'invitations/public/'


def require(check, message):
    if not check:
        raise RuntimeError(message)


def git(*args):
    return subprocess.check_output(
        ['/usr/bin/git', '--git-dir=' + str(GIT), '--no-replace-objects', '-c', 'core.hooksPath=/dev/null', *args],
        env={'PATH':'/usr/bin:/bin', 'GIT_CONFIG_NOSYSTEM':'1'}, cwd='/', timeout=30)


def read_file(sha, name):
    spec = sha + ':' + PREFIX + name
    size = int(git('cat-file', '-s', spec))
    require(0 < size < 2_000_000, 'Unexpected size for ' + name)
    return git('cat-file', 'blob', spec)


def request(path):
    require(re.fullmatch(r'[a-zA-Z0-9./_-]+(?:\?v=[A-Za-z0-9._-]+)?', path), 'Unexpected asset path')
    sep = '&' if '?' in path else '?'
    return subprocess.check_output([
        '/usr/bin/curl', '-q', '-fsS', '--max-time', '18', '--retry', '1',
        '--max-filesize', '4000000', BASE + path + sep + 'check=' + os.urandom(6).hex()
    ], timeout=45)


def health():
    result = json.loads(request('api/health'))
    require(result.get('status') == 'ok' and isinstance(result.get('checkoutEnabled'), bool),
            'Unexpected Invitations health status')
    return result['checkoutEnabled']


def verify(data, checkout):
    # Studio HTML comes from Node's in-memory shell until the next routine API restart.
    studio = request('index.html')
    require(b'Preview all five' in studio and b'weddings.html' in studio, 'Studio links missing')
    sheet = re.search(rb'href=["\x27](landing\.css(?:\?v=[\w.-]+)?)["\x27]', studio)
    require(sheet, 'No studio stylesheet in the served page')
    require(request(sheet[1].decode()) == data['landing.css'], 'Served studio CSS mismatch')
    require(request('weddings.html') == data['weddings.html'], 'Served wedding HTML mismatch')
    sheet = re.search(rb'href=["\x27](wedding/studio\.css(?:\?v=[\w.-]+)?)["\x27]', data['weddings.html'])
    require(sheet and request(sheet[1].decode()) == data['wedding/studio.css'], 'Served wedding CSS mismatch')
    require(health() == checkout, 'Checkout availability changed')


def replace(target, content, meta):
    # A unique file in the target directory keeps os.replace on one filesystem.
    fd, name = tempfile.mkstemp(dir=target.parent, prefix='.snera-design-')
    try:
        with os.fdopen(fd, 'wb') as f:
            f.write(content)
            f.flush()
            os.fchown(f.fileno(), meta.st_uid, meta.st_gid)
            os.fchmod(f.fileno(), stat.S_IMODE(meta.st_mode))
            os.fsync(f.fileno())
        os.replace(name, target)
    finally:
        Path(name).unlink(missing_ok=True)


def publish(sha):
    require(re.fullmatch('[0-9a-f]{40}', sha), 'Supply a full main commit SHA')
    require(ROOT.is_dir() and ROOT.resolve() == ROOT, 'Unexpected static root')
    require(GIT.is_dir() and GIT.resolve() == GIT, 'Missing VPS mirror')
    git('merge-base', '--is-ancestor', sha, 'refs/heads/main')
    git('diff', '--quiet', sha, 'refs/heads/main', '--', *[PREFIX + n for n in FILES])
    previous = git('rev-parse', '--verify', sha + '^1').decode().strip()
    data, old, metadata = {}, {}, {}
    for name in FILES:
        p = ROOT / name
        require(p.resolve() == p and p.is_file(), 'Unexpected target ' + name)
        metadata[name] = p.stat()
        old[name] = p.read_bytes()
        data[name] = read_file(sha, name)
        require(old[name] in (read_file(previous, name), data[name]),
                'Previous deployment does not match this release parent. Stopped before edits: ' + name)
    require(b'<main id="app"></main>' in data['index.html'] and b'landing.css' in data['index.html'],
            'Invalid studio shell')
    require(b'wedding/studio.js' in data['weddings.html'] and b'wedding/studio.css' in data['weddings.html'],
            'Invalid wedding shell')
    checkout = health()
    if old == data:
        verify(data, checkout)
        print('PASS Already published and verified')
        return
    backup = Path(tempfile.mkdtemp(dir=DEPLOY, prefix='invitation-design-' + sha[:8] + '-'))
    print('Backup:', backup, flush=True)
    for name in FILES:
        saved = backup / name
        saved.parent.mkdir(exist_ok=True)
        saved.write_bytes(old[name])
        require(saved.read_bytes() == old[name], 'Backup mismatch')
    touched = []
    try:
        for name in FILES:
            if old[name] == data[name]:
                continue
            path = ROOT / name
            require(path.resolve() == path and path.read_bytes() == old[name], 'Target changed: ' + name)
            touched.append(name)
            replace(path, data[name], metadata[name])
        require(all((ROOT / n).read_bytes() == data[n] for n in FILES), 'Local verification failed')
        verify(data, checkout)
    except BaseException:
        failed = []
        for name in reversed(touched):
            try:
                target = ROOT / name
                require(target.resolve() == target and target.read_bytes() in (data[name], old[name]), 'Target changed')
                replace(target, old[name], metadata[name])
                require(target.read_bytes() == old[name], 'Backup restore mismatch')
            except BaseException:
                failed.append(name)
        if failed:
            raise RuntimeError('Restore manually from ' + str(backup) + ': ' + ', '.join(failed))
        print('Restored previous static files.', file=sys.stderr)
        raise
    for name in FILES:
        print('PASS', name, hashlib.sha256(data[name]).hexdigest()[:16])
    print('PASS Invitations and wedding HTTPS checks, checkout state unchanged')


def stop(*_):
    raise InterruptedError('Interrupted deployment')


def main():
    require(os.geteuid() == 0 and len(sys.argv) == 2, 'Use python3 -I publish-design.py FULL_RELEASE_SHA as root')
    os.umask(0o077)
    signal.signal(signal.SIGTERM, stop)
    with ExitStack() as stack:
        for path in LOCKS:
            lock = stack.enter_context(path.open('a'))
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        publish(sys.argv[1])


if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        sys.exit('Release failed: ' + str(exc))
