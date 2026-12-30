#!/bin/bash
# Run on ubuntu-netraa after the normal Store poll. Never read or print live
# credentials in the shell. The read-only report runs under the application user.
set -euo pipefail
export PATH=/usr/bin:/bin
umask 077
cd /root/snera-deploy
sha=${1:?Supply the reviewed full main commit}
mode=${2:-ask}
[[ $EUID == 0 && $sha =~ ^[0-9a-f]{40}$ && $(pwd -P) == /root/snera-deploy ]]
case $mode in ask|check|personal|commercial-print) ;; *) exit 2;; esac
fail() { printf 'STOP - %s\n' "$*" >&2; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
active_sha() { python3 -I -c 'import json; print(json.load(open("active.json"))["sha"])'; }
git_read() { git --git-dir=main.git --no-replace-objects "$@"; }
check_main() {
  [[ "$(git_read rev-parse --verify 'refs/heads/main^{commit}')" == "$sha" ]] || fail 'Main changed. Check the release before continuing.'
}
check_main
if [[ "$(active_sha)" != "$sha" ]]; then
  python3 -I release.py retry
fi
check_main
[[ "$(active_sha)" == "$sha" ]] || fail 'Store release mismatch.'
be=$(systemctl show -p WorkingDirectory --value snera-api.service)
[[ $be =~ ^/var/www/snera/backend/snera-auto-[a-z0-9_]{8}$ && "$(realpath -e "$be")" == "$be" ]] || fail 'Unexpected backend directory.'
[[ "$(cat "$be/DEPLOYED_COMMIT")" == "$sha" ]] || fail 'Backend commit mismatch.'
systemctl is-active --quiet snera-api.service || fail 'Store API unavailable.'
get_public() {
  curl -q -fsS --max-time 30 --connect-timeout 8 --retry 2 --max-filesize 5000000 --proto '=https' \
    -H 'Cache-Control: no-cache' "$1?check=$sha-$(date +%s%N)" -o "$2"
}
get_public https://api.snera.in/api/health "$tmp/health"
python3 -I - "$tmp/health" "${sha:0:12}" <<'PY'
import sys,json
health=json.load(open(sys.argv[1]))
if health.get('status')!='ok' or health.get('release')!=sys.argv[2]:
    sys.exit('STOP - public API version does not match.')
PY
get_public https://snera.in/stl-files "$tmp/site"
grep -Fq 'id="chalisa"' "$tmp/site" && grep -Fq 'Hanuman Chalisa mini book STL · ₹150' "$tmp/site" || fail 'Public STL page has not updated.'
get_public https://snera.in/product/3d-printed-hanuman-chalisa-mini-book-keychain "$tmp/product"
grep -Fq 'src="/demos/chalisa-in-hand-v1.mp4"' "$tmp/product" || fail 'Keychain video missing on the physical product page.'
for demo in chalisa-in-hand-v1 stl-print-v1; do
  grep -Fq "src=\"/demos/$demo.mp4\"" "$tmp/site" || fail "STL page missing $demo"
  for ext in jpg mp4; do
    media="$demo.$ext"
    get_public "https://snera.in/demos/$media" "$tmp/$media"
    git_read show "$sha:frontend/public/demos/$media" | cmp -s - "$tmp/$media" || fail "Unexpected public file $media"
  done
  meta=$(curl -q -fsS --max-time 20 --proto '=https' --range 0-1023 --max-filesize 2000000 \
    -o "$tmp/chunk" -w '%{http_code} %{content_type}' "https://snera.in/demos/$demo.mp4")
  [[ $meta == '206 video/mp4'* && $(stat -c %s "$tmp/chunk") == 1024 ]] && \
    cmp -s -n 1024 "$tmp/chunk" "$tmp/$demo.mp4" || fail "Check MP4 type and byte-range support for $demo"
  echo "Verified video, preview and seeking for $demo"
done
get_public https://snera.in/downloads/snera-5mm-fit-test.stl "$tmp/sample"
echo "d6e22fd2aa3a950a863f4d951cb73a261f94bfbcde5edff650969784f0dcffa1  $tmp/sample" | sha256sum -c -
code=$(curl -q -sS --max-time 15 -o /dev/null -w '%{http_code}' https://api.snera.in/api/enquiries/admin)
[[ $code == 401 ]] || fail 'Unexpected access response for the protected inbox.'
echo "Verified public store, API, STL page, free download and inbox access control for $sha"
git_read show "$sha:invitations/deploy/publish-template-prices.sh" >"$tmp/studio"
echo "a9df132e2333c52c51c17d39dabd58579bbd49a2c301d5b93a1599f14a5913b9  $tmp/studio" | sha256sum -c -
bash "$tmp/studio" "$sha" | tee "$tmp/checks"
grep -Fq 'Checkout enabled: True' "$tmp/checks" || fail 'Invitation checkout is disabled.'
echo 'Read-only report. Only paste aggregate output, never server logs or credentials.'
node=/opt/snera-node-v24.24.0/bin/node
[[ -x $node ]] || fail 'Check the pinned Node installation.'
git_read show "$sha:backend/scripts/snera-funnel.cjs" | cmp -s - "$be/scripts/snera-funnel.cjs" || fail 'Report script mismatch.'
systemd-run --quiet --wait --pipe --collect -p User=snera -p Group=snera \
  -p WorkingDirectory="$be" -p LoadCredential=production.env:/root/snera-production.env \
  -p RuntimeMaxSec=240 -p NoNewPrivileges=yes -p ProtectSystem=strict -p ProtectHome=yes \
  -p PrivateTmp=yes "$node" "$be/scripts/snera-funnel.cjs" --gateway
dir=/var/lib/snera-downloads
src=/root/SNERA_Hanuman_Chalisa_STL_Kit.zip
hash=30d62819214ebf1ca5f457d8c21f867a42552fe17730543dbd5d8e2150ebe2f2
check_zip() {
  [[ -f $1 && ! -L $1 && $(stat -c '%u:%s' "$1") == 0:16755579 ]] &&
    echo "$hash  $1" | sha256sum --check --status -
}
# Enabling sales is a separate, deliberate owner action. Merely running the
# verification with no upload, no terminal, or an empty answer never enables it.
if [[ $mode == ask ]]; then
  mode=check
  if [[ -f $src && ! -e $dir/chalisa.licence ]]; then
    check_zip "$src" || fail 'Unexpected ZIP. Sales settings unchanged.'
    printf '%s\n' 'Verified SNERA_Hanuman_Chalisa_STL_Kit.zip. Price ₹150. Digital file sharing and resale are prohibited.' \
      'Type personal to allow personal prints and gifts only.' \
      'Type commercial-print to also allow sale of physical prints.' \
      'Press Enter to leave paid downloads unchanged.'
    answer=''
    if [[ -t 1 ]] && read -r answer </dev/tty; then
      case $answer in personal|commercial-print) mode=$answer;; *) echo 'Sales settings unchanged.';; esac
    fi
  fi
