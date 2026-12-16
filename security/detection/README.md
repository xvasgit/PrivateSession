# PrivateSession KKS — Central Security Logging & Detection Stack

- **Date:** 2026-12-16 (WIB)
- **Evaluated host:** `PrivateSession-KKS` (Ubuntu 24.04.5 LTS, `192.168.56.10`)
- **Installer & config sources:** [`install-vm.sh`](install-vm.sh), [`rules.json`](rules.json), [`ps-detect.py`](ps-detect.py), [`config/`](config/)
- **Captured evidence:** [`evidence/central-log-excerpts.txt`](evidence/central-log-excerpts.txt), [`evidence/alerts.log`](evidence/alerts.log), [`evidence/simulation-transcript.txt`](evidence/simulation-transcript.txt)

## 1. Logging & Detection Architecture

```text
+---------------------------------------------+
| Telemetry Sources on PrivateSession-KKS     |
|                                             |
| 1. nginx (192.168.56.10:443)                |
|    ps_json format -> unix:/dev/log          |
|    (tag=nginx_access; no request bodies)    |
| 2. privatesession.service (Next.js)         |
|    systemd journal (SyslogIdentifier=...)   |
| 3. sshd (key-only SSH on :22)               |
| 4. kernel netfilter                         |
|    UFW logging=medium ([UFW BLOCK/AUDIT])   |
|    + /etc/ufw/after.rules ([PS PROBE] SYN)  |
+---------------------+-----------------------+
                      |
                      v
+---------------------------------------------+
| rsyslog (/etc/rsyslog.d/                    |
|   10-privatesession-central.conf)           |
| Sorts before 20-ufw.conf; RFC 3339 format   |
+---------------------+-----------------------+
                      |
                      v
+---------------------------------------------+
| Central Log Store: /var/log/central/        |
| (dir 0750 syslog:adm; logrotate 14 days)    |
|  - nginx-access.log    (JSON lines)         |
|  - app.log             (RFC 3339)           |
|  - sshd.log            (RFC 3339)           |
|  - ufw.log             (RFC 3339)           |
|  - detector-syslog.log (RFC 3339)           |
+---------------------+-----------------------+
                      | read every 30 s (600 s lookback)
                      v
+---------------------------------------------+
| ps-detect.timer (30 s, AccuracySec=1s)      |
| -> ps-detect.service (sandboxed oneshot)    |
| -> /usr/local/sbin/ps-detect.py (v1.1)      |
|    Rules:  /etc/ps-detect/rules.json        |
|    Dedupe: /var/lib/ps-detect/seen.json     |
+---------------------+-----------------------+
                      | on threshold breach
          +-----------+-----------+
          v                       v
  /var/log/central/         logger -t ps-detect
  alerts.log (JSON)         -p auth.warning
                            -> detector-syslog.log
```

Component configuration references:

- `rsyslog`: [`config/10-privatesession-central.conf`](config/10-privatesession-central.conf) routes `nginx_access` (`PsMsgOnly` raw JSON), `privatesession`, `sshd`, kernel `[UFW ` / `[PS PROBE]`, and `ps-detect` messages with `PsRfc3339` timestamps.
- `nginx`: [`config/nginx-json-log.conf`](config/nginx-json-log.conf) defines `ps_json` (`time`, `remote_addr`, `method`, `path`, `status`, `bytes`, `rt`, `ua`); [`install-vm.sh`](install-vm.sh) line 18 sends it to syslog (`nginx_access`) alongside `/var/log/nginx/privatesession-access.json`.
- `privatesession.service`: [`config/privatesession-syslog.conf`](config/privatesession-syslog.conf) tags journal output with `SyslogIdentifier=privatesession`.
- Kernel SYN probe rule: [`config/ufw-after-rules.snippet`](config/ufw-after-rules.snippet) inserts `-A ufw-after-input -i enp0s8 -p tcp --syn -m conntrack --ctstate NEW -m limit --limit 60/min --limit-burst 100 -j LOG --log-prefix "[PS PROBE] "` in `/etc/ufw/after.rules` so rapid port scans are not dropped by UFW's default `3/min` log throttle.
- Detector execution: [`config/ps-detect.timer`](config/ps-detect.timer) triggers [`config/ps-detect.service`](config/ps-detect.service) every `30 s` (`OnUnitActiveSec=30s`, `AccuracySec=1s`). [`ps-detect.py`](ps-detect.py) (`v1.1`) scans a `600 s` lookback window with sliding `60 s` buckets and deduplicates alerts per `(rule, version, key, time_bucket)` in `/var/lib/ps-detect/seen.json`.

## 2. Time Synchronization

- **Service & zone:** `systemd-timesyncd` with `Timezone=Asia/Jakarta`, `NTP=yes`, `NTPSynchronized=yes` ([`../vm-config-evidence.txt`](../vm-config-evidence.txt) lines 53–56; [`evidence/central-log-excerpts.txt`](evidence/central-log-excerpts.txt) line 2).
- **Timestamp format:** RFC 3339 with `+07:00` offset across `rsyslog` (`%timereported:::date-rfc3339%`), `nginx` (`$time_iso8601`), and `ps-detect.py` (`isoformat(timespec="seconds")`).
- **Measured host-to-VM skew:** `<= 1 s` measured on `2026-12-16 18:58 WIB` (`evidence/central-log-excerpts.txt` line 2) and re-observed during the incident simulation (`19:14:59` laptop vs `19:15:00` VM lines in [`evidence/incident-simulation-transcript.txt`](evidence/incident-simulation-transcript.txt) line 60).

