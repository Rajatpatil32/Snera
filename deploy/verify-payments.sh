#!/bin/bash
# Usage: bash verify-payments.sh FULL_SHA [check|personal|commercial-print] [private-upload]
# All modes run the release and invitation checks, including the normal retry if needed.
# check (default) leaves licence settings alone and reports CHECK ONLY if sales are off.
# personal permits gifts and personal prints. commercial-print also permits physical print sales.
# Both activation modes use the owner's uploaded ZIP and refuse an existing different licence.
set -euo pipefail
export PATH=/usr/bin:/bin
umask 077
fail() { printf 'STOP - %s\n' "$*" >&2; exit 1; }
sha=${1:-}
mode=${2:-check}
[[ $EUID == 0 && $# -le 3 && $sha =~ ^[0-9a-f]{40}$ ]] || fail 'Run as root with the reviewed full commit.'
case $mode in check|personal|commercial-print) ;; *) fail 'Choose check, personal or commercial-print.';; esac
cd /root/snera-deploy
[[ $(pwd -P) == /root/snera-deploy ]] || fail 'Unexpected deployment directory.'
git_read() { git --git-dir=main.git --no-replace-objects "$@"; }
check_main() {
  [[ $(git_read rev-parse --verify 'refs/heads/main^{commit}') == "$sha" ]] || fail 'Main changed. Review the release.'
}
check_main
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
git_read show "$sha:deploy/verify-conversion.sh" > "$tmp/verify"
echo "2fce8ad48225e943edf71a31cb532091255ec6e7a03b0379bc7988c921ba6939  $tmp/verify" | sha256sum -c --status - || fail 'Conversion verifier hash mismatch.'
# When the laptop passes a staging file, validate it in /root and link it
# without replacing a previous kit. The laptop removes its own staging name.
if [[ $# == 3 ]]; then
  upload=$3
  owner=/root/SNERA_Hanuman_Chalisa_STL_Kit.zip
  digest=30d62819214ebf1ca5f457d8c21f867a42552fe17730543dbd5d8e2150ebe2f2
  [[ $mode != check && $upload =~ ^/root/\.snera-[a-f0-9]{32}\.zip$ && -f $upload && ! -L $upload &&
      $(stat -c '%u:%s' "$upload") == 0:16755579 ]] || fail 'Invalid private upload.'
  echo "$digest  $upload" | sha256sum -c --status - || fail 'ZIP checksum mismatch.'
  chmod 0600 "$upload"
  if [[ -e $owner || -L $owner ]]; then
    [[ -f $owner && ! -L $owner && $(stat -c %u "$owner") == 0 ]] && cmp -s "$owner" "$upload" ||
      fail 'Existing owner ZIP differs. No overwrite.'
  else
    ln -T -- "$upload" "$owner" || fail 'Could not stage the owner ZIP.'
  fi
fi
bash "$tmp/verify" "$sha" "$mode"

# Track Order is a client-rendered page. Check the HTML shell and its actual route bundle.
request() {
  local code
  code=$(curl -q -sS --proto '=https' --connect-timeout 8 --max-time 25 --max-filesize "$3" \
    -H 'Cache-Control: no-cache' -H 'Origin: https://snera.in' -o "$tmp/$1" -w '%{http_code}' "${@:4}") || fail "Could not read $1."
  [[ $code == "$2" ]] || fail "$1 returned HTTP $code."
}
stamp="$sha-$(date +%s%N)"
request track 200 5000000 "https://snera.in/track-order?check=$stamp"
grep -Fq 'id="root"' "$tmp/track" || fail 'Track Order app shell missing.'
bundle=$(grep -Eo 'src="/static/js/main\.[a-zA-Z0-9_-]+\.js"' "$tmp/track" | cut -d '"' -f 2) || fail 'Track Order script missing.'
[[ $bundle != *$'\n'* ]] || fail 'Ambiguous Track Order script.'
request app 200 5000000 "https://snera.in$bundle"
grep -Fq '/track-order' "$tmp/app" || fail 'Track Order route missing.'
api=https://api.snera.in/api
# Empty objects have neither order details nor a download credential.
request resume 404 4096 -H 'Content-Type: application/json' --data '{}' "$api/orders/payment/resume"
request download 400 4096 -H 'Content-Type: application/json' --data '{}' "$api/stl-kit/download"
request kit 200 4096 "$api/stl-kit/status?check=$stamp"
request health 200 4096 "$api/health?check=$stamp"
check_main
python3 -I - "$tmp" "$sha" "$mode" <<'PY'
import json, pathlib, sys
tmp, sha, mode = sys.argv[1:]
def read(name):
    try:
        data = json.loads((pathlib.Path(tmp) / name).read_bytes())
        if isinstance(data, dict): return data
    except (ValueError, OSError): pass
    sys.exit('STOP - invalid response for ' + name)
health, kit = read('health'), read('kit')
if json.load(open('active.json'))['sha'] != sha or health.get('release') != sha[:12] or health.get('status') != 'ok':
    sys.exit('STOP - the active release or API changed.')
if read('resume') != {'error':'No order found with those details. Please check and try again.'}:
    sys.exit('STOP - missing or unexpected payment recovery route.')
if read('download').get('code') != 'INVALID':
    sys.exit('STOP - expected a rejection of the empty download request.')
if mode == 'check' and kit.get('available') is False and kit.get('price') == 150 and kit.get('licence') is None:
    print('CHECK ONLY - Track Order and access checks passed. Paid STL checkout is OFF.')
elif kit.get('available') is True and kit.get('price') == 150 and kit.get('licence') in ('personal','commercial-print') and mode in ('check',kit['licence']):
    print(f"PASS - {sha[:12]} verified. Track Order loads, empty requests rejected, ₹150 STL checkout enabled ({kit['licence']}).")
else:
    sys.exit('STOP - public STL checkout, price or licence mismatch.')
PY
