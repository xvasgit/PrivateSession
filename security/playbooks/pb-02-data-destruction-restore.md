# Playbook PB-02: Post-Compromise Data Destruction & Encrypted Backup Restore

- **Playbook ID:** `PB-02`
- **Version:** `1.0` (`2026-12-16`)
- **Trigger:** Escalation from [`PB-01`](pb-01-credential-bruteforce.md) (`R1-auth-bruteforce`) or `R2-api-authz-probing` when impact checks reveal deleted or corrupted PostgreSQL rows (e.g., `AgendaTemplate`, `MeetingSession`, `TranscriptSegment`, or `User`), or operator discovery of unexpected `0`-row / missing data. _(Future automated trigger: proposed `R4` DB-integrity canary rule in [`../tabletop-report.md`](../tabletop-report.md).)_

## 1. Roles & Ownership

Solo academic lab: **one person (student owner)** executes all four roles; backup contact is `TBD`.

| Role                        | Responsibility                                                                                                                            | Assigned Holder | Backup Contact |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------- | -------------- |
| **Incident Commander (IC)** | Declares SEV-1/SEV-2, approves destructive database drop/recreate and restore point selection                                             | Student owner   | `TBD`          |
| **Security Analyst**        | Confirms attack vector, preserves central logs and pre-restore database state, verifies no tampering in backup checksum                   | Student owner   | `TBD`          |
| **System Owner**            | Executes containment (`ufw` + session wipe), stops `privatesession`, runs `sha256sum -c` + `gpg` decrypt + `pg_restore`, restarts service | Student owner   | `TBD`          |
| **Communications Lead**     | Documents RPO data-loss window, notifies affected users of lost post-backup changes, publishes post-incident review                       | Student owner   | `TBD`          |

## 2. Severity Matrix

| Severity             | Condition                                                                                                                        | Response SLA                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| **SEV-1 (Critical)** | Destruction or tampering of `Restricted` private meeting data (`MeetingSession`, `TranscriptSegment`) or `User`/`Account` tables | Immediate containment (`<= 5 min`), full encrypted restore (`RTO <= 30 min`) |
| **SEV-2 (High)**     | Destruction or tampering of `Public` shared catalogue (`AgendaTemplate`, as exercised in `incident-simulation-transcript.txt`)   | Immediate containment (`<= 5 min`), encrypted restore (`RTO <= 30 min`)      |
| **SEV-3 (Medium)**   | Single-record accidental deletion with confirmed benign cause (no intrusion)                                                     | Verify backup availability; selective restore or manual recreation           |
| **SEV-4 (Low)**      | False alarm (e.g., cache-stale or parser bug such as the harness JSON key-count error, while DB row counts are intact)           | Verify DB directly via `psql`, close without restore                         |

## 3. Decision Points (Explicit YES / NO Flow)

```text
[Suspected Data Destruction / Escalation from PB-01]
        |
        v
DP-1: Is it a True Positive? (Verify authoritative PostgreSQL row counts directly via psql — never rely solely on cached API responses)
  |-- NO  --> Close as false alarm / fix monitoring parser (SEV-4).
  |-- YES --> Contain immediately (Section 4) -> Check DP-2.
                |
                v
DP-2: Did an unauthorized sign-in succeed or was DB access obtained? (Inspect nginx-access.log, sshd.log, app.log, "Session")
  |-- YES --> Revoke all sessions; rotate compromised credentials before lifting containment.
  |-- NO  --> Investigate operator error / application bug -> Still proceed to DP-3.
                |
                v
DP-3: Is data changed, deleted, or corrupted? (Compare row counts and non-empty ciphertext counts against baseline)
  |-- NO  --> Monitor and close under PB-01.
  |-- YES --> Check DP-4.
                |
                v
DP-4: Restore from encrypted backup or not?
  |-- YES (bulk loss / untrusted state) --> Verify latest .dump.gpg + .sha256 -> Stop app -> Drop/recreate DB -> Restore -> Restart -> Verify.
  |-- NO  (tiny verified benign edit)   --> Repair in-place and re-run encrypted backup.
```

## 4. Containment Commands

Run as `root` on `PrivateSession-KKS` (verified in [`../detection/incident-sim.sh`](../detection/incident-sim.sh) lines 16–19):

```bash
# 1. Block attacker IP on HTTPS at rule position #1
sudo ufw insert 1 deny proto tcp from <ATTACKER_IP> to any port 443 comment 'IR containment YYYY-MM-DD'

# 2. Revoke all active sessions
sudo -u postgres psql -tA -d privatesession_vm \
  -c 'WITH d AS (DELETE FROM "Session" RETURNING 1) SELECT count(*) FROM d'
```

