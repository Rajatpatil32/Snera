#!/usr/bin/python3
"""Pinned VPS deployment controller. Never execute a pulled controller as root."""
from pathlib import Path
import ctypes
import fcntl
import json
import os
import pwd
import re
import shutil
import signal
import subprocess as sp
import sys
import tempfile
import time

ROOT = Path('/var/www/snera')
LIVE = ROOT / 'frontend'
IMAGES = ROOT / 'uploads/images'
STATE = Path('/root/snera-deploy')
GIT = STATE / 'main.git'
SCRIPT = STATE / 'release.py'
ENV = Path('/root/snera-production.env')
UNIT = 'snera-release'
API = 'snera-api'
UNITS = Path('/etc/systemd/system')
CONF = UNITS / 'snera-api.service.d/release.conf'
NODE = Path('/opt/snera-node-v24.24.0/bin/node')
REMOTE = 'git@github.com:Rajatpatil32/Snera.git'
API_URL = 'https://api.snera.in/api'
CURRENT = STATE / 'active.json'
PENDING = STATE / 'pending.json'
PREVIOUS = STATE / 'previous.json'
FAILED = STATE / 'failed.json'
SERVICE = """[Unit]
Description=Build and deploy SNERA main when it changes
Wants=network-online.target
After=network-online.target snera-api.service

[Service]
Type=oneshot
ExecStart=/usr/bin/python3 -I -u /root/snera-deploy/release.py poll
TimeoutStartSec=30min
TimeoutStopSec=90s
Nice=10
CPUQuota=90%
MemoryMax=1100M
OOMPolicy=stop
PrivateTmp=true
"""
TIMER = """[Unit]
Description=Check SNERA main every two minutes

[Timer]
OnActiveSec=2min
OnUnitInactiveSec=2min
AccuracySec=10s

[Install]
WantedBy=timers.target
"""


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def write(path, data, mode=0o600):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        os.fchmod(tmp.fileno(), mode)
        tmp.write(data if isinstance(data, bytes) else data.encode())
        tmp.flush()
        os.fsync(tmp.fileno())
    os.replace(tmp.name, path)


def read(path):
    return json.loads(path.read_text()) if path.exists() else {}


def run(*cmd, **options):
    sp.run(cmd, check=True, **options)


def output(*cmd, **options):
    return sp.check_output(cmd, text=True, **options).strip()


def active():
    path = Path(output('systemctl', 'show', API, '-p', 'WorkingDirectory', '--value'))
    require(path.parent == ROOT / 'backend' and path.resolve() == path, 'Unexpected API release.')
    require((path / 'uploads').resolve() == IMAGES and IMAGES.is_dir(), 'Missing shared uploads link.')
    require((path / 'vps.cjs').is_file() and not (path / 'vps.cjs').is_symlink(), 'Missing VPS loader.')
    require(CONF.is_file() and not CONF.is_symlink() and
            CONF.read_text().splitlines().count('WorkingDirectory=' + str(path)) == 1,
            'Review the API service working directory override.')
    return path


def fetch():
    ssh = (f'ssh -F /dev/null -i {STATE}/github -o IdentitiesOnly=yes -o BatchMode=yes '
           f'-o StrictHostKeyChecking=yes -o UserKnownHostsFile={STATE}/known_hosts '
           '-o HostKeyAlgorithms=ssh-ed25519 -o ConnectTimeout=15')
    env = dict(HOME=str(STATE), PATH='/usr/bin:/bin', GIT_CONFIG_NOSYSTEM='1',
               GIT_SSH_COMMAND=ssh, GIT_TERMINAL_PROMPT='0')
    # Fetch only main. A non-fast-forward push requires manual review.
    git = ['git', '--git-dir=' + str(GIT), '-c', 'core.hooksPath=/dev/null']
    run(*git, 'fetch', '-q', '--no-tags', REMOTE, 'refs/heads/main:refs/heads/main',
        cwd='/', env=env, timeout=180)
    return output(*git, 'rev-parse', '--verify', 'refs/heads/main^{commit}', env=env)


