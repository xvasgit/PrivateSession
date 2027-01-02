# PrivateSession — Owned Local Security Lab

## Final Project (`v1.0`) Test Scope

Recorded on 2027-01-02, before testing. The complete rules are in [`roe.md`](roe.md), the test cases in [`assessment-plan.md`](assessment-plan.md).

| Item            | Scope                                                                                                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Targets         | VM `PrivateSession-KKS` (single host `192.168.56.10`), local release build on `127.0.0.1` with `*_test` databases, TCP 5432 on the laptop's own address `192.168.56.1`, and this repository |
| Techniques      | Port, TLS and header checks; configuration review; dependency, image and secret scans; access and input tests; tampering with synthetic data; detection simulation; restore drill           |
| Time (WIB)      | From the owner's commit of `roe.md` until 2027-01-03 20:00. Detection simulation and restore drill for the demo: 2027-01-04 until 2027-01-09                                                |
| Out of scope    | Production on Vercel and Neon (normal use only), all third-party services, address ranges, campus and public networks, classmates' products, denial of service, and real accounts or data   |
| Stop conditions | A target or data outside the scope appears, a service is disrupted, or the owner says stop                                                                                                  |

## Tugas 1 Scope & Environment (historical, October 2026)

The lab at that time was this user's Windows development workspace running Node.js 24 and a loopback Next.js/static server at `127.0.0.1:3000`. Allowed validation in this initialization: unit tests, Playwright browser journeys, accessibility audits, and inspection of generated local files. Use synthetic data only. No OS hardening, port scanning, native capture, peer testing, or external penetration test is part of this setup.

Do not probe campus networks, public addresses, or third-party APIs. Record any future test's scope/tool/window before execution; stop if out-of-scope data or service disruption appears. Native models, capture capabilities, vault files, and OS permission settings are not present yet.

## Tugas 1 Deliverables (Lecture Slide Template Alignment)

All deliverables conform strictly to the official course templates from the Week 2 and Week 3 lecture materials:

- **[Asset Identification & Valuation](asset-inventory.md):** Formatted to the Week 2 slide template with FIPS 199 valuation (_Asset, Category, Location, C, I, A, Rationale_).
- **[Data Flow Diagram (Level 0)](dfd.md):** Features the standalone vector diagram [dfd.svg](dfd.svg) following Adam Shostack (2014) notation (_Process ellipse, Data Store parallel lines, External Entity rectangle, Data Flow arrows, and Trust Boundaries_).
- **[STRIDE Threat Model](threat-model.md):** Formatted to the Week 3 slide template with canonical threat statement syntax (_ID, Element, STRIDE, Threat statement, Affected asset_).
- **[Risk Register & Mitigation Plans](risk-register.md):** Formatted to the Week 3 slide template, scored against the official Slide 22 matrix (_Very High 15–25, High 8–14, Moderate 4–7, Low 1–3_), featuring 1:1 threat mapping and the top 5 priority risks.

## Prototype Boundary & Ethical Scope

The inventory, DFD, STRIDE threat model, and risk register establish the cross-course security baseline for PrivateSession Tugas 1. Current UI has selectable capture preferences, metadata-only media selection, explicit synthetic previews, an informational Sign In dialog, and ephemeral Web Crypto AES-256-GCM demonstrations on `/live/` and `/upload/`. No native OS audio/screen capture, media-content reads/uploads, persistent storage, authentication, or MCP connections are implemented. Updating the security model for real native integrations is future KKS work (Tugas 2 / Tugas 3); this baseline does not claim persistent or native vault controls.

## Tugas 3 Part A Evidence

Network segmentation, firewalling, TLS, secrets hygiene, data classification, encrypted backup/restore, and before/after risk analysis for `sec-0.3` (evaluated target: `PrivateSession-KKS` VirtualBox VM + owned Windows laptop):

