# KKS Tugas 3 Part A — Firewall, Network Segmentation & TLS

- **Date:** 2026-12-16 (WIB)
- **Evaluated target:** `PrivateSession-KKS` VirtualBox VM (Ubuntu 24.04.5 LTS, deployed commit `03939d3`) + owned Windows development laptop
- **Primary evidence:** [`vm-config-evidence.txt`](vm-config-evidence.txt), [`scan-before.txt`](scan-before.txt), [`scan-after.txt`](scan-after.txt), [`scan-before-nmap.txt`](scan-before-nmap.txt), [`scan-after-laptop.txt`](scan-after-laptop.txt), [`tls-check.txt`](tls-check.txt)

## 1. Network Topology & Segmentation

```text
+------------------------------------------+         Host-Only Lab Segment (192.168.56.0/24, no gateway)         +----------------------------------------------------+
| Owned Windows Laptop                     | <-----------------------------------------------------------------> | VirtualBox VM: PrivateSession-KKS (Ubuntu 24.04.5) |
|                                          |                                                                     |                                                    |
| - 192.168.56.1 (VirtualBox Host-Only)    |   HTTPS :443 (TLS 1.2/1.3) & SSH :22 (UFW allowed)                  | - enp0s8: 192.168.56.10/24 (/etc/netplan/60-...)   |
| - 10.5.124.239 (Wi-Fi)                   |   TCP :80, :3000, :5432 -> FILTERED by UFW / not bound              |   - nginx TLS proxy -> 192.168.56.10:443           |
| - 127.0.0.1:5432 (local Postgres,        |                                                                     | - enp0s3: 10.0.2.15/24 (VirtualBox NAT, outbound)  |
|   localhost only + WinFW inbound block)  |   VirtualBox NAT SSH forward: 127.0.0.1:2222 -> VM :22              |   - sshd :22 (UFW allowed from 10.0.2.0/24 & lab)  |
|                                          |                                                                     | - lo (127.0.0.1 ONLY, internal-only services):     |
|                                          |                                                                     |   - privatesession.service (Next.js) 127.0.0.1:3000|
|                                          |                                                                     |   - postgresql 16.16                 127.0.0.1:5432|
+------------------------------------------+                                                                     +----------------------------------------------------+
```

| Host / Interface                                  | Address                  | Segment Role                                                                                                      | Exposed / Bound Services                                                                                                                                                        | Evidence                                                                                             |
| ------------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Laptop Host-Only (`Ethernet 2`)                   | `192.168.56.1/24`        | Admin & test client interface toward VM                                                                           | No PrivateSession port exposed (`5432` filtered by Windows Firewall + localhost binding)                                                                                        | [`network-scope.md`](network-scope.md), [`scan-after-laptop.txt`](scan-after-laptop.txt) lines 22–37 |
| VM `enp0s8` (`/etc/netplan/60-kks-hostonly.yaml`) | `192.168.56.10/24`       | Isolated host-only lab segment (static IP, no gateway, no DNS)                                                    | `nginx` TLS proxy on `192.168.56.10:443`; `sshd` on `:22` (UFW restricted to `192.168.56.0/24`)                                                                                 | [`vm-config-evidence.txt`](vm-config-evidence.txt) lines 9–18, 28–29, 39                             |
| VM `enp0s3` (VirtualBox NAT)                      | `10.0.2.15/24`           | Outbound updates/NTP (`NTPSynchronized=yes`, `Asia/Jakarta`) + VirtualBox loopback SSH forward (`127.0.0.1:2222`) | `sshd` on `:22` (UFW restricted to `10.0.2.0/24`); `443` NOT bound on `enp0s3`                                                                                                  | [`vm-config-evidence.txt`](vm-config-evidence.txt) lines 8, 30, 39, 53–56                            |
| VM Loopback (`lo`)                                | `127.0.0.1/8`, `::1/128` | Internal-only service plane (unreachable off-host)                                                                | `next-server` (`127.0.0.1:3000`, PID `11444`); `postgres` (`127.0.0.1:5432`, PID `8937`, `listen_addresses = localhost`); `systemd-resolved` (`127.0.0.53:53`, `127.0.0.54:53`) | [`vm-config-evidence.txt`](vm-config-evidence.txt) lines 7, 33–44                                    |

