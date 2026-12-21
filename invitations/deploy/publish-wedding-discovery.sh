#!/bin/bash
# Apply only the public copy and renderers from this release, after the Store
# has published its WhatsApp message maker. No worker, config or DB changes.
set -euo pipefail
exec /usr/bin/python3 -I - "$@" <<'PY'
import fcntl, json, os, re, signal, stat, subprocess, sys, tempfile
from html.parser import HTMLParser
from pathlib import Path

BASE = '1d1c4e69e5d3996159eb5a791f6438df187f6cfc'
DEPLOY = Path('/root/snera-deploy')
GIT = DEPLOY / 'main.git'
APP = Path('/var/www/snera/invitations')
SITE = 'https://snera.in'
MESSAGE = '/wedding-invitation-message'
ALLOWED = ('server/design-copy.js', 'server/guide-copy.js', 'server/discovery.js',
           'server/landing.js', 'public/weddings.html')

def check(ok, error):
    if not ok:
        raise SystemExit(error)

def git(*args):
    return subprocess.check_output([
        '/usr/bin/git', '--git-dir=' + str(GIT), '--no-replace-objects',
        '-c', 'core.hooksPath=/dev/null', *args
    ], env={'PATH': '/usr/bin:/bin', 'GIT_CONFIG_NOSYSTEM': '1'}, cwd='/', timeout=25)

def fetch(path, local=False):
    url = ('http://127.0.0.1:5201' if local else SITE) + path + '?check=' + os.urandom(8).hex()
    data = subprocess.check_output([
        '/usr/bin/curl', '-q', '-fsS', '--proto', '=http' if local else '=https',
        '--max-time', '5' if local else '18', '--max-filesize', '4000000',
        '--connect-timeout', '5', '--retry', '12' if local else '2', '--retry-delay', '2',
        '--retry-connrefused', '-H', 'Cache-Control: no-cache', '-w', '%{http_code}', url
    ], timeout=110)
    check(data[-3:] == b'200', 'Unexpected HTTP status at ' + path)
    return data[:-3]

def health(local=True):
    h = json.loads(fetch('/api/health' if local else '/invitations/api/health', local))
    check(h.get('status') == 'ok' and type(h.get('checkoutEnabled')) is bool, 'Unhealthy Invitations API')
    return h['checkoutEnabled']

def restart():
    subprocess.run(['/usr/bin/systemctl', 'restart', 'snera-invitations-api'], check=True, timeout=90)

class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.links, self.canonicals, self.scripts = set(), [], []
        self.raw = fetch(path)
        self.feed(self.raw.decode('utf-8'))
        self.close()
        check(self.canonicals == [SITE + path], 'Unexpected canonical at ' + path)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'link' and a.get('rel') == 'canonical':
            self.canonicals.append(a.get('href'))
        if tag == 'meta' and a.get('name') == 'robots':
            check('noindex' not in a.get('content', '').lower(), 'Unexpected noindex on public page')
        if tag == 'a':
            self.links.add(a.get('href'))
        if tag == 'script':
            self.scripts.append(a.get('src'))

def verify():
    for file in ('wedding-invitations', 'weddings', 'create-emerald-elegance', 'wedding-invitation-wording'):
        page = Page('/invitations/' + file + '.html')
        check(page.scripts.count('/snera-help.js') == 1, 'Check WhatsApp help on ' + file)
        if file in ('wedding-invitations', 'weddings'):
            check(MESSAGE in page.links, 'Missing message maker link on ' + file)
        if file == 'weddings':
            check(page.raw == targets['public/weddings.html'], 'Wedding website gallery differs from release')
            for slug in ('royal-udaipur', 'desert-rose', 'noor', 'lotus-morning', 'salt-and-silk'):
                check('/wedding-websites/' + slug in page.links, 'Missing link to ' + slug)
        if file == 'create-emerald-elegance':
            check(b'"sku":"invite-emerald-elegance"' in page.raw, 'Missing invitation product data')
    check(health() == health(False) == before, 'Checkout availability changed')