- **[Owned Lab Scope & Test Window](network-scope.md):** Authorized single-host targets, tools, WIB window, and stop conditions recorded prior to scanning.
- **[Firewall, Network Segmentation & TLS](firewall-rules.md):** Topology diagram, verbatim VM UFW ruleset, laptop F-01 PostgreSQL/Windows Firewall controls, defense in depth (`systemd` exposure `3.6 OK`), port-scan verification table (with honest after-scan coverage note), and TLS 1.2/1.3 verification.
- **[Encrypted Backup & Timed Restore Drill](backup-restore.md):** GPG AES-256 backup design, daily `02:00 WIB` timer, 3-2-1 copy status (all three copies in place; Copy 3 offline on USB since 2026-12-16), `1.38 s` restore drill with row-count integrity and wrong-passphrase rejection, RTO/RPO evaluation, and key escrow risk.
- **[Secrets Management & History Audit](secrets.md):** `.env.example` inventory (names only), `.gitignore`, `"server-only"` boundaries, zero `NEXT_PUBLIC_` verification, `.gitleaksignore`, CI `secrets-scan` job, before/after Gitleaks results, and leak rotation procedure.
- **[Data Classification & Protection Matrix](data-classification.md):** Four classes (`Restricted`, `Confidential`, `Internal`, `Public`) mapping every Prisma model, secret, backup, log, and public dataset with explicit gap tracking.
- **[Baseline Findings & Before/After Risk Analysis](network-data-findings.md):** Updated `F-01`–`F-04` statuses and the C4 before/after risk register analysis (`R-03`, `F-01`, `R-11`, `R-02`, `R-18`, `R-20`, `R-13`, `R-19`), reduced risks, and remaining residual risks.
- **Raw Captured Evidence:**
  - Network & host scans: [scan-before.txt](scan-before.txt), [scan-before-nmap.txt](scan-before-nmap.txt), [scan-after-laptop.txt](scan-after-laptop.txt), [scan-after.txt](scan-after.txt)
  - TLS & VM configuration: [tls-check.txt](tls-check.txt), [vm-config-evidence.txt](vm-config-evidence.txt)
  - Backup & restore drill: [backup-restore-drill.txt](backup-restore-drill.txt)
  - Secrets history scans: [gitleaks-before.json](gitleaks-before.json), [gitleaks-before-summary.txt](gitleaks-before-summary.txt), [gitleaks.json](gitleaks.json), [gitleaks-summary.txt](gitleaks-summary.txt)

## Tugas 3 Part B Evidence

Centralized time-synced logging, three tuned detection rules, alert triage, incident response playbooks, business continuity plan, and executed incident simulation for `sec-0.3`:

- **[Central Security Logging & Detection Stack](detection/README.md):** Architecture diagram (`nginx` JSON, `app.log`, `sshd`, UFW + `[PS PROBE]` → `rsyslog` → `/var/log/central/` → `ps-detect.py v1.1` on `30 s` timer), NTP synchronization (`Asia/Jakarta`, skew `<= 1 s`), rule specifications (`R1`–`R3`), live demo re-trigger commands, and retention/privacy controls.
- **[Alert Triage, Tuning & Detection Analysis (C4)](detection/alerts-analysis.md):** Full TP/FP/FN classification of every alert and missed detection across Phase 1, Phase 2, and the incident simulation, rule/detector tuning changelogs, residual blind spots, and confusion summary.
- **Incident Response Playbooks (C3):**
  - [PB-01: Credential Brute-Force & Account Takeover Triage](playbooks/pb-01-credential-bruteforce.md)
  - [PB-02: Post-Compromise Data Destruction & Encrypted Backup Restore](playbooks/pb-02-data-destruction-restore.md)
  - [PB-03: Network Port Scan & Reconnaissance Response](playbooks/pb-03-port-scan.md)
- **[Business Continuity Plan (BCP)](bcp.md):** Critical functions, dependencies, per-function RTO/RPO, recovery strategies, and honest continuity gaps (Copy 3 is a manual snapshot, single VM/host, manual key escrow).
- **[Executed Incident Simulation & Post-Incident Report (C5)](tabletop-report.md):** Live end-to-end simulation timeline (`TTD 32 s`, containment `5 s`, RTO `19 s` / `45 s`, RPO `73 s` / `1` row lost), evaluation of gaps, and six concrete measurable improvements (`IMP-01`–`IMP-06`).
- **Detection Rules, Scripts, Configs & Raw Evidence:** [rules.json](detection/rules.json), [ps-detect.py](detection/ps-detect.py), [simulate-guessing.sh](detection/simulate-guessing.sh), [incident-sim.sh](detection/incident-sim.sh), [install-vm.sh](detection/install-vm.sh), [alerts.log](detection/evidence/alerts.log), [central-log-excerpts.txt](detection/evidence/central-log-excerpts.txt), [simulation-transcript.txt](detection/evidence/simulation-transcript.txt), [incident-simulation-transcript.txt](detection/evidence/incident-simulation-transcript.txt).
