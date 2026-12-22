#!/bin/bash
set -euo pipefail
cd /var/www/snera/invitations
node=/opt/snera-node24/bin/node
file=server/discovery.js
base=https://raw.githubusercontent.com/Rajatpatil32/Snera
[[ $EUID == 0 && ${1:-} =~ ^[0-9a-f]{40}$ && -f $file && ! -L $file ]]
exec 9>/run/snera-discovery.lock
flock -n 9
work=$(mktemp -d /var/www/snera/.discover-XXXXXX)
changed=0
cleanup(){
  if ((changed)); then
    cp -p "$work/original" "$work/restore"
    mv -f "$work/restore" "$file"
    systemctl restart snera-invitations-api
    echo 'Restored previous invitation pages' >&2
  fi
  rm -rf "$work"
}
trap cleanup EXIT
curl -fsSL --retry 3 "$base/$1/invitations/$file" -o "$work/new.js"
echo "4f0919a5c234483ee4a033bb6fbd1d559f058a0152ce789750e1a9a74e8c3ba0  $work/new.js" | sha256sum -c -
"$node" --check "$work/new.js"
health(){
 curl -fsS --max-time 5 --retry 15 --retry-connrefused --retry-delay 2 http://127.0.0.1:5201/api/health |
 "$node" -e 'const h=JSON.parse(require("fs").readFileSync(0));if(h.status!=="ok"||typeof h.checkoutEnabled!=="boolean")process.exit(1);console.log(h.checkoutEnabled)'
}
before=$(health)
cp -p "$file" "$work/original"
chown snera:snera "$work/new.js"
chmod 644 "$work/new.js"
changed=1
mv "$work/new.js" "$file"
systemctl restart snera-invitations-api
after=$(health)
[[ $before == "$after" ]]
curl -fsS --max-time 20 "https://snera.in/invitations/create-emerald-elegance.html?check=$(date +%s%N)" -o "$work/result"
grep -Fq 'Explore wedding websites with online RSVP' "$work/result"
grep -Fq '"sku":"invite-emerald-elegance"' "$work/result"
grep -Fq 'rel="canonical" href="https://snera.in/invitations/create-emerald-elegance.html"' "$work/result"
curl -fsS --max-time 20 "https://snera.in/invitations/create-house.html?check=$(date +%s%N)" -o "$work/result"
grep -Fq 'Planning your invitation' "$work/result"
grep -Fq 'For a housewarming, use the new address' "$work/result"
for route in whatsapp-invitation-message wedding-invitation-wording hindi-invitation-maker birthday-invitation-wording; do
  curl -fsS --max-time 20 "https://snera.in/invitations/$route.html?check=$(date +%s%N)" -o "$work/result"
  grep -Fq '"datePublished":"2026-12-17"' "$work/result"
done
curl -fsS --max-time 20 "https://snera.in/invitations/create-teej.html?check=$(date +%s%N)" -o "$work/result"
grep -Fq 'For Teej, tell guests' "$work/result"
changed=0
echo "Invitation SEO live. Checkout enabled=$after"
