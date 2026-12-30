#!/bin/bash
# Run after the Store has published this exact main commit. Publish only the two
# pinned Studio shells below. No worker, database or payment writes.
set -euo pipefail
exec /usr/bin/python3 -I - "$@" <<'PY'
import fcntl, hashlib, json, os, re, signal, stat, subprocess, sys, tempfile
from pathlib import Path

DEPLOY = Path('/root/snera-deploy')
GIT = DEPLOY / 'main.git'
ROOT = Path('/var/www/snera/invitations')
SERVER = ROOT / 'server'
PUBLIC = ROOT / 'public'
SITE = 'https://snera.in/invitations/'
TAG = b'<script src="/snera-market.js"></script>'
# Each replacement must differ from the pinned prior shell by the one script alone.
PINS = {
    'public/index.html': ('8b0640b1a3a4eed242aae1f0e14ead80dfd3c5fd4dbb6ecaff9483a1641ce72b',
                          'ff60d532555e7b35e9e2755759d05e15bce24e1140bde698dd1f4ff5dc50b338'),
    'public/weddings.html': ('9bdb2ee8531e0fe9e0bf42c4e0da5544dcfa3bbced94359c81f0ecbd0cde0b6d',
                             '24176c5d37274dfe0437b973e35c6422958977a43cf513b752f2ba9b31637f1b'),
}
LANDINGS = ('index', 'wedding-invitations', 'birthday-invitations', 'engagement-invitations',
            'baby-shower-invitations', 'save-the-date', 'haldi-mehndi-invitations')

def check(ok, message):
    if not ok:
        raise SystemExit(message)

def git(*args):
    return subprocess.check_output([
        '/usr/bin/git', '--git-dir=' + str(GIT), '--no-replace-objects',
        '-c', 'core.hooksPath=/dev/null', *args
    ], cwd='/', timeout=20, env={'PATH':'/usr/bin:/bin', 'GIT_CONFIG_NOSYSTEM':'1'})

def fetch(path, local=False):
    health = local and path == 'api/health'
    public = 'https://snera.in/' if path == 'snera-market.js' else SITE
    url = ('http://127.0.0.1:5201/' if local else public) + path + '?check=' + os.urandom(8).hex()
    result = subprocess.check_output([
        '/usr/bin/curl', '-q', '-fs' if health else '-fsS', '--proto', '=http' if local else '=https',
        '--connect-timeout', '4', '--max-time', '6' if local else '15', '--max-filesize', '4000000',
        '--retry', '60' if health else '10' if local else '2', '--retry-delay', '1', '--retry-connrefused',
        '-H', 'Cache-Control: no-cache', '-w', '%{http_code}', url
    ], timeout=90)
    check(result[-3:] == b'200', 'Unexpected HTTP status at ' + path)
    return result[:-3].decode('utf-8')

def state(local=True):
    health = json.loads(fetch('api/health', local))
    config = json.loads(fetch('api/config', local))
    check(health.get('status') == 'ok' and type(health.get('checkoutEnabled')) is bool
          and config.get('checkoutEnabled') is health['checkoutEnabled'], 'Invitations API unhealthy')
    return config['checkoutEnabled'], config['singlePricePaise'], config['plans']

def restart():
    subprocess.run(['/usr/bin/systemctl', 'restart', 'snera-invitations-api'], check=True, timeout=90)

def read(name):
    path = ROOT / name
    check(path.resolve() == path and path.is_file() and path.stat().st_nlink == 1, 'Unexpected path ' + name)
    return path.read_bytes()

def replace(name, expected, data):
    meta = metadata[name]
    fd, tmp = tempfile.mkstemp(dir=(ROOT / name).parent, prefix='.snera-invitations-')
    try:
        with os.fdopen(fd, 'wb') as out:
            out.write(data)
            out.flush()
            os.fchown(fd, meta.st_uid, meta.st_gid)
            os.fchmod(fd, stat.S_IMODE(meta.st_mode))
            os.fsync(fd)
        check(read(name) == expected, 'Concurrent edit to ' + name)
        os.replace(tmp, ROOT / name)
    finally:
        Path(tmp).unlink(missing_ok=True)

def check_script():
    check(market and fetch('snera-market.js').encode() == market, 'Wait for the new store script to go live')

