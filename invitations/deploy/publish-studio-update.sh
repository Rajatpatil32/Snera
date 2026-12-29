#!/bin/bash
# One operator command, two independently reversible Studio updates.
# The Store deployment never executes this file. Review first on the VPS.
# The public support links are retained if renderer checks fail.
set -euo pipefail
if [[ $EUID -ne 0 || $# -ne 1 || ! $1 =~ ^[0-9a-f]{40}$ ]]; then
  echo 'Usage: sudo bash publish-studio-update.sh <active main commit SHA>' >&2
  exit 2
fi
sha=$1
cd /root/snera-deploy
installer=$(/usr/bin/mktemp /root/snera-deploy/publish-prices.XXXXXXXX)
trap '/usr/bin/rm -f -- "$installer"' EXIT
/usr/bin/git --git-dir=/root/snera-deploy/main.git --no-replace-objects -c core.hooksPath=/dev/null \
  cat-file blob "$sha:invitations/deploy/publish-template-prices.sh" > "$installer"
printf '%s  %s\n' '29d170203164ff548b594bef5a982b4b7b86f91bb33c41824db0fdc0bef9d180' "$installer" | /usr/bin/sha256sum --check -
/bin/bash -n "$installer"

/usr/bin/python3 -I - "$sha" <<'STUDIO_CONTACTS'
# Update only reviewed Studio support links. Never restart or edit any service.
from pathlib import Path
import sys, fcntl, hashlib, json, os, signal, stat, subprocess, tempfile

sha = sys.argv[1]
deploy = Path('/root/snera-deploy')
repo = deploy / 'main.git'
public = Path('/var/www/snera/invitations/public')
files = {
    'app.js': ('85e42f71e476cae1abb1f1abf0cb42ff34f4b82740acfd4edf7c7e5157ec70f4',
               '6d06b7ff704371235d7b8d96fb5722e14bec50206d7c6c3bbae39b08d1bda549'),
    'customize.js': ('002592f577d42f1b178d249262be8ea5a9dd91bc792148705e38a2c5d8dafd96',
                     'eff596ae9d1397c44ab348f2fa2ef2c5515a253d4ece4f8d402a3e6c2c868605'),
    'wedding/studio.js': ('8bdf4fc31b0ae255bc2e3e6572104e7cb9544e2aeb8708a4e2c67170897d9a1d',
                          '4a5fa949aa5743cba7b321189c2523a8b5a26b24d1e327fdfc1f5eb8f91b626a'),
    'weddings.html': ('5b53f9be3e41ee20cda83d063f688be57a945d3d949c4a399d500d35b07db7ab',
                      'f791ae91fee03b3eb92e35f1d83335f68f21e8850f27429b90fbf7170e72ec09'),
}

def check(ok, message):
    if not ok:
        raise SystemExit(message)

def git(*args):
    return subprocess.check_output(['/usr/bin/git', '--git-dir=' + str(repo), '--no-replace-objects',
        '-c', 'core.hooksPath=/dev/null', *args], cwd='/', timeout=20,
        env={'PATH':'/usr/bin:/bin', 'GIT_CONFIG_NOSYSTEM':'1'})

def active():
    check(git('rev-parse','--verify','refs/heads/main^{commit}').decode().strip() == sha and
          json.loads((deploy/'active.json').read_text())['sha'] == sha, 'Stop. Active Store or main differs.')

def read(name):
    p = public/name
    check(p.resolve() == p and p.is_file() and p.stat().st_nlink == 1, 'Unexpected target ' + name)
    return p.read_bytes()

def publish(name, expected, content):
    p = public/name
    meta = metadata[name]
    fd, tmp = tempfile.mkstemp(dir=p.parent, prefix='.snera-contact-')
    try:
        with os.fdopen(fd,'wb') as f:
            f.write(content)
            f.flush()
            os.fchown(fd, meta.st_uid, meta.st_gid)
            os.fchmod(fd, stat.S_IMODE(meta.st_mode))
            os.fsync(fd)
        check(read(name) == expected, 'Concurrent edit to ' + name)
        os.replace(tmp, p)
    finally:
        Path(tmp).unlink(missing_ok=True)

def verify(name):
    u = 'https://snera.in/invitations/' + name + '?check=' + os.urandom(10).hex()
    body = subprocess.check_output(['/usr/bin/curl','-q','-fsS','--proto','=https','--max-time','15',
        '--connect-timeout','5','--retry','2','--max-filesize','4000000','-H','Cache-Control: no-cache',
        '-w','%{http_code}',u], timeout=60)
    check(body == target[name] + b'200', 'Public file differs ' + name)

def interrupt(*_):
    raise InterruptedError('Publication interrupted')

check(os.geteuid() == 0, 'Existing SNERA VPS root shell required.')
for path in (deploy,repo,public):
    check(path.is_dir() and path.resolve() == path, 'Unexpected release directory')
locks = []
for lock in (deploy/'lock',Path('/run/snera-invitations-release.lock'),
             Path('/run/snera-wedding-release.lock'),Path('/run/snera-discovery.lock')):
    locks.append(lock.open('a'))
    fcntl.flock(locks[-1], fcntl.LOCK_EX | fcntl.LOCK_NB)
active()
old, target, metadata = {}, {}, {}
for name, (before, after) in files.items():
    old[name] = read(name)
    metadata[name] = (public/name).stat()
    target[name] = git('cat-file','blob',sha+':invitations/public/'+name)
    check(hashlib.sha256(target[name]).hexdigest() == after, 'Unexpected release ' + name)
    if old[name] == target[name]:
        continue
    check(hashlib.sha256(old[name]).hexdigest() == before, 'Preserved unexpected local file ' + name)
    check(old[name].replace(b'919009651839', b'919407104122') == target[name], 'Unexpected change ' + name)
    if name.endswith('.js'):
        subprocess.run(['/opt/snera-node24/bin/node','--check','-'], input=target[name], cwd='/',
            env={'PATH':'/usr/bin:/bin'}, user='snera', group='snera', extra_groups=[], timeout=12, check=True)
todo = [n for n in files if old[n] != target[n]]
if todo:
    backup = Path(tempfile.mkdtemp(dir=deploy, prefix='studio-contacts-'+sha[:12]+'-'))
    for name in todo:
        saved = backup/name
        saved.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        saved.write_bytes(old[name])
        check(saved.read_bytes() == old[name], 'Backup failed ' + name)
    print('Backup saved in', backup, flush=True)
signals = (signal.SIGINT, signal.SIGTERM, signal.SIGHUP)
for sig in signals:
    signal.signal(sig, interrupt)
changed = []
try:
    active()
    for name in todo:
        changed.append(name)
        publish(name, old[name], target[name])
    for name in files:
        verify(name)
    active()
    check(all(read(n) == target[n] for n in files), 'Concurrent Studio file change')
except BaseException:
    for sig in signals:
        signal.signal(sig, signal.SIG_IGN)
    conflicts = []
    for name in reversed(changed):
        try:
            if read(name) == target[name]:
                publish(name, target[name], old[name])
            check(read(name) == old[name], 'Concurrent change')
        except (OSError, SystemExit):
            conflicts.append(name)
    if conflicts:
        raise SystemExit('Review concurrent edits. Preserved: ' + ', '.join(conflicts))
    if changed:
        print('Restored previous Studio files.')
    raise
print('Verified all four public Studio support files.', len(todo), 'updated.', sha)
STUDIO_CONTACTS

# The second step has its own active-release guard, locks and rollback.
# Only the two HTML renderers change and the Invitations API restarts.
/bin/bash "$installer" "$sha"
