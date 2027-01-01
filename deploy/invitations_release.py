#!/usr/bin/python3
"""Pinned, independent push-to-deploy controller for existing SNERA Invitations."""
import fcntl
import hashlib
import importlib.util
import json
import os
import pwd
import grp
from pathlib import Path
import re
import shutil
import signal
import stat
import subprocess as sp
import sys
import tempfile
import time

ROOT = Path('/var/www/snera')
LIVE = ROOT / 'invitations'
STATE = Path('/root/snera-deploy')
GIT = STATE / 'main.git'
STORE_CONTROLLER = STATE / 'release.py'
SCRIPT = STATE / 'invitations-release.py'
CURRENT = STATE / 'invitations-active.json'
PENDING = STATE / 'invitations-pending.json'
FAILED = STATE / 'invitations-failed.json'
PREVIOUS = STATE / 'invitations-previous.json'
# Dedicated release parent, not the Store's snera-owned backup directory.
BACKUPS = Path('/var/www/snera-invitations-releases')
DATA = Path('/var/lib/snera-invitations')
ENV = Path('/etc/snera-invitations.env')
UNITS = Path('/etc/systemd/system')
API = 'snera-invitations-api.service'
WORKER = 'snera-invitations-worker.service'
UNIT = 'snera-invitations-release'
MANAGED = ('server', 'public', 'tests', 'deploy', 'package.json', 'package-lock.json')
# The data directory and production environment always live outside application releases.
ALLOWED_LIVE = set(MANAGED) | {'node_modules', 'DEPLOYED_COMMIT'}
SERVICE = """[Unit]
Description=Build and deploy SNERA Invitations on Git main changes
Wants=network-online.target
After=network-online.target snera-invitations-api.service

[Service]
Type=oneshot
ExecStart=/usr/bin/python3 -I -u /root/snera-deploy/invitations-release.py poll
TimeoutStartSec=30min
TimeoutStopSec=6min
Nice=10
CPUQuota=90%
MemoryMax=1100M
OOMPolicy=stop
PrivateTmp=true
"""
TIMER = """[Unit]
Description=Check SNERA Invitations Git main every two minutes

[Timer]
OnActiveSec=2min
OnUnitInactiveSec=2min
AccuracySec=10s

[Install]
WantedBy=timers.target
"""
store = None

def require(condition, detail):
    if not condition:
        raise RuntimeError(detail)

def secure_file(path, private=False):
    require(path.is_file() and not path.is_symlink(), 'Expected installed regular file: ' + str(path))
    info = path.stat()
    require(info.st_uid == 0 and not info.st_mode & (0o077 if private else 0o022),
            'Unsafe owner or permissions: ' + str(path))

def load_store():
    secure_file(STORE_CONTROLLER, private=True)
    spec = importlib.util.spec_from_file_location('pinned_snera_store_release', STORE_CONTROLLER)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    require(mod.GIT == GIT and mod.STATE == STATE and mod.ROOT == ROOT,
            'The installed Store deployment controller does not match the expected VPS.')
    return mod

def run(*args, **kwargs):
    sp.run(args, check=True, **kwargs)

def output(*args, **kwargs):
    return sp.check_output(args, text=True, **kwargs).strip()

def read(path):
    return json.loads(path.read_text()) if path.exists() else {}

def write(path, value, mode=0o600):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        tmp = Path(f.name)
        try:
            os.fchmod(f.fileno(), mode)
            f.write((json.dumps(value, sort_keys=True) if isinstance(value, dict) else value).encode())
            f.flush()
            os.fsync(f.fileno())
            os.replace(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)

def prop(unit, name):
    return output('systemctl', 'show', unit, '-p', name, '--value', timeout=20)

def node_major(node):
    # The existing service runtime is owned by snera. Root must never execute
    # that binary (or its npm installation) with root privileges.
    user = pwd.getpwnam('snera')
    require(node.is_absolute() and node.name == 'node' and node.is_file()
            and node.resolve() == node and node.stat().st_uid in (0, user.pw_uid)
            and not node.stat().st_mode & 0o022, 'Unexpected or unsafe Node runtime.')
    value = output(str(node), '-p', 'Number(process.versions.node.split(".")[0])',
                   cwd='/', env={'PATH':'/usr/bin:/bin', 'HOME':user.pw_dir, 'LANG':'C.UTF-8'},
                   user=user.pw_uid, group=user.pw_gid, extra_groups=(), timeout=20)
    require(value.isdigit() and int(value) >= 22, 'Node.js >=22 is required.')
    return int(value)


