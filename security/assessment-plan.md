# Vulnerability Assessment Plan for `v1.0`

- **Written on:** 2027-01-02, before the first active test.
- **Permission and scope:** [`roe.md`](roe.md). If this plan and the rules differ, the rules win.
- **This file contains no results.** Findings go to `findings.md`, fixes and retests to `remediation-plan.md`, raw output to `evidence/`.

## 1. Goal

Find out whether the controls from Tugas 1 to 3 still work on the final release, find new weaknesses in the integrated product, and rate them by technical severity and by the risk to PrivateSession.

The most important assets are the meeting text, the keys that protect it, the accounts and sessions, and the signed reviews.

## 2. Method

The phases follow NIST SP 800-115. The web tests are organised by OWASP Top 10:2025.

| Phase        | Work                                                                            | Output                     |
| ------------ | ------------------------------------------------------------------------------- | -------------------------- |
| 1. Planning  | Rules, scope, this plan, snapshot and backup                                    | `roe.md`, this file        |
| 2. Discovery | Ports, versions, dependencies, configuration, source review                     | `evidence/`                |
| 3. Testing   | Controlled checks of the cases in section 4                                     | `evidence/`, `findings.md` |
| 4. Fixing    | Change the code or configuration, or accept the risk with a reason              | `remediation-plan.md`      |
| 5. Retest    | Repeat the exact command that showed the problem, then the full automated suite | `evidence/`                |
| 6. Reporting | Update the risk register, traceability matrix and report                        | `risk-register.md`, report |

## 3. Version under test

1. The release candidate is built on the VM from a clean checkout of one commit, not from a working copy. The VM currently runs an older build and has to be rebuilt first.
2. Every evidence file names that commit.
3. After the code freeze, only documentation may change, so that the retest also holds for `v1.0`.

## 4. Test cases

`Risk` refers to [`risk-register.md`](risk-register.md), `Need` to [`docs/kebutuhan.md`](../docs/kebutuhan.md). Priority 1 is tested first.

| ID        | Question                                                   | How                                                                                                                                                                     | Expected result                                                                                             | Risk       | Need             | OWASP 2025 | Prio |
| --------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------- | ---------------- | ---------- | ---- |
| **AP-01** | Can a member or administrator reach another member's data? | Two members and one administrator: read, rename, delete, list segments and export the review of a foreign meeting, through the API, the pages and direct Server Actions | `404` or "not found", identical to an unknown ID; data unchanged                                            | R-15, R-17 | K-03, K-07       | A01        | 1    |
| **AP-02** | Can sign-in and sessions be bypassed or abused?            | No cookie, forged, expired and signed-out cookie; disabled account; unknown email compared with wrong password; 11 attempts in 10 s; open registration; foreign origin  | `401` or redirect; same error text; `429`; registration `404`; foreign origin refused                       | R-16       | K-01, K-02       | A07        | 1    |
| **AP-03** | Does user input run as code or as a query?                 | SQL and HTML probes in title, code, transcript, review, `q` and `id`; unknown fields; wrong types; oversized and broken JSON                                            | Text is shown as text; `400` or `422`; no database error visible; no CSP violation                          | R-07, R-15 | K-04, K-05, K-16 | A05        | 1    |
| **AP-04** | Is stored text protected, and is a change noticed?         | Search a database dump for known text; change ciphertext, IV, tag, wrapped key and signature; move rows between meetings; change an exported review                     | No readable text; content refused; export `409`; offline check exits `1`                                    | R-08, R-13 | K-08, K-09, K-10 | A04, A08   | 1    |
| **AP-05** | Which services can be reached from the network?            | `nmap` against the one VM address, compared with `ss -tlnp` inside the VM; port 5432 on the laptop                                                                      | Only 22 and 443 on the VM; 3000 and 5432 not reachable                                                      | R-03       | Q-04             | A02        | 1    |
| **AP-06** | Is the connection protected?                               | `openssl s_client` with TLS 1.0 to 1.3; certificate; HSTS; plain HTTP                                                                                                   | TLS 1.2 and 1.3 only, strong ciphers, HSTS present, no plain HTTP                                           | R-18       | K-01             | A02, A04   | 1    |
| **AP-07** | Do dependencies and images contain known vulnerabilities?  | `npm audit` with and without development packages; Trivy scan of the image; installed VM updates                                                                        | No Critical or High in production packages; the rest explained                                              | R-01       | Q-04             | A03        | 1    |
| **AP-08** | Are there secrets in the repository or in browser files?   | Gitleaks over the full history; search of the built browser files for server variable names                                                                             | No findings                                                                                                 | R-11       | Q-04             | A02        | 1    |
| **AP-09** | Are attacks noticed in time?                               | Run the three scenarios in `detection/simulate-guessing.sh`, then handle one alert with its playbook                                                                    | R1, R2 and R3 each raise an alert within 60 s; application log contains the matching events without secrets | R-19       | K-18             | A09        | 1    |
| **AP-10** | Can the data be recovered?                                 | New encrypted backup, checksum, restore into a separate database, row counts, wrong passphrase                                                                          | Restore ≤ 30 min, same row counts, wrong passphrase refused, restored text readable with the keys           | R-20       | Q-05             | n/a        | 1    |
| **AP-11** | Is the server itself configured safely?                    | Lynis; effective SSH settings; service user and sandbox; permissions of key, backup and log files                                                                       | Lynis ≥ 70; keys only, no root login; secrets not readable by other users                                   | R-02       | Q-04             | A02        | 2    |
| **AP-12** | Do errors or headers reveal internals?                     | Unknown paths, wrong methods, stopped database on the local build, response headers, cache headers of private answers                                                   | No stack trace, SQL or version; health `503` without details; private answers `no-store`                    | R-15, R-07 | K-16, K-18       | A02, A10   | 2    |
| **AP-13** | Can one client keep other users from signing in?           | Trigger the sign-in limit with one synthetic account, then sign in with another one                                                                                     | Other users are not blocked                                                                                 | R-16       | K-01             | A07        | 2    |
| **AP-14** | Can the source, pipeline or release be changed unnoticed?  | Read the branch rules, workflow permissions and pinned actions; compare the release tag with the tested commit                                                          | Pull request and checks required; least permissions; tag equals the tested commit                           | R-10       | Q-06             | A03, A08   | 2    |

