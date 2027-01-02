# Findings of the `v1.0` Assessment

- **Tested:** release candidate `17fa889` on the lab VM (T1), on 2027-01-02 from 22:03 to 22:45 WIB, plus the repository (T4).
- **Rules and cases:** [`roe.md`](roe.md), [`assessment-plan.md`](assessment-plan.md). **Fixes and retests:** [`remediation-plan.md`](remediation-plan.md).
- **Scores:** CVSS v4.0 base scores, calculated with the Red Hat `cvss` library for Python. The plan names the FIRST calculator; both implement the same specification.
- **Status:** Open, Fixed (not retested), Closed (retest passed) or Accepted.

## Summary

| ID   | Finding                                                            | CVSS v4.0      | Priority | Status   |
| ---- | ------------------------------------------------------------------ | -------------- | -------- | -------- |
| V-01 | Password could end up in the address bar and the access log        | 4.1 Medium     | Medium   | Closed   |
| V-02 | One client can stop everybody from signing in on the VM            | 6.9 Medium     | Medium   | Fixed    |
| V-03 | A disabled account answers differently to a correct password       | 6.3 Medium     | Low      | Fixed    |
| V-04 | The server's user account equals root without a password           | 8.5 High       | High     | Closed   |
| V-05 | The daily backup fails silently when the VM starts late            | n/a            | High     | Fixed    |
| V-06 | The release tag can be moved or deleted                            | 6.9 Medium     | Medium   | Open     |
| V-07 | Known vulnerabilities in development packages                      | 7.5 (v3.1)     | Medium   | Fixed    |
| V-08 | Ubuntu updates and a restart are pending                           | n/a            | Medium   | Closed   |
| V-09 | The content security policy allows inline scripts                  | 2.1 Low        | Low      | Accepted |
| V-10 | Old or deleted rows are not noticed                                | 6.7 Medium     | Medium   | Accepted |
| V-11 | System packages in the container images have known vulnerabilities | High (scanner) | Medium   | Accepted |

No finding gives one user access to another user's meetings. All 49 checks for that (AP-01) had the expected result.

## Details

### V-01 Password could end up in the address bar and the access log

- **Component and commit:** `components/auth/credential-form.tsx`, `db7fd88`. Case AP-02. Risk R-16.
- **Description:** the sign-in form had no `method="post"`. If a visitor pressed **Sign in** before the scripts had loaded, the browser sent the form as a GET request, with the email and password in the address. They would then be in the browser history and in server logs.
- **Evidence:** [`ap-02-password-in-url-before.txt`](evidence/ap-02-password-in-url-before.txt)
- **Score:** `CVSS:4.0/AV:L/AC:L/AT:P/PR:L/UI:P/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N`, 4.1 Medium
- **Context:** the attacker needs to read the history or the logs of the victim. Priority stays Medium.
- **Recommendation:** send the form with POST. Done in pull request 27, retest passed ([evidence](evidence/v-01-form-after.txt)).

### V-02 One client can stop everybody from signing in on the VM

- **Component and commit:** `lib/auth/core.ts`, `17fa889`. Case AP-13. Risk R-16.
- **Description:** outside Vercel, the application trusts no address header, so all visitors share one counter of 10 sign-in attempts per 10 seconds. After 11 wrong passwords for one account, another member at another address was refused with `429`, although the password was correct. Members who were already signed in could keep working.
- **Evidence:** [`ap-13-limit-before.txt`](evidence/ap-13-limit-before.txt)
- **Score:** `CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:N/VA:L/SC:N/SI:N/SA:N`, 6.9 Medium
- **Context:** production on Vercel counts per address and is not affected by design (not tested there, out of scope). The VM is only reachable from the lab network. Detection rule R1 reports such attempts. Priority stays Medium.
- **Recommendation:** count per client address where a trusted proxy replaces the header.

### V-03 A disabled account answers differently to a correct password

