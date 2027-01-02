# PrivateSession

PrivateSession keeps after-meeting transcripts and manual review notes together. The web application is the meeting library; a separate live companion and Contextual Workspaces remain planned.

## What works now

- **Overview:** the original three feature descriptions; Live Transcription and Upload & Review are In progress, Contextual Workspaces is Upcoming.
- **Meetings:** create, view, edit, and delete meeting records and transcript segments stored in PostgreSQL. Paste text manually; no transcription engine is invoked.
- **Manual reviews:** save optional summary, insights, and follow-ups together. These are user-written notes, not AI output or scheduled tasks.
- **Upload & Review:** select MP3/WAV/MP4/M4V/MOV and explicitly validate filename/size. File contents stay on-device; this does not upload a recording, create a meeting, or check codecs. The manual-transcript link opens meeting creation independently.
- **Live Transcription:** explains the planned companion capture/consent workflow; no device access or synthetic playback.
- **Agenda Templates (`/katalog/`):** a public, synthetic catalogue of meeting agenda templates. It is the only data in the shared Cache Components cache (`"use cache"`, `cacheLife("hours")`, tag `agenda-templates`). Administrators change templates through `/api/v1/templates/`, which marks the cache stale with `revalidateTag`. The page also shows the current temperature near campus from Open-Meteo (`GET /api/v1/cuaca/`); only fixed campus coordinates are sent, and a provider failure shows a partial-state notice instead of breaking the page.
- **Accounts:** persistent email/password login, mandatory initial-password replacement, display-name/password management, and a private library per owner. Administrators create and activate/deactivate members without access to their private meeting content. Use synthetic information in this lab.

See [docs/arsitektur.md](docs/arsitektur.md) for the application architecture (Next.js App Router, Cache Components, DAL, Prisma/PostgreSQL, Web Crypto, and REST API `/api/v1/`).