### Known weak points to check first

These are already documented or visible without a test. They are suspicions, not findings:

- Outside Vercel, all clients share one sign-in counter, because forwarded addresses are not trusted (`AP-13`).
- The CSP still allows inline scripts, so it would not stop an injected script by itself (`AP-03`).
- Meeting IDs are consecutive numbers. Owner checks are the only protection (`AP-01`).
- No rule raises an alert when rows are deleted directly in the database (`IMP-01` in [`tabletop-report.md`](tabletop-report.md)).
- `npm audit` on 2027-01-02 lists 3 findings in development packages (1 High) and none in production packages (`AP-07`).

## 5. Rating

**Step 1, technical severity.** CVSS v4.0 base score (CVSS-B), with the full vector, calculated with the FIRST calculator. Labels follow table 22 of the specification: Low 0.1–3.9, Medium 4.0–6.9, High 7.0–8.9, Critical 9.0–10.0.

**Step 2, product context.** CVSS does not know the product. Each finding also answers: Which asset is affected? Who can reach it? Which control already limits it? How likely and how bad is it on the 5 × 5 matrix of the risk register?

**Step 3, priority.** The CVSS label is the starting point. Context may move the priority by one level, up or down, with a written reason. The CVSS score itself is never adjusted to fit.

| Priority | What happens                                                                                  | Due                  |
| -------- | --------------------------------------------------------------------------------------------- | -------------------- |
| Critical | Stop the release, fix and retest                                                              | Before `v1.0`        |
| High     | Fix and retest. Acceptance only with a written reason, a compensating control and an end date | Before `v1.0`        |
| Medium   | Fix when the change is small and safe, otherwise plan it with owner and date                  | `v1.0` or 2027-02-02 |
| Low      | Plan or accept with a reason                                                                  | 2027-04-02           |

## 6. Recording a finding

Each finding in `findings.md` gets an ID `V-01`, `V-02`, and so on, with these fields:

`Title | Component and commit | Test case | Description | Evidence file | CVSS v4.0 vector and score | Product context and priority | Related risk R-xx | Recommendation | Status | Retest evidence`

Status is one of **Open**, **Fixed** (change made, not retested), **Closed** (retest passed) or **Accepted** (with reason and end date). A test case that passes is listed in the coverage table with its evidence, so that "no finding" can be told apart from "not tested".

## 7. Schedule

| When (WIB)           | Work                                                                          | Who                                |
| -------------------- | ----------------------------------------------------------------------------- | ---------------------------------- |
| 2 January, evening   | Commit the rules. Snapshot, backup, rebuild the VM from the release candidate | Owner; `sudo` and Git by the owner |
| 3 January, 08:00     | Discovery and priority 1 cases                                                | Owner with AI assistance           |
| 3 January, 10:00     | Fixes, then priority 2 cases                                                  | Owner with AI assistance           |
| 3 January, 11:00     | Code freeze, rebuild the VM, retest                                           | Owner with AI assistance           |
| 3 January, 13:00     | Findings, remediation plan, risk register                                     | Owner with AI assistance           |
| 3 January, afternoon | Tag `v1.0`                                                                    | Owner                              |

## 8. When the assessment is finished

- All priority 1 cases have a result with evidence. Any priority 2 case that was skipped is listed with the reason.
- No Critical or High finding is open without a written acceptance.
- Every fixed finding has a retest on the release commit.
- The risk register shows the new residual risk, and the matrix risk → control → evidence is complete.

## 9. Limits

One person tests their own product in about one day, with a small synthetic data set, on a lab VM. Source code and credentials are available, so this is not a simulation of an unknown attacker. Production is not attacked; differences between the VM and Vercel are listed in the report. Finding nothing in a case means that these checks found nothing, not that the product has no weakness there.

## Sources

- NIST SP 800-115, _Technical Guide to Information Security Testing and Assessment_ (2008).
- OWASP Top 10:2025, <https://owasp.org/Top10/2025/>.
- FIRST, _CVSS v4.0 Specification Document_, <https://www.first.org/cvss/v4.0/specification-document> (table 22 checked on 2027-01-02).
