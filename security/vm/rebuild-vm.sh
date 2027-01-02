#!/bin/bash
# Rebuilds PrivateSession on the owned lab VM from a clean checkout of ONE commit
# of origin/main. Run on the VM as root:
#
#   sudo bash rebuild-vm.sh <full commit id>
#
# Order: backup -> checkout -> install -> build -> migrations -> start -> key migration.
# If anything fails before the new version answers, the previous version is put back.
# Migrations only add columns and an index, so the previous version still runs after them.
# Secrets are never printed: the output holds only names, key ids and fingerprints.
set -Eeuo pipefail

REPO=https://github.com/xvasgit/PrivateSession.git
VM_IP=192.168.56.10
BASE=/opt/privatesession
APP=$BASE/app
ENV_FILE=/etc/privatesession/app.env
PUBLIC_KEY_FILE=/etc/privatesession/review-key-public.json
APP_USER=privatesession
SERVICE=privatesession.service
URL=https://$VM_IP
BACKUP=/usr/local/sbin/privatesession-backup
REPORT_DIR=/home/vboxuser
REPORT_OWNER=vboxuser

COMMIT=${1:-}
TS=$(date +%Y%m%d-%H%M%S)
PREVIOUS=$BASE/app-previous-$TS
REPORT=$REPORT_DIR/rebuild-$TS.txt
DETAIL=$REPORT_DIR/rebuild-$TS-detail.log

fail() { echo "STOP: $*" >&2; exit 1; }
step() { echo; echo "== $(date '+%H:%M:%S') $*"; }

[ "$(id -u)" = 0 ] || fail "run this with sudo."
[[ "$COMMIT" =~ ^[0-9a-f]{40}$ ]] || fail "give the full 40-character commit id."
ip -4 -o addr show | grep -qw "$VM_IP" || fail "this is not the lab VM $VM_IP."
[ -f "$ENV_FILE" ] && [ -d "$APP" ] || fail "the existing installation was not found."
[ "$(df --output=avail -BG "$BASE" | tail -1 | tr -dc 0-9)" -ge 5 ] || fail "less than 5 GB free."
exec 9>/run/lock/privatesession-rebuild.lock
flock -n 9 || fail "another rebuild is running."

# Programs run as the service user. `plain` gets no secrets at all, so package
# install scripts and the build never see them. `with_env` reads the settings
# exactly as the service does.
plain() {
  systemd-run --quiet --expand-environment=no --pipe --wait --collect --uid=$APP_USER --gid=$APP_USER \
    -p WorkingDirectory="$WORKDIR" -p PrivateTmp=true -p NoNewPrivileges=true \
    -E HOME=$BASE -E NEXT_TELEMETRY_DISABLED=1 -- "$@" </dev/null
}
with_env() {
  systemd-run --quiet --expand-environment=no --pipe --wait --collect --uid=$APP_USER --gid=$APP_USER \
    -p WorkingDirectory="$WORKDIR" -p PrivateTmp=true -p NoNewPrivileges=true \
    -p EnvironmentFile=$ENV_FILE -E HOME=$BASE -- "$@" </dev/null
}
has() { grep -q "^$1=." "$ENV_FILE"; }
setting() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -1 | tr -d "\"'"; }
healthy() { curl -sk -m 5 "$URL/api/health/" | grep -q '"status":"ok"'; }

swapped=0 live=0 keydir="" env_copy=""
finish() {
  local code=$?
  trap - EXIT; trap '' INT TERM HUP
  set +e
  [ -n "$keydir" ] && rm -rf "$keydir"
  if [ "$code" != 0 ] && [ "$live" = 0 ]; then
    echo; echo "== FAILED (code $code). Putting the previous version back."
    [ -n "$env_copy" ] && cat "$env_copy" >"$ENV_FILE"
    if [ "$swapped" = 1 ]; then
      systemctl stop $SERVICE
      [ -d "$APP" ] && mv "$APP" "$BASE/app-failed-$TS"
      mv "$PREVIOUS" "$APP"
      systemctl start $SERVICE
    fi
    echo "service: $(systemctl is-active $SERVICE). Nothing in the database was removed."
    echo "Last lines of $DETAIL:"; tail -n 15 "$DETAIL"
  elif [ "$code" != 0 ]; then
    echo; echo "== FAILED (code $code) after the new version went live. It keeps running; see the message above."
  fi
  [ -n "$env_copy" ] && rm -f "$env_copy"
  chown $REPORT_OWNER: "$REPORT" "$DETAIL"
  exit "$code"
}
( umask 077; : >"$REPORT"; : >"$DETAIL" )
exec > >(tee -a "$REPORT") 2>&1
trap finish EXIT
trap 'exit 130' INT TERM HUP

echo "PrivateSession VM rebuild, $(date '+%Y-%m-%d %H:%M:%S %z')"
echo "target commit: $COMMIT"
WORKDIR=$APP
echo "previous commit: $(plain git rev-parse HEAD)"

step "1/7 encrypted backup of the current database"
dump=$($BACKUP)
sha256sum -c "$dump.sha256"