def preflight():
    require(os.geteuid() == 0, 'The one-time enrollment requires authorized VPS root access.')
    require(STATE.is_dir() and STATE.resolve() == STATE and STATE.stat().st_uid == 0
            and not STATE.stat().st_mode & 0o077, 'Missing protected release state directory.')
    for p in (ROOT.parent, ROOT, LIVE, DATA):
        require(p.is_dir() and p.resolve() == p, 'Unexpected application or shared data path: ' + str(p))
    require(ROOT.parent.stat().st_uid == 0 and not ROOT.parent.stat().st_mode & 0o022,
            'Unsafe /var/www parent.')
    require(ROOT.stat().st_uid in (0, pwd.getpwnam('snera').pw_uid) and not ROOT.stat().st_mode & 0o022,
            'Unexpected SNERA application parent ownership or permissions.')
    if BACKUPS.exists() or BACKUPS.is_symlink():
        release_parent()
    secure_file(ENV, private=True)
    # Read only the explicit non-secret data path setting; never print environment content.
    vals = re.findall(r'(?m)^\s*INVITES_DATA_DIR\s*=\s*([^\r\n#]+)', ENV.read_text())
    require(len(vals) == 1 and vals[0].strip().strip('\\"\'') == str(DATA),
            'Confirm INVITES_DATA_DIR is the existing persistent external data directory.')
    runtimes = []
    for unit in (API, WORKER):
        require(prop(unit, 'WorkingDirectory') == str(LIVE) and prop(unit, 'User') == 'snera'
                and prop(unit, 'Group') == 'snera', 'Unexpected service configuration: ' + unit)
        m = re.search(r'(?:^|\s|\{)path=([^;\s}]+)', prop(unit, 'ExecStart'))
        require(m, 'Cannot determine the existing runtime: ' + unit)
        node = Path(m.group(1))
        runtimes.append(node)
    require(runtimes[0] == runtimes[1], 'Invitation API and worker use different Node runtimes.')
    node = runtimes[0]
    require((node.parent / 'npm').is_file(), 'Missing runtime npm installation.')
    # Reuse the existing pinned controller's unprivileged build function with the invitation runtime.
    store.NODE = node
    node_major(node)
    require(shutil.which('ffmpeg') and shutil.which('ffprobe'), 'Existing FFmpeg runtime missing.')
    require(shutil.disk_usage(ROOT).free >= 2500 * 1024**2, 'Less than 2.5 GiB free disk.')
    inventory(LIVE, live=True)

def release_parent(create=False):
    # The unprivileged service may traverse the parent, but cannot rename
    # or replace stage/rollback entries. Never change the existing Store paths.
    if create and not BACKUPS.exists():
        BACKUPS.mkdir(mode=0o700)
        shutil.chown(BACKUPS, 'root', 'snera')
        BACKUPS.chmod(0o710)
    require(BACKUPS.is_dir() and BACKUPS.resolve() == BACKUPS
            and BACKUPS.stat().st_uid == 0 and BACKUPS.stat().st_gid == grp.getgrnam('snera').gr_gid
            and stat.S_IMODE(BACKUPS.stat().st_mode) == 0o710
            and BACKUPS.stat().st_dev == LIVE.stat().st_dev, 'Unsafe dedicated invitations release parent.')

def inventory(root, live=False):
    """Hash tracked application sources, never shared data, env, or node_modules."""
    require(root.is_dir() and not root.is_symlink(), 'Unexpected release directory.')
    if live:
        extras = set(p.name for p in root.iterdir()) - ALLOWED_LIVE
        require(not extras, 'Unmanaged entries in invitation application directory: ' + ', '.join(sorted(extras)))
    files = {}
    for name in MANAGED:
        item = root / name
        require(item.exists() and not item.is_symlink(), 'Missing or unsafe managed path: ' + name)
        paths = [item] if item.is_file() else sorted(item.rglob('*'))
        for p in paths:
            require(not p.is_symlink() and (p.is_file() or p.is_dir())
                    and not p.name.startswith('.env'), 'Unexpected source entry: ' + str(p.relative_to(root)))
            if p.is_file():
                with p.open('rb') as f:
                    files[str(p.relative_to(root))] = hashlib.file_digest(f, 'sha256').hexdigest()
    return files

