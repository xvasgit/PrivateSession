# Playbook PB-01: Credential Brute-Force & Account Takeover Triage

- **Playbook ID:** `PB-01`
- **Version:** `1.0` (`2026-12-16`)
- **Trigger:** Rule [`R1-auth-bruteforce`](../detection/rules.json) (`POST ^/api/auth/sign-in/`, status `401` or `429`, `>= 5` attempts in `60 s` from one `remote_addr`, severity `high`) in `/var/log/central/alerts.log` or `/var/log/central/detector-syslog.log`.
- **Escalation Link:** If triage confirms unauthorized data deletion or tampering, immediately escalate to [`PB-02`](pb-02-data-destruction-restore.md).

## 1. Roles & Ownership

This project operates in a solo academic lab; **one person (student owner)** holds all four incident roles during response and exercises.

| Role                        | Responsibility                                                                                                     | Assigned Holder                           | Backup Contact |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- | -------------- |
| **Incident Commander (IC)** | Declares incident severity, authorizes containment/restore actions, owns timeline and closure                      | Student owner (`PrivateSession` operator) | `TBD`          |
| **Security Analyst**        | Triages `alerts.log` and `nginx-access.log`, classifies TP/FP, checks for successful sign-ins and lateral activity | Student owner                             | `TBD`          |
| **System Owner**            | Executes UFW containment, session revocation, credential reset, and service/DB recovery on `PrivateSession-KKS`    | Student owner                             | `TBD`          |
| **Communications Lead**     | Records status notes, prepares post-incident summary (`tabletop-report.md`), notifies affected users/evaluators    | Student owner                             | `TBD`          |

## 2. Severity Matrix

| Severity             | Condition                                                                                                                                         | Response SLA                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **SEV-1 (Critical)** | Confirmed credential compromise with unauthorized access to `Restricted` data (`TranscriptSegment`, `MeetingSession` reviews, or encryption keys) | Immediate containment (`<= 5 min`), full DB/key review               |
| **SEV-2 (High)**     | Confirmed post-compromise integrity loss on `Public`/`Confidential` data (e.g., `AgendaTemplate` deletion) or active `ADMIN` account takeover     | Immediate containment (`<= 5 min`), escalate to `PB-02`              |
| **SEV-3 (Medium)**   | Confirmed brute-force (`TP`) with **no** `200` sign-in and **no** data change (blocked by scrypt/rate limit)                                      | Contain source IP, verify rate-limit & account hygiene (`<= 15 min`) |
| **SEV-4 (Low)**      | False Positive (e.g., benign user mistyping password during authorized test)                                                                      | Close as FP, document in `alerts-analysis.md`, tune only if systemic |

## 3. Decision Points (Explicit YES / NO Flow)

```text
[Alert: R1-auth-bruteforce]
        |
        v
DP-1: Is it a True Positive? (Inspect /var/log/central/nginx-access.log for >=5 POST /api/auth/sign-in/ 401/429 from key IP)
  |-- NO  --> Classify FP -> Log reasoning -> Close (SEV-4).
  |-- YES --> Proceed to Containment (Section 4) and check DP-2.
                |
                v
DP-2: Did any sign-in succeed from the attacker IP? (Check nginx-access.log for status=200 on /api/auth/sign-in/ or active rows in "Session")
  |-- NO  --> Maintain IP block; verify Better Auth rate limit (10/10s); monitor for 15 min -> Close (SEV-3).
  |-- YES --> Declare compromise -> Revoke all sessions immediately -> Check DP-3.
                |
                v
DP-3: Is database data changed or deleted? (Check row counts of "User", "AgendaTemplate", "MeetingSession", "TranscriptSegment" and app logs)
  |-- NO  --> Execute Eradication (reset targeted password, audit persistence) -> Verify -> Lift block after eradication (SEV-2).
  |-- YES --> Check DP-4.
                |
                v
DP-4: Restore from encrypted backup or repair selectively?
  |-- Selective repair safe (isolated single-row edit, integrity verified) --> Repair + audit -> Eradicate -> Close.
  |-- Bulk deletion / untrusted DB state (e.g., templates=0)               --> Execute PB-02 full encrypted restore (SEV-2 / SEV-1).
```

## 4. Containment Commands

