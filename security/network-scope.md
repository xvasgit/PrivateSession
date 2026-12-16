# KKS Tugas 3 Part A — Owned Lab Scope & Test Window

> **Rule (`security/README.md`):** Scope, tools, and time window are recorded before any secrets audit or network/port observation is executed. No external hosts, subnets, campus infrastructure, or third-party services are targeted.

## 1. Authorized Targets (Single Hosts Only)

Targets are restricted exclusively to this owned development laptop (`127.0.0.1` and this host's own Preferred IPv4 interface addresses obtained via `Get-NetIPAddress -AddressFamily IPv4` on 2026-12-16). **No CIDR range (`/24`, `/20`, etc.) or other host is ever scanned.**

| Target IPv4 | Interface Alias | Scope Status |
| --- | --- | --- |
| `127.0.0.1` | `Loopback Pseudo-Interface 1` | In scope (loopback) |
| `10.5.124.239` | `Wi-Fi` | In scope (local host interface only) |
| `192.168.56.1` | `Ethernet 2` | In scope (local host-only adapter) |
| `192.168.10.1` | `VMware Network Adapter VMnet8` | In scope (local host virtual adapter) |
| `192.168.231.1` | `VMware Network Adapter VMnet1` | In scope (local host virtual adapter) |
| `172.21.192.1` | `vEthernet (WSL (Hyper-V firewall))` | In scope (local host virtual adapter) |

Ports inspected (baseline "before" check): TCP `22, 80, 443, 3000, 3100, 5432, 5433, 5555`.

Repository inspected for secrets history: local Git repository `meeting-companion/` (Git commit history only; untracked `.env*` working-tree files are explicitly excluded from `gitleaks` scans).

## 2. Tools and Versions

| Tool | Version / Status | Purpose |
| --- | --- | --- |
| Go toolchain | `go1.27.0 windows/amd64` | User-level installation of `gitleaks` (`%USERPROFILE%\go\bin`) without admin privileges |
| Gitleaks | `github.com/zricethezav/gitleaks/v8@latest` (exact installed version recorded in `security/gitleaks-summary.txt` at scan time) | Full Git history secrets audit with `--redact` enabled |
| Nmap | Unavailable on PATH as of `2026-12-16 15:04:43 +07:00` (not installed — requires admin/Npcap; recorded as `BLOCKED: nmap`) | Active TCP port scan (deferred until user installs Nmap) |
| Windows PowerShell (`Get-NetTCPConnection`, `Get-Process`, `Get-NetIPAddress`) | Windows PowerShell 5.1 (built-in, read-only) | Host-side TCP listening socket and owning-process evidence (`security/scan-before.txt`) |

## 3. Authorized Time Window

- **Scope recorded:** `2026-12-16 15:05:00 +07:00` (WIB)
- **Planned execution window:** `2026-12-16 15:05 WIB` to `2026-12-16 16:30 WIB`

## 4. Data Policy

- **Synthetic data only:** All accounts, meeting titles, transcript text, and fixtures in this lab are synthetic (`*@contoh.test`, `*@example.invalid`).
- **Zero secret exposure:** Gitleaks runs with `--redact` on Git history only (`gitleaks git`), never on untracked working-directory `.env*` files. No secret value, token, password, cookie, or private key may be copied into any output file or report.
- **Read-only baseline:** No services are started or stopped, no firewall rules or PostgreSQL configurations are altered, and no Git write operations are performed in this baseline pass.

## 5. Stop Conditions

Testing stops immediately and is reported to the project owner if any of the following occurs:

1. A target IP address or hostname appears that does not belong to this owned laptop.
2. Any local or network service is disrupted or becomes unresponsive.
3. Any out-of-scope or real personal/secret data appears in scan output.
4. Any operation requires administrator privileges, firewall/service reconfiguration, or Git history modification.