def fingerprint(files):
    return hashlib.sha256(json.dumps(files, sort_keys=True, separators=(',', ':')).encode()).hexdigest()

def diff_names(a, b):
    return sorted(k for k in a.keys() | b.keys() if a.get(k) != b.get(k))

def tree(sha):
    value = output('git', '--git-dir='+str(GIT), 'rev-parse', '--verify', sha+':invitations')
    require(re.fullmatch(r'[0-9a-f]{40}', value), 'No valid Invitations tree.')
    return value

def archive(sha, work):
    require(re.fullmatch(r'[0-9a-f]{40}', sha), 'Expected a full Git SHA.')
    shutil.chown(work, 'snera', 'snera')
    with tempfile.TemporaryFile() as f:
        run('git', '--git-dir='+str(GIT), '-c', 'core.hooksPath=/dev/null',
            'archive', sha+':invitations', *MANAGED, stdout=f, timeout=180)
        f.seek(0)
        store.site(work, 'tar', '-xf', '-', '--no-same-owner', '--no-same-permissions', stdin=f)
    return inventory(work)

def stage(sha, candidate):
    entries = archive(sha, candidate)
    store.site(candidate, 'npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund',
               NODE_OPTIONS='--max-old-space-size=384')
    store.site(candidate, 'npm', 'run', 'check', NODE_OPTIONS='--max-old-space-size=384')
    store.site(candidate, 'npm', 'test', NODE_OPTIONS='--max-old-space-size=512',
               MALLOC_ARENA_MAX='2', VIPS_CONCURRENCY='1')
    require(entries == inventory(candidate), 'Build unexpectedly modified invitation source files.')
    store.site(candidate, 'sh', '-c', 'printf "%s\\n" "$1" > DEPLOYED_COMMIT', 'sh', sha)
    return fingerprint(entries)

def health(expected=None, sha=None):
    """Read-only validation; never create orders, send mail, or invoke a payment."""
    urls = ['http://127.0.0.1:5201/api/health', 'https://snera.in/invitations/api/health']
    for _ in range(24):
        try:
            vals = [json.loads(output('curl', '-fsS', '--max-time', '5', url, timeout=8)) for url in urls]
            require(all(v.get('status') == 'ok' and v.get('service') == 'SNERA Invitations'
                        and isinstance(v.get('checkoutEnabled'), bool) for v in vals),
                    'Invitation health response invalid.')
            require(vals[0]['checkoutEnabled'] == vals[1]['checkoutEnabled'], 'Checkout status disagreement.')
            if expected is not None:
                require(vals[0]['checkoutEnabled'] == expected, 'Checkout availability changed.')
            if sha is not None:
                require(all(v.get('release') == sha[:12] for v in vals), 'Live release fingerprint mismatch.')
            templates = json.loads(output('curl', '-fsS', '--max-time', '8',
                           'http://127.0.0.1:5201/api/templates', timeout=10))
            require(isinstance(templates.get('templates'), list) and bool(templates['templates']),
                    'No active invitation templates.')
            for url in ('https://snera.in/invitations/', 'https://snera.in/invitations/weddings.html'):
                run('curl', '-fsSL', '--max-time', '8', '-o', '/dev/null', url, timeout=10)
            return vals[0]['checkoutEnabled']
        except (RuntimeError, sp.CalledProcessError, sp.TimeoutExpired, ValueError, KeyError):
            time.sleep(2)
    raise RuntimeError('Invitations API, templates, checkout state or public pages failed readiness checks.')

def running(unit):
    return prop(unit, 'ActiveState') == 'active'

def stop(strict=True):
    # Worker handles SIGTERM and finishes its current work before exiting; do not force-kill it.
    for u in (WORKER, API):
        run('systemctl', 'stop', u, timeout=600)
        require(prop(u, 'ActiveState') in ('inactive', 'failed') and prop(u, 'MainPID') == '0',
                'Service is still running: ' + u)
        if strict:
            require(prop(u, 'Result') == 'success', 'Service failed to stop gracefully: ' + u)

def start(expected, sha=None):
    run('systemctl', 'start', API, timeout=90)
    health(expected, sha)
    run('systemctl', 'start', WORKER, timeout=90)
    pid = prop(WORKER, 'MainPID')
    require(pid.isdigit() and int(pid) > 0 and running(WORKER), 'Render worker did not start.')
    time.sleep(5)
    require(running(WORKER) and prop(WORKER, 'MainPID') == pid, 'Render worker restarted unexpectedly.')

