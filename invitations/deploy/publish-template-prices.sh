#!/bin/bash
# Run after the Store has published this exact main commit. Publish only the six
# pinned Studio files below. No worker, database or payment writes.
set -euo pipefail
exec /usr/bin/python3 -I - "$@" <<'PY'
import fcntl, hashlib, json, os, re, signal, stat, subprocess, sys, tempfile
from pathlib import Path
from urllib.parse import unquote

DEPLOY = Path('/root/snera-deploy')
GIT = DEPLOY / 'main.git'
ROOT = Path('/var/www/snera/invitations')
SERVER = ROOT / 'server'
PUBLIC = ROOT / 'public'
SITE = 'https://snera.in/invitations/'
PINS = {  # Exact reviewed input hashes, then one approved replacement hash.
    'server/discovery.js': (('3db1080c4b87ba25d2f2f41da6b4e703f3de17373e3600a9bc78e5aa660fd966',
                      'c0d3298fa44fa6a3f9847f37cba0a470d9acb32017c78b09b738174754ee225f'),
                     'd6f4fbafe9df081e7b92442b09071fbe8bc224189d7bd1a5e0fbd02c641e5726'),
    # 447c726d, or the same renderer without the two FAQs and answer anchors
    # from #45. Also accept each exact prior version with just the sales
    # number updated. Public HTML alone never authorizes replacement.
    'server/landing.js': (('d4845604dd22b50e204422139602910afdd675460fedd5d293c37fc8d2a44a72',
                    '69f44aed1e87563b05df873872c72f4c05079ea0636f0acc417dbaf03f9baf04',
                    '573a2c344371c7f160a2002e230771456c696aa0cdd587f018cdf683d8c1bc76',
                    '10208d212e542644778ae7536c2b081b4272b33079d5bea521314af43ef353c2',
                    '69186375c59189defe1b4acd341f1ebf5b636a976b821321ea75609953e58d72'),
                   '0d562f3ce8b31ab17695927d442554efd625e121ae0abe1260c5c53ca621a3b5'),
    'public/app.js': (('85e42f71e476cae1abb1f1abf0cb42ff34f4b82740acfd4edf7c7e5157ec70f4',), '6d06b7ff704371235d7b8d96fb5722e14bec50206d7c6c3bbae39b08d1bda549'),
    'public/customize.js': (('002592f577d42f1b178d249262be8ea5a9dd91bc792148705e38a2c5d8dafd96',), 'eff596ae9d1397c44ab348f2fa2ef2c5515a253d4ece4f8d402a3e6c2c868605'),
    'public/wedding/studio.js': (('8bdf4fc31b0ae255bc2e3e6572104e7cb9544e2aeb8708a4e2c67170897d9a1d',), '4a5fa949aa5743cba7b321189c2523a8b5a26b24d1e327fdfc1f5eb8f91b626a'),
    'public/weddings.html': (('5b53f9be3e41ee20cda83d063f688be57a945d3d949c4a399d500d35b07db7ab', 'f791ae91fee03b3eb92e35f1d83335f68f21e8850f27429b90fbf7170e72ec09'), '9bdb2ee8531e0fe9e0bf42c4e0da5544dcfa3bbced94359c81f0ecbd0cde0b6d'),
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
    url = ('http://127.0.0.1:5201/' if local else SITE) + path + '?check=' + os.urandom(8).hex()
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

def money(paise):
    rupees, fraction = divmod(paise, 100)
    value = str(rupees)
    groups = [value[-3:]]
    value = value[:-3]
    while value:
        groups.insert(0, value[-2:])
        value = value[:-2]
    return '₹' + ','.join(groups) + (('.%02d' % fraction).rstrip('0') if fraction else '')

def verify():
    enabled, default, _ = before
    for name in PINS:
        if name.startswith('public/'):
            asset = name.removeprefix('public/')
            check(fetch(asset).encode('utf-8') == targets[name] and
                  fetch(asset, True).encode('utf-8') == targets[name], 'Public asset mismatch ' + name)
    wedding_html = fetch('weddings.html')
    check('class="snera-assisted-quote"' in wedding_html and '919407104122' in wedding_html and
          '919009651839' not in wedding_html, 'Wedding gallery support mismatch')
    templates = json.loads(fetch('api/templates'))['templates']
    prices = {}
    for t in templates:
        key = t['id']
        price = default if t.get('pricePaise') is None else t['pricePaise']
        check(re.fullmatch('[a-z0-9-]{1,90}', key) and key not in prices and t.get('active') is not False
              and type(price) is int and price > 0, 'Unexpected template record')
        prices[key] = price
    check(prices, 'Empty template catalogue')

    def page(name):
        html = fetch(name + '.html')
        url = SITE + name + '.html'
        check(re.findall(r'<link rel="canonical" href="([^"]+)"', html) == [url]
              and html.count('<h1>') == 1, 'Invalid public page ' + name)
        cards = re.findall(r'<a class="sample"[^>]+href="create-([a-z0-9-]+)\.html">(.*?)</a>', html, re.S)
        check(len(cards) == html.count('<a class="sample"'), 'Invalid card on ' + name)
        for key, body in cards:
            check(key in prices, 'Unexpected design on ' + name)
            label = 'HD MP4 ' + money(prices[key]) if enabled else 'Preview only'
            check('<small>' + label + '</small>' in body, 'Incorrect card price on ' + name + ' for ' + key)
        return html, [key for key, _ in cards]

    _, listed = page('invitation-templates')
    check(sorted(listed) == sorted(prices), 'Template directory differs from active designs')
    for guide in ('birthday-invitation-wording', 'hindi-invitation-maker',
                  'wedding-invitation-wording', 'whatsapp-invitation-message'):
        page(guide)
    for name in LANDINGS:
        html, displayed = page(name)
        check('class="snera-assisted-quote" href="https://wa.me/919407104122?' in html and '919009651839' not in html,
              'Wrong landing support link on ' + name)
        values = prices.values() if name == 'index' else [prices[key] for key in displayed]
        expected = 'From ' + money(min(values)) if enabled and values else 'Preview for free'
        check('<div class="studio-proof">' + expected + ' <b>' in html, 'Incorrect starting price on ' + name)
    for key, price in prices.items():
        name = 'create-' + key
        html, _ = page(name)
        schema = re.search(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)
        product = json.loads(schema[1])['@graph'][1]
        url = SITE + name + '.html'
        messages = re.findall(r'href="https://wa\.me/919407104122\?text=([^"]+)"', html)
        check(product.get('sku') == 'invite-' + key and product.get('url') == url and
              'href="index.html#editor/' + key + '"' in html and
              any(unquote(message).endswith(url) for message in messages), 'Incomplete design ' + key)
        check('class="snera-assisted-quote" href="https://wa.me/919407104122?' in html and
              '919009651839' not in html, 'Wrong design support link ' + key)
        if enabled:
            offer = product['offers']
            check(offer['priceCurrency'] == 'INR' and offer['price'] == price / 100 and
                  'HD MP4 for ' + money(price) + ' <b>' in html, 'Incorrect offer on ' + key)
        else:
            check('offers' not in product and 'Checkout unavailable' in html, 'Checkout mismatch on ' + key)
    check(state() == state(False) == before, 'Checkout configuration changed')
    print('Verified', len(prices), 'active designs, the directory and', len(LANDINGS), 'landing pages.')

def interrupted(*_):
    raise InterruptedError('Invitation publication interrupted')

check(os.geteuid() == 0 and len(sys.argv) == 2 and re.fullmatch('[a-f0-9]{40}', sys.argv[1]),
      'Usage: sudo bash publish-template-prices.sh <full active main commit SHA>')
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
    check(originals[name] == targets[name] or hashlib.sha256(originals[name]).hexdigest() in old,
          'Preserving unexpected installed file ' + name)
    if name.endswith('.js'):
        subprocess.run(['/opt/snera-node24/bin/node', '--check', '-'], input=targets[name], cwd='/',
                       env={'PATH':'/usr/bin:/bin'}, user='snera', group='snera', extra_groups=[], timeout=12, check=True)

before = state()
check(state(False) == before, 'Unexpected public checkout state before publication')
todo = [name for name in PINS if originals[name] != targets[name]]
restart_needed = any(name.startswith('server/') for name in todo)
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