## 2. VM UFW Ruleset

Copied verbatim from [`vm-config-evidence.txt`](vm-config-evidence.txt) lines 20–30:

```text
Status: active
Logging: on (low)
Default: deny (incoming), allow (outgoing), disabled (routed)
New profiles: skip

To                         Action      From
--                         ------      ----
443/tcp                    ALLOW IN    192.168.56.0/24            # HTTPS from host-only lab
22/tcp                     ALLOW IN    192.168.56.0/24            # SSH from host-only lab
22/tcp                     ALLOW IN    10.0.2.0/24                # SSH via VirtualBox NAT forward
```

Rule-by-rule rationale:

- **Default policy (`deny incoming`, `allow outgoing`, `disabled routed`):** Drops all unsolicited inbound packets except explicitly listed rules and prevents the VM from forwarding traffic between `enp0s3` and `enp0s8`.
- **`443/tcp ALLOW IN 192.168.56.0/24`:** Permits encrypted HTTPS traffic to `nginx` strictly from the isolated host-only lab segment. Plain HTTP (`80/tcp`), Next.js (`3000/tcp`), and PostgreSQL (`5432/tcp`) have no allow rules and are dropped by default.
- **`22/tcp ALLOW IN 192.168.56.0/24` and `22/tcp ALLOW IN 10.0.2.0/24`:** Limits administrative key-only SSH to the host-only lab segment and the VirtualBox NAT forwarding subnet (`127.0.0.1:2222` → VM `22`).
- **Removal of legacy rule:** The broad Tugas 2 rule allowing `22/tcp` from `Anywhere` (`scan-before.txt` line 66) was deleted and replaced by the two subnet-scoped rules above.

## 3. Laptop Host Controls (Finding F-01 Fix)

Applied by the user with administrator approval on `2026-12-16 15:21 WIB` ([`scan-after-laptop.txt`](scan-after-laptop.txt) lines 1–2, 56–61):

- **PostgreSQL loopback binding:** Updated local Windows PostgreSQL `postgresql.conf` to `listen_addresses = 'localhost'` (preserving a backup copy of the original `postgresql.conf`) and restarted the service. `Get-NetTCPConnection -State Listen -LocalPort 5432` confirms binding strictly on `127.0.0.1:5432` and `::1:5432` (PID `13048`), eliminating `0.0.0.0:5432` and `[::]:5432`.
- **Windows Firewall inbound block:** Added inbound block rule `PrivateSession KKS - block inbound PostgreSQL 5432` covering `Any` profile (Domain, Private, Public) as defense in depth.

## 4. Defense in Depth

Internal services are never protected by a single control:

1. **Network segmentation:** `enp0s8` (`192.168.56.10/24`) is an isolated host-only segment without a gateway or DNS; `nginx` binds only to `192.168.56.10:443`.
2. **Loopback-only service binding:** Next.js (`ExecStart=... next start --hostname 127.0.0.1 --port 3000`) and PostgreSQL (`listen_addresses = localhost`) listen strictly on `127.0.0.1`, so even if UFW were flushed, ports `3000` and `5432` cannot accept connections on `enp0s8` or `enp0s3` ([`vm-config-evidence.txt`](vm-config-evidence.txt) lines 35, 40, 43–44, 69).
3. **Host firewalls:** UFW default-deny incoming on the VM and Windows Firewall inbound block on TCP `5432` on the laptop filter unauthorized probes before reaching sockets.
4. **Systemd service sandboxing & file permissions:** `privatesession.service` runs as dedicated non-root user `privatesession:privatesession` with `NoNewPrivileges=true`, `ProtectSystem=strict`, `ReadWritePaths=/opt/privatesession/app/.next`, `ProtectHome=true`, `PrivateTmp=true`, `PrivateDevices=true`, `ProtectKernelTunables=true`, `ProtectKernelModules=true`, `ProtectControlGroups=true`, `RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX`, `RestrictNamespaces=true`, `LockPersonality=true`, empty `CapabilityBoundingSet=`, and `SystemCallArchitectures=native`, achieving a `systemd-analyze security` exposure score of **`3.6 OK`** ([`vm-config-evidence.txt`](vm-config-evidence.txt) lines 58–90). Secret files enforce least-privilege permissions: `/etc/privatesession/app.env` (`0640 root:privatesession`), `/etc/privatesession/backup.pass` and `bootstrap.env` (`0600 root:root`), and `/etc/ssl/privatesession/key.pem` (`0600 root:root`) ([`vm-config-evidence.txt`](vm-config-evidence.txt) lines 112–123).

