#!/bin/sh
# Checks monitoring/grafana.env, then starts Grafana.
set -eu

MIN_SECRET_KEY_LENGTH=32

# Without the admin values Grafana would create the default admin/admin account, and
# without the key it would encrypt the bot token with a publicly known default.
for name in GF_SECURITY_ADMIN_USER GF_SECURITY_ADMIN_PASSWORD GF_SECURITY_SECRET_KEY; do
  if [ -z "$(printenv "$name" || true)" ]; then
    echo "Set $name in monitoring/grafana.env" >&2
    exit 1
  fi
done

if [ "${#GF_SECURITY_SECRET_KEY}" -lt "$MIN_SECRET_KEY_LENGTH" ]; then
  echo "GF_SECURITY_SECRET_KEY must have at least $MIN_SECRET_KEY_LENGTH characters: openssl rand -hex 32" >&2
  exit 1
fi

# Grafana refuses to start on an empty token, so a missing bot gets placeholders.
if [ -z "${TELEGRAM_BOT_TOKEN:-}" ] || [ -z "${TELEGRAM_CHAT_ID:-}" ]; then
  echo "WARNING: TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is empty in monitoring/grafana.env: NO ALERT WILL BE DELIVERED" >&2
  export TELEGRAM_BOT_TOKEN=not-configured
  TELEGRAM_CHAT_ID=0
fi

case "${TELEGRAM_CHAT_ID#-}" in
  '' | *[!0-9]*)
    echo "TELEGRAM_CHAT_ID must be a number, such as -1001234567890" >&2
    exit 1
    ;;
esac

# Grafana turns an interpolated number into an integer, then refuses it as a chat id,
# even quoted. Written in the file itself, the quoted id stays a string.
export GF_PATHS_PROVISIONING=/tmp/provisioning
rm -rf "$GF_PATHS_PROVISIONING"
cp -r /etc/grafana/provisioning "$GF_PATHS_PROVISIONING"
sed -i "s/__TELEGRAM_CHAT_ID__/$TELEGRAM_CHAT_ID/" "$GF_PATHS_PROVISIONING/alerting/contact-points.yml"

exec /run.sh