- **Component and commit:** `lib/auth/core.ts`, `17fa889`. Case AP-02. Risk R-16.
- **Description:** a wrong password and an unknown email give the same text. A disabled account with the **correct** password gives another text, which confirms that the password is right. No session is created.
- **Evidence:** [`ap-01-02-03-12-13-https-before.txt`](evidence/ap-01-02-03-12-13-https-before.txt), part "AP-02 sign-in answers"
- **Score:** `CVSS:4.0/AV:N/AC:L/AT:P/PR:N/UI:N/VC:L/VI:N/VA:N/SC:N/SI:N/SA:N`, 6.3 Medium
- **Context:** the attacker must already have guessed the password, and the account cannot be used. The result only helps if the same password is used elsewhere. Priority lowered to Low.
- **Recommendation:** give the same answer in all three cases.

### V-04 The server's user account equals root without a password

- **Component:** lab VM, user accounts. Case AP-11. Risk R-02.
- **Description:** `vboxuser` was a member of the group `lxd`. The Ubuntu installer adds the first user to it. Members of this group can install and control LXD without a password, and a container can be given access to the whole disk. The password question of `sudo` therefore protected nothing. This was confirmed by accident, see the last section.
- **Evidence:** [`ap-04-05-07-11-vm-system.txt`](evidence/ap-04-05-07-11-vm-system.txt)
- **Score:** `CVSS:4.0/AV:L/AC:L/AT:N/PR:L/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N`, 8.5 High
- **Context:** only the owner has this account, and it can only be reached with an SSH key from the lab network. The priority stays High because the VM holds the keys of all meetings.
- **Recommendation:** remove the membership and the automatic installer of LXD. Done on 2027-01-02, retest passed ([evidence](evidence/v-04-05-08-vm-fixes.txt)).

### V-05 The daily backup fails silently when the VM starts late

- **Component:** lab VM, `privatesession-backup.service`. Case AP-10. Risk R-20.
- **Description:** when the VM was off at 02:00, the backup runs at the next start. On 2027-01-02 at 16:35 it ran before PostgreSQL was ready and failed. It did not try again, and nobody was told. The next regular backup would have been almost a day later.
- **Evidence:** [`ap-04-05-07-11-vm-system.txt`](evidence/ap-04-05-07-11-vm-system.txt), line `privatesession-backup.service loaded failed`
- **Score:** not applicable. This is a fault in operation, not something an attacker uses. On the risk matrix: 4 × 3 = 12, High.
- **Recommendation:** start after the database, try again, and raise an alert when it finally fails. Done on 2027-01-02 ([evidence](evidence/v-04-05-08-vm-fixes.txt)). The finding is closed when a missed backup has run at a later start of the VM.

### V-06 The release tag can be moved or deleted

- **Component:** GitHub repository settings. Case AP-14. Risk R-10.
- **Description:** the branch `main` is protected, but no rule covers tags. Somebody with write access could move `v1.0` to other code after the assessment.
- **Evidence:** [`ap-14-github.txt`](evidence/ap-14-github.txt), "tag rulesets count: 0"
- **Score:** `CVSS:4.0/AV:N/AC:L/AT:N/PR:H/UI:N/VC:N/VI:H/VA:N/SC:N/SI:N/SA:N`, 6.9 Medium
- **Context:** only the owner has write access. Priority stays Medium, because three courses grade this tag.
- **Recommendation:** add a tag rule that blocks updates and deletions of `v*`.

### V-07 Known vulnerabilities in development packages

- **Component and commit:** `package-lock.json`, `17fa889`. Case AP-07. Risk R-01.
- **Description:** `js-yaml` (GHSA-2xrw-5p2q-h55j, High), `minimatch` and `@isaacs/nonrecursive-glob-match` (GHSA-69rp-mmxg-f33g and GHSA-p9q2-3w37-w9wr, Moderate). All of them can use too much time or memory on hostile input. Production packages: 0 findings.
- **Evidence:** [`ap-07-npm-audit.txt`](evidence/ap-07-npm-audit.txt)
- **Score:** highest score published by GitHub: 7.5 High (CVSS v3.1; there is no v4.0 score)
- **Context:** they come with ESLint, which reads only the files of this repository, and are not part of the running application. Priority lowered to Medium.
- **Recommendation:** update the lockfile.

### V-08 Ubuntu updates and a restart are pending