def is_candidate(path):
    return (path.parent == BACKUPS and bool(re.fullmatch(r'snera-invites-[a-z0-9_]{8}', path.name))
            and path.is_dir() and not path.is_symlink() and path.resolve() == path)

def restore(tx):
    candidate = Path(tx['candidate'])
    require(is_candidate(candidate), 'Rollback candidate missing or unsafe.')
    # A crash before the exchange leaves the original directory in place.
    require(LIVE.stat().st_ino in (tx['old_inode'], tx['candidate_inode']), 'Unexpected live directory; stop for review.')
    if LIVE.stat().st_ino == tx['candidate_inode']:
        stop(strict=False)
        require(candidate.stat().st_ino == tx['old_inode'], 'Original invitation release missing.')
        store.exchange(LIVE, candidate)
    # If stopping failed before the exchange, restart only missing old services.
    start(tx['checkout'], tx['before'].get('reported_sha'))
    write(CURRENT, tx['before'])
    PENDING.unlink(missing_ok=True)

def promote(candidate, sha, source_tree, digest, checkout):
    require(is_candidate(candidate), 'Candidate release path invalid.')
    tx = {'candidate': str(candidate), 'old_inode': LIVE.stat().st_ino,
          'candidate_inode': candidate.stat().st_ino, 'checkout': checkout, 'before': read(CURRENT)}
    write(PENDING, tx)
    try:
        stop()
        store.exchange(LIVE, candidate)
        require(LIVE.stat().st_ino == tx['candidate_inode'], 'Release exchange failed.')
        start(checkout, sha)
        write(CURRENT, {'sha': sha, 'tree': source_tree, 'digest': digest, 'reported_sha': sha})
        write(PREVIOUS, tx)
        PENDING.unlink()
    except BaseException:
        restore(tx)
        raise
    print('Invitations deployed:', sha, flush=True)

def checkout_source(sha, current_main):
    require(re.fullmatch(r'[0-9a-f]{40}', sha), 'Expected a full commit SHA.')
    run('git', '--git-dir='+str(GIT), 'merge-base', '--is-ancestor', sha, current_main, timeout=30)
    work = Path(tempfile.mkdtemp(prefix='snera-invites-compare-'))
    try:
        return archive(sha, work)
    finally:
        shutil.rmtree(work)

def market_only_difference(sha, name, existing_hash):
    if name not in ('public/index.html', 'public/weddings.html') or existing_hash is None:
        return False
    source = sp.check_output(['git', '--git-dir='+str(GIT), 'show', sha+':invitations/'+name], timeout=20)
    tag = b'<script src="/snera-market.js"></script>'
    # The verified live pages differ only by this already approved market script.
    return source.count(tag) == 1 and any(
        hashlib.sha256(source.replace(pattern, b'', 1)).hexdigest() == existing_hash
        for pattern in (tag+b'\n', b'\n'+tag) if pattern in source)


def compare_baseline(sha, main, approved_digest=None):
    target = checkout_source(sha, main)
    existing = inventory(LIVE, live=True)
    digest = fingerprint(existing)
    changed = diff_names(target, existing)
    if changed:
        print('Live source differs from the selected Git revision (first 60 paths):', flush=True)
        for name in changed[:60]:
            print(name, flush=True)
        # Exceptional one-time enrollment only: the operator has independently
        # reviewed the exact live digest. All executable server source / package
        # files and all other public assets must match. Do not allow extra files.
        require(approved_digest == digest and set(existing) <= set(target),
                'Reconcile live-only changes before enrollment; nothing deployed.')
        require(all(name.startswith(('tests/', 'deploy/')) or
                    market_only_difference(sha, name, existing.get(name)) for name in changed),
                'Unreviewed runtime divergence; nothing deployed.')
        print('Verified explicitly approved live baseline:', digest, flush=True)
    elif approved_digest is not None:
        require(approved_digest == digest, 'Approved digest no longer matches live source.')
    return digest

