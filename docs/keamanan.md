# Security: Authentication and Authorization

Current revision: Module 10 (access matrix, Data Access Layer, unauthorized-access tests). All accounts and meeting text used in tests and evidence are synthetic.

## Authentication

| Aspect              | Implementation                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Library             | Better Auth 1.7.18 with the Prisma adapter (PostgreSQL), email and password only                                                                              |
| Sign-up             | Disabled (`disableSignUp: true`); `POST /api/auth/sign-up/email/` answers 404. ADMIN creates MEMBER accounts; the first ADMIN comes from a server-side script |
| Session             | Database session (`Session` table), 8-hour absolute lifetime, no refresh, no cookie cache, so revocation is immediate                                         |
| Cookie              | `private-session.session_token` (`__Secure-` prefix in production): HttpOnly, SameSite=Lax, Path=/, Secure in production                                      |
| Password hashing    | Library scrypt (N=16384, r=16, p=1, 64-byte key, 16-byte random salt per user), stored in `Account.password`; no custom hashing code                          |
| Password length     | 12 to 128 characters                                                                                                                                          |
| Role field          | `role`, `status` and `mustChangePassword` are `additionalFields` with `input: false`, so no request body can set them                                         |
| Brute-force control | Database rate limits: sign-in 10 per 10 s, password change 5 per 10 s; the same neutral error for unknown email and wrong password                            |

## Access matrix

The matrix is data in [`lib/otorisasi.ts`](../lib/otorisasi.ts). A permission that is not listed is denied (deny by default). An account that still has its initial password counts as a guest until it replaces it.

| Permission                 | Endpoint or page                                    | Guest | MEMBER | ADMIN |
| -------------------------- | --------------------------------------------------- | ----- | ------ | ----- |
| `cuaca:baca`               | `GET /api/v1/cuaca/`                                | Yes   | Yes    | Yes   |
| `template:baca`            | `GET /api/v1/templates/`, `/katalog/`               | Yes   | Yes    | Yes   |
| `template:buat`            | `POST /api/v1/templates/`                           | 401   | 403    | Yes   |
| `template:ubah`            | `PATCH /api/v1/templates/{id}/`                     | 401   | 403    | Yes   |
| `template:hapus`           | `DELETE /api/v1/templates/{id}/`                    | 401   | 403    | Yes   |
| `meeting:daftar`           | `GET /api/v1/meetings/`, `/meetings/` (own only)    | 401   | Yes    | Yes   |
| `meeting:buat`             | `POST /api/v1/meetings/`, meeting form              | 401   | Yes    | Yes   |
| `meeting:baca`             | `GET /api/v1/meetings/{id}/` (own only)             | 401   | Yes    | Yes   |
| `meeting:ubah`             | `PATCH /api/v1/meetings/{id}/`, edit and review     | 401   | Yes    | Yes   |
| `meeting:hapus`            | `DELETE /api/v1/meetings/{id}/`, delete forms       | 401   | Yes    | Yes   |
| `segmen:baca`              | `GET /api/v1/meetings/{id}/segments/` (own only)    | 401   | Yes    | Yes   |
| `segmen:kelola`            | Transcript segment forms (own meetings only)        | 401   | Yes    | Yes   |
| `profil:ubah`              | `/account/` (own profile only)                      | 401   | Yes    | Yes   |
| `akun:buat-anggota`        | `/admin/accounts/` Server Action                    | 401   | 404    | Yes   |
| `akun:ubah-status-anggota` | `/admin/accounts/` Server Action (MEMBER targets)   | 401   | 404    | Yes   |
| `pengguna:lihat`           | `GET /api/v1/pengguna/`, `/admin/accounts/` page    | 401   | 403    | Yes   |
| Another user's meeting     | any meeting or segment endpoint with a foreign `id` | 401   | 404    | 404   |

Pages redirect guests to `/sign-in/` instead of answering 401. The admin page answers 404 to MEMBER so its existence is not confirmed; Server Actions return a neutral "not available" message.

Deliberately absent permissions:

- `meeting:kelola-semua`: no role, ADMIN included, may read or change another user's meetings or encrypted transcripts.
- `pengguna:ubah-peran`: roles cannot be changed through the application. The first ADMIN is created by `npm run auth:bootstrap` on the server.

## Ownership rules

| Data                   | Owner column                     | Rule                                                                            |
| ---------------------- | -------------------------------- | ------------------------------------------------------------------------------- |
| `MeetingSession`       | `ownerId`                        | Every query includes `cakupanMeeting(p)` = `{ ownerId: p.id }`, for every role  |
| `TranscriptSegment`    | through `MeetingSession.ownerId` | Read and changed only through an owned meeting (`session: cakupanMeeting(...)`) |
| `User` (own profile)   | `id`                             | Only the signed-in user's own row is updated                                    |
| `User` (member status) | not owned; ADMIN function        | ADMIN may change MEMBER accounts only, never itself or another ADMIN            |
| `Session`              | `userId`                         | Deleted when the password changes or the account is disabled                    |
| `ownerId` on create    | from the session only            | A body containing `ownerId` is rejected (strict schema, 422)                    |

## Status codes

| Code | Meaning                                                                                         |
| ---- | ----------------------------------------------------------------------------------------------- |
| 401  | No session, or the session is invalid, expired, revoked, or belongs to a disabled account       |
| 403  | The session is valid but the role lacks the permission, or the initial password is not replaced |
| 404  | The object is not in the caller's scope; identical to an id that does not exist                 |

## Enforcement points

| Layer                 | Check                                                                                                      |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| `proxy.ts`            | Optimistic only: redirects to `/sign-in/` when no session cookie exists. A forged cookie passes this layer |
| `lib/dal.ts`          | `ambilSesi()` validates the database session through Better Auth and returns `{ id, peran, sesiId, ... }`  |
| Pages                 | `sesiWajib()`, then `boleh()` where needed; queries use `cakupanMeeting()`                                 |
| Server Actions        | Session, permission, validation, then an owner-scoped mutation                                             |
| Route Handlers        | `requireApiPermission()` (401, then 403), validation, then owner-scoped queries (404)                      |
| Mutation transactions | `verifyActor()` locks the user row and rechecks status, session expiry and password state before writing   |

## Tests

- `tests/otorisasi.test.ts`: every matrix cell for guest, MEMBER and ADMIN; deny by default; role mapping. Runs in CI.
- `tests/api-db/akses-tidak-sah.test.ts`: Route Handlers per role, including IDOR and mass assignment, on the `*_test` database.
- `tests/api-db/aksi-langsung.test.ts`: Server Actions called directly, checking that data is unchanged after each refusal.
- Regression: when `cakupanMeeting` returns `{}`, 13 IDOR tests fail.

Evidence and outputs: [docs/praktikum/modul-10.md](praktikum/modul-10.md).