- **Component:** lab VM. Case AP-07. Risk R-02.
- **Description:** 18 packages wait for an update (systemd, snapd, nftables, tmux and others). A newer kernel and C library are installed but only become active after a restart.
- **Evidence:** [`ap-04-05-07-11-vm-system.txt`](evidence/ap-04-05-07-11-vm-system.txt), [`ap-11-lynis.txt`](evidence/ap-11-lynis.txt) (`KRNL-5830`)
- **Score:** not applicable; no single vulnerability was tested.
- **Recommendation:** install the updates and restart. Done on 2027-01-02, retest passed ([evidence](evidence/v-04-05-08-vm-fixes.txt)).

### V-09 The content security policy allows inline scripts

- **Component and commit:** `next.config.ts`, `17fa889`. Case AP-03. Risk R-07.
- **Description:** `script-src` contains `'unsafe-inline'`. If an injection existed, the policy would not stop it. The probes in title, code, transcript, review and search were shown as text and did not run.
- **Evidence:** [`ap-01-02-03-12-13-https-before.txt`](evidence/ap-01-02-03-12-13-https-before.txt), part "AP-03 stored HTML in a browser"
- **Score:** `CVSS:4.0/AV:N/AC:H/AT:P/PR:L/UI:P/VC:L/VI:L/VA:N/SC:N/SI:N/SA:N`, 2.1 Low
- **Accepted until 2027-04-02:** the strict variant needs a new value per request, which does not work with the prerendered pages used here (Next.js guide on content security policy). React escapes all output, and no third-party scripts are loaded.

### V-10 Old or deleted rows are not noticed

- **Component and commit:** `lib/crypto/`, `17fa889`. Case AP-04. Risks R-08, R-13.
- **Description:** every changed, swapped or moved value was noticed. Two things are not: an **older version** of the same transcript segment put back in its place, and a segment that is **deleted**. Each row is protected on its own, and nothing records which version is the newest or how many rows belong to a meeting.
- **Evidence:** [`ap-04-tampering.txt`](evidence/ap-04-tampering.txt), last group
- **Score:** `CVSS:4.0/AV:L/AC:L/AT:N/PR:H/UI:N/VC:N/VI:H/VA:N/SC:N/SI:N/SA:N`, 6.7 Medium
- **Accepted until 2027-02-02:** the attacker needs write access to the database, which is not reachable from the network, and cannot read or invent text. Compensating control: daily backups. Planned fix: a signed list of segment versions per meeting, together with an alert on direct deletions (`IMP-01`).

### V-11 System packages in the container images have known vulnerabilities

- **Component:** `Dockerfile` and `compose.yaml`. Case AP-07. Risk R-01.
- **Description:** the image of `v0.3` had 93 High findings, 39 of them with a fix available. All Node findings came from the `npm` inside the base image. The base image was updated and the package managers were removed from the final image. What is left are 53 High findings in Debian packages (17 different CVEs) for which Debian has no fix yet. The unchanged `postgres:18-alpine` image has 1 Critical and 29 High findings in `gosu` and 3 High in Alpine packages.
- **Evidence:** [`ap-07-image-trivy.txt`](evidence/ap-07-image-trivy.txt), package list [`sbom-v1.0.cdx.json`](scans/sbom-v1.0.cdx.json)
- **Score:** severity as given by the scanner; no single CVE was tested.
- **Accepted until 2027-02-02:** neither the public site nor the lab VM runs these images; they are for a local start with Docker Compose. The server process does not call the affected tools (`mount`, `perl`, `dpkg` and others). It runs without root, without capabilities and on a read-only file system, and both ports stay on the local computer. `gosu` only changes the user at the start and has no network code. Priority lowered to Medium. The images are rebuilt and scanned again on the end date.

## Improvements without a security effect