## 3. Detection Rules (`rules.json`)

Global sliding window: **`60` seconds** ([`rules.json`](rules.json) line 2).

| Rule ID                    | Version | Severity | Data Source                                      | Match Criteria                                                                | Group Key     | Threshold             | Window | Purpose                                                                                        |
| -------------------------- | ------- | -------- | ------------------------------------------------ | ----------------------------------------------------------------------------- | ------------- | --------------------- | ------ | ---------------------------------------------------------------------------------------------- |
| **`R1-auth-bruteforce`**   | `v1`    | `high`   | `nginx` (`nginx-access.log`)                     | `method == "POST"`, `path_regex: ^/api/auth/sign-in/`, `status in [401, 429]` | `remote_addr` | `>= 5` events         | `60 s` | Detect credential stuffing / password brute-force against Better Auth sign-in                  |
| **`R2-api-authz-probing`** | `v2`    | `medium` | `nginx` (`nginx-access.log`)                     | `path_regex: ^/api/`, `status in [401, 403, 404]`                             | `remote_addr` | `>= 10` events        | `60 s` | Detect API authorization / object-ID (IDOR) enumeration while ignoring benign page `404` typos |
| **`R3-port-scan`**         | `v2`    | `high`   | `ufw` (`ufw.log`: `[UFW BLOCK]` or `[PS PROBE]`) | Blocked / unsolicited new inbound TCP SYN lines                               | `SRC`         | `>= 8` distinct `DPT` | `60 s` | Detect TCP port reconnaissance against the lab VM                                              |

## 4. Re-Trigger Instructions for Live Demo

Run from the owned Windows laptop (Git Bash) using [`simulate-guessing.sh`](simulate-guessing.sh), which refuses any target other than `192.168.56.10` (`simulate-guessing.sh` line 7) and uses synthetic accounts only (`admin@contoh.test`).

| Demo Command (from `meeting-companion/`)               | Scenario                                                               | Expected Client Output                           | Expected Alert (within `~30 s`)                                             |
| ------------------------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------- |
| `./security/detection/simulate-guessing.sh bruteforce` | `S1` (8 failed sign-ins)                                               | `attempt 1..8 -> 401` (or `429` if rate-limited) | `R1-auth-bruteforce` (`v1`, `high`, `count=5`, `key=192.168.56.1`)          |
| `./security/detection/simulate-guessing.sh probe`      | `S2` (15 unauthenticated `/api/v1/meetings/1..15/` requests)           | `401` ×15                                        | `R2-api-authz-probing` (`v2`, `medium`, `count=10`, `key=192.168.56.1`)     |
| `./security/detection/simulate-guessing.sh scan`       | `S3` (`nmap -sT -Pn --top-ports 30 -T4 --max-retries 1 192.168.56.10`) | `28 filtered`, `22/443 open`                     | `R3-port-scan` (`v2`, `high`, `count=8` distinct `DPT`, `key=192.168.56.1`) |
| `./security/detection/simulate-guessing.sh benign`     | `S4` control (12 mistyped page URLs)                                   | `404` ×12                                        | **No alert** (confirms `R2 v2` FP suppression)                              |
| `./security/detection/simulate-guessing.sh all`        | `S1`, `S2`, `S3` sequentially (`2 s` gaps)                             | All three outputs above                          | Alerts for `R1`, `R2`, and `R3` within `~30–60 s`                           |

Inspect live alerts on the VM over SSH:

```bash
sudo tail -f /var/log/central/alerts.log
# or syslog copy:
sudo tail -n 10 /var/log/central/detector-syslog.log
```

## 5. Log Retention, Permissions & Privacy Protection

- **Retention & rotation:** [`config/logrotate-central`](config/logrotate-central) rotates `/var/log/central/*.log` **`daily`**, retains **`14` days** (`rotate 14`), compresses rotated logs (`compress`, `delaycompress`), skips empty files (`notifempty`), creates new files as `0640 syslog adm`, and signals `rsyslog` via `/usr/lib/rsyslog/rsyslog-rotate`.
- **Directory & process isolation:** `/var/log/central` is created `0750 syslog:adm` (`install-vm.sh` line 5), limiting access to `root`, `syslog`, and `adm`. `ps-detect.service` runs sandboxed (`NoNewPrivileges=true`, `ProtectSystem=strict`, `ReadWritePaths=/var/log/central /var/lib/ps-detect`, `ProtectHome=true`, `PrivateTmp=true` in [`config/ps-detect.service`](config/ps-detect.service)). _(Note: `alerts.log` currently has mode `0644 root:root` in `evidence/central-log-excerpts.txt` line 6 and should be tightened to `0640 root:adm` during post-incident hardening.)_
- **No sensitive payloads logged:** `nginx` `ps_json` records only metadata (`time`, `remote_addr`, `method`, `$uri` path, `status`, `bytes`, `rt`, `ua`) — request bodies, credentials, session cookies, and query parameters are never written to `/var/log/central/nginx-access.log`.
