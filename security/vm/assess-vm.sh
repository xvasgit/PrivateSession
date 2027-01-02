#!/bin/bash
# The parts of the v1.0 assessment that need root on the owned lab VM. Every other
# test runs without root. Scope and limits: security/roe.md. Run on the VM:
#
#   sudo bash assess-vm.sh            accounts, system and restore
#   sudo bash assess-vm.sh accounts   synthetic test accounts (AP-01, AP-02, AP-13)
#   sudo bash assess-vm.sh system     read-only system review (AP-04, AP-05, AP-11)
#   sudo bash assess-vm.sh restore    backup and restore drill (AP-10)
#   sudo bash assess-vm.sh cleanup    remove the test accounts and their meetings
#
# `system` changes nothing. `restore` only touches the separate database
# privatesession_restore. Secrets are never printed.
set -Eeuo pipefail

VM_IP=192.168.56.10
BASE=/opt/privatesession
APP=$BASE/app
CONF=/etc/privatesession
ENV_FILE=$CONF/app.env
APP_USER=privatesession
BACKUP=/usr/local/sbin/privatesession-backup
BACKUPS=/var/backups/privatesession
OUT=/home/vboxuser/assessment
OUT_OWNER=vboxuser
ACCOUNTS=$OUT/accounts.json
TS=$(date +%Y%m%d-%H%M%S)

fail() { echo "STOP: $*" >&2; exit 1; }
part() { echo; echo "== $*"; }
current=""
trap '[ $? = 0 ] || { [ -z "$current" ] || tail -n 15 "$current"; echo "STOPPED before the end."; }; chown -R $OUT_OWNER: "$OUT" 2>/dev/null || true' EXIT
as_postgres() { (cd / && sudo -u postgres "$@"); }
with_env() {
  systemd-run --quiet --expand-environment=no --pipe --wait --collect --uid=$APP_USER --gid=$APP_USER \
    -p WorkingDirectory=$APP -p PrivateTmp=true -p NoNewPrivileges=true \
    -p EnvironmentFile=$ENV_FILE -E HOME=$BASE -- "$@" </dev/null
}
commit() {
  systemd-run --quiet --expand-environment=no --pipe --wait --collect --uid=$APP_USER -p WorkingDirectory=$APP \
    -E HOME=$BASE -- git rev-parse HEAD </dev/null
}
header() {
  echo "$1"
  echo "time   $(date '+%Y-%m-%d %H:%M:%S %z')"
  echo "target $VM_IP ($(hostname)), commit $(commit)"
}

[ "$(id -u)" = 0 ] || fail "run this with sudo."
ip -4 -o addr show | grep -qw "$VM_IP" || fail "this is not the lab VM $VM_IP."
install -d -m 0700 -o $OUT_OWNER -g $OUT_OWNER "$OUT"

accounts() {
  [ ! -s "$ACCOUNTS" ] || { echo "test accounts already exist"; return 0; }
  local tmp; tmp=$(mktemp "$OUT/.accounts.XXXXXX")
  # Random passwords go to one private file, never to the screen or a log.
  with_env node --input-type=module -e '
    import { randomBytes, randomUUID } from "node:crypto";
    import { hashPassword } from "better-auth/crypto";
    import pg from "pg";
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    const wanted = [
      ["ani", "MEMBER", "ACTIVE"], ["budi", "MEMBER", "ACTIVE"],
      ["admin", "ADMIN", "ACTIVE"], ["off", "MEMBER", "DISABLED"],
    ];
    const made = {};
    await db.connect();
    await db.query("BEGIN");
    for (const [name, role, status] of wanted) {
      const id = randomUUID(), email = `ap-${name}@contoh.test`;
      const password = randomBytes(18).toString("base64url");
      await db.query(
        `INSERT INTO "User" (id, name, email, role, status, "mustChangePassword", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, false, now())`,
        [id, `Assessment ${name}`, email, role, status]);
      await db.query(
        `INSERT INTO "Account" (id, "accountId", "providerId", "userId", password, "updatedAt")
         VALUES ($1, $2, $3, $2, $4, now())`,
        [randomUUID(), id, "credential", await hashPassword(password)]);
      made[name] = { email, password, role, status };
    }
    await db.query("COMMIT");
    await db.end();
    console.log(JSON.stringify(made));
  ' >"$tmp" || { rm -f "$tmp"; fail "the test accounts were not created."; }
  chown $OUT_OWNER: "$tmp"; chmod 0600 "$tmp"; mv "$tmp" "$ACCOUNTS"
  echo "4 synthetic accounts created: $(jq -r '[.[].email] | join(", ")' "$ACCOUNTS")"
}