| ID   | Observation                                                                                             | Change                                        |
| ---- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| I-01 | A NUL character in a title or in `q` gave a general `500` (no details shown) instead of `422` or `400`  | Checked before the database                   |
| I-02 | `q=%` matched every own meeting, because `%` and `_` were wildcards                                     | Treated as text                               |
| I-03 | `page` had no upper limit in the API                                                                    | Limited to 100,000, like the page             |
| I-04 | Old rotated logs had mode `0644`. The folder itself is closed to other users, so they could not be read | Mode `0640`                                   |
| I-05 | SSH port forwarding was on but not used                                                                 | Switched off                                  |
| I-06 | Three GitHub actions were pinned by version tag only                                                    | Pinned by commit                              |
| I-07 | Lynis 70, exactly the target; 41 suggestions                                                            | Reviewed; the ones above are done, rest noted |

## Coverage

| Case  | Result                                                                                                                             | Evidence                                                                                                                           |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| AP-01 | Passed: member and administrator refused on API, pages and Server Actions; data unchanged                                          | [`https-before`](evidence/ap-01-02-03-12-13-https-before.txt)                                                                      |
| AP-02 | V-01, V-03. Rest passed. The expired session is covered by `tests/api-db/sesi.test.ts`, not on the VM                              | same file                                                                                                                          |
| AP-03 | V-09, I-01, I-02. No code or query was run                                                                                         | same file                                                                                                                          |
| AP-04 | V-10. 11 kinds of change noticed; 3 known texts not found in a database dump                                                       | [`ap-04-tampering.txt`](evidence/ap-04-tampering.txt), [`vm-system`](evidence/ap-04-05-07-11-vm-system.txt)                        |
| AP-05 | Passed: only 22 and 443 reachable; 5432 on the laptop closed                                                                       | [`ap-05-nmap.txt`](evidence/ap-05-nmap.txt)                                                                                        |
| AP-06 | Passed: TLS 1.2 and 1.3 only, six weak suites refused, HSTS. The certificate is self-signed (lab)                                  | [`ap-06-tls.txt`](evidence/ap-06-tls.txt)                                                                                          |
| AP-07 | V-07, V-08, V-11. No Critical or High finding in the application's own packages                                                    | [`ap-07-npm-audit.txt`](evidence/ap-07-npm-audit.txt), [`ap-07-image-trivy.txt`](evidence/ap-07-image-trivy.txt)                   |
| AP-08 | Passed: 0 secrets in 45 commits; no server setting name in 19 browser files                                                        | [`ap-08-secrets.txt`](evidence/ap-08-secrets.txt), [`ap-08-browser-files.txt`](evidence/ap-08-browser-files.txt)                   |
| AP-09 | Passed: R1, R2 and R3 each reported within 32 s; no secrets in the logs; PB-01 followed up to its decision points, without a block | [`ap-09-detection.txt`](evidence/ap-09-detection.txt)                                                                              |
| AP-10 | V-05. Restore passed: 2.2 s, same row counts, text readable, wrong passphrase refused                                              | [`ap-10-restore.txt`](evidence/ap-10-restore.txt)                                                                                  |
| AP-11 | V-04, I-04, I-05. Lynis 70, keys only, no root login, service exposure 3.6                                                         | [`ap-11-lynis.txt`](evidence/ap-11-lynis.txt), [`vm-system`](evidence/ap-04-05-07-11-vm-system.txt)                                |
| AP-12 | Passed: no internal details in any answer, also with a stopped database                                                            | [`https-before`](evidence/ap-01-02-03-12-13-https-before.txt), [`ap-12-13-release-build.txt`](evidence/ap-12-13-release-build.txt) |
| AP-13 | V-02                                                                                                                               | [`ap-13-limit-before.txt`](evidence/ap-13-limit-before.txt)                                                                        |
| AP-14 | V-06, I-06. The comparison of the tag with the tested commit follows after the release                                             | [`ap-14-github.txt`](evidence/ap-14-github.txt)                                                                                    |

## Unplanned change during the assessment

On 2027-01-02 at 22:27 the AI assistant typed `lxc list` to read the state of the VM. On Ubuntu this command installs LXD when it is missing, so the snaps `lxd`, `core24` and `snapd` were added. No container was created, LXD was not used, and no data was touched. The assistant stopped, recorded it here, and added the removal to [`vm/harden-vm.sh`](vm/harden-vm.sh), which the owner ran on the same evening. The three snaps are gone. Lesson: only commands that are known to be read-only belong in a review.