def read(name):
    path = APP / name
    check(path.resolve() == path and path.is_file(), 'Unexpected path ' + name)
    return path.read_bytes()

def replace(name, expected, data):
    path = APP / name
    meta = path.stat()
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix='.wedding-discovery-')
    try:
        with os.fdopen(fd, 'wb') as out:
            out.write(data)
            out.flush()
            os.fchown(fd, meta.st_uid, meta.st_gid)
            os.fchmod(fd, stat.S_IMODE(meta.st_mode))
            os.fsync(fd)
        check(read(name) == expected, 'Concurrent change to ' + name)
        os.replace(tmp, path)
    finally:
        Path(tmp).unlink(missing_ok=True)

def interrupted(*_):
    raise InterruptedError('Interrupted publication')

check(os.geteuid() == 0 and len(sys.argv) == 2 and re.fullmatch('[a-f0-9]{40}', sys.argv[1]),
      'Usage: sudo bash publish-wedding-discovery.sh <release commit SHA>')
rev = sys.argv[1]
for directory in (APP, APP / 'public', APP / 'server', GIT):
    check(directory.is_dir() and directory.resolve() == directory, 'Unexpected path ' + str(directory))
locks = []
for lock in (DEPLOY / 'lock', Path('/run/snera-invitations-release.lock'),
             Path('/run/snera-wedding-release.lock'), Path('/run/snera-discovery.lock')):
    locks.append(lock.open('a'))
    fcntl.flock(locks[-1], fcntl.LOCK_EX | fcntl.LOCK_NB)

check(git('rev-list', '--parents', '-n1', rev).decode().split() == [rev, BASE], 'Unexpected release parent')
git('merge-base', '--is-ancestor', rev, 'refs/heads/main')
git('diff', '--quiet', rev, 'refs/heads/main', '--', *['invitations/' + name for name in ALLOWED])
targets, originals = {}, {}
for name in ALLOWED:
    previous = git('cat-file', 'blob', BASE + ':invitations/' + name)
    target = git('cat-file', 'blob', rev + ':invitations/' + name)
    targets[name] = target
    if previous == target:
        continue
    live = read(name)
    check(live in (previous, target), 'Preserving unrecognised local changes to ' + name)
    if live != target:
        originals[name] = live
        if name.endswith('.js'):
            subprocess.run(['/opt/snera-node24/bin/node', '--check', '-'], input=target, cwd='/',
                           env={'PATH':'/usr/bin:/bin'}, user='snera', group='snera',
                           extra_groups=[], timeout=12, check=True)

Page(MESSAGE)
before = health()
changed = []
signals = (signal.SIGHUP, signal.SIGINT, signal.SIGTERM)
for sig in signals:
    signal.signal(sig, interrupted)
try:
    for name, original in originals.items():
        changed.append(name)
        replace(name, original, targets[name])
    if any(n.endswith('.js') for n in changed):
        restart()
        check(health() == before, 'Checkout availability changed')
    verify()
except BaseException:
    for sig in signals:
        signal.signal(sig, signal.SIG_IGN)
    if changed:
        conflicts = []
        for name in reversed(changed):
            try:
                if read(name) == targets[name]:
                    replace(name, targets[name], originals[name])
                check(read(name) == originals[name], 'Concurrent edit')
            except (SystemExit, OSError):
                # A new local edit must not prevent recovery of the other files.
                conflicts.append(name)
        if any(n.endswith('.js') for n in changed):
            restart()
        check(health() == before, 'Check Invitations API health after rollback')
        check(not conflicts, 'Review concurrent edits during rollback: ' + ', '.join(conflicts))
        print('Previous invitation files and API health restored.', file=sys.stderr)
    raise
print('Verified wedding video and website pages, all five design links and the message maker.')
print('Changed files:', len(changed), 'Checkout enabled:', before)
PY
