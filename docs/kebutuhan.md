# Product Requirements for `v1.0`

- **Fixed on:** 2027-01-02, before the `v1.0` evaluation started.
- **Status of this file:** it defines what will be tested. It contains no results. Results go to [`docs/evaluasi/`](evaluasi/README.md) and [`docs/keterlacakan.md`](keterlacakan.md).
- **Earlier versions:** `git log -- docs/kebutuhan.md` (`v0.1`, `v0.2`, `v0.3`).
- **Data:** synthetic accounts and meeting text only.

## Problem

People who take part in many meetings keep the transcript in one place, their notes in another, and the follow-ups in a chat. Three things go wrong:

1. **The context gets lost.** Weeks later it is hard to find what was said and what was agreed.
2. **The text is private, but stored openly.** Anyone who can open the storage or the database can read it.
3. **A shared summary proves nothing.** A supervisor or colleague who receives a summary cannot tell whether somebody changed it afterwards.

PrivateSession is a private meeting library. It keeps the transcript and the review together, stores both encrypted, and lets the owner hand over a signed review that the recipient can check without an account.

## Users

| User                 | What they need                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------ |
| **Member**           | A student or professional who keeps their own meetings, transcripts and reviews            |
| **Review recipient** | A supervisor or colleague without an account who wants to check that a review is unchanged |
| **Administrator**    | Gives people access and removes it, without being able to read their meetings              |
| **Operator**         | Runs the server: replaces keys, checks health and security events                          |
| **Visitor**          | Wants to know what the product does and use the public agenda templates                    |

## Functional requirements

Priority uses MoSCoW: **Must** (the product has no value or is unsafe without it), **Should** (important, a workaround exists), **Could** (useful extra).

A requirement is **met** only when all of its criteria pass on the release. Criterion numbers (`K-04.2`) are used in the evaluation and in the traceability matrix.

### K-01 Sign in to a private library · Must

_As a member, I want only people with an account to enter, so that my library stays private._

1. A visitor who opens `/meetings/`, `/account/` or `/admin/accounts/` is sent to `/sign-in/`. The private API answers `401`.
2. A correct email and password open the library. A wrong password and an unknown email give the same `401` answer.
3. The session cookie is `HttpOnly` and `SameSite=Lax`, and `Secure` over HTTPS. The session ends after 8 hours, on sign-out, or on a password change; the old cookie is then refused.
4. The 11th sign-in attempt within 10 seconds answers `429`.

### K-02 Manage my own account · Must

_As a member, I want to choose my own password and name, so that nobody else knows my credentials._

1. An account with an initial password can only change that password or sign out. The meeting API answers `403` until it is replaced.
2. A new password has 12 to 128 characters, differs from the current one, and matches its confirmation.
3. A member can change their display name (2 to 80 characters). Role, status, email and account ID cannot be changed through the profile form.

### K-03 Give and remove access · Must

_As an administrator, I want to create and deactivate members, so that only the right people have access._

1. An administrator can create a member with an initial password. Public registration is closed (`404`).
2. Deactivating a member ends their sessions and blocks sign-in. Activating them allows sign-in again.
3. A member who opens the administration page sees "not found", and `GET /api/v1/pengguna/` answers `403`.
4. The account list never contains password hashes or session tokens.

### K-04 Keep meeting records · Must

_As a member, I want to create and maintain meetings, so that I can find the context later._

1. A member can create, open, rename and delete a meeting in the web interface. Saved data is still there after a reload and a server restart.
2. The title has 3 to 80 characters and the session code 1 to 64. The code is unique within one member's library. Invalid input shows a field error and saves nothing.
3. Deletion needs an explicit confirmation. The "empty meeting" action refuses a meeting that still has segments; the "delete all" action removes the meeting, its segments and its review together.
4. The library lists the member's own meetings, newest first, with the number of segments.

### K-05 Keep the transcript · Must

_As a member, I want to paste the transcript in parts, so that the full conversation stays with the meeting._

1. A member can add, edit and delete transcript segments. They appear in sequence order with line breaks kept.
2. The sequence number is a positive whole number that is unique within the meeting. The text is not blank and has at most 10,000 characters.
3. Deleting a segment needs an explicit confirmation.

### K-06 Write a review · Must

_As a member, I want a summary, insights and follow-ups next to the transcript, so that I know what to do next._

