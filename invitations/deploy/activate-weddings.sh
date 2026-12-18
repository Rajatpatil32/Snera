#!/bin/bash
set -euo pipefail
set +x
umask 077
test "$EUID" -eq 0
cd "$(dirname "$0")/.."
exec 9>/run/snera-wedding-release.lock
flock -n 9
root=/var/www/snera
dest=$root/invitations
cfg=/etc/snera-invitations.env
node=/opt/snera-node24/bin/node
units=(snera-invitations-api snera-invitations-worker)
for service in nginx snera-api "${units[@]}";do systemctl is-active --quiet "$service";done
test -d "$dest" && test ! -L "$dest" || exit 1
test -f "$cfg" && test ! -L "$cfg" || exit 1
test -x "$node"
stage=$(mktemp -d "$root/.wedding-stage-XXXXXX")
tmp=$(mktemp -d /run/snera-wedding-XXXXXX)
backup=$(mktemp -d "$root/.wedding-backup-XXXXXX")
changed=0
cleanup(){
 rc=$?
 trap - EXIT
 set +e
 if [[ "$changed" == 1 ]];then
   echo 'Restoring previous invitation service'
   systemctl stop "${units[@]}"
   if [[ -d "$backup/invitations" ]];then
     if [[ -e "$dest" ]];then mv "$dest" "$backup/failed";fi
     mv "$backup/invitations" "$dest" || echo 'RESTORE FAILED: check backup'
   fi
   cp -p "$backup/settings" "$cfg"
   systemctl start "${units[@]}"
 fi
 rm -rf -- "$tmp" "$stage"
 exit "$rc"
}
trap cleanup EXIT
trap 'exit 1' INT TERM
sandbox=${1:-/root/snera-razorpay-test.env}
if [[ ! -f "$sandbox" ]];then
 if [[ $# -gt 0 ]];then echo "Test env file not found";exit 1;fi
 echo 'Enter only Razorpay TEST keys on the VPS. Hidden input. Ctrl+C cancels.'
 read -rs -p 'Test key ID: ' id </dev/tty;echo
 [[ "$id" =~ ^rzp_test_[[:alnum:]]+$ ]] || { echo 'Expected rzp_test_ key';exit 1; }
 read -rs -p 'Test key secret: ' secret </dev/tty;echo
 [[ "$secret" =~ ^[[:alnum:]_-]+$ ]] || exit 1
 sandbox=$tmp/sandbox.env
 printf 'RAZORPAY_KEY_ID=%s\nRAZORPAY_KEY_SECRET=%s\n' "$id" "$secret" >"$sandbox"
 unset id secret
fi
cp -a server public tests deploy package.json package-lock.json "$stage/"
chown -R snera:snera "$stage"
chmod 700 "$stage"
runuser -u snera -- env PATH="/opt/snera-node24/bin:$PATH" VIPS_CONCURRENCY=1 MALLOC_ARENA_MAX=2 bash -ec 'cd "$1"; npm ci --no-audit --no-fund; npm test' _ "$stage"
cp -p "$cfg" "$backup/settings"
sed '/^INVITES_DELIVERY_PROVIDER=/d' "$cfg" > "$tmp/next.env"
printf '\nINVITES_DELIVERY_PROVIDER=store-mailbox\n' >> "$tmp/next.env"
systemd-run --wait --pipe --collect --property=User=snera --property=Group=snera \
 --property="WorkingDirectory=$stage" --property=LoadCredential=production.env:/root/snera-production.env \
 --property="LoadCredential=sandbox.env:$sandbox" --property="EnvironmentFile=$tmp/next.env" \
 "$node" deploy/wedding-gate.cjs
cmp -s "$cfg" "$backup/settings"
echo "Backup: $backup"
changed=1
systemctl stop "${units[@]}"
mv "$dest" "$backup/invitations"
mv "$stage" "$dest"
install -m600 "$tmp/next.env" "$cfg"
systemctl start "${units[@]}"
for i in $(seq 1 60);do
 if curl -fsS --max-time 3 http://127.0.0.1:5201/api/health 2>/dev/null |grep -q '"checkoutEnabled":true';then break;fi
 sleep 1
done
base=https://snera.in/invitations
for path in api/health index.html weddings.html wedding/studio.js wedding/guest.html wedding/guest.js sitemap.xml;do
 curl -fsS --retry 2 --max-time 15 "$base/$path?release=$$" >"$tmp/page"
 case "$path" in
 api/health) grep -q '"checkoutEnabled":true' "$tmp/page";;
 index.html|sitemap.xml) grep -q 'weddings.html' "$tmp/page";;
 *) cmp -s "$dest/public/$path" "$tmp/page";;
 esac
 echo "PASS HTTPS $path"
done
for service in "${units[@]}";do systemctl is-active --quiet "$service";done
changed=0
echo 'Wedding websites enabled on Invitations. Storefront release pending.'
