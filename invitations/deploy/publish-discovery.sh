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
echo "8395852425743ccc3962b1b20ce5ea2deaa92c51cd134405fd00c1ccaf905f4e  $work/new.js" | sha256sum -c -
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
changed=0
echo "Invitation SEO live. Checkout enabled=$after"