1. The three fields hold up to 10,000 characters each and are saved together.
2. Line breaks are kept. Saving all three fields empty clears the review.
3. The page says that the review is written by the user and not generated by AI.

### K-07 Only the owner can open a meeting · Must

_As a member, I want nobody else to reach my meetings, including administrators._

1. For another member's meeting, the API answers `404` to reading, renaming, deleting, listing segments and exporting the review. The pages show "not found". The answer is the same as for an ID that does not exist.
2. Criterion 1 also holds for administrators.
3. A request that injects another `ownerId` or a role is rejected, and the stored data does not change.

### K-08 Store the text encrypted · Must

_As a member, I want my text to be unreadable in the database and its backups._

1. Transcript and review text is stored only as AES-256-GCM ciphertext with a new 12-byte IV for every save. A search of the database for the original text finds nothing.
2. Every meeting has its own data key. The database holds that key only in wrapped form; the wrapping key is kept outside the database.

### K-09 Refuse changed or unreadable data · Must

_As a member, I want to be told when stored data was changed, instead of seeing wrong text._

1. After a change to the ciphertext, the IV, the tag or the wrapped key, or after moving them to another meeting, the content is refused and no text is shown.
2. An unreadable review cannot be edited or cleared, and its stored bytes do not change.
3. When the database is not available, the page says so. It does not show invented or empty data as if it were real.

### K-10 Share a review that others can check · Must, distinguishing feature

_As a review recipient, I want to check without an account that the review is unchanged since it was saved._

1. Every saved, non-empty review gets an Ed25519 signature. It is checked again on every view, and the page shows the result, the key ID and the key fingerprint.
2. The owner can download the signed review as JSON. `npm run review:verify -- <file>` confirms it offline with exit code `0`.
3. After changing one character of the review in the file, or with an unregistered or revoked key, the check fails with exit code `1`.
4. A review whose signature check fails is not exported (`409`).

### K-11 Replace keys without losing data · Should

_As an operator, I want to replace keys regularly or after a suspected leak._

1. After a wrapping-key rotation, all meetings are still readable and no transcript ciphertext has changed.
2. The data key of one meeting can be replaced. Only that meeting is encrypted again, and its review signature stays valid.
3. A wrapping key that is still in use cannot be retired. The key tool never prints a secret key value.

### K-12 Do not lose my input · Should

_As a member, I want to keep what I typed when saving fails._

1. After a rejected or failed save, the typed text is still in the form and a message explains what to do.
2. The save button is disabled while saving, so a second click does not create a duplicate.

### K-13 Check a recording file without uploading it · Could

_As a member, I want to know whether a recording has a supported format, without sending the recording._

1. MP3, WAV, MP4, M4V and MOV files are accepted. Other types and empty files are rejected with a reason.
2. Only the file name and size are sent, and only after the user presses the button. The content stays on the device and no meeting is created.

### K-14 Use shared agenda templates · Should

_As a visitor, I want ready-made agendas, so that a meeting starts with a structure._

1. Anyone can read the catalogue: title, category, duration and agenda items.
2. Only an administrator can add, change or delete a template through the API. A visitor gets `401` and a member `403`.
3. A change appears in the catalogue without a new deployment.

### K-15 See the temperature near campus · Could

_As a visitor planning an on-site meeting, I want to see the current temperature near campus._

1. The template page shows the temperature, the measurement time and the source.
2. When the provider fails or takes longer than 3 seconds, a notice appears and the templates stay usable. `GET /api/v1/cuaca/` answers `503`.
3. Only fixed campus coordinates are sent to the provider, never user data.

### K-16 Reach my data through a documented API · Must

_As a member with my own tools, I want a predictable API to my meetings._

1. Every path, method and status code in [`docs/api/openapi.yaml`](api/openapi.yaml) matches the release, with at least five endpoints.
2. Errors use `application/problem+json` with the right status code and contain no stack trace, SQL or secret.
3. The endpoint tests pass in CI on the release commit.

### K-17 Know what the product does and does not do · Should

_As a visitor, I want honest information before I save private text._

1. The overview labels every feature as in progress or upcoming. Nothing that is only planned looks like a working control.
2. The About page says which text is encrypted, that the server can decrypt it, and which data stays readable.
3. Every page shows the release version, and it equals the version in `package.json`.

### K-18 Notice misuse and outages · Should

_As an operator, I want to see rejected access and outages without exposing private data._

