#!/bin/bash
# Apply the studio landing release to a VPS running the existing character-upload release.
set -euo pipefail
src=$(cd "$(dirname "$0")/.." && pwd)
cd /var/www/snera/invitations
node=/opt/snera-node24/bin/node
test -x "$node"
test -f public/customize.js
cmp -s package-lock.json "$src/package-lock.json" || { echo "Dependency versions differ. Use the full installer."; exit 1; }
base=/var/www/snera
backup=$(mktemp -d "$base/.studio-release-backup-XXXXXX")
echo "Studio backup $backup"
stage=$(mktemp -d /var/tmp/snera-home-XXXXXX)
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage"/{invitations/deploy,frontend/public,frontend/src/components}
cp "$src"/deploy/{refresh-home,refresh-invitation-store}.cjs "$stage/invitations/deploy/"
cp "$src/../frontend/public/llms.txt" "$stage/frontend/public/"
cp "$src"/../frontend/src/components/InvitationFeature.{jsx,css} "$stage/frontend/src/components/"
chmod -R a+rX "$stage"
files=(public/{app.js,discover.js,index.html,landing.css,flourish.svg,store-feature.js} server/{landing.js,app.js,discovery.js,design-copy.js,guide-copy.js} tests/landing.test.js)
store_backup=''
store_helper="$stage/invitations/deploy/refresh-invitation-store.cjs"
for f in "$src"/public/covers/*.webp;do files+=("public/covers/$(basename "$f")");done
for f in "${files[@]}";do
 test -s "$src/$f"
 if [[ -f $f ]];then cp --parents -p "$f" "$backup";fi
done
restore(){
 trap - ERR
 if [[ -n "$store_backup" ]]; then
  runuser -u snera -- "$node" "$store_helper" "$base/frontend" --restore "$store_backup" || echo "Check store backup $store_backup"
 fi
 echo "Restoring previous studio"
 for f in "${files[@]}";do
  if [[ -f "$backup/$f" ]];then cp -p "$backup/$f" "$f";else rm -f "$f";fi
 done
 systemctl restart snera-invitations-api
 exit 1
}
trap restore ERR
install -d -m 755 -o snera -g snera public/covers
for f in "${files[@]}";do install -m 644 -o snera -g snera "$src/$f" "$f";done
runuser -u snera -- "$node" --check public/discover.js
runuser -u snera -- "$node" --check public/app.js
runuser -u snera -- "$node" --check server/app.js
runuser -u snera -- "$node" --test tests/landing.test.js
systemctl restart snera-invitations-api
curl -fsS --max-time 3 --retry 25 --retry-delay 2 --retry-connrefused http://127.0.0.1:5201/api/health
echo
check_url(){
 curl --fail --silent --show-error --location --max-time 20 --retry 2 "https://snera.in/$1" | grep -F "$2" >/dev/null
}
check_url 'invitations/index.html?studio=11' 'invitation-templates.html'
check_url 'invitations/invitation-templates.html?studio=11' 'lookup-controls'
check_url 'invitations/hindi-invitation-maker.html?studio=11' 'lang="hi-IN"'
check_url 'invitations/sitemap.xml?studio=11' 'whatsapp-invitation-message.html'
store_backup=$(runuser -u snera -- "$node" "$store_helper" "$base/frontend")
if [[ -n "$store_backup" ]]; then echo "Product and collection backup $store_backup"; fi
check_url 'product/personalized-video-invitation?studio=11' '/invitations/invitation-templates.html'
check_url 'collection/digital-video-invitations?studio=11' '/invitations/invitation-templates.html'
runuser -u snera -- "$node" "$stage/invitations/deploy/refresh-home.cjs"
trap - ERR
echo "Studio and storefront updated"