def site(cwd, *args, stdin=sp.DEVNULL, **env):
    # Never pass the Git key, mailbox password or production.env to npm or React.
    user = pwd.getpwnam('snera')
    clean = dict(PATH=str(NODE.parent) + ':/usr/bin:/bin', HOME=user.pw_dir,
                 LANG='C.UTF-8', npm_config_maxsockets='5', **env)
    run(*args, cwd=cwd, stdin=stdin, env=clean, user=user.pw_uid,
        group=user.pw_gid, extra_groups=(), umask=0o022)


def validate(build):
    require(build.is_dir() and build.resolve() == build, 'Unexpected build location.')
    for path in build.rglob('*'):
        require(not path.is_symlink() and (path.is_file() or path.is_dir()) and
                not path.name.startswith('.env') and path.suffix != '.map',
                'Unexpected file in the web build.')
        if path.is_file() and path.suffix in {'.html', '.xml', '.json'}:
            require(path.stat().st_size <= 32 * 1024**2, 'Oversized prerendered page.')
            content = path.read_bytes()
            require(not any(h in content for h in (b'netraa.co.in', b'onrender.com', b'194.36.184.164')),
                    'Old service URL in the generated storefront. Check the API manifest.')
    for f in ('index.html', '_shell.html', 'sitemap.xml', 'robots.txt', 'custom.html'):
        require((build / f).stat().st_size > 0, 'Missing build output ' + f)
    for folder in ('product', 'custom'):
        require(any((build / folder).glob('*.html')), 'No prerendered pages for ' + folder)
    files = list((build / 'static/js').glob('*.js'))
    require(sum(f.stat().st_size for f in files) <= 32 * 1024**2, 'Oversized JS build.')
    js = b'\n'.join(f.read_bytes() for f in files)
    require(API_URL.encode() in js and b'/admin/mail' in js, 'Storefront API or mail route missing.')
    require(not any(h in js for h in (b'onrender.com', b'netraa.co.in', b'localhost:5100')),
            'Unexpected old API in production JS.')


def stage(work, old, sha):
    shutil.chown(work, 'snera', 'snera')
    # Only application sources are unpacked, as the unprivileged site account.
    with tempfile.TemporaryFile() as archive:
        run('git', '--git-dir=' + str(GIT), '-c', 'core.hooksPath=/dev/null',
            'archive', sha, 'frontend', 'backend', 'tests', stdout=archive)
        archive.seek(0)
        site(work, 'tar', '-xf', '-', '--no-same-owner', '--no-same-permissions', stdin=archive)
    be, fe = work / 'backend', work / 'frontend'
    for path in work.rglob('*'):
        require(not path.is_symlink() and (not path.name.startswith('.env') or
                path.name == '.env.example'), 'Unexpected symlink or environment file in Git.')
    require(not (be / 'uploads').exists() and not (be / 'vps.cjs').exists(),
            'The shared image path and service loader must stay outside Git.')
    npm = ['npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund']
    site(be, *npm, '--omit=dev', NODE_OPTIONS='--max-old-space-size=384')
    site(be, 'node', '--check', 'server.js')
    site(be, 'node', '-e', "require('sharp');require('./routes/adminMail')")
    site(work, 'node', '--test', 'tests/mail-api.test.cjs', 'tests/mail-protocol.test.cjs')
    site(fe, *npm, NODE_OPTIONS='--max-old-space-size=384')
    site(fe, 'taskset', '-c', str(min(os.sched_getaffinity(0))), 'npm', 'run', 'build',
         NODE_OPTIONS='--max-old-space-size=680', DISABLE_ESLINT_PLUGIN='true',
         REACT_APP_ENVIRONMENT='production', REACT_APP_API_URL=API_URL,
         PRERENDER_API_URL=API_URL, PRERENDER_STRICT='true', GENERATE_SOURCEMAP='false')
    validate(fe / 'build')
    site(be, 'cp', '--', old / 'vps.cjs', 'vps.cjs')
    site(be, 'node', '--check', 'vps.cjs')
    site(be, 'ln', '-s', IMAGES, 'uploads')
    site(be, 'sh', '-c', 'printf "%s\\n" "$1" > DEPLOYED_COMMIT', 'sh', sha)
    site(fe, 'chmod', '755', 'build')
    return be, fe / 'build'


