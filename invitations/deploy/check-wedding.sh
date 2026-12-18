#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
test "$(id -u)" = 0
for unit in snera-api nginx snera-invitations-api snera-invitations-worker;do
 systemctl is-active --quiet "$unit" || { echo "Inactive $unit";exit 1; }
done
check=$(mktemp /run/wedding-check-XXXXXX.cjs)
trap 'rm -f "$check"' EXIT
install -m 644 wedding-check.cjs "$check"
extra=()
if test -f /root/snera-razorpay-test.env;then extra+=(--property=LoadCredential=sandbox.env:/root/snera-razorpay-test.env);fi
systemd-run --wait --pipe --collect --property=User=snera --property=Group=snera \
 --property=WorkingDirectory=/var/www/snera/invitations \
 --property=LoadCredential=production.env:/root/snera-production.env \
 --property=EnvironmentFile=/etc/snera-invitations.env "${extra[@]}" \
 /opt/snera-node24/bin/node "$check"