## 5. Port-Scan & Reachability Verification

Rubric requirement: _"nmap from the laptop finds neither port 3000 nor 5432."_

| Check                                                  | Command                                                                              | Expected                                                                                  | Actual (file:line)                                                                                                                                                                                                                             | Pass     |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Laptop baseline (before F-01 fix)                      | `nmap -sT -Pn -p 22,80,443,3000,3100,5432,5433,5555 192.168.56.1`                    | Baseline documents exposure before fix                                                    | `5432/tcp open postgresql` on `127.0.0.1` and `192.168.56.1`, `filtered` on `10.5.124.239`; `3000/tcp filtered` on all three ([`scan-before-nmap.txt`](scan-before-nmap.txt) lines 14–16, 31–33, 48–50)                                        | Baseline |
| Laptop after F-01 fix (non-loopback)                   | `nmap -sT -Pn -p 22,80,443,3000,3100,5432,5433,5555 192.168.56.1` and `10.5.124.239` | `3000/tcp` and `5432/tcp` not open (`filtered`)                                           | `3000/tcp filtered` and `5432/tcp filtered` on both `192.168.56.1` and `10.5.124.239`; `Get-NetTCPConnection` confirms `5432` bound only to `127.0.0.1` and `::1` ([`scan-after-laptop.txt`](scan-after-laptop.txt) lines 31–33, 48–50, 56–61) | Pass     |
| VM baseline (before Part A deployment)                 | `nmap -sT -Pn -p- -T4 192.168.56.10`                                                 | Only Tugas 2 SSH (`22/tcp`) open; no HTTPS/app/DB ports                                   | `22/tcp open ssh`, `65534 filtered ports` in `66.01 s` ([`scan-before.txt`](scan-before.txt) lines 68–77)                                                                                                                                      | Baseline |
| VM after Part A (top-1000 scan from laptop)            | `nmap -sT -Pn --top-ports 1000 -T4 192.168.56.10`                                    | Only `22/tcp` and `443/tcp` open; `3000` and `5432` not open                              | `22/tcp open ssh`, `443/tcp open https`, `998 filtered ports` in `43.30 s` ([`scan-after.txt`](scan-after.txt) lines 12–21)                                                                                                                    | Pass     |
| VM after Part A (targeted `-sV` on critical ports)     | `nmap -sT -Pn -sV -p 22,443,3000,5432 192.168.56.10`                                 | `22` (`OpenSSH`) and `443` (`nginx` TLS) open; `3000` and `5432` filtered                 | `22/tcp open ssh OpenSSH 9.6p1`, `443/tcp open ssl/http nginx`, `3000/tcp filtered`, `5432/tcp filtered` in `16.85 s` ([`scan-after.txt`](scan-after.txt) lines 23–36)                                                                         | Pass     |
| VM full listening-socket audit (all ports)             | `ss -tlnp` on VM                                                                     | Only `22` and `192.168.56.10:443` non-loopback; `3000` and `5432` strictly on `127.0.0.1` | Confirmed: `127.0.0.1:3000` (`next-server`), `127.0.0.1:5432` (`postgres`), `192.168.56.10:443` (`nginx`), `0.0.0.0:22` / `[::]:22` (`sshd`) ([`vm-config-evidence.txt`](vm-config-evidence.txt) lines 33–41)                                  | Pass     |
| Plain HTTP (`80`) and direct app (`3000`) reachability | `curl` to `http://192.168.56.10/` and `http://192.168.56.10:3000/` from laptop       | Connection refused / blocked (HTTP `000`)                                                 | Both failed with no connection (`HTTP 000: blocked by UFW / not listening`) ([`tls-check.txt`](tls-check.txt) lines 30–32)                                                                                                                     | Pass     |