system() {
  local f=$OUT/system-$TS.txt
  (
    set +e # one check without a result must not hide the others
    header "System review (read-only)"
    part "AP-05 listening sockets"; ss -tulnpH | awk '{print $1, $5, $7}' | sort -u
    part "AP-05 firewall"; ufw status verbose
    part "AP-11 effective SSH settings"
    sshd -T | grep -E '^(port|permitrootlogin|passwordauthentication|kbdinteractiveauthentication|pubkeyauthentication|permitemptypasswords|maxauthtries|x11forwarding|allowtcpforwarding|allowagentforwarding|loglevel) '
    part "AP-11 files: mode, owner, path"
    stat -c '%a %U:%G %n' $CONF $CONF/* /etc/ssl/privatesession /etc/ssl/privatesession/* \
      $BACKUP $BACKUPS $BASE $APP $APP/.next /var/log/central /var/log/central/* \
      /etc/systemd/system/privatesession* /etc/ps-detect/* /usr/local/sbin/*
    stat -c '%a %U:%G' $BACKUPS/* | sort | uniq -c | sed 's/$/  (backup files)/'
    echo "settings files inside the application directory (expected: 0):" \
      "$(find $APP -maxdepth 2 -name '.env*' ! -name '*.example' | wc -l)"
    part "AP-11 accounts with extra rights"
    getent group sudo lxd docker adm; grep -rhE 'NOPASSWD' /etc/sudoers /etc/sudoers.d || echo "no NOPASSWD rule"
    awk -F: '$3==0{print "uid 0: "$1}' /etc/passwd
    part "AP-11 service sandbox"
    systemd-analyze security privatesession.service --no-pager | tail -1
    systemctl --failed --no-legend --no-pager || true
    part "AP-11 database"
    as_postgres psql -At -c "SELECT name||' = '||setting FROM pg_settings WHERE name IN ('listen_addresses','password_encryption','ssl','log_connections')" \
      -c "SELECT 'role '||rolname||' super='||rolsuper||' createdb='||rolcreatedb||' createrole='||rolcreaterole FROM pg_roles WHERE rolcanlogin"
    grep -hvE '^\s*(#|$)' /etc/postgresql/16/main/pg_hba.conf
    part "AP-07 pending package updates"
    apt list --upgradable 2>/dev/null | grep -v '^Listing' || echo "none"
    part "AP-04 known text in a database dump"
    # The fixture sentences are public in prisma/data-awal.ts. The dump stays in memory.
    with_env node --import tsx --input-type=module -e '
      import { execFileSync } from "node:child_process";
      import { seedMeetings } from "./prisma/data-awal.ts";
      // Connection details go through the environment, so the password is not in the process list.
      const url = new URL(process.env.DATABASE_URL);
      const dump = execFileSync("pg_dump", ["--data-only"], { maxBuffer: 2 ** 28, env: {
        PATH: process.env.PATH, PGHOST: url.hostname, PGPORT: url.port || "5432",
        PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password),
        PGDATABASE: decodeURIComponent(url.pathname.slice(1)) } });
      const texts = seedMeetings.flatMap((m) => m.segments.map((s) => s.content));
      const forms = (t) => [Buffer.from(t), Buffer.from(Buffer.from(t).toString("hex")),
        Buffer.from(Buffer.from(t).toString("base64"))];
      const found = texts.filter((t) => forms(t).some((f) => dump.includes(f)));
      const titles = seedMeetings.filter((m) => dump.includes(m.title)).length;
      console.log(`dump ${dump.length} bytes; transcript texts searched ${texts.length}, found ${found.length} (plain, hex, base64)`);
      console.log(`control: meeting titles are stored readable by design, found ${titles} of ${seedMeetings.length}`);
    '
    part "AP-04 key status"; with_env "$APP/node_modules/.bin/tsx" scripts/keys.ts status
  ) >"$f" 2>&1
  echo "system review: $f"
  lynis audit system --quick --no-colors >"$OUT/lynis-$TS.txt" 2>&1 || true
  grep -E 'Hardening index' "$OUT/lynis-$TS.txt" || echo "Lynis gave no score; see $OUT/lynis-$TS.txt"
}

counts() {
  as_postgres psql -At -d "$1" -c 'SELECT format($$User=%s MeetingSession=%s TranscriptSegment=%s AgendaTemplate=%s Account=%s$$,
    (SELECT count(*) FROM "User"), (SELECT count(*) FROM "MeetingSession"), (SELECT count(*) FROM "TranscriptSegment"),
    (SELECT count(*) FROM "AgendaTemplate"), (SELECT count(*) FROM "Account"))'
}
restore() {
  local f=$OUT/restore-$TS.txt dump start wrong
  current=$f
  {
    header "Backup and restore drill (AP-10)"
    part "encrypted backup"
    dump=$($BACKUP); echo "$dump, $(stat -c '%s bytes, mode %a' "$dump"), $(file -b "$dump" | cut -c1-60)"
    part "restore into privatesession_restore"
    start=$(date +%s%N)
    sha256sum -c "$dump.sha256"
    as_postgres dropdb --if-exists privatesession_restore
    as_postgres createdb -O privatesession_app privatesession_restore
    gpg --batch --quiet --decrypt --passphrase-file $CONF/backup.pass "$dump" |
      as_postgres pg_restore --no-owner --role=privatesession_app -d privatesession_restore
    echo "duration $((($(date +%s%N) - start) / 1000000)) ms (target: 30 minutes)"
    part "row counts"
    echo "source   $(counts privatesession_vm)"; echo "restored $(counts privatesession_restore)"
    [ "$(counts privatesession_vm)" = "$(counts privatesession_restore)" ] && echo "SAME" || echo "DIFFERENT"
    part "restored text opens with the current keys"
    with_env bash -c 'DATABASE_URL=${DATABASE_URL/\/privatesession_vm/\/privatesession_restore} exec node_modules/.bin/tsx scripts/verify-lab-db.ts' || echo "NOT VERIFIED"
    part "wrong passphrase"
    wrong=$(mktemp); echo "not-the-passphrase" >"$wrong"
    if gpg --batch --quiet --decrypt --passphrase-file "$wrong" "$dump" >/dev/null 2>&1; then echo "UNEXPECTED: decrypted"; else echo "refused"; fi
    rm -f "$wrong"
  } >"$f" 2>&1
  current=""
  echo "restore drill: $f"; grep -E '^(duration|SAME|DIFFERENT|Verified|NOT VERIFIED|refused|UNEXPECTED)' "$f"
}

cleanup() {
  as_postgres psql -v ON_ERROR_STOP=1 -q -d privatesession_vm <<'SQL'
BEGIN;
CREATE TEMP TABLE gone AS SELECT id FROM "User" WHERE email LIKE 'ap-%@contoh.test';
DELETE FROM "TranscriptSegment" WHERE "sessionId" IN (SELECT id FROM "MeetingSession" WHERE "ownerId" IN (SELECT id FROM gone));
DELETE FROM "MeetingSession" WHERE "ownerId" IN (SELECT id FROM gone);
DELETE FROM "User" WHERE id IN (SELECT id FROM gone);
COMMIT;
SQL
  rm -f "$ACCOUNTS"
  echo "test accounts removed; now: $(counts privatesession_vm)"
}

for action in "${@:-all}"; do
  case "$action" in
    all) accounts; system; restore ;;
    accounts | system | restore | cleanup) "$action" ;;
    *) fail "unknown action: $action" ;;
  esac
done
echo "DONE"
