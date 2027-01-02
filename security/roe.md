# Rules of Engagement: Final Project Security Assessment

This document is the written permission and scope for the vulnerability assessment and limited penetration test of PrivateSession `v1.0`. **No active test starts before the product owner has committed this file.** Checks that only read project files, such as `npm audit`, are not active tests.

| Item                     | Value                                                                                                          |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Product                  | PrivateSession, release candidate for `v1.0`                                                                   |
| Product and system owner | The student who owns this repository (GitHub `xvasgit`), also owner of the laptop and the VM                   |
| Tester                   | The same student. No other person tests under this document                                                    |
| AI assistance            | Claude Code may prepare and run commands inside this scope when the owner asks. Use is recorded in `AI_LOG.md` |
| Written on               | 2027-01-02 (WIB)                                                                                               |
| Plan                     | [`assessment-plan.md`](assessment-plan.md)                                                                     |

## 1. Time window

| Window        | Time (WIB)                                                       | Allowed                                                                         |
| ------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Assessment    | From the commit of this file until 2027-01-03, 20:00             | Everything in section 3                                                         |
| Demonstration | 2027-01-04 until 2027-01-09, only during or to rehearse the demo | Only `security/detection/simulate-guessing.sh` and the restore drill, on the VM |

Testing outside these windows needs a new dated entry in section 8.

## 2. Targets

### In scope

| ID     | Target                                               | Detail                                                                                                                                    |
| ------ | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **T1** | VM `PrivateSession-KKS`, single host `192.168.56.10` | VirtualBox host-only network. Web application on TCP 443, SSH configuration, firewall, logging, detection, backup, and its local database |
| **T2** | The owner's laptop, `127.0.0.1`                      | Local release build, with databases whose names end in `_test` only                                                                       |
| **T3** | The owner's laptop, single host `192.168.56.1`       | Only a check that TCP 5432 is still closed (finding `F-01`)                                                                               |
| **T4** | This repository                                      | Source code, lockfile, Git history, and container images built from it                                                                    |

### Out of scope

- **Production** (`privatesession-three.vercel.app`) and its Neon database. They run on shared third-party infrastructure. Normal use is allowed for the product evaluation: opening pages, signing in with a synthetic account, Lighthouse, and reading response headers. Scans, attack payloads, password guessing and load are not.
- GitHub, Vercel, Neon, Open-Meteo, npm and every other third-party service.
- Every other address, including the rest of `192.168.56.0/24`, the home or campus network, and public Wi-Fi. **No address range is ever scanned.**
- Products of classmates. That needs a separate permission file in `security/peer-review/`.
- Real accounts, real people and real meeting data.

## 3. Allowed techniques and limits

| Technique                                                                                      | Target | Limit                                                                                                            |
| ---------------------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------- |
| TCP connect scan and service detection (Nmap)                                                  | T1, T3 | One host per command. T3: port 5432 only                                                                         |
| TLS version, cipher and response header checks                                                 | T1, T2 | Read-only requests                                                                                               |
| Review of system settings, file permissions and services                                       | T1     | Read-only. The owner runs every `sudo` command                                                                   |
| Dependency, image and secret scans (`npm audit`, Trivy, Gitleaks)                              | T4     | Secrets are always redacted in the output                                                                        |
| Access tests with synthetic accounts: no session, wrong role, another member's data            | T1, T2 | Accounts ending in `@contoh.test` only                                                                           |
| Input tests: harmless SQL injection and XSS probes, extra fields, wrong types, oversized input | T1, T2 | Hand-written requests and small scripts. A probe may show that a flaw exists; it may not delete or copy out data |
| Changing stored ciphertext, keys or signatures                                                 | T1, T2 | Synthetic rows only. On T1 only after the backup in section 5                                                    |
| Password guessing and rate-limit checks                                                        | T1, T2 | Synthetic accounts, at most 20 attempts per run. Never against SSH                                               |
| Detection simulation (`simulate-guessing.sh`, `incident-sim.sh`)                               | T1     | One run at a time                                                                                                |
| Backup and restore drill                                                                       | T1     | Restore into the separate database `privatesession_restore`                                                      |

General limit: at most 5 requests per second, except for the short rate-limit checks above.

## 4. Not allowed

- Denial of service, load or stress testing.
- Automated exploitation frameworks, malware, persistence or backdoors.
- Guessing passwords of real accounts, SSH or `sudo`.
- Attacks on the hypervisor, or moving from the VM to another system.
- Social engineering.
- Continuing after an unexpected success. Stop, write it down, and decide with the plan.

## 5. Before the first active test

- [x] This file is committed by the owner (`838ab99`, 2027-01-02 17:20).
- [x] A VirtualBox snapshot of the VM exists (`sebelum-asesmen-v1.0`, 2027-01-02 17:28).
- [x] A new encrypted database backup exists and its checksum is verified ([evidence](evidence/00-preparation.txt)).
- [x] The tested commit is written down in the evidence (`17fa889`, [rebuild report](evidence/00-rebuild-candidate.txt)).
- [x] The VM holds synthetic data only (no account outside the reserved test domains).

## 6. Stop conditions

Stop immediately when one of these happens:

1. An address, account or data item outside section 2 appears.
2. Real personal data or a real secret is visible.
3. A service stops answering or the VM becomes unstable.
4. The laptop or another person's work is affected.
5. The owner says stop.

Then: end the running command, write down the time and what happened, restore from the snapshot or backup when needed, and continue only after the owner agrees. A leaked secret is replaced using the procedure in [`secrets.md`](secrets.md).

## 7. Evidence and data

- Evidence is original tool output with date, tool version, target and tested commit. It is stored in `security/evidence/`.
- Passwords, tokens, cookies, keys and passphrases are removed before a file is saved in the repository. Redacted places are marked.
- Failed tests and results that look bad are kept.
- Findings go to `findings.md`. An unfixed Critical or High finding is not described in enough detail to repeat the attack until it is closed.

## 8. Permission

By committing this file, the product owner confirms that they own the targets in section 2 and allow the tests in section 3, within the windows in section 1. The date of permission is the date of that commit:

```bash
git log --format='%h %ad %an %s' --date=iso -- security/roe.md
```

| Date       | Change to scope or window                                                                                                                                                                                                                       | Approved by                            |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 2027-01-02 | The owner lets Claude Code run `sudo` commands on T1, with a password given for this session only. It is never stored, and the owner changes it afterwards. First used at 17:30 for the backup in section 5, on the owner's direct instruction. | Product owner, by committing this line |

## 9. Basis

- Course rules, page _Kebijakan AI dan Etika Pengujian Keamanan_: only your own VM or staging, synthetic data, scope written before testing, and no third-party or campus systems.
- KUHP Pasal 332 (UU 1/2023, adjusted by UU 1/2026) on intentional access to an electronic system without right, and UU 27/2022 on personal data protection, as explained on the same course page.
- NIST SP 800-115, _Technical Guide to Information Security Testing and Assessment_.