def api_ok(check_mail):
    base = 'http://127.0.0.1:5001/api'
    def get(path):
        return json.loads(output('curl', '-fs', '--max-time', '6', base + path))
    for _ in range(16):
        try:
            if get('/health').get('status') != 'ok':
                raise ValueError()
            if check_mail:
                code = output('curl', '-s', '--max-time', '5', '-o', '/dev/null',
                              '-w', '%{http_code}', base + '/admin/mail/status')
                require(code == '401', 'Email endpoint must require authentication.')
            require('total' in get('/products?limit=1'), 'Unexpected products response.')
            return
        except (sp.CalledProcessError, ValueError):
            time.sleep(2)
    raise RuntimeError('API readiness failed.')


def check_web():
    for url, name in [('/', 'index.html'), ('/admin/mail', '_shell.html')]:
        body = sp.check_output(['curl', '-fsS', '--max-time', '12', '--resolve',
                                'snera.in:443:127.0.0.1', 'https://snera.in' + url])
        require(body == (LIVE / name).read_bytes(), 'Nginx returned unexpected content for ' + url)


def exchange(a, b):
    # Linux renameat2 swaps directories without an interval where /frontend is missing.
    libc = ctypes.CDLL(None, use_errno=True)
    if libc.renameat2(-100, os.fsencode(a), -100, os.fsencode(b), 2):
        raise OSError(ctypes.get_errno(), 'Cannot atomically exchange frontend folders')


def restart():
    run('systemctl', 'daemon-reload')
    run('systemctl', 'reset-failed', API)
    run('systemctl', 'restart', API)


def restore(tx):
    old_web = Path(tx['saved'])
    if LIVE.stat().st_ino != tx['old_inode']:
        require(old_web.stat().st_ino == tx['old_inode'], 'Check previous frontend before restore.')
        exchange(LIVE, old_web)
    write(CONF, tx['conf'], 0o644)
    restart()
    api_ok(False)
    write(CURRENT, json.dumps(tx['before']))
    PENDING.unlink(missing_ok=True)
    print('Restored', tx['old'])


def publish(sha, old, be, web):
    tag = be.parent.name
    new = ROOT / 'backend' / tag
    saved = ROOT / 'backups' / tag
    require(not os.path.lexists(new) and not os.path.lexists(saved), 'Duplicate release path.')
    be.rename(new)
    web.rename(saved)
    tx = dict(old=str(old), saved=str(saved), old_inode=LIVE.stat().st_ino,
              conf=CONF.read_text(), before=read(CURRENT), sha=sha, new=str(new))
    write(PENDING, json.dumps(tx))
    try:
        write(CONF, tx['conf'].replace('WorkingDirectory=' + str(old),
                                     'WorkingDirectory=' + str(new)), 0o644)
        restart()
        require(active() == new, 'Unexpected active API.')
        api_ok(True)
        exchange(LIVE, saved)
        check_web()
        api_ok(True)
        write(PREVIOUS, json.dumps(tx))
        write(CURRENT, json.dumps({'sha': sha, 'api': str(new)}))
        PENDING.unlink()
    except BaseException:
        print('Release checks failed. Restoring the previous site.', flush=True)
        restore(tx)
        raise
    print('Deployed', sha, 'Previous API and storefront:', old, saved, flush=True)


def cleanup():
    # Only retire old generated releases, never vps-* or pre-installation backups.
    keep = {str(active())}
    previous = read(PREVIOUS)
    keep.update([previous.get('old'), previous.get('saved')])
    for parent in (ROOT / 'backend', ROOT / 'backups'):
        managed = [p for p in parent.glob('snera-auto-*')
                   if re.fullmatch(r'snera-auto-[a-z0-9_]{8}', p.name) and not p.is_symlink() and p.is_dir()]
        managed.sort(key=lambda p: p.stat().st_ctime, reverse=True)
        for path in managed[3:]:
            if str(path) not in keep:
                shutil.rmtree(path)


