#!/bin/bash
# Run from a reviewed checkout of the SNERA repository, as root on its existing VPS.
set -euo pipefail
[[ $EUID == 0 ]] || { echo "Run as root (sudo)."; exit 1; }
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST=/var/www/snera/invitations
[[ -f /root/snera-production.env ]] || { echo "The existing SNERA credential file is missing. Stop; do not create a different database."; exit 1; }
[[ ! -L "$DEST" ]] || { echo "Unexpected symlink: $DEST"; exit 1; }
id snera >/dev/null
# Prefer a dedicated, root-managed runtime without changing the store's Node.
NODE=/opt/snera-node24/bin/node
if [[ ! -x "$NODE" ]]; then
 NODE="$(systemctl show -p ExecStart --value snera-api.service | sed -nE 's/.*path=([^ ;]+).*/\1/p' | head -1)"
 if [[ -z "$NODE" || ! -x "$NODE" ]]; then NODE="$(command -v node || true)"; fi
fi
[[ -x "$NODE" ]] || { echo "Existing Node runtime not found"; exit 1; }
"$NODE" -e 'if(+process.versions.node.split(".")[0]<22){console.error("Install Node 24 under /opt/snera-node24 for invitations");process.exit(1)}'
NPM="$(dirname "$NODE")/npm"; [[ -x "$NPM" ]] || NPM="$(command -v npm)"
command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null || { echo "Install ffmpeg on the VPS with a package manager before continuing."; exit 1; }
if ! fc-list :lang=hi | grep . >/dev/null; then echo "Install fonts-noto-core and verify regional fonts before continuing."; exit 1; fi
mkdir -p "$DEST"
STAGE="$(mktemp -d /var/www/snera/.invites-stage.XXXXXX)"
trap 'rm -rf "$STAGE"' EXIT
cp -a "$SRC"/{server,public,tests,package.json,package-lock.json} "$STAGE/"
chown -R snera:snera "$STAGE"; chmod 755 "$STAGE"
runuser -u snera -- env MALLOC_ARENA_MAX=2 VIPS_CONCURRENCY=1 "PATH=$(dirname "$NODE"):$PATH" bash -ec 'cd "$1"; "$2" ci --no-audit --no-fund; "$2" test' _ "$STAGE" "$NPM"
if [[ ! -f /etc/snera-invitations.env ]]; then
 install -m 0600 /dev/null /etc/snera-invitations.env
 cat > /etc/snera-invitations.env <<'CONF'
INVITES_CHECKOUT_ENABLED=false
INVITES_EXPECTED_DB_NAME=
INVITES_PUBLIC_ORIGIN=https://snera.in
INVITES_BASE_PATH=/invitations/
INVITES_PORT=5201
INVITES_DATA_DIR=/var/lib/snera-invitations
# Add INVITES_WEBHOOK_SECRET and approved subscription plan IDs via a secure editor.
CONF
fi
chmod 600 /etc/snera-invitations.env
if ! grep -Eq '^INVITES_EXPECTED_DB_NAME=[[:alnum:]_-][[:alnum:]_.-]*$' /etc/snera-invitations.env; then
 echo 'Set INVITES_EXPECTED_DB_NAME in /etc/snera-invitations.env to the existing SNERA database name and rerun. No services changed.'
 exit 1
fi
cp -a "$SRC/deploy" "$STAGE/deploy"

for unit in snera-invitations-api snera-invitations-worker; do
 if systemctl is-active --quiet "$unit"; then systemctl stop "$unit"; fi
done
BACKUP="/var/www/snera/.invites-backup-$(date +%s)"
mv "$DEST" "$BACKUP"; mv "$STAGE" "$DEST"; chown -R snera:snera "$DEST"
for unit in snera-invitations-api snera-invitations-worker; do
 sed "s|__NODE__|$NODE|g" "$DEST/deploy/$unit.service" > "/etc/systemd/system/$unit.service"
done
systemctl daemon-reload
if ! systemctl enable --now snera-invitations-api.service snera-invitations-worker.service; then
 echo "New service failed to start; inspect journalctl. Previous release at $BACKUP"; exit 1
fi
for _ in $(seq 1 30); do
 if curl -fsS --max-time 3 http://127.0.0.1:5201/api/health; then echo; echo "Invitation API healthy. Add the Nginx snippet manually, then validate HTTPS. Checkout stays disabled until configured."; exit 0; fi
 sleep 1
done
echo "API health check did not pass. Previous release at $BACKUP; do not enable public checkout."; exit 1
