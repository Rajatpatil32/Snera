#!/bin/bash
# Publish only the Invitation Studio pages and their storefront links.
set -euo pipefail
umask 022
[[ $EUID == 0 ]] || { echo "Run as root." >&2; exit 1; }
exec 9>>/run/snera-invitations-release.lock
flock -n 9 || { echo "Invitation deployment in progress." >&2; exit 1; }
if [[ -d /root/snera-deploy ]]; then
  exec 8>>/root/snera-deploy/lock
  flock -n 8 || { echo "Store deployment in progress. Retry shortly." >&2; exit 1; }
fi
src=$(cd "$(dirname "$0")/.." && pwd -P)
base=/var/www/snera
node=/opt/snera-node24/bin/node
cd "$base"
[[ $(pwd -P) == "$base" && -x "$node" ]]
for dir in invitations{,/public,/public/covers,/server,/tests} frontend{,/product,/collection}; do
  [[ -d $dir && ! -L $dir && $(stat -c %d "$dir") == $(stat -c %d .) ]] || { echo "Unexpected directory $dir" >&2; exit 1; }
done
test -f invitations/public/customize.js
test -f invitations/tests/memory-db.js
cmp -s invitations/package-lock.json "$src/package-lock.json" || { echo "Dependency versions differ. Use the full installer."; exit 1; }
health(){
  curl -fsS --max-time 3 --retry 25 --retry-delay 2 --retry-connrefused http://127.0.0.1:5201/api/health |
    "$node" -e 'const h=JSON.parse(require("node:fs").readFileSync(0,"utf8"));if(h.status!=="ok"||typeof h.checkoutEnabled!=="boolean")process.exit(1);console.log(h.checkoutEnabled)'
}
checkout=$(health)
echo "Current checkoutEnabled=$checkout"
backup=$(mktemp -d "$base/.studio-release-backup-XXXXXX")
echo "Studio and store backup $backup"
stage=$(mktemp -d "$base/.studio-release-stage-XXXXXX")
changed=()
restart=0
finish(){
  local status=$? f failed=0
  trap - EXIT
  trap '' INT TERM HUP
  set +e
  if ((status && ${#changed[@]})); then
    echo "Rolling back this release" >&2
    local i
    for ((i=${#changed[@]}-1;i>=0;i--)); do
      f=${changed[i]}
      if [[ ! -L $f && ! -e $f && ! -e "$backup/$f" ]]; then continue; fi
      if [[ -f "$backup/$f" && ! -L $f ]] && cmp -s "$f" "$backup/$f"; then continue; fi
      if [[ -L $f || ! -f $f ]] || ! cmp -s "$f" "$stage/$f"; then
        echo "Check $f manually, it changed during deployment." >&2
        failed=1
      elif [[ -f "$backup/$f" ]]; then
        cp -p "$backup/$f" "$backup/swap" && mv -fT "$backup/swap" "$f" || failed=1
      else
        rm -f "$f" || failed=1
      fi
    done
    if ((restart)); then
      systemctl restart snera-invitations-api && [[ $(health) == "$checkout" ]] || failed=1
    fi
    if ((failed)); then echo "Rollback incomplete. Inspect $backup" >&2; else echo "Previous files restored." >&2; fi
  fi
  rm -rf "$stage"
  exit "$status"
}
# An EXIT trap catches failed checks inside functions as well as at top level.
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP

# Run the renderer tests and both storefront helpers off the live paths.
chmod 711 "$stage"
mkdir -p "$stage"/{invitations/deploy,frontend/public,frontend/src/components}
cp -R "$src"/{public,server,tests} "$stage/invitations/"
cp "$src"/deploy/{refresh-home,refresh-invitation-store}.cjs "$stage/invitations/deploy/"
cp "$src/../frontend/public/llms.txt" "$stage/frontend/public/"
cp "$src"/../frontend/src/components/InvitationFeature.{jsx,css} "$stage/frontend/src/components/"
chmod -R a+rX "$stage"/{invitations,frontend}
ln -s "$base/invitations/node_modules" "$stage/invitations/node_modules"
for f in public/{app,discover,commerce}.js server/app.js; do
  runuser -u snera -- "$node" --check "$stage/invitations/$f"
done
runuser -u snera -- "$node" --test "$stage/invitations/tests/landing.test.js"

studio=(invitations/public/{app.js,commerce.js,discover.js,index.html,landing.css,flourish.webp,store-feature.js}
        invitations/server/{landing,app,discovery,design-copy,guide-copy}.js invitations/tests/landing.test.js)
for f in "$stage"/invitations/public/covers/*.webp; do studio+=("${f#"$stage/"}"); done
store=(frontend/{index.html,robots.txt,llms.txt,product/personalized-video-invitation.html,collection/digital-video-invitations.html})
for f in "${studio[@]}" "${store[@]}"; do
  [[ ! -L $f && ( -f $f || ! -e $f ) ]] || { echo "Unexpected target $f" >&2; exit 1; }
  if [[ -f $f ]]; then cp --parents -p "$f" "$backup"; fi
done
install -d -m 700 -o snera -g snera "$stage"/work{,/frontend,/frontend/product,/frontend/collection}
for f in "${store[@]}"; do install -T -m 600 -o snera -g snera "$backup/$f" "$stage/work/$f"; done
runuser -u snera -- "$node" - "$stage/invitations/deploy" "$stage/work/frontend" <<'NODE'
const [tools,root]=process.argv.slice(2);
require(tools+'/refresh-invitation-store.cjs').update(root);
require(tools+'/refresh-home.cjs')(root);
NODE
# Freeze the rendered files outside the helper's writable directory.
mv "$stage/frontend" "$stage/inputs"
mkdir -p "$stage/frontend"/{product,collection}
for f in "${store[@]}"; do
  runuser -u snera -- cat "$stage/work/$f" > "$stage/$f"
done

publish(){
  local f
  for f in "$@"; do
    [[ -s "$stage/$f" && ! -L "$stage/$f" && ! -L $f ]]
    if [[ -f "$backup/$f" ]]; then
      cmp -s "$f" "$backup/$f" || { echo "Concurrent change to $f" >&2; return 1; }
      if cmp -s "$stage/$f" "$f"; then continue; fi
    else
      [[ ! -e $f ]]
    fi
    install -T -m 644 -o snera -g snera "$stage/$f" "$stage/swap"
    changed+=("$f")
    mv -fT "$stage/swap" "$f"
  done
}
check_url(){
  local code
  echo "Checking /$1"
  code=$(curl -fsS --max-time 20 --retry 2 -H 'Cache-Control: no-cache' -o "$stage/response" -w '%{http_code}' "https://snera.in/$1?studio=$nonce")
  [[ $code == 200 ]] && grep -Fq -- "$2" "$stage/response" || { echo "Unexpected response for /$1" >&2; return 1; }
}
nonce=$(date +%s%N)
publish "${studio[@]}"
if ((${#changed[@]})); then
  restart=1
  systemctl restart snera-invitations-api
fi
[[ $(health) == "$checkout" ]] || { echo "API health or checkout state changed." >&2; exit 1; }
check_url invitations/index.html 'invitation-templates.html'
check_url invitations/invitation-templates.html 'lookup-controls'
for guide in wedding-invitation-wording birthday-invitation-wording whatsapp-invitation-message hindi-invitation-maker; do
  check_url "invitations/$guide.html" "rel=\"canonical\" href=\"https://snera.in/invitations/$guide.html\""
  grep -Fq 'class="invite-guide"' "$stage/response"
done
check_url invitations/sitemap.xml '<loc>https://snera.in/invitations/whatsapp-invitation-message.html</loc>'
grep -Fq '<image:loc>' "$stage/response"
publish "${store[@]}"
check_url product/personalized-video-invitation '/invitations/invitation-templates.html'
check_url collection/digital-video-invitations '/invitations/invitation-templates.html'
check_url robots.txt 'Sitemap: https://snera.in/invitations/sitemap.xml'
check_url llms.txt '/invitations/invitation-templates.html'
check_url invitations/api/health "\"checkoutEnabled\":$checkout"
echo "Studio and storefront updated"