Run as `root` on `PrivateSession-KKS` (commands verified in [`../detection/incident-sim.sh`](../detection/incident-sim.sh) lines 16–19):

```bash
# 1. Block attacker source IP on HTTPS at rule position #1 (overrides subnet ALLOW)
sudo ufw insert 1 deny proto tcp from <ATTACKER_IP> to any port 443 comment 'IR containment YYYY-MM-DD'
sudo ufw status numbered | sed -n '1,8p'

# 2. Revoke all active Better Auth database sessions immediately
sudo -u postgres psql -tA -d privatesession_vm \
  -c 'WITH d AS (DELETE FROM "Session" RETURNING 1) SELECT count(*) FROM d'
```

Verify containment from the blocked source (expect HTTP `000` / timeout) and inspect whether any `200` sign-ins occurred:

```bash
grep '<ATTACKER_IP>' /var/log/central/nginx-access.log | grep '/api/auth/sign-in/' | tail -n 20
```

## 5. Eradication

1. **Force credential rotation:** Mark targeted account(s) `mustChangePassword = true` or disable compromised `MEMBER` accounts (`status = 'DISABLED'`) and rotate the compromised password (`12–128` characters). If `BETTER_AUTH_SECRET` exposure is suspected, rotate it per [`../secrets.md`](../secrets.md) section 4.
2. **Check for persistence:**
   - Database: verify `User` rows (`SELECT id, email, role, status, "mustChangePassword" FROM "User";`) and `Account` rows for unexpected accounts or role escalations.
   - Host: check `/home/vboxuser/.ssh/authorized_keys`, `/var/log/central/sshd.log`, `systemctl list-timers`, and `/etc/cron*` for unauthorized persistence.
3. **Never lift the UFW deny rule in production** until eradication (password reset + persistence check) is confirmed. _(In the lab simulation only, the rule was lifted early because the simulated attacker IP was the owner's management laptop.)_

## 6. Recovery Steps

- If **DP-4 = NO restore needed:** restart `privatesession.service` only if secrets/env changed (`sudo systemctl restart privatesession`), then lift the UFW block once eradication is confirmed (`sudo ufw delete deny proto tcp from <ATTACKER_IP> to any port 443`).
- If **DP-4 = Restore required:** follow [`PB-02`](pb-02-data-destruction-restore.md) and [`../backup-restore.md`](../backup-restore.md) to restore the latest verified `.dump.gpg` backup before lifting containment.

## 7. Verification

1. Confirm `sudo systemctl is-active privatesession nginx postgresql rsyslog ps-detect.timer` returns `active`.
2. Confirm `GET https://192.168.56.10/api/v1/templates/` returns HTTP `200` with expected `meta.total`.
3. Confirm revoked session cookies return `401 Unauthorized` on `/api/v1/meetings/`.
4. Confirm `sudo ufw status numbered` reflects the intended post-incident ruleset.

## 8. RTO / RPO Targets

- **Time to Detect (TTD):** `<= 60 s` (driven by `30 s` `ps-detect.timer` cadence).
- **RTO (Recovery Time Objective):** `<= 30 min` (from [`../backup-restore.md`](../backup-restore.md) section 4).
- **RPO (Recovery Point Objective):** `<= 24 h` (daily `02:00 WIB` encrypted backup timer).

## 9. Evidence to Preserve

Preserve read-only copies outside the VM (or in `/var/backups/privatesession/ir-<date>/` with `0600 root:root`) before log rotation:

- `/var/log/central/alerts.log` and `/var/log/central/detector-syslog.log`
- `/var/log/central/nginx-access.log` (covering attack window + `±15 min`)
- `/var/log/central/app.log` and `/var/log/central/sshd.log`
- `ufw status numbered` before/after containment
- Database row-count snapshots and `Session` revocation count (never copy plaintext passwords or session tokens)

## 10. Communication

- **Internal (solo lab):** Record chronological timestamps (`RFC 3339 +07:00`), decision-point outcomes, and root cause in the incident report ([`../tabletop-report.md`](../tabletop-report.md)).
- **User / stakeholder notice:** Notify affected account holders to sign in again after session revocation and confirm password rotation; for academic evaluation, document the incident timeline and lessons learned in repository evidence.
- **Backup contact:** `TBD` (solo student deployment).