## 5. Eradication

1. Rotate compromised account password(s) and set `mustChangePassword = true` (or disable compromised accounts).
2. Confirm `/etc/privatesession/app.env`, `/etc/privatesession/backup.pass`, and `/etc/ssl/privatesession/key.pem` retain `0640`/`0600` permissions and were not modified (`ls -l /etc/privatesession/ /etc/ssl/privatesession/`).
3. Audit `sshd.log`, `authorized_keys`, and `systemd` units for unauthorized persistence.
4. Keep the UFW containment rule in place until eradication is complete (only lifted immediately in the lab drill because the simulated attacker was the owner's laptop).

## 6. Recovery Steps (Per `security/backup-restore.md`)

Procedure verified in [`../detection/incident-sim.sh`](../detection/incident-sim.sh) lines 20–29 and [`../backup-restore.md`](../backup-restore.md):

```bash
# 1. Select latest encrypted backup (or retrieve Copy 2 from laptop / Copy 3 offline if VM disk is lost)
B=$(ls -1t /var/backups/privatesession/privatesession_vm-*.dump.gpg | head -1)

# 2. Stop the web application so no connections hold locks or serve stale Cache Components
sudo systemctl stop privatesession

# 3. Verify archive integrity before decrypting
sha256sum -c "$B.sha256"

# 4. Recreate clean database owned by privatesession_app
sudo -u postgres dropdb privatesession_vm
sudo -u postgres createdb -O privatesession_app privatesession_vm

# 5. Decrypt stream directly into pg_restore (no plaintext dump written to disk)
gpg --batch --quiet --decrypt --passphrase-file /etc/privatesession/backup.pass "$B" \
  | sudo -u postgres pg_restore --no-owner --role=privatesession_app -d privatesession_vm

# 6. Start application (restarting Next.js also clears in-memory Cache Components entries)
sudo systemctl start privatesession
```

_Key escrow note:_ Recovery requires both `/etc/privatesession/backup.pass` and `DATA_ENCRYPTION_KEY` in `/etc/privatesession/app.env` (see [`../backup-restore.md`](../backup-restore.md) section 5).

## 7. Verification

1. **Database row-count & ciphertext check:**
   ```bash
   sudo -u postgres psql -d privatesession_vm -c \
     'SELECT (SELECT count(*) FROM "User") AS users, (SELECT count(*) FROM "MeetingSession") AS meetings, (SELECT count(*) FROM "TranscriptSegment") AS segments, (SELECT count(*) FROM "AgendaTemplate") AS templates;'
   ```
   Verify `TranscriptSegment` rows retain non-empty `contentCiphertext` and can be authenticated/decrypted via the running app (proving `DATA_ENCRYPTION_KEY` matches restored rows).
2. **Service & HTTPS API check:** Confirm `GET https://192.168.56.10/api/v1/templates/` returns HTTP `200` and `meta.total` matches the PostgreSQL `AgendaTemplate` count.
3. **Measure RPO impact:** Identify any changes made between the backup timestamp and the destruction timestamp that were lost (in the 2026-12-16 drill: `73 s` window, `1` synthetic row `"Post-backup sintetis"` lost).
4. **Lift containment** only after eradication and verification succeed (`sudo ufw delete deny proto tcp from <ATTACKER_IP> to any port 443`).

## 8. RTO / RPO Targets

- **RTO Target:** **`<= 30 min`** (measured in incident simulation: `19 s` alert → healthy, `45 s` destruction → restored).
- **RPO Target:** **`<= 24 h`** (daily `02:00 WIB` timer; measured in incident simulation: `73 s` / `1` row lost after prep backup).

## 9. Evidence to Preserve

- Pre-restore and post-restore PostgreSQL row counts (`User`, `MeetingSession`, `TranscriptSegment`, `AgendaTemplate`, `Account`)
- Restored backup filename and `sha256sum -c` output
- `/var/log/central/{alerts.log,nginx-access.log,app.log,sshd.log,ufw.log,detector-syslog.log}`
- Exact RFC 3339 timestamps for detection, containment, restore start, service healthy, and containment lift

## 10. Communication

- **Internal (solo lab):** Record timeline, measured TTD/containment/RTO/RPO, and post-incident improvements in [`../tabletop-report.md`](../tabletop-report.md).
- **Affected users:** Communicate service outage window, exact RPO cutoff timestamp, and any lost post-backup edits that must be re-entered; remind users to sign in again after global session revocation.
- **Backup contact:** `TBD`.
