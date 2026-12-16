#!/bin/bash
# Copied from the planner run of 2026-12-16; transcript: evidence/incident-simulation-transcript.txt. Run on the VM as root: bash incident-sim.sh prep|destroy|contain|recover|lift
# KKS Tugas 3 Part B incident simulation, VM side. Phases are called one by one from the laptop so each step is timestamped.
set -euo pipefail
now() { date '+%Y-%m-%dT%H:%M:%S%z'; }
psqlq() { sudo -u postgres psql -tA -d privatesession_vm -c "$1"; }
case "$1" in
  prep)   # fresh backup = recovery point, then one legitimate change made AFTER the backup (it will be lost: measures RPO)
    B=$(/usr/local/sbin/privatesession-backup); echo "$(now) PREP backup=$B"
    sleep 5
    psqlq "INSERT INTO \"AgendaTemplate\"(title,category,description,\"agendaItems\",\"durationMinutes\",\"updatedAt\") VALUES ('Post-backup sintetis','planning','Synthetic row created after the last backup (RPO marker)',ARRAY['Item A','Item B'],15,now())" >/dev/null
    echo "$(now) PREP post-backup row inserted; templates=$(psqlq 'SELECT count(*) FROM "AgendaTemplate"')" ;;
  destroy) # simulated post-compromise action by the attacker (data destruction of the shared catalogue)
    psqlq 'DELETE FROM "AgendaTemplate"' >/dev/null
    echo "$(now) ATTACK templates deleted; templates=$(psqlq 'SELECT count(*) FROM "AgendaTemplate"')" ;;
  contain) # block attacker source on HTTPS, revoke every session
    ufw insert 1 deny proto tcp from 192.168.56.1 to any port 443 comment 'IR containment 2026-12-16' >/dev/null
    S=$(psqlq 'WITH d AS (DELETE FROM "Session" RETURNING 1) SELECT count(*) FROM d')
    echo "$(now) CONTAIN ufw deny 192.168.56.1->443 inserted at #1; sessions revoked=$S"; ufw status numbered | sed -n 4,5p ;;
  recover) # restore the latest encrypted backup into a clean database, restart the app, verify
    B=$(ls -1t /var/backups/privatesession/privatesession_vm-*.dump.gpg | head -1); echo "$(now) RECOVER start, using $B"
    systemctl stop privatesession
    sha256sum -c "$B.sha256" --quiet && echo "$(now) RECOVER checksum ok"
    sudo -u postgres dropdb privatesession_vm
    sudo -u postgres createdb -O privatesession_app privatesession_vm
    gpg --batch --quiet --decrypt --passphrase-file /etc/privatesession/backup.pass "$B" | sudo -u postgres pg_restore --no-owner --role=privatesession_app -d privatesession_vm
    systemctl start privatesession
    for i in $(seq 1 30); do curl -sk -o /dev/null -w '%{http_code}' https://192.168.56.10/api/v1/templates/ 2>/dev/null | grep -q 200 && break; sleep 1; done
    echo "$(now) RECOVER service healthy; templates=$(psqlq 'SELECT count(*) FROM "AgendaTemplate"'); post-backup row present=$(psqlq "SELECT count(*) FROM \"AgendaTemplate\" WHERE title='Post-backup sintetis'")" ;;
  lift)    # lab only: remove the containment rule after eradication so the owner laptop regains HTTPS
    ufw delete deny proto tcp from 192.168.56.1 to any port 443 >/dev/null; echo "$(now) LIFT containment rule removed"; ufw status | sed -n 1,6p ;;
esac