This revision implements the Tugas 3 (`v0.3`) web application milestone (RESTful API, Open-Meteo external service, Cache Components, authentication, role/ownership authorization, HTTP security headers, and automated Vitest verification), the Kriptografi Tugas 3 features (Ed25519-signed reviews and per-meeting KEK → DEK encryption with key rotation), and the KKS Tugas 3 lab evidence in [`security/`](security/README.md). Production hardening and structured application-level security logging remain tracked in [docs/keamanan.md#limitations-and-residual-risk](docs/keamanan.md#limitations-and-residual-risk).

## External service integration

PrivateSession integrates the keyless **Open-Meteo Forecast API** (`GET /api/v1/cuaca/` and `/katalog/`) through [`lib/eksternal/cuaca.ts`](lib/eksternal/cuaca.ts) (`server-only`):

- **Configuration:** reads `CUACA_API_URL` (defaulting to Open-Meteo; set to a `.invalid` host in `.env.test` so automated tests never call the live internet). Only fixed campus coordinates (`-6.23, 106.78`) are sent; no user or meeting data leaves the server.
- **Timeout and validation:** enforces `AbortSignal.timeout(3000)`, verifies `res.ok`, and validates the payload with Zod `safeParse`.
- **Error and UI states:** returns `200` with `Cache-Control: no-store` on success, or `503 Service Unavailable` RFC 9457 Problem Details (`application/problem+json`) when the provider fails. On `/katalog/`, the weather card streams inside a `<Suspense>` boundary and renders a partial-state notice on failure without blocking the cached agenda templates.

## Run locally

Use Node.js 24. From the outer agent workspace, enter `meeting-companion/`; from a standalone clone, use the clone root. Configuration variable names are listed in [`.env.example`](.env.example) and documented in [`docs/keamanan.md#configuration`](docs/keamanan.md#configuration). For a new clone, copy `.env.example` to ignored `.env.local` and fill values privately. For an existing installation, preserve `.env.local` and add only missing settings; never overwrite its original encryption key:

- `DATABASE_URL`: owned local PostgreSQL development database, currently `privatesession_dev`.
- `SHADOW_DATABASE_URL`: a separate disposable migration database, currently `privatesession_shadow`; never point it at application data.
- `DATA_KEKS`, `DATA_KEK_ACTIVE`: the key-encryption key ring that wraps each meeting's own data key. Generate them with `npm run keys -- kek:new .env.local`; never type or copy key values by hand. Meeting creation answers `503` until they are set. Keep a protected recovery copy outside Git: losing the KEKs makes every meeting unreadable.
- `REVIEW_SIGNING_KEY`, `REVIEW_SIGNING_KEY_ID`: the Ed25519 private key that signs saved reviews. Generate it with `npm run keys -- sign:new .env.local`, which also adds the public key to `lib/crypto/review-keys.json` (commit that file). Saving a review fails closed until both are set.
- `DATA_ENCRYPTION_KEY`: only for installations created before `v0.3`. It is the original static Base64-encoded 32-byte key and is needed only until `npm run keys -- migrate` reports `legacy meetings: 0`. Do not change or regenerate it before then: prior ciphertext depends on it. New installations leave it empty.
- `BETTER_AUTH_SECRET`: a separate persistent CSPRNG secret (at least 32 characters); never reuse the content-encryption key. Generate locally with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64'))"` and put the output only in ignored local configuration.
- `BETTER_AUTH_URL`: exact application origin, such as `http://localhost:3000`; use the same hostname throughout the session.
- `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, `LEGACY_MEMBER_PASSWORD`: initial synthetic account credentials. Passwords need 12–128 characters. Supply them privately, run bootstrap once, then remove these three bootstrap values after storing credentials securely. They are not runtime authentication configuration.
- `CUACA_API_URL` (and optional `CUACA_API_KEY` placeholder): external Open-Meteo endpoint URL for `/api/v1/cuaca/` and `/katalog/`; point `.env.test` at a `.invalid` host.

For a new installation, provision the two local databases and generate the keys with the `keys` commands below before seeding. An existing pre-`v0.3` installation keeps its `DATA_ENCRYPTION_KEY`, adds the keys the same way, and then runs `npm run keys -- migrate` once. Do not use real credentials or meeting information in tests. Public informational pages and metadata validation do not require database configuration.

```powershell
npm ci
npm run db:generate
npx prisma migrate deploy
npm run keys -- kek:new .env.local
npm run keys -- sign:new .env.local
npm run auth:bootstrap
npm run db:seed
npm run db:status
npm run dev -- --webpack
```

Use `http://localhost:3000/sign-in/` and sign in with the provisioned administrator or `legacy-lab@example.invalid`. Keep the same hostname throughout sign-in and navigation. PowerShell users can use `npm.cmd`/`npx.cmd` if execution policy blocks their `.ps1` shims. The normal `dev`/`build` scripts remain unchanged; Webpack is the local fallback for the recorded Turbopack worker failure.

Migration deploy applies committed migrations; `npm run db:migrate` is for authoring future migrations. Never reset an existing database. The accounts migration assigns existing records to the credential-free disabled legacy member, then enforces required ownership and per-owner code uniqueness. Bootstrap separately provisions the administrator and legacy credential; it never resets existing credentials or status. Existing IDs, ciphertext, review content, and encryption key remain unchanged. No account is publicly registered or automatically email-verified. Seed upserts preserve existing records; running seed deliberately restores missing seed fixtures.

## Run with Docker Compose (module 13)

`compose.yaml` runs the production image with its own PostgreSQL 18. It is separate from the KKS lab (`compose.kks.yaml`) and from your local databases.

```bash
printf 'POSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 20)" > .env
printf 'BETTER_AUTH_SECRET=%s\nBETTER_AUTH_URL=http://localhost:3000\n' "$(openssl rand -base64 32)" > .env.docker
npm run keys -- kek:new .env.docker
docker compose up --build -d
docker compose ps -a      # db and app healthy, migrate exited (0)
curl http://localhost:3000/api/health/
docker compose down       # keeps the data; -v would delete it
```

- Both env files are ignored by Git and never enter the image.
- To sign in, create the first accounts once: `BOOTSTRAP_ADMIN_EMAIL=... BOOTSTRAP_ADMIN_PASSWORD=... LEGACY_MEMBER_PASSWORD=... docker compose run --rm migrate`.
- Review signing is off in this setup, so saving a review fails closed.
- `/api/health/` answers `200 {"status":"ok"}` only when the database answers, otherwise `503`. Use the trailing slash: `/api/health` is a `308` redirect, which some platforms count as healthy.
- If port 3000 is taken, set `APP_PORT` in `.env` and the same port in `BETTER_AUTH_URL`.

## Deployment (Vercel and Neon)

Production: <https://privatesession-three.vercel.app/> (synthetic data only).

`vercel.json` runs `npm run build:vercel`: `prisma migrate deploy` over the direct connection (`DATABASE_URL_UNPOOLED`), then `scripts/prepare-release.ts` (adds the public templates when the catalogue is empty, and the first accounts while `BOOTSTRAP_*` is set), then `next build`. Previews need Neon preview branching, because their build also runs migrations. Production uses its own secrets; each environment has its own active key in `lib/crypto/review-keys.json`. Dependabot branches are not deployed.

## Try the revised workflow

1. Sign in, replace the initial password when prompted, and sign in again. Choose **New meeting** with a synthetic title and code unique within your library.
2. Add sequence `1` with synthetic transcript text. Edit it, reload, and confirm the saved text remains.
3. Open **Edit review**, enter summary/insights/follow-ups, and save. Reload to verify all three sections.
4. Save all review fields empty to clear them. Invalid input leaves current database content unchanged and retains form entries for correction.
5. Stop only your own server and start it again. Saved meetings and unexpired sessions remain. Signing out revokes the session even across subsequent restarts.
6. Confirm segment deletion or full meeting deletion explicitly. Deleting a nonempty meeting using the empty-only action is rejected; confirmed full deletion removes children and parent in one transaction.
7. Visit Upload & Review and select a recording. Metadata validation must not attach media or populate your meeting notes.

Screenshots are taken manually by the student. Historical screenshots are not evidence of this revision.

## Storage, privacy, and cryptography

Manual forms send text to the same-origin server for validation and storage. `MeetingSession` and its related `TranscriptSegment` records persist after restarts. Meeting title/code/creation time and segment ordering are plaintext metadata. Transcript and review content use AES-256-GCM with a fresh 12-byte CSPRNG IV and a 16-byte authentication tag appended to ciphertext, stored as BYTEA.

- Transcript AAD is `meeting-session:v1:transcript-segment:v1:<sessionId>:<sequence>`; existing records remain compatible.
- Review AAD is `meeting-session:v1:meeting-review:v1:<meetingId>`. Its encrypted JSON contains `version: 1`, `summary`, `insights`, and `followUps`; each field permits at most 10,000 characters.
- Since `v0.3` each meeting has its own AES-256 data key (DEK), wrapped with AES-256-GCM under a versioned key-encryption key (KEK) and stored next to the meeting. The KEK can be rotated without re-encrypting transcripts, and one meeting's key can be replaced after a suspected leak (`npm run keys -- rotate-kek`, `rotate-dek <id>`; see [docs/kriptografi/tugas-3.md](docs/kriptografi/tugas-3.md)). All keys are imported as non-exportable.
- Invalid keys, ciphertext, tags, IVs, identities, or review payloads fail closed. An unreadable saved review cannot be edited/cleared silently. Atomic review writes authenticate existing content before replacement.
- Saved reviews carry an Ed25519 signature from the server, re-checked on every read and verifiable offline against the public key registry. This proves the review is unchanged since PrivateSession saved it; it does not prove which person wrote it.
- The server decrypts text for display: this is encryption at rest, not end-to-end encryption. It does not prove consent or prevent replay of older valid ciphertext at the same identity. Backups can retain deleted records.

Authentication uses Better Auth 1.7.31 and persistent PostgreSQL sessions. Its session cookie is HttpOnly, SameSite=Lax, Path=/, Secure in production, with an eight-hour absolute lifetime and no cookie cache or automatic extension. Old demo cookies are rejected. Logout revokes the current session; password changes and deactivation revoke all sessions. Reactivation requires fresh sign-in. Passwords use independently salted scrypt (N=16384, r=16, p=1, 64-byte derived hash, 16-byte random salt); the library applies NFKC normalization. Password hashes and bearer session tokens are sensitive authentication records and must never appear in screenshots, logs, or Git.

Authorization follows one access matrix kept as data in `lib/otorisasi.ts` (deny by default, `boleh()` and `cakupanMeeting()`). Pages, Server Actions, and Route Handlers read identity only through the Data Access Layer in `lib/dal.ts` (`ambilSesi()`, `sesiWajib()`); `proxy.ts` only redirects visitors without a session cookie and is not a security boundary. APIs answer 401 without a valid session, 403 when the role lacks the permission (or the initial password is not yet replaced), and 404 for another user's meeting. `GET /api/v1/pengguna/` is the ADMIN-only account list. The full matrix is in [docs/keamanan.md](docs/keamanan.md).

Members manage only their own meetings and profile. Administrators create members and control member status; they cannot impersonate members, reset existing passwords, assign roles, delete accounts, or bypass ownership. First-login password replacement is server-enforced. Public registration, email changes, email delivery/recovery, and social login are disabled. Account email/name, ownership, role/status and session metadata are plaintext database fields. Authentication is not end-to-end encryption.

Credential requests use the library HTTP handler with same-origin protection and database rate limits (10 sign-in attempts / 10 seconds, 5 password changes / 10 seconds). Counters are kept per client IP on Vercel, whose header cannot be forged, and on a host that sets `TRUSTED_PROXY=1` because its own proxy overwrites `X-Forwarded-For`; anywhere else forwarded-IP headers are ignored and counters are shared. Only sign-in, sign-out, session lookup and password change are exposed under `/api/auth/`; account administration uses protected Server Actions.

No microphone/screen capture, media storage, AI requests, MCP, or client-side storage of meeting text is implemented. Keep the original key and database backup private; never commit `.env.local`, passwords, cookies, or real meeting data.

## Verification commands

| Command                              | Purpose                                                                            |
| ------------------------------------ | ---------------------------------------------------------------------------------- |
| `npm run check`                      | Lint, types, unit tests, formatting                                                |
| `npm test -- tests/crypto`           | Current crypto and retained historical adapter regression tests                    |
| `npm run build`                      | Default production build (Turbopack, Cache Components); needs no database          |
| `npm run build -- --webpack`         | Webpack production build fallback                                                  |
| `npm start`                          | Serve the production build on loopback                                             |
| `npm run db:test`                    | Real CRUD, relationship and transaction checks using isolated synthetic fixtures   |
| `npm run db:verify`                  | Verify expected seed content with the original key in a fresh process              |
| `npm run db:verify -- --seed-twice`  | Compare existing fixture records across repeated seed runs                         |
| `npm run test:e2e`                   | Playwright without a database: public pages only, at three widths                  |
| `npm run e2e`                        | Seed the test database, build, then the full Playwright suite incl. access denials |
| `npm run test:cakupan`               | Unit and database projects with v8 coverage (thresholds: 70% lines, 60% branches)  |
| `npm run uji:semua`                  | Everything: check, test migrations, coverage, build and E2E                        |
| `npm run test:db`                    | Vitest project `integrasi` on the separate `*_test` database (= `test:integrasi`)  |
| `npm run test:run`                   | `npm test` followed by `npm run test:db`                                           |
| `npm run db:test:migrate`            | Apply migrations to the database named in `.env.test`                              |
| `npm run perf:seed`                  | Add 10,000 synthetic meetings to the test database (after `npm run db:uji`)        |
| `npm run perf -- local <label>`      | Lighthouse and INP for the signed-in library on the built app, median of 5 runs    |
| `npm run perf -- production <label>` | The same for three public pages on the production URL                              |

Install Chromium once with `npx playwright install chromium`, then run `npm run e2e` (module 12). It never touches the development database: `playwright.config.ts` loads only `.env.test`, refuses database names that do not end in `_test`, and starts the production build on port 3100 with throwaway data and session keys. The review-signing key is the exception: a production build accepts only the public keys in `lib/crypto/review-keys.json`, so the matching private key still comes from `.env.local`. `npm run db:uji` empties the test database and seeds the synthetic `@uji.local` accounts. Do not run `npm run e2e` and `npm run test:db` at the same time; they share that database.

Run `node scripts/test-meeting-restart.mjs` after building to verify persistence across a restart using its own loopback server and synthetic fixture; it verifies the session and saved text survive restart, then checks that logout/replay remains rejected after another restart and cleans up. See [actual results and limitations](EVALUASI.md). The earlier Next.js 16.4.0 framework vulnerability was resolved by upgrading to Next.js `16.4.5` (`npm audit` on 2026-12-16 reports 0 advisories for `next`); remaining transitive dependency advisories and deployment limitations are tracked in [docs/keamanan.md#limitations-and-residual-risk](docs/keamanan.md#limitations-and-residual-risk).

Run `npm run test:access` for the paired access-control matrix. It uses the owned, separately created `privatesession_auth_rehearsal` database (same local role/connection, separate database name) with current migrations. The user initially creates it in pgAdmin; tests never reset a database. It creates and removes only its own synthetic accounts/meetings. For manual account/cookie evidence, follow [the access test document](security/access-tests.md).

### Test database (`.env.test`)

`npm run test:db` refuses to run unless `.env.test` names a database ending in `_test`; it empties that database before each test. Create it once (for example `createdb -U postgres privatesession_test`), then copy `.env.test.example` to the ignored `.env.test`, set `DATABASE_URL` for that database, `SANDI_UJI` (12-128 characters, E2E accounts only) and `CUACA_API_URL=https://api.open-meteo.invalid/v1/forecast`, and run `npm run db:test:migrate`. A random test-only encryption key is generated when `DATA_ENCRYPTION_KEY` is absent. CI (module 13) has no `.env.test`: `ci.yml` sets the same variables for a throwaway PostgreSQL 18 container and runs every suite.

## Tugas 3 (`v0.3`) evidence

- [Security documentation, OWASP Top 10:2025, test report, and configuration](docs/keamanan.md): authentication, access matrix, OWASP Top 10:2025 risk/mitigation table, verified security test report, API endpoint test traceability, configuration, and residual risks.
- [OpenAPI 3.1 contract](docs/api/openapi.yaml) and [rendered Redocly API reference](docs/api/index.html): all 14 `/api/v1/` operations, schemas, RFC 9457 Problem Details, and cookie security scheme.
- Verification commands: `npm run check` (ESLint, TypeScript, 238 unit tests, Prettier), `npm run test:db` (76 PostgreSQL integration, unauthorized-access and Kripto tests against `.env.test`), `npm run test:run` (both suites), `npm run test:e2e`, and `npx @redocly/cli lint docs/api/openapi.yaml --config redocly.yaml`.

### Kripto Tugas 3 (`v0.3`)

- **Design, key-roles table, lifecycle, and scenario evidence:** [docs/kriptografi/tugas-3.md](docs/kriptografi/tugas-3.md) (Part A Ed25519 review signatures + Part B KEK → DEK envelope encryption) and [KEPUTUSAN.md](KEPUTUSAN.md) (`ADR-009`, `ADR-010`).
- **Public key registry:** [`lib/crypto/review-keys.json`](lib/crypto/review-keys.json) (served at `GET /api/v1/review-keys/`; active key `rsk-20261216-938127`, compare its `SHA256:` fingerprint out of band).
- **Key setup and lifecycle CLI** (never prints secrets; restart the app after changing env keys):
  ```powershell
  npm run keys -- kek:new .env.local
  npm run keys -- sign:new .env.local
  npm run keys -- migrate
  npm run keys -- status
  ```
- **Offline review verification** (requires no account, database, or secret; exits `0` only on `VERIFIED`):
  ```powershell
  npm run review:verify -- <meeting-N-signed-review.json>
  ```

## Tugas 2 test evidence

- [PemWeb CRUD and validation results](docs/testing/pemweb-tugas-2.md): eight CRUD scenarios, two relationship scenarios, three Zod rejection cases, and links to the student's screenshots. Database and browser results are distinguished from visible UI evidence.
- [Cryptography scenario and result matrix](docs/testing/crypto-tugas-2.md): current transcript/review protection, tampering and wrong-key rejection, IV/AAD tests, no-write checks, and a dated focused test run.

These documents describe the current working revision. The final commit and `v0.2` tag remain the student's responsibility.

## Source and historical submissions

`app/` holds routes/actions, `components/` shared UI, `lib/meetings/` validation/repositories, `lib/auth/` authentication and authorization, `lib/crypto/` encryption helpers, and `prisma/` schema/migrations/seed. `security/` holds the KKS work: Tugas 1–2 baseline and hardening, access-control evidence in [security/access-tests.md](security/access-tests.md), and the Tugas 3 network, data, detection and incident-response evidence indexed in [security/README.md](security/README.md).

The [Module 4](docs/praktikum/modul-04.md), [Module 5](docs/praktikum/modul-05.md), and [Module 6](docs/praktikum/modul-06.md) documents and student screenshots are historical submissions. Their demo routes and code references describe those revisions, not today's interface. Use Git history (`e170f42`, `5ca0b5f`, `a91cbc0`) when reproducing them. Submitted tags remain unchanged. Retained demo crypto helpers/fixtures are regression-only and are not imported by the current UI.

See [requirements](docs/kebutuhan.md), [architecture](docs/arsitektur.md), [traceability](docs/keterlacakan.md), [decisions](KEPUTUSAN.md), and [AI log](AI_LOG.md). The user controls all Git publication and the `v0.3` / `sec-0.3` tagging.

## License

[MIT](LICENSE). Third-party packages and data are listed in [ATTRIBUTION.md](ATTRIBUTION.md), and changes per version in [CHANGELOG.md](CHANGELOG.md).