> **After-scan coverage note:** Three full-range TCP connect scans (`nmap -sT -Pn -p- 192.168.56.10`) were attempted after the VM changes (`15:56`, `16:24`, `16:42 WIB`) and did not complete (`>6–20 min` spinning in Windows Nmap `7.80`), so no full-range after-scan is claimed. After-scan verification therefore combines the laptop-side `--top-ports 1000` scan, the targeted `-sV -p 22,443,3000,5432` scan ([`scan-after.txt`](scan-after.txt) lines 6–10), and the complete VM-side socket table `ss -tlnp` ([`vm-config-evidence.txt`](vm-config-evidence.txt) lines 33–41).

## 6. TLS Configuration & Limitations

Verified from the laptop against `https://192.168.56.10/` using OpenSSL `3.5.5` on `2026-12-16 16:03:58 +0700` ([`tls-check.txt`](tls-check.txt) lines 1–32) and nginx config ([`vm-config-evidence.txt`](vm-config-evidence.txt) lines 92–110):

- **Protocol enforcement (no deprecated protocols):**
  - TLS 1.0 (`-tls1`): **REJECTED** (`tls-check.txt` line 6).
  - TLS 1.1 (`-tls1_1`): **REJECTED** (`tls-check.txt` line 7).
  - TLS 1.2 (`-tls1_2`): **ACCEPTED** with AEAD cipher `ECDHE-ECDSA-AES256-GCM-SHA384` (`tls-check.txt` line 8).
  - TLS 1.3 (`-tls1_3`, default negotiated session): **ACCEPTED** with AEAD cipher `TLS_AES_256_GCM_SHA384` and peer signature `ecdsa_secp256r1_sha256` (`tls-check.txt` lines 9, 11–14).
- **Cipher suite & proxy hardening:** `nginx` configures only AEAD ECDSA suites (`ECDHE-ECDSA-AES128-GCM-SHA256`, `ECDHE-ECDSA-AES256-GCM-SHA384`, `ECDHE-ECDSA-CHACHA20-POLY1305`), disables session tickets (`ssl_session_tickets off`), hides its version (`server_tokens off`, returning `Server: nginx`), and emits `Strict-Transport-Security: max-age=31536000` (`tls-check.txt` lines 25–28; `vm-config-evidence.txt` lines 98–103).
- **Certificate details:**
  - Subject / Issuer: `CN=192.168.56.10, O=PrivateSession KKS Lab` (ECDSA P-256)
  - Validity: `Dec 16 08:55:55 2026 GMT` – `Dec 16 08:55:55 2027 GMT`
  - SAN: `IP Address:192.168.56.10`
  - SHA-256 fingerprint: `18:2C:E2:E3:71:AB:DA:75:DD:00:66:BE:00:7A:19:B2:49:C6:1E:0B:B3:AD:5A:DB:72:A1:5D:80:AB:26:90:B1` (`tls-check.txt` lines 16–23).
- **Limitations:**
  - The certificate is **self-signed** for the isolated host-only lab (`192.168.56.10`), so standard browsers display a trust warning until the certificate is verified against the pinned SHA-256 fingerprint above.
  - A publicly trusted CA / ACME certificate (e.g., Let's Encrypt on a real domain) is planned for Final Project public deployment.