1. An API answer `403`, a request for another member's meeting, and a failed sign-in each write one JSON line with the event type and time.
2. These lines contain no password, token, cookie or full email address.
3. `GET /api/health/` answers `200` only when the database answers, and otherwise `503` without internal details.

## Quality requirements

These are measured in the evaluation and reported separately. They are not part of the functional percentage.

| ID       | Requirement            | Target                                                                                                                                                                | Priority |
| -------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| **Q-01** | Responsive, accessible | No horizontal overflow at 390, 768 and 1280 px; all main actions work with the keyboard; Lighthouse Accessibility ≥ 90                                                | Must     |
| **Q-02** | Fast enough            | Lighthouse mobile, median of 5 runs: LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms. INP ≤ 200 ms in a scripted interaction. These are lab values                               | Should   |
| **Q-03** | Easy to use            | Mean SUS score ≥ 68, and at least 80% of the scenario tasks completed without help                                                                                    | Should   |
| **Q-04** | Secure at release      | All negative tests pass; no open Critical or High finding without a written acceptance; no secret in the Git history; `npm audit --omit=dev` without Critical or High | Must     |
| **Q-05** | Recoverable            | A restore from the latest encrypted backup takes ≤ 30 minutes, with at most 24 hours of data lost                                                                     | Must     |
| **Q-06** | Reproducible           | A clean clone of tag `v1.0` installs, tests and builds by following the README; CI is green on the release commit                                                     | Must     |

## How the result is counted

- **Functional result** = met requirements ÷ 18. The target is at least 80%, so at least 15 of 18, with every **Must** requirement met.
- A requirement with one failed criterion counts as not met. There is no partial credit.
- A criterion that cannot be tested counts as failed until there is evidence.
- If a criterion turns out to be wrong, the change is made in a separate commit that gives the reason. Results measured before that commit are measured again.

## Outside the scope of `v1.0`

These four items were listed as planned in `v0.3` and were never built. They are not part of `v1.0`, and the product labels them as planned or does not mention them.

| `v0.3` ID  | Capability                                               | Why it is not in `v1.0`                                                                                         |
| ---------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `CAP-01`   | Capture microphone, system audio and screen with consent | Needs a separate desktop application and its own consent and threat analysis                                    |
| `AI-01`    | Automatic transcription and generated reviews            | Depends on `CAP-01`; would send or process private speech, which the current threat model does not cover        |
| `WS-01`    | Field-specific assistants with files and MCP connectors  | Depends on `AI-01`                                                                                              |
| `MEDIA-01` | Store uploaded recordings                                | Needs encrypted file storage and a size and retention policy; the text workflow solves the stated problem first |

Leaving them out does not decide whether the 80% target can be reached: with these four counted as not met, 18 met requirements would still be 18 of 22 (81.8%). The evaluation reports both numbers.

## What changed since `v0.3`

The `v0.3` list mixed user needs, design rules and plans, and it had no priorities. This version states user needs with priorities and testable criteria. No implemented behaviour was dropped.

| `v0.3` ID                              | Now                    | Note                                                                         |
| -------------------------------------- | ---------------------- | ---------------------------------------------------------------------------- |
| `ACCESS-01`                            | K-01, K-07             |                                                                              |
| `ACCOUNT-01`                           | K-02, K-03             | Split by user: member and administrator                                      |
| `RBAC-01`                              | K-03, K-07, K-14       | The access matrix itself is described in [`docs/keamanan.md`](keamanan.md)   |
| `MT-01`, `MT-02`, `MT-04`              | K-04, K-05             |                                                                              |
| `MT-03`                                | K-06                   |                                                                              |
| `MT-05`                                | K-09, K-12             |                                                                              |
| `CR-01`                                | K-08                   | Adds one data key per meeting, built for Kriptografi Tugas 3                 |
| `CR-02`                                | K-09                   |                                                                              |
| `UI-01`                                | Q-01                   |                                                                              |
| `UI-02`, `PR-01`                       | K-17                   | Adds the visible release version                                             |
| `UI-05`                                | K-13                   |                                                                              |
| `TPL-01`                               | K-14                   |                                                                              |
| `EXT-01`                               | K-15                   |                                                                              |
| Not listed in `v0.3`                   | K-10, K-11, K-16, K-18 | Already built (signed reviews, key rotation, REST API, security log, health) |
| `CAP-01`, `AI-01`, `WS-01`, `MEDIA-01` | Outside `v1.0`         | See above                                                                    |
