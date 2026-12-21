#!/bin/bash
# Run with the full release commit after the Store deployment has completed.
set -euo pipefail
exec /usr/bin/python3 -I - "$@" <<'PY'
import fcntl, hashlib, json, os, re, signal, stat, subprocess, sys, tempfile
from pathlib import Path

DEPLOY = Path('/root/snera-deploy')
GIT = DEPLOY / 'main.git'
PUBLIC = Path('/var/www/snera/invitations/public')
SITE = 'https://snera.in/'
SERVICE = 'snera-invitations-api'
SCRIPT = b'<script defer src="/snera-help.js"></script>'
PINS = {
    'index.html': '8b0640b1a3a4eed242aae1f0e14ead80dfd3c5fd4dbb6ecaff9483a1641ce72b',
    'weddings.html': '162907dd3c87aea778a0ad3e14e73938c44f745bb929c5c179aa317ab6027ce1',
}

def require(ok, message):
    if not ok:
        raise SystemExit(message)

def git(*args):
    return subprocess.check_output(
        ['/usr/bin/git', '--git-dir=' + str(GIT), '--no-replace-objects', '-c',
         'core.hooksPath=/dev/null', *args], cwd='/', timeout=20,
        env={'PATH':'/usr/bin:/bin', 'GIT_CONFIG_NOSYSTEM':'1'})

def fetch(path):
    return subprocess.check_output([
        '/usr/bin/curl', '-q', '-fsS', '--proto', '=https', '--max-time', '15',
        '--max-filesize', '4000000', '--retry', '2', '--connect-timeout', '5',
        '-H', 'Cache-Control: no-cache', SITE + path + '?check=' + os.urandom(10).hex()
    ], timeout=55)

def health():
    response = subprocess.check_output([
        '/usr/bin/curl', '-q', '-fsS', '--max-time', '5', '--retry', '15',
        '--retry-delay', '2', '--retry-connrefused', 'http://127.0.0.1:5201/api/health'
    ], timeout=115)
    data = json.loads(response)
    require(data.get('status') == 'ok' and type(data.get('checkoutEnabled')) is bool,
            'Invalid health response')
    return data['checkoutEnabled']

def restart():
    subprocess.run(['/usr/bin/systemctl', 'restart', SERVICE], check=True, timeout=90)

def replace(path, data, meta):
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix='.snera-help-')
    try:
        with os.fdopen(fd, 'wb') as out:
            out.write(data)
            out.flush()
            os.fchown(fd, meta.st_uid, meta.st_gid)
            os.fchmod(fd, stat.S_IMODE(meta.st_mode))
            os.fsync(fd)
        os.replace(tmp, path)
    finally:
        Path(tmp).unlink(missing_ok=True)

def add_tags(name, live, release):
    # Retain local design revisions. Only add tags from the pinned release.
    if name == 'index.html':
        marks = (b'<main id="app"></main>', b'src="discover.js', b'id="modalRoot"')
    else:
        marks = (b'src="wedding/studio.js', b'rel="canonical" href="https://snera.in/invitations/weddings.html"')
    require(all(live.count(x) == 1 for x in (*marks, b'</head>', b'</body>'))
            and live.index(b'</head>') < live.index(b'</body>'), 'Unrecognized live shell: ' + name)
    if b'snera-help.js' not in live.lower():
        live = live.replace(b'</body>', SCRIPT + b'</body>')
    require(live.count(SCRIPT) == live.lower().count(b'snera-help.js') == 1,
            'Conflicting help script on ' + name)
    if name == 'weddings.html':
        additions = []
        for key in (b'og:type', b'og:title', b'og:description', b'og:image', b'og:image:alt', b'twitter:card'):
            tag = re.search(rb'<meta (?:property|name)="' + key + rb'" content="[^"]+">', release)[0]
            matches = re.findall(rb'<meta\b[^>]*\b(?:property|name)\s*=\s*["\x27]?' + key +
                                 rb'(?=["\x27\s/>])[^>]*>', live, re.I)
            require(matches in ([], [tag]), 'Conflicting local metadata: ' + key.decode())
            if not matches:
                additions.append(tag)
        if additions:
            live = live.replace(b'</head>', b'\n'.join(additions) + b'\n</head>')
    return live