step "2/7 clean checkout"
systemctl stop $SERVICE
mv "$APP" "$PREVIOUS"; swapped=1
WORKDIR=$BASE
plain git clone --quiet --no-checkout "$REPO" "$APP" >>"$DETAIL" 2>&1
WORKDIR=$APP
plain git merge-base --is-ancestor "$COMMIT" origin/main || fail "the commit is not part of origin/main."
plain git -c advice.detachedHead=false checkout --quiet --detach "$COMMIT"
[ "$(plain git rev-parse HEAD)" = "$COMMIT" ] || fail "wrong commit checked out."
[ -z "$(plain git status --porcelain)" ] || fail "the checkout is not clean."
echo "HEAD $COMMIT, clean"

step "3/7 packages from the lockfile (a few minutes)"
plain npm ci --include=dev --no-audit --no-fund >>"$DETAIL" 2>&1
echo "node $(node -v), next $(jq -r .version "$APP/node_modules/next/package.json"), prisma $(jq -r .version "$APP/node_modules/prisma/package.json")"

step "4/7 keys"
env_copy=$(mktemp /etc/privatesession/.app.env.XXXXXX)
cat "$ENV_FILE" >"$env_copy"
[ -z "$(tail -c1 "$ENV_FILE")" ] || echo >>"$ENV_FILE"
keydir=$(mktemp -d /run/privatesession-keys.XXXXXX)
chown $APP_USER: "$keydir"
REGISTRY=$APP/lib/crypto/review-keys.json
if ! has DATA_KEKS; then
  plain "$APP/node_modules/.bin/tsx" scripts/keys.ts kek:new "$keydir/.env.kek" >>"$DETAIL" 2>&1
  cat "$keydir/.env.kek" >>"$ENV_FILE"
  echo "new key-encryption key"
fi
if ! has REVIEW_SIGNING_KEY; then
  plain "$APP/node_modules/.bin/tsx" scripts/keys.ts sign:new "$keydir/.env.sign" >>"$DETAIL" 2>&1
  cat "$keydir/.env.sign" >>"$ENV_FILE"
  jq '.keys[-1]' "$REGISTRY" >"$PUBLIC_KEY_FILE"
  chmod 0644 "$PUBLIC_KEY_FILE"
  plain git checkout --quiet -- lib/crypto/review-keys.json
  echo "new review-signing key"
fi
rm -rf "$keydir"; keydir=""
SIGN_ID=$(setting REVIEW_SIGNING_KEY_ID)
if jq -e --arg id "$SIGN_ID" 'any(.keys[]; .keyId == $id and .status == "active")' "$REGISTRY" >/dev/null; then
  echo "checkout unchanged: the commit already lists the public key of this VM"
else
  [ "$(jq -r .keyId "$PUBLIC_KEY_FILE")" = "$SIGN_ID" ] || fail "no public key for $SIGN_ID."
  jq --slurpfile key "$PUBLIC_KEY_FILE" '.keys += $key' "$REGISTRY" >"$PUBLIC_KEY_FILE.registry"
  cat "$PUBLIC_KEY_FILE.registry" >"$REGISTRY"; rm -f "$PUBLIC_KEY_FILE.registry"
  echo "ONE LOCAL CHANGE: the public key of this VM was added to lib/crypto/review-keys.json,"
  echo "because the commit does not list it yet:"
  plain git status --porcelain
fi
echo "active KEK $(setting DATA_KEK_ACTIVE), signing key $SIGN_ID"
jq -c . "$PUBLIC_KEY_FILE"

step "5/7 release build (a few minutes)"
plain npm run build >>"$DETAIL" 2>&1
echo "build id $(cat "$APP/.next/BUILD_ID")"

step "6/7 migrations and start"
with_env npm run release:prepare >>"$DETAIL" 2>&1
with_env "$APP/node_modules/.bin/prisma" migrate status 2>&1 | grep -iE 'migrations found|up to date|not yet|failed' || true
systemctl start $SERVICE
for _ in $(seq 1 60); do healthy && break; sleep 1; done
healthy || fail "the new version does not answer on $URL/api/health/."
version=$(curl -sk -m 10 "$URL/" | sed 's/<!-- -->//g' | grep -oE 'Version [0-9]+\.[0-9]+\.[0-9]+' | head -1)
[ "$version" = "Version $(jq -r .version "$APP/package.json")" ] || fail "unexpected version on the page: '$version'."
live=1
echo "health ok, page shows: $version"

step "7/7 own key for every older meeting, then a new backup"
with_env "$APP/node_modules/.bin/tsx" scripts/keys.ts migrate
with_env "$APP/node_modules/.bin/tsx" scripts/keys.ts status | grep -q 'legacy meetings: 0 ' || fail "some meetings still use the old key."
dump=$($BACKUP)
sha256sum -c "$dump.sha256"

step "result"
echo "commit   $(plain git rev-parse HEAD)"
echo "changes  $(plain git status --porcelain | tr '\n' ' ')(nothing else differs from the commit)"
echo "services $(systemctl is-active $SERVICE nginx postgresql ps-detect.timer privatesession-backup.timer | tr '\n' ' ')"
echo "settings $(sed -n 's/^\([A-Z_]*\)=.*/\1/p' "$ENV_FILE" | tr '\n' ' ')(names only)"
echo "previous version kept in $PREVIOUS"
echo "report   $REPORT"
echo "DONE"
