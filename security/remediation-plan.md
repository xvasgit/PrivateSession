# Remediation Plan for `v1.0`

Findings: [`findings.md`](findings.md). Every retest repeats the command that showed the problem, on the release commit. The owner of every item is the student who owns the product.

## Fixes

| ID   | Priority | Change                                                                                                              | Where                                         | Due        | Retest                                                               | Status |
| ---- | -------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ---------- | -------------------------------------------------------------------- | ------ |
| V-04 | High     | Remove the group membership and the software behind it                                                              | `vm/harden-vm.sh`, step 3                     | 2027-01-03 | `assess-vm.sh system`, part "accounts with extra rights"             | Closed |
| V-05 | High     | Backup starts after PostgreSQL, tries again 3 times, and adds an alert to `alerts.log` when it finally fails        | `vm/harden-vm.sh`, step 1                     | 2027-01-03 | First start of the VM after a missed backup; `assess-vm.sh system`   | Fixed  |
| V-01 | Medium   | `method="post"` on the form                                                                                         | `components/auth/credential-form.tsx`, PR 27  | done       | Browser test `tests/e2e/product-navigation.spec.ts` in CI            | Closed |
| V-02 | Medium   | `TRUSTED_PROXY=1`: count per client address. Only for a host whose proxy replaces `X-Forwarded-For`; off by default | `lib/auth/core.ts`; `vm/harden-vm.sh`, step 4 | 2027-01-03 | `vm/ap-http.mjs limit`                                               | Fixed  |
| V-06 | Medium   | Tag rule for `v*`: no update, no deletion, no bypass                                                                | GitHub settings, by the owner                 | 2027-01-03 | Read the rules with `gh api`; compare the tag with the tested commit | Open   |
| V-07 | Medium   | `js-yaml` 4.4.1, `minimatch` 11.0.33, `@isaacs/nonrecursive-glob-match` 1.1.15                                      | `package-lock.json`                           | 2027-01-03 | `npm audit`                                                          | Fixed  |
| V-08 | Medium   | Install the updates and restart                                                                                     | `vm/harden-vm.sh`, step 6                     | 2027-01-03 | `assess-vm.sh system`, part "pending package updates"                | Closed |
| V-03 | Low      | Same answer for a wrong password, an unknown email and a disabled account                                           | `lib/auth/core.ts`                            | 2027-01-03 | `vm/ap-http.mjs`; `tests/api-db/sesi.test.ts`                        | Fixed  |

The improvements I-01 to I-06 are part of the same change. I-01 to I-03 have tests in `tests/api-db/meetings.test.ts`.

## Evidence before the release

- V-04, V-08, I-04, I-05: fixed by the owner on 2027-01-02 at 22:54 and checked after the restart ([evidence](evidence/v-04-05-08-vm-fixes.txt)).
- V-02: the release build was run twice in a temporary folder on the VM. Without the setting, a second address got `429` after 11 wrong attempts from the first one. With it, the second address got the normal `401` ([evidence](evidence/ap-12-13-release-build.txt)).
- All 117 database tests, including the new ones for V-03, V-10, I-01, I-02 and I-03, passed on 2027-01-02 with the updated lockfile.

## Accepted risks

| ID   | Reason                                                                                    | Compensating control                                                                                         | End date   |
| ---- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------- |
| V-09 | A strict policy needs a value per request, which the prerendered pages do not allow       | Output is escaped, no third-party scripts, tested with probes                                                | 2027-04-02 |
| V-10 | Needs write access to the database; a fix changes the data model shortly before a release | Database not reachable from the network, daily backups                                                       | 2027-02-02 |
| V-11 | No fix exists yet; the images are not used in production or on the VM                     | No root, no capabilities, read-only files, local ports only; base image updated and package managers removed | 2027-02-02 |

## Order

1. The owner runs `sudo bash harden-vm.sh` on the VM (backup unit, rights, updates, restart). Done on 2027-01-02.
2. The fixes in the code are merged with green checks.
3. The owner runs `sudo bash rebuild-vm.sh <release commit>` and `sudo bash assess-vm.sh`.
4. `ap-http.mjs` and `simulate-guessing.sh` are repeated from the laptop.
5. The owner sets the tag rule, creates `v1.0`, and removes the test accounts with `sudo bash assess-vm.sh cleanup`.