fi
if [[ $mode != check ]]; then
  check_main
  [[ "$(active_sha)" == "$sha" ]] || fail 'Release changed.'
  check_zip "$src" || fail 'Upload the matching owner ZIP into /root/ first.'
  if [[ ! -e $dir && ! -L $dir ]]; then install -d -o root -g snera -m 0750 "$dir"; fi
  [[ ! -L $dir && $(realpath -e "$dir") == "$dir" && $(stat -c '%U:%G:%a' "$dir") == root:snera:750 ]] || fail 'Check private directory ownership.'
  [[ ! -L $dir/chalisa.licence && ! -L $dir/chalisa.zip ]] || fail 'Unexpected link in private storage.'
  if [[ -e $dir/chalisa.licence ]]; then
    [[ -f $dir/chalisa.licence && $(cat "$dir/chalisa.licence") == "$mode" ]] || fail 'Existing licence differs. No overwrite.'
  fi
  if [[ -e $dir/chalisa.zip ]]; then
    check_zip "$dir/chalisa.zip" || fail 'A different release is already staged.'
  else
    stage=$(mktemp -d "$dir/.upload.XXXXXXXX")
    trap 'rm -rf -- "$tmp" "$stage"' EXIT
    install -o root -g snera -m 0640 "$src" "$stage/file"
    check_zip "$stage/file" || fail 'Private copy failed validation.'
    ln "$stage/file" "$dir/chalisa.zip"
  fi
  if [[ ! -e $dir/chalisa.licence ]]; then
    printf '%s\n' "$mode" >"$tmp/terms"
    install -o root -g snera -m 0640 "$tmp/terms" "$dir/chalisa.licence"
  fi
fi
get_public https://api.snera.in/api/stl-kit/status "$tmp/kit"
python3 -I - "$tmp/kit" "$mode" <<'PY'
import sys,json
o=json.load(open(sys.argv[1]))
if o.get('price')!=150 or type(o.get('available'))!=bool:
    sys.exit('STOP - unexpected digital offer.')
if o['available'] and o.get('licence') in ('personal','commercial-print'):
    print('STL checkout available at ₹150. Licence:',o['licence'])
    if sys.argv[2]!='check' and sys.argv[2]!=o['licence']:
        sys.exit('STOP - licence mismatch.')
elif sys.argv[2]=='check':
    print('STL checkout OFF. Enquiry only. Verify the ZIP, licence and Razorpay settings before enabling sales.')
else:
    sys.exit('STL checkout is not ready. Files staged. Check the payment configuration and file permissions.')
print('No test payment or customer message was sent by these checks.')
PY