def verify():
    for name in ('index.html', 'invitation-templates.html', 'weddings.html'):
        html = fetch('invitations/' + name)
        require(html.count(SCRIPT) == 1 and html.count(b'/snera-help.js') == 1,
                'Missing or duplicate help script on ' + name)
        require(b'rel="canonical" href="' + (SITE + 'invitations/' + name).encode() + b'"' in html,
                'Unexpected canonical on ' + name)
        for prop in (b'title', b'description', b'image'):
            require(len(re.findall(rb'<meta property="og:' + prop + rb'" content="[^"]+"', html)) == 1,
                    'Invalid Open Graph metadata on ' + name)
        if name == 'weddings.html':
            require(html == new[name], 'Wedding page differs from release')
    require(fetch('snera-help.js') == widget, 'Unexpected live WhatsApp script')
    require(health() == before, 'Checkout availability changed')
    public = json.loads(fetch('invitations/api/health'))
    require(public.get('status') == 'ok' and public.get('checkoutEnabled') is before,
            'Public Invitations health check failed')

def interrupted(*_):
    raise InterruptedError('Deployment interrupted')

require(os.geteuid() == 0 and len(sys.argv) == 2 and re.fullmatch('[0-9a-f]{40}', sys.argv[1]),
        'Usage: sudo bash publish-help.sh <full main release SHA>')
sha = sys.argv[1]
for directory in (GIT, PUBLIC):
    require(directory.is_dir() and directory.resolve() == directory, 'Unexpected path ' + str(directory))
locks = []
for lock in (DEPLOY / 'lock', Path('/run/snera-invitations-release.lock'),
             Path('/run/snera-wedding-release.lock'), Path('/run/snera-discovery.lock')):
    locks.append(lock.open('a'))
    fcntl.flock(locks[-1], fcntl.LOCK_EX | fcntl.LOCK_NB)
git('merge-base', '--is-ancestor', sha, 'refs/heads/main')
prefix = 'invitations/public/'
git('diff', '--quiet', sha, 'refs/heads/main', '--', 'frontend/public/snera-help.js',
    *[prefix + name for name in PINS])
widget = git('cat-file', 'blob', sha + ':frontend/public/snera-help.js')
require(b'wa.me' in widget and b'919009651839' in widget and fetch('snera-help.js') == widget,
        'Wait for this release of the Store WhatsApp script to go live')

old, new, metadata = {}, {}, {}
for name, pin in PINS.items():
    path = PUBLIC / name
    require(path.is_file() and path.resolve() == path, 'Unexpected target ' + name)
    metadata[name] = path.stat()
    old[name] = path.read_bytes()
    new[name] = git('cat-file', 'blob', sha + ':' + prefix + name)
    require(hashlib.sha256(new[name]).hexdigest() == pin, 'Release hash mismatch for ' + name)
    if old[name] not in (new[name], git('cat-file', 'blob', sha + '^1:' + prefix + name)):
        new[name] = add_tags(name, old[name], new[name])

before = health()
changed = []
for sig in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
    signal.signal(sig, interrupted)
try:
    for name in PINS:
        if old[name] == new[name]:
            continue
        path = PUBLIC / name
        require(path.resolve() == path and path.read_bytes() == old[name], 'Concurrent edit: ' + name)
        changed.append(name)
        replace(path, new[name], metadata[name])
    if changed:
        restart()  # The Invitations API caches the index shell at startup.
        require(health() == before, 'Checkout availability changed')
    verify()
except BaseException:
    for sig in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
        signal.signal(sig, signal.SIG_IGN)
    if changed:
        for name in reversed(changed):
            path = PUBLIC / name
            if path.resolve() == path and path.read_bytes() == new[name]:
                replace(path, old[name], metadata[name])
        restart()
        require(health() == before and all((PUBLIC / n).read_bytes() == old[n] for n in changed),
                'Review the Invitations rollback and API health')
        print('Restored both previous Invitations pages and API health.', file=sys.stderr)
    raise
print('Verified Invitations WhatsApp help and Open Graph metadata. Checkout enabled:', before)
PY
