# STRIDE Threat Model

> **Reference Template:** Week 3 Lecture Slide — *Templat Tabel: security/threat-model.md*.  
> **Rule:** *Satu threat, satu baris.* Each statement follows the canonical form:  
> `[Threat source] can [action] against [element] via [method], resulting in [impact].`  
> **Tracing Guarantee:** Each threat identifier (`T-xx`) maps directly 1:1 to its risk register entry (`R-xx`).

---

## Threat Matrix

| ID | Element | STRIDE | Threat Statement | Affected Asset |
|---|---|---|---|---|
| **T-01** | F7 | **T** (Tampering) | Malicious dependency publisher or compromised upstream registry can inject unauthorized code into locked npm packages via manipulated dependency releases during `npm ci`, resulting in compromised build integrity and potential client data exfiltration. | A-06, A-07 |
| **T-02** | D1 | **T** (Tampering) | Unprivileged local malware running under the developer account can modify exported JavaScript bundles in `out/` via local file system writes before server startup, resulting in the execution of trojanized UI scripts that fake encryption verification. | A-06 |
| **T-03** | P1 | **S** (Spoofing) | Malicious local background process or conflicting developer server can squat on loopback port `127.0.0.1:3000` via premature socket binding before `npm start` executes, resulting in misleading the user into entering meeting titles and context into a spoofed interface. | A-01, A-06 |
| **T-04** | P1 | **D** (Denial of Service) | Local attacker or malfunctioning local client script can trigger repeated abnormal HTTP request terminations against `serve` 14.2.5 via the known unpatched `compression` middleware memory leak (GHSA-vc2v-76pw-4v95), resulting in server process crash and local demo unavailability. | A-06 |
| **T-05** | P2 | **I** (Information Disclosure) | Malicious or overprivileged browser extension possessing broad host permissions can inspect the live DOM tree of `P2` via injected content scripts, resulting in the unauthorized harvesting of meeting titles, discussion context, and selected recording file names. | A-01, A-05 |
| **T-06** | P2 | **R** (Repudiation) | Meeting participant can deny having given consent for live transcription capture via disputing unauthenticated browser checkbox state, resulting in inability to legally prove consent under Indonesian Personal Data Protection law (UU 27/2022). | A-01 |
| **T-07** | D3 | **I** (Information Disclosure) | Injected same-origin script or prototype pollution vulnerability can invoke `crypto.subtle.decrypt` with the live in-scope `CryptoKey` handle before operation disposal, resulting in unauthorized recovery of the plaintext session draft despite `extractable: false`. | A-02, A-03 |
| **T-08** | F13 | **T** (Tampering) | Compromised client-side script or browser memory manipulator can alter ciphertext bytes, authentication tag, or artifact ID via mutating state `D2` before verification completion, resulting in failed decryption or erroneous verification display. | A-03 |
| **T-09** | F2 | **I** (Information Disclosure) | Unauthorized observer or shared-screen participant can observe confidential file names displayed in the `/upload/` review interface via video conference screen broadcast, resulting in exposure of private business or legal meeting subjects. | A-05 |
| **T-10** | E3 | **E** (Elevation of Privilege) | Attacker with compromised personal GitHub access credentials or leaked access token can push unauthorized commits to branch `main` or manipulate release tags via direct git push without branch protection rules, resulting in deployment of unauthorized software. | A-07 |
| **T-11** | F9 | **I** (Information Disclosure) | Developer can inadvertently stage and commit plaintext API credentials or cryptographic keys into git history via uncurated `git add -A` commands, resulting in permanent public exposure of secrets on GitHub. | A-09 |
| **T-12** | P5 *(Planned)* | **I** (Information Disclosure) | Unconstrained desktop screen capture routine can record confidential background windows and personal notifications via full-display capture without window-scoping, resulting in inadvertent harvesting of bystander personal data. | A-11 |
| **T-13** | D5 *(Planned)* | **I** (Information Disclosure) | Malicious local user or unauthorized software with read access to the user profile can read unencrypted temporary working files or search indexes via direct file system access, resulting in complete exposure of past meeting transcripts. | A-12 |
| **T-14** | P6 *(Planned)* | **E** (Elevation of Privilege) | Malicious meeting participant or hostile presentation slide can inject adversarial prompt instructions via speech or OCR text frames, resulting in the local language model executing unauthorized file exports or data transmission commands. | A-12, A-15 |

---

*Notes: Threats T-01 through T-11 address the running prototype and its immediate toolchain. Threats T-12 through T-14 address planned native desktop capabilities, establishing security requirements for Tugas 2, Tugas 3, and Final Project.*


## 2026-11-06 addendum — Persistent account boundary

The original DFD and threats above describe the Tugas 1 baseline. These additions describe the current browser → authenticated Next.js server → PostgreSQL boundary; the new model identifiers below are not retroactive edits to that DFD.

| Threat | STRIDE | Current target and scenario | Evidence / related original threats |
| --- | --- | --- | --- |
| T-15 | Information Disclosure / Tampering | An authenticated account submits another owner's meeting or segment ID to read, update or delete private content. | Owner checks and unchanged-state rejection tests; expands T-13/T-08 to persistent web records. |
| T-16 | Spoofing | An attacker guesses a password or replays a session after logout, password replacement or deactivation. | Salted password hashes, durable expiry/revocation, rate-limit and replay tests; related to T-11 secret disclosure. |
| T-17 | Elevation of Privilege | A member injects a role/target identity or calls account-management endpoints without administrator authority. | Server-owned roles, protected member administration, request-tampering tests; distinct from original T-10 Git access. |

See [risk-register.md](risk-register.md) and [access-tests.md](access-tests.md). Host/container hardening, production recovery, dependency remediation and final evidence remain outside this application increment.

## 2026-12-16 addendum — Tugas 3 Part A network, transport, detection and recovery threats

The original DFD and earlier addenda above remain historical and unchanged. These additions cover plaintext network transport, missing centralized security detection, and database backup recoverability evaluated in Tugas 3 Part A.

| Threat | STRIDE                                            | Current target and scenario                                                                                                                                                                                                              | Evidence / related original threats                                                                                                                                      |
| ------ | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| T-18   | Information Disclosure / Tampering                | An attacker on the same network can observe or alter session cookies and meeting content via plaintext HTTP because no TLS endpoint exists, resulting in credential or content compromise in transit.                                    | `scan-before.txt` section 3 (no `443` / TLS on the VM); `data-classification.md` transport gap. Also protects session cookies in transit for T-16.                       |
| T-19   | Repudiation (non-detection)                       | An attacker conducting brute-force sign-in attempts, authorization probing, or account abuse can operate unnoticed via missing centralized, time-synced security logs and alert rules, resulting in delayed or missed incident response. | `docs/keamanan.md` A09 (`planned`); baseline VM `NTPSynchronized=no` prior to Part A (`vm-config-evidence.txt` enables NTP as prerequisite; detection scoped to Part B). |
| T-20   | Denial of Service (availability / integrity loss) | Database loss or corruption can prevent service recovery within target RTO/RPO via unencrypted, unscheduled, and untested backups, resulting in prolonged outage or permanent data loss.                                                 | Earlier `local-backups/` dumps were unencrypted, unscheduled, and untested (`data-classification.md` section 3); complements T-13 confidentiality at rest.               |