def deploy():
    if PENDING.exists():
        print('Recovering interrupted release.')
        restore(read(PENDING))
    sha = fetch()
    if sha == read(CURRENT).get('sha'):
        return
    failures = read(FAILED)
    attempts = failures.get('attempts', 0) if failures.get('sha') == sha else 0
    if attempts >= 2:
        print('Paused for this commit. Push a fix or run release.py retry.')
        return
    print('Preparing main', sha, flush=True)
    require(shutil.disk_usage(ROOT).free > 2500 * 1024**2, 'Less than 2.5 GiB available.')
    old = active()
    api_ok(False)
    write(FAILED, json.dumps({'sha': sha, 'attempts': attempts + 1}))
    with tempfile.TemporaryDirectory(prefix='snera-auto-', dir=ROOT) as folder:
        be, web = stage(Path(folder), old, sha)
        if sha != fetch():
            print('A newer push arrived. Deferring to the next check.')
            return
        require(active() == old, 'The active API changed during the build.')
        publish(sha, old, be, web)
    FAILED.unlink(missing_ok=True)
    cleanup()


def pause():
    run('systemctl', 'disable', '--now', UNIT + '.timer')


def install():
    active()
    require(all((STATE / name).exists() for name in ['known_hosts', 'github', 'main.git/HEAD']),
            'Expected the existing SNERA read-only deploy key and repository.')
    require(not ENV.is_symlink() and ENV.stat().st_uid == 0 and ENV.stat().st_mode & 0o077 == 0,
            'Expected a private production environment file.')
    require(NODE.is_file() and ENV.is_file(), 'Check the production Node binary and environment.')
    require(not PENDING.exists(), 'Recover the pending release with the installed script first.')
    write(SCRIPT, Path(__file__).read_bytes(), 0o700)
    write(UNITS / (UNIT + '.service'), SERVICE, 0o644)
    write(UNITS / (UNIT + '.timer'), TIMER, 0o644)
    run('systemctl', 'daemon-reload')
    FAILED.unlink(missing_ok=True)


def trigger():
    print('Building and checking the new release. Follow with journalctl -fu snera-release', flush=True)
    try:
        run('systemctl', 'start', UNIT + '.service')
    except sp.CalledProcessError:
        sp.run(['journalctl', '-u', UNIT, '-n', '30', '--no-pager'])
        raise
    require(read(CURRENT).get('api') == str(active()) and not FAILED.exists(),
            'Release still pending. Check journalctl -u snera-release.')
    run('systemctl', 'enable', '--now', UNIT + '.timer')
    print('Active main commit:', read(CURRENT)['sha'], flush=True)


