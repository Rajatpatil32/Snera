#!/bin/bash
# Usage: bash verify-storefront.sh FULL_COMMIT
# Read-only, with no login, local configuration or release operations. The two
# empty POSTs check the existing validation paths. Do not call any order creator.
set -euo pipefail
export PATH=/usr/bin:/bin
[[ $# == 1 && $1 =~ ^[a-f0-9]{40}$ ]] || { echo 'Supply a 40-character release SHA.' >&2; exit 2; }
exec /usr/bin/python3 -I - "$1" <<'PY'
import hashlib, json, re, subprocess, sys, time
from html.parser import HTMLParser
from xml.etree import ElementTree

site = 'https://snera.in'
api = 'https://api.snera.in/api'
sha = sys.argv[1]
hub = '/stl-files'
digital = hub + '/hanuman-chalisa-mini-book'
product = '/product/3d-printed-hanuman-chalisa-mini-book-keychain'

def check(ok, message):
    if not ok:
        sys.exit('STOP - ' + message)

def request(path, status=200, *, backend=False, empty=False, limit=5000000):
    # Fixed hosts only. Never follow redirects, forward credentials, print
    # remote data, execute returned JavaScript or retrieve the paid ZIP.
    cmd = ['/usr/bin/curl', '-q', '-sS', '--proto', '=https', '--connect-timeout', '8',
           '--max-time', '25', '--max-filesize', str(limit), '-H', 'Cache-Control: no-cache',
           '-H', 'Origin: ' + site, '-w', '\n%{http_code}\n%header{access-control-allow-origin}']
    if empty:
        check(backend and path in ('/orders/payment/resume','/stl-kit/download'), 'Unexpected check.')
        cmd += ['-H', 'Content-Type: application/json', '--data', '{}']
    else:
        cmd += ['--retry', '1']
    url = (api if backend else site) + path + ('' if empty else '?check=' + str(time.time_ns()))
    r = subprocess.run(cmd + [url], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    check(r.returncode == 0, f'{path} request failed (curl {r.returncode}).')
    values = r.stdout.rsplit(b'\n', 2)
    check(len(values)==3, f'Incomplete response for {path}.')
    body, code, origin = values
    check(code == str(status).encode(), f'{path} did not return HTTP {status}.')
    if backend and not path.startswith('/sitemap/'):
        check(origin.strip() in (site.encode(), b'*'), f'{path} does not allow storefront reads.')
    return body

def parse(raw, label):
    try:
        return json.loads(raw)
    except (ValueError, UnicodeError):
        sys.exit('STOP - invalid JSON for ' + label)

def api_json(path, status=200):
    obj = parse(request(path, status, backend=True, empty=status!=200, limit=8192), path)
    check(isinstance(obj,dict), 'Unexpected reply for ' + path)
    return obj

class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.tags, self.schema, self.text, self.script = [], [], [], None
        self.headings, self.heading = [], None
        self.feed(request(path).decode('utf-8','replace'))
        self.close()
        check(self.attr('div','id').count('root')==1, 'Missing app shell on ' + path)
        scripts = [v for v in self.attr('script','src') if re.fullmatch(r'/static/js/main\.[a-zA-Z0-9_-]+\.js',v)]
        check(len(scripts)==1,'Missing or ambiguous app script on ' + path)
        self.bundle = scripts[0]
        self.links = [v.split('#',1)[0] for v in self.attr('a','href')]

    def links_to(self, path):
        return path in self.links or site+path in self.links

    def attr(self, tag, key, **filters):
        return [attrs[key] for kind,attrs in self.tags if tag==kind and attrs.get(key)
                and all(attrs.get(k)==v for k,v in filters.items())]

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.append((tag,attrs))
        if tag=='script':
            self.script = attrs.get('type','')
        if tag=='h1':
            self.heading = []

    def handle_endtag(self, tag):
        if tag=='script':
            self.script = None
        if tag=='h1' and self.heading is not None:
            self.headings.append(' '.join(''.join(self.heading).split()))
            self.heading = None

    def handle_data(self, data):
        if self.script=='application/ld+json':
            obj = parse(data, 'structured data')
            for entry in obj if isinstance(obj,list) else [obj]:
                if isinstance(entry,dict):
                    graph = entry.get('@graph')
                    self.schema.extend(graph if isinstance(graph,list) else [entry])
        elif self.script is None:
            self.text.append(data)
            if self.heading is not None:
                self.heading.append(data)

    def seo(self, path):
        check(self.attr('link','href',rel='canonical')==[site+path], 'Canonical mismatch on ' + path)
        check(self.attr('meta','content',property='og:url')==[site+path], 'Social URL mismatch on ' + path)
        check(self.attr('meta','content',property='og:image') and self.attr('meta','content',name='description'),
              'Missing share image or description on ' + path)
        check(not any('noindex' in x.lower() for x in self.attr('meta','content',name='robots')), 'Noindex on ' + path)

health = api_json('/health')
check(health.get('status')=='ok' and health.get('release')==sha[:12], 'Unexpected live release. Check that the deployment finished.')
kit = api_json('/stl-kit/status')
check(kit.get('available') is True and kit.get('price')==150 and kit.get('licence')=='personal',
      'The ₹150 personal STL offer is unavailable or changed.')
check(api_json('/stl-kit/download',400).get('code')=='INVALID', 'Missing download validation.')
check(api_json('/orders/payment/resume',404)=={'error':'No order found with those details. Please check and try again.'},
      'Unexpected payment recovery response.')
print('Checked live API, ₹150 personal offer and rejection of empty download and recovery requests.', flush=True)

stl, kit_page, item, track, checkout = (Page(p) for p in (hub, digital, product, '/track-order', '/checkout'))
for page, path in ((stl, hub), (kit_page, digital), (item, product)):
    page.seo(path)
check(any(attrs.get('id')=='chalisa' for _,attrs in stl.tags), 'Missing legacy #chalisa destination.')
check(stl.links_to(digital) and kit_page.links_to(hub), 'STL directory and digital page must link both ways.')
check(kit_page.headings==['Hanuman Chalisa mini book STL'], 'Unexpected digital page heading.')
check('₹150' in ' '.join(kit_page.text), 'Missing visible ₹150 price.')
check((stl.links_to(product) or kit_page.links_to(product)) and (item.links_to(digital) or item.links_to(hub)),
      'Missing links between the digital and printed items.')
products = [v for v in kit_page.schema if isinstance(v,dict) and v.get('@type')=='Product']
check(len(products)==1, 'Expected one Product in the digital listing.')
offers = products[0].get('offers')
if not isinstance(offers,list):
    offers = [offers]
check(offers and all(isinstance(v,dict) and v.get('priceCurrency')=='INR' and
      re.fullmatch(r'150(?:\.0+)?',str(v.get('price'))) for v in offers), 'Wrong digital offer price or currency.')
check(kit_page.attr('meta','content',property='og:image') == [site+'/demos/chalisa-model-v1.jpg'],
      'Wrong digital kit share image.')
for name in ('model','slides'):
    image = '/demos/chalisa-'+name+'-v1.jpg'
    preview = request(image,limit=500000)
    check(len(preview)>2048 and preview.startswith(b'\xff\xd8') and preview.endswith(b'\xff\xd9'),
          'Missing preview image ' + image)
answers = [v.get('mainEntity') for v in kit_page.schema if isinstance(v,dict) and v.get('@type')=='FAQPage']
check(len(answers)==1 and isinstance(answers[0],list) and len(answers[0])==6, 'Missing digital kit answers.')
kinds = [v.get('@type') for v in stl.schema if isinstance(v,dict)]
check('FAQPage' in kinds and 'Service' in kinds, 'Missing STL service or structured answers.')
sample = '/downloads/snera-5mm-fit-test.stl'
check(stl.links_to(sample) and hashlib.sha256(request(sample, limit=100000)).hexdigest()==
      'd6e22fd2aa3a950a863f4d951cb73a261f94bfbcde5edff650969784f0dcffa1', 'Free fit test changed or unavailable.')

def sitemap(path, backend=False):
    try:
        return ElementTree.fromstring(request(path, backend=backend))
    except ElementTree.ParseError:
        sys.exit('STOP - Invalid sitemap XML.')

index = sitemap('/sitemap.xml')
children = {entry.text for entry in index.findall('{*}sitemap/{*}loc')}
maps = [index]
if children:
    # Accept the known SNERA index form without following arbitrary links.
    for part in ('pages','products'):
        suffix = '/sitemap/' + part + '.xml'
        check(api+suffix in children or site+'/api'+suffix in children, 'Missing ' + part + ' sitemap.')
        maps.append(sitemap(suffix,True) if api+suffix in children else sitemap('/api'+suffix))
urls = [entry.text for xml in maps for entry in xml.findall('{*}url/{*}loc')]
for path in (hub, digital, product):
    check(urls.count(site+path)==1, 'Missing or duplicate sitemap entry for ' + path)
print('Verified the ₹150 digital offer, both preview images, FAQs, share tags, page links, sitemap and free sample.', flush=True)

check(stl.bundle==kit_page.bundle==item.bundle==track.bundle==checkout.bundle, 'Pages serve different builds.')
app = request(stl.bundle)
check(all(path.encode() in app for path in (hub, digital, '/checkout', '/track-order')), 'Missing checkout, tracking or STL route.')
finish = api_json('/health')
check(finish.get('status')=='ok' and finish.get('release')==sha[:12], 'Release changed during verification.')
print('PASS - ' + sha[:12] + ' storefront checks complete. No order, charge or message was sent.')
PY