def verify():
    check_script()
    for local in (True, False):
        check(fetch('weddings.html', local).encode() == targets['public/weddings.html'],
              'Wedding website page differs from this release')
    templates = json.loads(fetch('api/templates', True))['templates']
    designs = [t['id'] for t in templates]
    check(designs and len(set(designs)) == len(designs) and
          all(re.fullmatch('[a-z0-9-]{1,90}', key) for key in designs), 'Unexpected Studio catalogue')
    pages = [*LANDINGS, 'invitation-templates', 'birthday-invitation-wording',
             'hindi-invitation-maker', 'wedding-invitation-wording', 'whatsapp-invitation-message']
    for name in pages + ['create-' + key for key in designs]:
        path = name + '.html'
        html = fetch(path, True)
        check(html.count('/snera-market.js') == 1 and html.partition('<script')[2].startswith(
              ' src="/snera-market.js"></script>') and TAG.decode() in html.partition('</head>')[0]
              and html.count('/snera-help.js') == 1 and
              '<link rel="canonical" href="' + SITE + path + '">' in html,
              'Missing market script, WhatsApp help or canonical on ' + path)
        # Exercise every design locally. Check the public proxy on each kind of page.
        if name in pages or name == 'create-' + designs[0]:
            check(fetch(path) == html, 'Public Studio page differs from the origin on ' + path)
    check(state() == state(False) == before, 'Checkout configuration changed')
    print('Verified Studio directory,', len(designs), 'designs, guides, landing pages and wedding websites.')

def interrupted(*_):
    raise InterruptedError('Invitation publication interrupted')

check(os.geteuid() == 0 and len(sys.argv) == 2 and re.fullmatch('[a-f0-9]{40}', sys.argv[1]),
      'Usage: sudo bash publish-market.sh <full active main commit SHA>')
sha = sys.argv[1]
for directory in (GIT, ROOT, SERVER, PUBLIC):
    check(directory.is_dir() and directory.resolve() == directory, 'Unexpected path ' + str(directory))
locks = []
for lock in (DEPLOY / 'lock', Path('/run/snera-invitations-release.lock'),
             Path('/run/snera-wedding-release.lock'), Path('/run/snera-discovery.lock')):
    locks.append(lock.open('a'))
    fcntl.flock(locks[-1], fcntl.LOCK_EX | fcntl.LOCK_NB)
check(git('rev-parse', '--verify', 'refs/heads/main^{commit}').decode().strip() == sha and
      json.loads((DEPLOY / 'active.json').read_text())['sha'] == sha, 'Wait for the exact main release')
originals, targets, metadata = {}, {}, {}
for name, (old, new) in PINS.items():
    originals[name] = read(name)
    metadata[name] = (ROOT / name).stat()
    targets[name] = git('cat-file', 'blob', sha + ':invitations/' + name)
    check(hashlib.sha256(targets[name]).hexdigest() == new, 'Release hash mismatch for ' + name)
    prior = targets[name].replace(b'\n' + TAG, b'')
    check(targets[name].count(TAG) == 1 and hashlib.sha256(prior).hexdigest() == old,
          'Unexpected changes in release shell ' + name)
    check(originals[name] in (prior, targets[name]), 'Preserving unexpected installed file ' + name)

market = git('cat-file', 'blob', sha + ':frontend/public/snera-market.js')
check_script()
before = state()
check(state(False) == before, 'Unexpected public checkout state before publication')
todo = [name for name in PINS if originals[name] != targets[name]]
# Discovery reads index.html once at startup. weddings.html is always static.
restart_needed = 'public/index.html' in todo
if not todo:
    verify()
    check(all(read(name) == targets[name] for name in PINS), 'Renderer changed during verification')
    print('Verified invitation release', sha, 'Already installed. No restart.', 'Checkout enabled:', before[0])
    sys.exit(0)
backup = Path(tempfile.mkdtemp(dir=DEPLOY, prefix='invitation-backup-' + sha[:12] + '-'))
for name, data in originals.items():
    (backup / name).parent.mkdir(parents=True, exist_ok=True)
    (backup / name).write_bytes(data)
    check((backup / name).read_bytes() == data, 'Backup failed for ' + name)
print('Previous renderer files saved in', backup, flush=True)
signals = (signal.SIGHUP, signal.SIGINT, signal.SIGTERM)
for sig in signals:
    signal.signal(sig, interrupted)
changed = []
try:
    for name in todo:
        changed.append(name)
        replace(name, originals[name], targets[name])
    if restart_needed:
        restart()
    check(state() == before, 'Checkout configuration changed')
    verify()
    check(all(read(name) == targets[name] for name in PINS), 'Renderer changed during verification')
except BaseException:
    for sig in signals:
        signal.signal(sig, signal.SIG_IGN)
    conflicts = []
    for name in reversed(changed):
        try:
            if read(name) == targets[name]:
                replace(name, targets[name], originals[name])
            check(read(name) == originals[name], 'Concurrent edit')
        except (OSError, SystemExit):
            conflicts.append(name)
    if changed:
        if restart_needed:
            restart()
        check(state() == before, 'Check Invitations API after rollback')
    check(not conflicts, 'Review concurrent edits during rollback: ' + ', '.join(conflicts))
    print('Restored previous invitation files and API health.', file=sys.stderr)
    raise
print('Verified invitation release', sha, 'Checkout enabled:', before[0])
PY