def configure_mail(backend, envfile, node):
    import getpass, os, re, subprocess, sys, tempfile, warnings

    if not sys.stdin.isatty():
        return False
    print('Change the exposed GoDaddy Webmail password first. Setup checks access without sending email.')
    admin = input('SNERA admin login ID allowed to use Email (Enter to skip): ').strip()
    if not admin:
        return False
    address = input('GoDaddy mailbox [contact@snera.in]: ').strip() or 'contact@snera.in'
    if not re.fullmatch(r'[^@\s]+@snera\.in', address, re.I):
        raise RuntimeError('Enter a valid @snera.in mailbox.')
    with warnings.catch_warnings():
        warnings.simplefilter('error', getpass.GetPassWarning)
        password = getpass.getpass('New Webmail password (hidden): ')

    def quote(value):
        if value.strip() and not any(c in value for c in '\0\r\n'):
            for c in ("'", chr(96), '"'):
                if c not in value and (c != '"' or not re.search(r'\\[nr]', value)):
                    return c + value + c
        raise RuntimeError('A mailbox setting is empty or cannot be safely quoted.')

    if envfile.is_symlink() or not envfile.is_file() or envfile.stat().st_uid != 0:
        raise RuntimeError('Expected a regular root-owned production environment file.')
    original = envfile.read_bytes()
    src = original.decode('utf-8')
    fields = dict(MAILBOX_ADMIN_ID=quote(admin), MAILBOX_ADDRESS=quote(address),
                  MAILBOX_PASSWORD=quote(password))
    folder = re.findall(r'(?m)^[ \t]*(?:export[ \t]+)?MAILBOX_SENT_FOLDER[ \t]*=[^\r\n]*', src)
    check = '\n'.join([k + '=' + v for k, v in fields.items()] + folder)
    verify = """
        const env = require('dotenv').parse(require('fs').readFileSync(0));
        const {createMailbox,loadSettings} = require('./services/adminMailbox');
        if (!env.MAILBOX_ADMIN_ID) process.exit(1);
        createMailbox(loadSettings(env)).verify().catch(() => process.exit(1));
    """
    result = subprocess.run([node, '-e', verify], cwd=backend, user='snera', group='snera',
                            extra_groups=(), env={'PATH': '/usr/bin:/bin'}, input=check.encode(),
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=110)
    if result.returncode:
        raise RuntimeError('Mailbox check failed. Check GoDaddy login, IMAP and SMTP access. Settings unchanged.')
    users = re.findall(r'(?m)^[ \t]*(?:export[ \t]+)?EMAIL_USER[ \t]*=[ \t]*([^#\r\n]*)', src)
    if users and users[-1].strip().strip("'\x60\"").lower() == address.lower():
        fields['EMAIL_PASS'] = fields['MAILBOX_PASSWORD']
    for key, value in fields.items():
        line = key + '=' + value
        src, count = re.subn(r'(?m)^[ \t]*(?:export[ \t]+)?' + key + r'[ \t]*=[^\r\n]*',
                             lambda _: line, src)
        if not count:
            src += ('' if src.endswith('\n') else '\n') + line + '\n'
    if src.encode() == original:
        return False

    def write(path, data):
        fd, temp = tempfile.mkstemp(dir=path.parent)
        try:
            with os.fdopen(fd, 'wb') as out:
                os.fchmod(fd, 0o600)
                out.write(data)
                out.flush()
                os.fsync(fd)
            os.replace(temp, path)
        finally:
            if os.path.exists(temp):
                os.unlink(temp)

    if envfile.read_bytes() != original:
        raise RuntimeError('Settings changed during setup. Please retry.')
    write(envfile.with_name(envfile.name + '.before-mail'), original)
    write(envfile, src.encode())
    return True


def mail():
    if not configure_mail(active(), ENV, NODE):
        print('Mailbox settings unchanged.')
        return
    try:
        restart()
        api_ok(True)
    except BaseException:
        write(ENV, ENV.with_name(ENV.name + '.before-mail').read_bytes())
        restart()
        raise
    print('GoDaddy login verified. Sign in to SNERA as the selected admin and open Email.')


def main(command):
    require(os.geteuid() == 0, 'Use the VPS root terminal.')
    require(STATE.is_dir() and STATE.resolve() == STATE and STATE.stat().st_uid == 0 and
            STATE.stat().st_mode & 0o077 == 0,
            'Missing protected SNERA deploy directory.')
    require(all(p.is_dir() and p.resolve() == p for p in
                [ROOT, ROOT / 'backend', ROOT / 'backups', LIVE, IMAGES]), 'Unexpected website paths.')
    os.chdir('/')
    with (STATE / 'lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if command == 'poll':
            deploy()
        elif command == 'install':
            install()
        elif command == 'retry':
            FAILED.unlink(missing_ok=True)
        elif command == 'mail':
            mail()
        elif command == 'rollback':
            pause()
            tx = read(PENDING) or read(PREVIOUS)
            require(tx and (PENDING.exists() or tx['new'] == str(active())),
                    'No matching release available. Automatic deployment is paused.')
            restore(tx)
            PREVIOUS.unlink(missing_ok=True)
            print('Automatic deployment paused. Use retry after fixing main.')
        else:
            raise RuntimeError('Use install, retry, mail or rollback.')
    # systemd invokes poll, which acquires the same lock.
    if command in ('install', 'retry'):
        trigger()
        if command == 'install':
            main('mail')


if __name__ == '__main__':
    def interrupted(*args):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, interrupted)
    try:
        main(sys.argv[1] if len(sys.argv) == 2 else '')
    except (Exception, KeyboardInterrupt) as error:
        print('Stopped:', error or type(error).__name__, file=sys.stderr)
        sys.exit(1)