def enroll(sha=None, approved_digest=None):
    require(not CURRENT.exists() and not PENDING.exists(), 'Invitation automation already enrolled or recovery pending.')
    main = store.fetch()
    sha = sha or main
    digest = compare_baseline(sha, main, approved_digest)
    checkout = health()
    require(running(API) and running(WORKER), 'Both existing invitation services must be running.')
    release_parent(create=True)
    # Install only this reviewed root controller, never one fetched at runtime.
    write(SCRIPT, Path(__file__).read_text(), 0o700)
    write(UNITS / (UNIT+'.service'), SERVICE, 0o644)
    write(UNITS / (UNIT+'.timer'), TIMER, 0o644)
    write(CURRENT, {'sha': sha, 'tree': tree(sha), 'digest': digest})
    run('systemctl', 'daemon-reload')
    run('systemctl', 'enable', '--now', UNIT+'.timer')
    print('Invitation release timer enabled at verified baseline:', sha, 'checkout:', checkout, flush=True)

def poll():
    release_parent()
    if PENDING.exists():
        restore(read(PENDING))
    state = read(CURRENT)
    require(state.get('tree') and state.get('digest'), 'One-time exact live baseline enrollment required.')
    require(fingerprint(inventory(LIVE, live=True)) == state['digest'],
            'Live-only source edits detected. Stop before deploying over them.')
    sha = store.fetch()
    source_tree = tree(sha)
    if source_tree == state['tree']:
        return
    attempts = read(FAILED)
    n = attempts.get('attempts', 0) if attempts.get('sha') == sha else 0
    if n >= 2:
        print('Two failures for this commit. Push a fix before retrying.', flush=True)
        return
    require(running(API) and running(WORKER), 'Existing invitation services must be healthy first.')
    checkout = health()
    write(FAILED, {'sha': sha, 'attempts': n+1})
    candidate = Path(tempfile.mkdtemp(prefix='snera-invites-', dir=BACKUPS))
    try:
        digest = stage(sha, candidate)
        if tree(store.fetch()) != source_tree:
            print('New invitation changes arrived; deferring promotion.', flush=True)
            return
        require(fingerprint(inventory(LIVE, live=True)) == state['digest'],
                'Live source changed during the build.')
        promote(candidate, sha, source_tree, digest, checkout)
        FAILED.unlink(missing_ok=True)
    finally:
        # Preserve the old known-good release; never remove a pending rollback directory.
        saved = read(PREVIOUS).get('candidate')
        pending = read(PENDING).get('candidate')
        if str(candidate) not in {saved, pending} and is_candidate(candidate):
            shutil.rmtree(candidate)
    # Limit disk usage. Only prune directories created by this controller, retaining rollback.
    keep = read(PREVIOUS).get('candidate')
    old = sorted((p for p in BACKUPS.glob('snera-invites-*') if is_candidate(p)),
                 key=lambda p: p.stat().st_ctime, reverse=True)
    for p in old[3:]:
        if str(p) != keep:
            shutil.rmtree(p)

def main(args):
    global store
    secure_file(STORE_CONTROLLER, private=True)
    store = load_store()
    require(STATE.is_dir() and STATE.resolve() == STATE and STATE.stat().st_uid == 0
            and not STATE.stat().st_mode & 0o077, 'Missing protected release state directory.')
    with (STATE/'lock').open('a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            require(args == ['poll'], 'Another Store or Invitations release is running; retry after it completes.')
            return  # Both release controllers share the same lock and cannot build concurrently.
        preflight()
        if args and args[0] == 'plan' and len(args) in (1, 2, 3):
            main_sha = store.fetch()
            sha = args[1] if len(args) >= 2 else main_sha
            digest = compare_baseline(sha, main_sha, args[2] if len(args) == 3 else None)
            print('Verified live baseline:', sha, digest)
        elif args and args[0] == 'enroll' and len(args) in (1, 2, 3):
            enroll(args[1] if len(args) >= 2 else None, args[2] if len(args) == 3 else None)
        elif args == ['poll']:
            poll()
        elif args == ['rollback']:
            release_parent()
            run('systemctl', 'disable', '--now', UNIT+'.timer')
            tx = read(PENDING) or read(PREVIOUS)
            require(tx, 'No recoverable invitation release available.')
            restore(tx)
            PREVIOUS.unlink(missing_ok=True)
        else:
            raise RuntimeError('Use plan [sha [approved-live-digest]], enroll [sha [approved-live-digest]], poll or rollback.')

if __name__ == '__main__':
    def interrupted(*_):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, interrupted)
    try:
        main(sys.argv[1:])
    except (Exception, KeyboardInterrupt) as error:
        print('Stopped:', error or type(error).__name__, file=sys.stderr)
        sys.exit(1)
