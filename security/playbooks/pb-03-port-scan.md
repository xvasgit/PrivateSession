# Playbook PB-03: Network Port Scan & Reconnaissance Response

- **Playbook ID:** `PB-03`
- **Version:** `1.0` (`2026-12-16`)
- **Trigger:** Rule [`R3-port-scan`](../detection/rules.json) (`ufw.log` `[UFW BLOCK]` or `[PS PROBE]`, `>= 8` distinct destination ports `DPT` within `60 s` from one `SRC`, severity `high`) in `/var/log/central/alerts.log` or `/var/log/central/detector-syslog.log`.

## 1. Roles & Ownership

Solo academic lab: **one person (student owner)** holds all four roles; backup contact is `TBD`.

| Role                        | Responsibility                                                                                                        | Assigned Holder | Backup Contact |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------- | -------------- |
| **Incident Commander (IC)** | Classifies severity, authorizes source IP blocking and escalation to `PB-01`/`PB-02`                                  | Student owner   | `TBD`          |
| **Security Analyst**        | Inspects `ufw.log`, `nginx-access.log`, and `sshd.log` to determine whether reconnaissance progressed to exploitation | Student owner   | `TBD`          |
| **System Owner**            | Verifies UFW rules, socket bindings (`ss -tlnp`), and applies containment rules on `PrivateSession-KKS`               | Student owner   | `TBD`          |
| **Communications Lead**     | Logs scan evidence, updates `alerts-analysis.md` / incident tracker                                                   | Student owner   | `TBD`          |

## 2. Severity Matrix

| Severity             | Condition                                                                                                           | Response SLA                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| **SEV-1 (Critical)** | Port scan followed by unauthorized open internal port exposure (`3000`/`5432`) and confirmed host/DB compromise     | Immediate containment (`<= 5 min`), escalate to `PB-02`                |
| **SEV-2 (High)**     | Port scan combined with `R1` brute-force or `R2` API probing from the same `SRC`                                    | Immediate containment (`<= 5 min`), escalate to `PB-01`                |
| **SEV-3 (Medium)**   | Standalone blocked port scan (`TP`) with all non-allowed ports dropped by UFW and no follow-on sign-in/API activity | Block source IP if external/untrusted, verify `ss -tlnp` (`<= 15 min`) |
| **SEV-4 (Low)**      | Authorized lab verification scan by the owner (planned `nmap` check documented in `network-scope.md`)               | Confirm against scope window, close as authorized test                 |

## 3. Decision Points (Explicit YES / NO Flow)

```text
[Alert: R3-port-scan]
        |
        v
DP-1: Is it a True Positive (unauthorized scan)? (Inspect /var/log/central/ufw.log for [PS PROBE]/[UFW BLOCK] distinct DPTs and check authorized test schedule)
  |-- NO  --> Authorized owner scan per network-scope.md -> Log and close (SEV-4).
  |-- YES --> Contain source IP on HTTPS (and SSH if not the sole admin path) -> Check DP-2.
                |
                v
DP-2: Did any follow-on sign-in succeed on HTTPS (443) or SSH (22)? (Inspect nginx-access.log and sshd.log for <SRC>)
  |-- NO  --> Verify ss -tlnp confirms 3000/5432 stay loopback-only -> Monitor -> Close (SEV-3).
  |-- YES --> Revoke all sessions immediately -> Escalate to PB-01 -> Check DP-3.
                |
                v
DP-3: Is database or host configuration changed? (Check DB row counts and /etc/ufw, /etc/nginx, /etc/privatesession)
  |-- NO  --> Execute PB-01 eradication -> Close (SEV-2).
  |-- YES --> Check DP-4.
                |
                v
DP-4: Restore from encrypted backup or not?
  |-- YES --> Execute PB-02 full encrypted restore.
  |-- NO  --> Re-apply hardened configuration from security/vm-config-evidence.txt and re-verify.
```

## 4. Containment Commands

Run as `root` on `PrivateSession-KKS` (adapted from [`../detection/incident-sim.sh`](../detection/incident-sim.sh) lines 16–19):

```bash
# 1. Block scanning source IP from reaching HTTPS (and optionally all inbound if not the sole SSH admin IP)
sudo ufw insert 1 deny proto tcp from <ATTACKER_IP> to any port 443 comment 'IR containment YYYY-MM-DD'
sudo ufw status numbered | sed -n '1,8p'

# 2. If DP-2 shows any suspicious sign-in from the same source, revoke all web sessions immediately
sudo -u postgres psql -tA -d privatesession_vm \
  -c 'WITH d AS (DELETE FROM "Session" RETURNING 1) SELECT count(*) FROM d'
```

## 5. Eradication

1. Confirm no unexpected service is bound to non-loopback interfaces (`sudo ss -tlnp`: only `22` and `192.168.56.10:443` may be non-loopback; `3000` and `5432` must stay on `127.0.0.1`).
2. Confirm `/etc/ufw/after.rules` still contains the `[PS PROBE]` logging rule (`config/ufw-after-rules.snippet`) and UFW default incoming policy remains `deny`.
3. If `sshd.log` shows probing or compromise attempts, verify key-only SSH config (`/etc/ssh/sshd_config.d/00-kks-hardening.conf`) and rotate any targeted credentials.

## 6. Recovery Steps

- For standalone blocked scans (DP-2 = NO, DP-3 = NO), no database restore is needed.
- If escalated to data loss or host tampering (DP-4 = YES), follow [`PB-02`](pb-02-data-destruction-restore.md) and [`../backup-restore.md`](../backup-restore.md).
- Remove temporary containment rules only after the source is confirmed benign or mitigated (`sudo ufw delete deny proto tcp from <ATTACKER_IP> to any port 443`).

## 7. Verification

1. `sudo ufw status verbose` confirms `Default: deny (incoming)` and lab-only allow rules (`443/tcp`, `22/tcp`).
2. `sudo ss -tlnp` confirms `127.0.0.1:3000` and `127.0.0.1:5432` remain strictly loopback-bound.
3. Confirm `ps-detect.timer` remains `active` and no new `[PS PROBE]` bursts continue from `<ATTACKER_IP>`.

## 8. RTO / RPO Targets

- **TTD:** `<= 60 s` (`30 s` timer; measured `~11 s` in Phase 2 `S3`).
- **RTO / RPO (if escalated to `PB-02`):** `RTO <= 30 min`, `RPO <= 24 h` ([`../backup-restore.md`](../backup-restore.md)).

## 9. Evidence to Preserve

- `/var/log/central/ufw.log` (`[PS PROBE]` and `[UFW BLOCK]` lines for `<SRC>`)
- `/var/log/central/alerts.log` and `/var/log/central/detector-syslog.log`
- `/var/log/central/nginx-access.log` and `/var/log/central/sshd.log` for correlation
- `sudo ss -tlnp` and `sudo ufw status numbered` snapshots

## 10. Communication

- **Internal (solo lab):** Record verdict (`TP` vs authorized test), scanned ports (`DPT`), and any correlated alerts in [`../detection/alerts-analysis.md`](../detection/alerts-analysis.md).
- **Escalation notice:** If correlated with `R1`/`R2`, follow `PB-01`/`PB-02` communication steps; backup contact `TBD`.
