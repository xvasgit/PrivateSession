# Kriptografi Tugas 3 — Public-Key Review Signing and Envelope Key Management

This document covers Kriptografi Tugas 3 (`v0.3`) for PrivateSession:

- **Part A (Public-key cryptography in the main flow):** Ed25519 digital signatures on saved meeting reviews, re-verified on every read, exported fail-closed, and verifiable offline against a public key registry.
- **Part B (Cryptographic feature and key lifecycle):** Per-meeting AES-256-GCM data-encryption keys (DEKs) wrapped under a versioned key-encryption key (KEK) ring, with migration, KEK rotation, revocation by removal, and per-meeting compromise rotation.

Design decisions comparing alternatives, consequences, and review triggers are recorded in [`KEPUTUSAN.md`](../../KEPUTUSAN.md) (`ADR-009` and `ADR-010`).

> **Current key state (2026-12-16):** No private key or KEK is committed to Git. The operator generated the keys with `npm run keys -- kek:new .env.local` and `npm run keys -- sign:new .env.local`; the private halves live only in the ignored `.env.local`. `lib/crypto/review-keys.json` holds one public key: `rsk-20261216-938127`, status `active`, fingerprint `SHA256:810abd378efe51a5529f6a5b28effa90234232ff4197c9d6ac0ae5a211ac18fb`. All test results below use throwaway test keys and synthetic meeting text. Section 7.3 records the operator setup on the development database.

---

## 1. Problem, Users, and Threats

### 1.1 Part A — Verifiable Offline Meeting Reviews (Ed25519)

- **Users served:** Meeting owners (students, researchers, or team members) who export a finalized manual review (`summary`, `insights`, `followUps`) for a supervisor, meeting participants, or a thesis appendix, plus third-party recipients who verify the exported JSON offline without a PrivateSession account.
- **Problem:** Prior to `v0.3`, reviews were protected at rest with AES-256-GCM (`ADR-007`), which only protects database storage. Once exported, the plaintext JSON carried no cryptographic proof of origin or integrity. Using a symmetric MAC (HMAC) would require sharing a secret with verifiers, enabling any verifier to forge arbitrary reviews.
- **Threats addressed:**
  1. **Post-export tampering:** modifying any field of an exported review after issuance.
  2. **Signature transplantation / replay across context:** moving a genuine signature from one meeting or owner to another meeting or owner.
  3. **Key substitution / forgery:** signing a fake review with an attacker's key pair while claiming a registered `keyId`.
  4. **Use of retired or compromised keys:** accepting signatures from a revoked signing key, or signatures back-dated/post-dated after a key's `retiredAt` timestamp.
  5. **Silent degradation on corrupted storage:** exporting or displaying a tampered stored signature as valid instead of failing closed.

### 1.2 Part B — Per-Meeting Envelope Encryption and Key Lifecycle (KEK → DEK)

- **Users served:** Meeting owners protecting confidential transcripts and reviews at rest, and the application operator responsible for routine key rotation, legacy migration, and compromise recovery.
- **Problem:** Prior to `v0.3`, every meeting shared one static `DATA_ENCRYPTION_KEY` (`ADR-005`–`ADR-007`). Rotating that key forced decrypting and re-encrypting every transcript segment and review in PostgreSQL, and a single key leak exposed the entire database.
- **Threats addressed:**
  1. **Expensive or stalled key rotation:** inability to rotate the master key quickly without touching every stored ciphertext row.
  2. **Database-wide blast radius:** exposure of one meeting's data key compromising all other meetings.
  3. **Cross-meeting key swapping in the database:** an attacker with database write access copying `dekWrapped`/`dekIv` from one `MeetingSession` row into another.
  4. **Continued access via retired or leaked KEKs:** old wrapped keys remaining usable after key retirement, or silent fallback on misconfigured env variables.
  5. **Partial/corrupted key state:** half-written key columns (`dekWrapped`, `dekIv`, `dekKekId`) or absent KEKs leaking ciphertext or silently falling back to the legacy key.

---

## 2. Mechanism

### 2.1 Part A — Ed25519 Signed Reviews

- **Algorithm and parameters:** Ed25519 (RFC 8032, FIPS 186-5) via Node.js 24 Web Crypto (`crypto.subtle`), with 32-byte public keys (43-char base64url) and 64-byte deterministic signatures (86-char base64url). Pure cryptographic logic lives in [`lib/crypto/review-signature.ts`](../../lib/crypto/review-signature.ts); server env loading and row binding live in [`lib/crypto/review-signing.server.ts`](../../lib/crypto/review-signing.server.ts).
- **Canonical signed statement:** `reviewDigest()` (`lib/crypto/review-signature.ts:80-91`) hashes a fixed-key-order JSON serialization of `{summary, insights, followUps}` with SHA-256. `signingInput()` (`lib/crypto/review-signature.ts:94-106`) prepends the domain separator `privatesession/review-signature/v1\n` to a strict, fixed-order JSON payload `{v: 1, purpose: "privatesession.meeting-review", meetingId, ownerId, reviewSha256, signedAt, keyId}`.
- **Main-flow save (`saveReview`):** The UI Server Action `saveMeetingCommand` (`app/meetings/actions.ts:53-58`) calls `mutateMeeting` (`lib/meetings/repository.ts:82-116`) with `meetingCrypto` (`lib/crypto/meeting-crypto.server.ts:7-11`). Inside a `FOR UPDATE` row-locked transaction, the server authenticates any existing encrypted review, seals the new review with the meeting's cipher, and signs it via `signReview()` (`lib/crypto/review-signature.ts:148-180`) in the same `MeetingSession` update. `signReview()` refuses to sign unless the key is listed as `active` in the public registry with a matching public half (`lib/crypto/review-signature.ts:158-164`). Saving an all-empty review clears both ciphertext and signature columns together (`NO_REVIEW`, `lib/meetings/repository.ts:38-44,102-115`).
- **Read-time re-verification and UI badge:** Both `GET /api/v1/meetings/[id]/` (`app/api/v1/meetings/[id]/route.ts:81-85`) and the meeting detail page (`app/meetings/[id]/page.tsx:78-81`) call `verifyStoredReview()` (`lib/crypto/review-signing.server.ts:86-97`) on every read. `verifyReview()` (`lib/crypto/review-signature.ts:187-236`) never throws on untrusted input and returns one of `"verified"`, `"invalid"`, `"unknown-key"`, or `"revoked-key"` (plus `"unsigned"` when signature columns are null). Signatures from a `revoked` key always return `"revoked-key"` (`line 204`); signatures from a `retired` key verify only when `signedAt <= retiredAt` (`lines 206-210`). `ReviewSignatureBadge` (`components/meetings/review-signature-badge.tsx:4-53`) displays key ID, timestamp, `SHA256:` fingerprint, and download link when `verified`, or a `role="alert"` warning otherwise.
- **Fail-closed export and offline verification:**
  - `GET /api/v1/meetings/[id]/review/signed/` (`app/api/v1/meetings/[id]/review/signed/route.ts:24-88`) requires `meeting:baca` and `cakupanMeeting(auth.pengguna)` (`404` for foreign meetings), decrypts the review, re-verifies the signature, and fails closed with HTTP `409 Conflict` whenever the review is absent, unreadable, unsigned, or fails verification (`lines 39-59`). Only a currently `verified` review is returned as `attachment; filename="meeting-<id>-signed-review.json"` with `Cache-Control: no-store`.
  - `GET /api/v1/review-keys/` (`app/api/v1/review-keys/route.ts:8-13`) publishes the public registry (`lib/crypto/review-keys.json`) without authentication.
  - `scripts/verify-review.ts:17-73` (`npm run review:verify -- <file> [registry.json]`) validates the export schema, re-hashes `review`, checks the Ed25519 signature against the registry, prints the key ID, timestamp, status, and `SHA256:` fingerprint, and exits `0` only on `"verified"` (`1` otherwise).

### 2.2 Part B — Per-Meeting Envelope Encryption (KEK → DEK)

- **Schema:** Additive migration [`prisma/migrations/20261216142756_kripto_envelope_and_review_signature/migration.sql`](../../prisma/migrations/20261216142756_kripto_envelope_and_review_signature/migration.sql) adds nullable columns `dekWrapped` (`BYTEA`), `dekIv` (`BYTEA`), and `dekKekId` (`TEXT`) alongside `reviewSignature`, `reviewSignedAt`, and `reviewSigningKeyId` on `MeetingSession` (`prisma/schema.prisma:19-28`).
- **KEK ring parsing:** `parseKekRing()` (`lib/crypto/envelope.ts:40-77`) parses `DATA_KEKS` (`id:base64,...`) and `DATA_KEK_ACTIVE`, rejecting missing values, duplicate IDs, invalid IDs (`^[a-z][a-z0-9-]{2,39}$`), non-32-byte or non-canonical Base64 values, and an active ID absent from the ring. Each KEK is imported as a non-extractable `AES-GCM` `CryptoKey` restricted to `["wrapKey", "unwrapKey"]`, and raw key bytes are zeroed in `finally` (`lines 61-72`).
- **DEK generation and wrapping:** On every meeting creation path, the UI Server Action via `mutateMeeting` (`lib/meetings/repository.ts:151-166`, invoked by `app/meetings/actions.ts:53-58`) and the REST API `POST /api/v1/meetings/` (`app/api/v1/meetings/route.ts:115-138`, which answers `503` and creates nothing if the KEK ring is missing, `route.ts:169-175`), `newMeetingKey(row.id)` -> `newWrappedDek()` (`lib/crypto/envelope.ts:108-119`) generates a fresh CSPRNG 256-bit AES-GCM DEK and wraps it immediately under `DATA_KEK_ACTIVE` using AES-256-GCM, a fresh 96-bit CSPRNG IV (`dekIv`, 12 bytes), and AAD `meeting-dek:v1:<meetingId>:<kekId>` (`lib/crypto/envelope.ts:80-105`), producing a 48-byte `dekWrapped` (32-byte key + 16-byte GCM tag). If key setup fails, the transaction rolls back and no meeting is created.
- **Unwrapping and per-meeting cipher binding:** `unwrapDek()` (`lib/crypto/envelope.ts:121-155`) looks up `dekKekId` in the ring, verifies the 12-byte IV and AAD `meeting-dek:v1:<meetingId>:<kekId>`, returns a **non-extractable** `AES-GCM` `CryptoKey` with `["encrypt", "decrypt"]`, and fails closed on any mismatch with a single generic error (`"The meeting key could not be unwrapped."`, `lines 30-33`). `cipherForMeeting()` (`lib/crypto/meeting-cipher.ts:68-96`) binds `sealTranscript`, `openTranscript`, `sealReview`, and `openReview` to one `meetingId` (`lines 50-55`), rejects half-written key columns (`"Incomplete meeting key."`, `lines 72-95`), and supports pre-envelope rows (`dekWrapped`, `dekIv`, `dekKekId` all null) via `DATA_ENCRYPTION_KEY` until migrated.
- **Transcript and review encryption under the DEK:** Existing AES-256-GCM adapters (`lib/crypto/transcript-encryption.ts`, `lib/crypto/review-encryption.ts`) run unchanged with the unwrapped per-meeting DEK, preserving their context-bound AADs (`transcript-segment:v1:<sessionId>:<sequence>` and `meeting-review:v1:<meetingId>`).
- **Combined Part A + Part B synergy:** Because Ed25519 signs `reviewSha256` (the digest of the canonical plaintext review) rather than ciphertext bytes, migrating legacy rows (`migrate`), rotating KEKs (`rotate-kek`), and rotating a single meeting's DEK (`rotate-dek`) all keep existing review signatures `verified` (verified by `I-B5`).

---

## 3. Key Roles Table (Rubric A2)

| Key                                                                             | Algorithm / size                                                                                   | Created by                                                                                                                               | Held by                                                                                                                                    | Purpose                                                                                                                               | Stored where                                                                                                            | Rotation / revocation                                                                                                                                              |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Ed25519 signing private key** (`REVIEW_SIGNING_KEY`, `REVIEW_SIGNING_KEY_ID`) | Ed25519 (RFC 8032 / FIPS 186-5), PKCS#8 Base64 (32-byte seed)                                      | Operator via `npm run keys -- sign:new .env.local` (`scripts/keys.ts:143-175`, Web Crypto CSPRNG)                                        | PrivateSession server process only (`lib/crypto/review-signing.server.ts:29-36`, non-extractable after import)                             | Sign canonical review payload on `saveReview` (`lib/meetings/repository.ts:105-109`)                                                  | Git-ignored `.env.local` (never committed; never printed by CLI)                                                        | Rotate via `sign:new` (prior key → `retired` with `retiredAt`); revoke on leak via `sign:revoke <key-id>` (`revoked` rejects all signatures); restart app          |
| **Ed25519 signing public key**                                                  | Ed25519 raw public key, 32 bytes (43-char base64url) + `SHA256:` fingerprint                       | Operator via `npm run keys -- sign:new .env.local` (`scripts/keys.ts:152-165`)                                                           | Public: app server, Git repository, and any offline verifier                                                                               | Verify stored reviews on read/export and exported JSON offline (`lib/crypto/review-signature.ts:187-236`, `scripts/verify-review.ts`) | Committed `lib/crypto/review-keys.json` (active key `rsk-20261216-938127`) and served at `GET /api/v1/review-keys/` | Status transitions in `review-keys.json`: `active` → `retired` (verifies `signedAt <= retiredAt`) or `revoked` (fails closed as `revoked-key`)                     |
| **KEK (Key-Encryption Key)** (`DATA_KEKS`, `DATA_KEK_ACTIVE`)                   | AES-256-GCM (256-bit / 32-byte raw key, canonical Base64)                                          | Operator via `npm run keys -- kek:new .env.local` (`lib/crypto/envelope.ts:172-186`, CSPRNG)                                             | PrivateSession server process and operator CLI (`lib/crypto/transcript-encryption.server.ts:10-22`, non-extractable `wrapKey`/`unwrapKey`) | Wrap new per-meeting DEKs (`newWrappedDek`), unwrap DEKs on read/write (`unwrapDek`), re-wrap DEKs on rotation (`rewrapDek`)          | Git-ignored `.env.local` outside PostgreSQL (versioned ring `id:base64,...`)                                            | Rotate via `kek:new` → restart → `rotate-kek` (0 transcript bytes rewritten); revoke by removal via `kek:retire <env> <id>` once 0 meetings reference it → restart |
| **Per-meeting DEK (wrapped)**                                                   | AES-256-GCM (256-bit / 32-byte key; stored as 48-byte `dekWrapped` + 12-byte `dekIv` + `dekKekId`) | Server inside `createMeeting` transaction (`lib/meetings/repository.ts:160-164`) or CLI (`migrate` / `rotate-dek`) via Web Crypto CSPRNG | Database stores ciphertext wrap only; server holds non-extractable unwrapped `CryptoKey` transiently in memory                             | Encrypt/decrypt one meeting's `TranscriptSegment` rows and `MeetingSession` review with meeting-bound AAD                             | PostgreSQL `MeetingSession` columns `dekWrapped`, `dekIv`, `dekKekId` (AAD `meeting-dek:v1:<meetingId>:<kekId>`)        | Routine KEK change re-wraps DEK (`rotate-kek`); suspected DEK leak replaced via `npm run keys -- rotate-dek <meeting-id>` (re-encrypts only that meeting)          |
| **Legacy `DATA_ENCRYPTION_KEY`**                                                | AES-256-GCM (256-bit / 32-byte raw key, canonical Base64)                                          | Operator (pre-Tugas 3, `ADR-005`)                                                                                                        | Server process and `migrate` CLI only while legacy rows exist (`lib/crypto/transcript-encryption.server.ts:18-20`)                         | Backward-compatible decrypt/encrypt of pre-envelope rows (`dekKekId IS NULL`) until migrated                                          | Git-ignored `.env.local` (retain recovery copy outside Git until migration completes)                                   | Retired by running `npm run keys -- migrate`, confirming `legacy meetings: 0` via `status`, then removing `DATA_ENCRYPTION_KEY` from `.env.local`                  |
| **`BETTER_AUTH_SECRET`** _(out of scope for Kripto Tugas 3)_                    | High-entropy symmetric secret (≥ 32 chars, 48-byte CSPRNG Base64 recommended)                      | Operator (`ADR-008`)                                                                                                                     | Better Auth server runtime (`lib/auth/core.ts`)                                                                                            | Sign/verify Better Auth session cookies; strictly separated from content-encryption and review-signing keys                           | Git-ignored `.env.local`                                                                                                | Out of scope for Kripto Tugas 3; replacing it invalidates active Better Auth cookies                                                                               |

---

## 4. Data-Flow Diagrams (Rubric A2)

### 4.1 Part A — Review Save, Read Re-Verification, Fail-Closed Export, and Offline Verification

```mermaid
flowchart LR
  Owner["Owner (Browser UI)"] -->|"saveReview form"| Action["Server Action + mutateMeeting<br/>(lib/meetings/repository.ts)"]
  Action -->|"1. Lock row & open prior review"| Cipher["meetingCipher (DEK)"]
  Action -->|"2. Seal review (AES-256-GCM)"| Cipher
  Action -->|"3. SHA-256 canonical review + Ed25519 sign<br/>(active key in REVIEW_SIGNING_KEY)"| Signer["signStoredReview<br/>(lib/crypto/review-signing.server.ts)"]
  Cipher --> DB[("PostgreSQL MeetingSession<br/>reviewCiphertext, reviewIv,<br/>reviewSignature, reviewSignedAt, reviewSigningKeyId")]
  Signer --> DB

  DB -->|"Read (GET /api/v1/meetings/{id}/<br/>or /meetings/{id}/)"| ReadVerify["Decrypt + verifyStoredReview<br/>against review-keys.json"]
  ReadVerify -->|"verified / alert"| Badge["ReviewSignatureBadge<br/>(keyId, signedAt, fingerprint)"]

  DB -->|"Owner export<br/>GET /api/v1/meetings/{id}/review/signed/"| ExportGate{"Decrypt & verify<br/>== verified?"}
  ExportGate -->|"No (fail closed)"| Err409["HTTP 409 Conflict<br/>(no review exported)"]
  ExportGate -->|"Yes"| Bundle["meeting-N-signed-review.json<br/>(review + attestation + fingerprint)"]

  Registry["Committed lib/crypto/review-keys.json<br/>(also GET /api/v1/review-keys/)"] --> Offline["Offline Verifier<br/>npm run review:verify -- file"]
  Bundle --> Offline
  Offline -->|"Compare SHA256 fingerprint<br/>out-of-band"| Verdict["Exit 0: VERIFIED<br/>Exit 1: NOT VERIFIED"]
```

### 4.2 Part B — Meeting Creation, DEK Wrapping, Data Access, and Zero-Re-Encryption KEK Rotation

```mermaid
flowchart TD
  Env["Ignored .env.local<br/>DATA_KEKS + DATA_KEK_ACTIVE"] -->|"parseKekRing (non-extractable)"| Ring["KEK Ring in server/CLI memory<br/>(lib/crypto/envelope.ts)"]

  Create["createMeeting transaction<br/>(lib/meetings/repository.ts)"] -->|"CSPRNG 256-bit DEK"| NewDek["newWrappedDek(ring, meetingId)<br/>AES-256-GCM + 96-bit IV<br/>AAD: meeting-dek:v1:meetingId:kekId"]
  Ring --> NewDek
  NewDek -->|"48 B dekWrapped + 12 B dekIv + dekKekId"| DB[("PostgreSQL<br/>MeetingSession + TranscriptSegment")]

  DB -->|"Read/write segment or review"| Unwrap["unwrapDek -> non-extractable DEK<br/>(fails closed on mismatch/missing KEK)"]
  Ring --> Unwrap
  Unwrap -->|"Bound to one meetingId"| DataCipher["cipherForMeeting<br/>AES-256-GCM segments & review"]

  Rotate["npm run keys -- rotate-kek<br/>(lib/meetings/key-rotation.ts)"] -->|"Per-meeting FOR UPDATE<br/>rewrapDek under DATA_KEK_ACTIVE"| DB
  Ring --> Rotate
  Rotate -.->|"0 transcript ciphertext bytes modified"| DB
```

---

## 5. Public-Key Authenticity (Rubric A2)

Public-key verification is only trustworthy if the verifier knows the public key genuinely belongs to PrivateSession rather than an attacker who generated their own key pair and bundled it with a forged JSON file. PrivateSession establishes public-key authenticity through three layers, with one explicit lab limitation:

1. **Committed, schema-validated key registry (`lib/crypto/review-keys.json`):** Every signing key entry generated by `npm run keys -- sign:new .env.local` is written to `lib/crypto/review-keys.json` with `keyId`, `algorithm: "Ed25519"`, 32-byte `publicKey` (base64url), deterministic `fingerprint` (`SHA256:<64 hex>` over the raw 32-byte public key via `fingerprintOf()` at `lib/crypto/review-signature.ts:74-77`), `status` (`active`, `retired`, or `revoked`), and ISO-8601 lifecycle timestamps. Currently `lib/crypto/review-keys.json` contains one entry: `rsk-20261216-938127` (`active`, created `2026-12-16T15:08:38Z`, fingerprint `SHA256:810abd378efe51a5529f6a5b28effa90234232ff4197c9d6ac0ae5a211ac18fb`).
2. **Server-side consistency guard + public endpoint:** `signReview()` (`lib/crypto/review-signature.ts:158-164`) checks that the configured private key's derived public half matches an `active` entry in `lib/crypto/review-keys.json` before emitting any signature. `GET /api/v1/review-keys/` (`app/api/v1/review-keys/route.ts:8-13`) serves the same registry publicly (`Cache-Control: no-store`) so verifiers without a Git checkout can retrieve it.
3. **Out-of-band fingerprint comparison:** The `SHA256:` fingerprint is displayed in three places: CLI output when `sign:new` runs (`scripts/keys.ts:172`), the authenticated meeting page badge (`components/meetings/review-signature-badge.tsx:25-27`), and `scripts/verify-review.ts:63` during offline verification. A third party verifies authenticity by comparing the printed `SHA256:` fingerprint against an out-of-band reference (for example, the project's signed release tag `v0.3`, repository commit history, or the course submission text).
4. **Explicit limitation (no CA):** This local lab does not operate an X.509 Certificate Authority, CRL/OCSP responder, or public transparency log. If an attacker could simultaneously compromise the running server and modify the verifier's copy of `review-keys.json`, an unverified fingerprint would not stop substitution. Out-of-band fingerprint pinning mitigates this in the lab; migrating to X.509 certificates or a transparency log is a documented review trigger in `ADR-009`.

---

## 6. Key Lifecycle and Compromise Runbooks (Rubric B3)

All lifecycle operations are implemented in [`lib/meetings/key-rotation.ts`](../../lib/meetings/key-rotation.ts) and exposed through [`scripts/keys.ts`](../../scripts/keys.ts) (`npm run keys -- <command>`). The CLI never prints secret key material — only key IDs, `SHA256:` fingerprints, and meeting/segment counts (`scripts/keys.ts:3,113,170-173,203-221`) — and rejects any env path other than a git-ignored `.env*` file (refusing `.env.example`, `scripts/keys.ts:43-53`).

### 6.1 Generation and Storage

- **CSPRNG generation:** KEKs (`generateKekMaterial`, `lib/crypto/envelope.ts:172-186`) use `crypto.getRandomValues(new Uint8Array(32))` and unique IDs `kek-YYYYMMDD-<6hex>`. DEKs (`newWrappedDek`, `lib/crypto/envelope.ts:113-117`) use Web Crypto `generateKey("AES-GCM", 256)` and 12-byte CSPRNG IVs. Signing key pairs (`scripts/keys.ts:145-155`) use Web Crypto `generateKey("Ed25519")` with IDs `rsk-YYYYMMDD-<6hex>`.
- **Memory hygiene:** Temporary raw key byte buffers are zeroed in `finally` blocks (`lib/crypto/envelope.ts:71,184`, `lib/crypto/review-signature.ts:134`, `scripts/keys.ts:168`). Imported KEKs, unwrapped DEKs, and the runtime Ed25519 private key are marked `extractable: false`.
- **Storage separation:** `DATA_KEKS`, `DATA_KEK_ACTIVE`, `REVIEW_SIGNING_KEY`, `REVIEW_SIGNING_KEY_ID`, and (until migration completes) `DATA_ENCRYPTION_KEY` live only in git-ignored `.env.local` (and `.env.test` for the test DB). PostgreSQL stores only wrapped DEKs (`dekWrapped`, `dekIv`, `dekKekId`); Git stores only public signing keys in `lib/crypto/review-keys.json`.

### 6.2 Initial Setup and Legacy Migration (Operator Runbook)

A fresh installation starts with no operator keys; they are generated outside Git (done for this repository on 2026-12-16, see Section 7.3):

```powershell
# 1. Generate the first KEK and Ed25519 signing key in ignored .env.local
npm run keys -- kek:new .env.local
npm run keys -- sign:new .env.local

# 2. Commit the updated lib/crypto/review-keys.json (public key + fingerprint only)
# 3. Restart the Next.js app so it loads DATA_KEKS and REVIEW_SIGNING_KEY

# 4. Migrate existing static-key rows to per-meeting DEKs and confirm 0 legacy rows remain
npm run keys -- migrate
npm run keys -- status
```

Once `npm run keys -- status` reports `legacy meetings: 0`, `DATA_ENCRYPTION_KEY` is no longer needed for runtime reads (keep an offline recovery copy only if pre-migration backups remain within retention).

### 6.3 Routine KEK Rotation and Retirement (Revocation by Removal)

```powershell
# 1. Add a new KEK to DATA_KEKS and set DATA_KEK_ACTIVE
npm run keys -- kek:new .env.local

# 2. Restart the app so new meetings wrap under the new KEK immediately

# 3. Re-wrap every existing meeting's 32-byte DEK (0 transcript/review ciphertext bytes rewritten)
npm run keys -- rotate-kek

# 4. Confirm 0 meetings still reference the old KEK
npm run keys -- status

# 5. Revoke the old KEK by removing it from DATA_KEKS (refused if any meeting still uses it)
npm run keys -- kek:retire .env.local <old-kek-id>

# 6. Restart the app to evict the retired KEK from process memory
```

### 6.4 Routine Ed25519 Signing-Key Rotation

```powershell
# 1. Generate a new active Ed25519 key; the prior active key is automatically marked "retired" with retiredAt
npm run keys -- sign:new .env.local

# 2. Commit lib/crypto/review-keys.json and record the new SHA256 fingerprint out-of-band
# 3. Restart the app so subsequent review saves sign with the new key
```

Reviews signed before `retiredAt` remain `"verified"` (with `keyStatus: "retired"` noted in the UI badge and offline verifier); any signature claiming a `signedAt` later than `retiredAt` fails closed as `"invalid"` (`lib/crypto/review-signature.ts:206-210`).

### 6.5 Key-Compromise Runbooks

#### Runbook 1 — Suspected KEK Leak

1. Generate and activate a replacement KEK: `npm run keys -- kek:new .env.local`.
2. Restart the application so all new meetings immediately wrap under the new KEK.
3. Re-wrap every meeting DEK under the new active KEK: `npm run keys -- rotate-kek`.
4. Verify zero meetings remain bound to the leaked KEK: `npm run keys -- status`.
5. Remove the leaked KEK from `DATA_KEKS`: `npm run keys -- kek:retire .env.local <leaked-kek-id>` (any unrotated wrap tied only to it can no longer be unwrapped).
6. Restart the application to clear the leaked KEK from memory.
7. **Post-exposure DEK refresh:** If the attacker may also have copied the PostgreSQL database or a backup while holding the leaked KEK, they could already unwrap the old DEKs. Run `npm run keys -- rotate-dek <meeting-id>` for each affected meeting to re-encrypt current data under fresh DEKs (preventing decryption of future edits), and treat previously exposed plaintext as compromised.

#### Runbook 2 — Suspected Single-Meeting DEK Compromise

1. Run `npm run keys -- rotate-dek <meeting-id>`.
2. `rotateMeetingDek()` (`lib/meetings/key-rotation.ts:122-144`) locks that meeting row (`FOR UPDATE`), generates a new CSPRNG DEK wrapped under `DATA_KEK_ACTIVE`, re-encrypts only that meeting's transcript segments and review, and commits atomically.
3. Verify the meeting still opens cleanly and its review signature remains `"verified"` (because signatures cover plaintext `reviewSha256`, not ciphertext). Other meetings are unaffected.

#### Runbook 3 — Suspected Ed25519 Signing Private Key Leak

1. Immediately revoke the compromised key in the public registry: `npm run keys -- sign:revoke <leaked-key-id>` (`scripts/keys.ts:176-189`). Because a leaked signer could back-date `signedAt`, `verifyReview()` immediately reports `"revoked-key"` for **all** signatures from that key and `GET /api/v1/meetings/[id]/review/signed/` refuses export with HTTP `409`.
2. Generate a replacement key: `npm run keys -- sign:new .env.local`.
3. Commit the updated `lib/crypto/review-keys.json`, publish the revocation and new `SHA256:` fingerprint out-of-band, and restart the application.
4. Notify meeting owners to inspect affected reviews and save them again so the server issues fresh signatures under the new `active` key.

---

## 7. Verification Scenarios and Real Test Outputs (Rubric A3 and B4)

All tests use synthetic data and synthetic ephemeral keys and can be re-run deterministically.

- **Part A unit suite** (executed live on `2026-12-16`, `12 passed (12)` in `542 ms`):
  ```powershell
  npm test -- --reporter=verbose tests/crypto/review-signature.test.ts
  ```
- **Part B unit suite** (executed live on `2026-12-16`, `16 passed (16)` in `488 ms`):
  ```powershell
  npm test -- --reporter=verbose tests/crypto/envelope.test.ts
  ```
- **Part A + B PostgreSQL integration suite** (executed live on `2026-12-16`, `12 passed (12)` in `70.9 s` against isolated `privatesession_test`):
  ```powershell
  npm run test:db -- --reporter=verbose tests/api-db/kripto.test.ts
  ```
- **Full output of the three suites above:** [`bukti-pengujian.txt`](bukti-pengujian.txt) (captured 2026-12-16 23:06–23:08 WIB: `28 passed (28)` unit, `12 passed (12)` database). Per-test timings in the tables below come from the first recorded run and differ slightly from this file.
- **Regression totals (2026-12-16):** `npm run check` passes all `19` unit test files (`238 passed (238)`), ESLint, TypeScript (`tsc --noEmit`), and Prettier. The full 5-file `npm run test:db` suite passes all `76` database integration tests (5 `beforeEach` timeouts in `tests/api-db/aksi-langsung.test.ts` during the single combined run passed `10/10` when re-run in isolation; see Section 9 for the workstation PostgreSQL latency note).

### 7.1 Part A Scenario Table (Rubric A3 — 15 Scenarios, 8 Negative / Fail-Closed)

| ID                                 | Scenario                                                                                                                                                 | Expected                                                                                                                           | Actual                                                                                          | Status | Test                                              |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------- |
| `S-A1`                             | Sign a saved review with an active registered Ed25519 key and verify it                                                                                  | `reviewSha256` matches digest; `verifyReview` returns `status: "verified"` and matching `SHA256:` fingerprint                      | Returned `status: "verified"` with exact registry fingerprint (`34 ms`)                         | Pass   | `tests/crypto/review-signature.test.ts` — `S-A1`  |
| `S-A2` _(negative)_                | Modify review text (`summary`) after signing                                                                                                             | Verification fails closed with `status: "invalid"`                                                                                 | Returned `status: "invalid"` (`2 ms`)                                                           | Pass   | `tests/crypto/review-signature.test.ts` — `S-A2`  |
| `S-A3` _(negative)_                | Move signature to another `meetingId` or `ownerId`, or alter payload `meetingId`                                                                         | All three context-mismatch / payload-edit checks return `status: "invalid"`                                                        | All three assertions returned `status: "invalid"` (`3 ms`)                                      | Pass   | `tests/crypto/review-signature.test.ts` — `S-A3`  |
| `S-A4` _(negative)_                | Forger signs with a different Ed25519 key pair claiming the registered `keyId`                                                                           | Registry public key rejects the forged signature with `status: "invalid"`                                                          | Returned `status: "invalid"` (`4 ms`)                                                           | Pass   | `tests/crypto/review-signature.test.ts` — `S-A4`  |
| `S-A5` _(negative)_                | Verify against an empty registry (unknown key) and against a `revoked` key entry                                                                         | Returns `"unknown-key"` for absent key and `"revoked-key"` for revoked key                                                         | Returned `"unknown-key"` and `"revoked-key"` respectively (`3 ms`)                              | Pass   | `tests/crypto/review-signature.test.ts` — `S-A5`  |
| `S-A6`                             | Key rotation: `retired` key verifies signature dated before `retiredAt` and rejects signature dated after `retiredAt`                                    | Pre-retirement (`2026-12-01`) returns `"verified"`; post-retirement (`2026-12-20`) returns `"invalid"`                             | Pre-retirement `"verified"`, post-retirement `"invalid"` (`3 ms`)                               | Pass   | `tests/crypto/review-signature.test.ts` — `S-A6`  |
| `S-A7` _(negative / fail-closed)_  | Attempt to sign with an unregistered key or a `retired` key                                                                                              | `signReview` refuses and throws `"Review signing key is not active in the public registry."`                                       | Both unregistered and retired signing attempts rejected (`5 ms`)                                | Pass   | `tests/crypto/review-signature.test.ts` — `S-A7`  |
| `S-A8` _(negative, 3 cases)_       | Verify malformed attestations (`undefined`, truncated signature `"AAAA"`, extra unexpected field `x: 1`)                                                 | Strict Zod validation fails closed without throwing; returns `status: "invalid"`                                                   | All 3 parameterized cases returned `status: "invalid"` (`2 ms`, `2 ms`, `1 ms`)                 | Pass   | `tests/crypto/review-signature.test.ts` — `S-A8`  |
| `S-A9` _(negative)_                | Flip 1 bit in the 64-byte Ed25519 signature                                                                                                              | Cryptographic verification fails closed with `status: "invalid"`                                                                   | Returned `status: "invalid"` (`2 ms`)                                                           | Pass   | `tests/crypto/review-signature.test.ts` — `S-A9`  |
| `S-A10` _(negative / fail-closed)_ | Import missing or malformed PKCS#8 signing key                                                                                                           | `importSigningKey` rejects with generic `"Review signing is not configured."`                                                      | Both missing and invalid Base64 inputs rejected with generic error (`2 ms`)                     | Pass   | `tests/crypto/review-signature.test.ts` — `S-A10` |
| `I-A1`                             | Full DB flow: `saveReview` signs review and `GET /api/v1/meetings/[id]/` re-verifies it                                                                  | Row stores 64-byte `reviewSignature` + `reviewSigningKeyId`; API returns `reviewSignature.status === "verified"`                   | Stored 64-byte signature; API returned `status: "verified"` (`5086 ms`)                         | Pass   | `tests/api-db/kripto.test.ts` — `I-A1`            |
| `I-A2`                             | Full DB flow: export via `GET /api/v1/meetings/[id]/review/signed/`, fetch `GET /api/v1/review-keys/`, verify offline, then verify tampered export fails | Export returns `200` attachment; offline verify returns `"verified"`; edited summary returns `"invalid"`                           | Returned `200` attachment; offline verify `"verified"`, tampered export `"invalid"` (`4201 ms`) | Pass   | `tests/api-db/kripto.test.ts` — `I-A2`            |
| `I-A3` _(negative)_                | Flip 1 bit of stored `reviewSignature` in PostgreSQL, then read and attempt export                                                                       | `GET /api/v1/meetings/[id]/` flags `reviewSignature.status === "invalid"`; export refuses with HTTP `409` and leaks no review text | Read flagged `"invalid"`; export returned `409` without review summary (`5398 ms`)              | Pass   | `tests/api-db/kripto.test.ts` — `I-A3`            |
| `I-A4` _(negative)_                | Non-owner (`other`) calls `GET /api/v1/meetings/[id]/review/signed/`                                                                                     | Owner scope rejects with HTTP `404`                                                                                                | Returned HTTP `404` (`6585 ms`)                                                                 | Pass   | `tests/api-db/kripto.test.ts` — `I-A4`            |
| `I-A5`                             | Clear review by saving all-empty fields                                                                                                                  | `reviewCiphertext`, `reviewSignature`, `reviewSignedAt`, and `reviewSigningKeyId` all cleared to `null`                            | All four columns equaled `null` (`5131 ms`)                                                     | Pass   | `tests/api-db/kripto.test.ts` — `I-A5`            |

### 7.2 Part B Scenario Table (Rubric B4 — 7 Feature DB Scenarios + 16 Unit Checks)

| ID                              | Scenario                                                                                                                                  | Expected                                                                                                                                          | Actual                                                                                                                                                       | Status | Test                                                                                             |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------ |
| `I-B1`                          | Create two meetings (`KRIPTO-01`, `KRIPTO-02`) via `mutateMeeting`                                                                        | Each meeting gets its own distinct 48-byte `dekWrapped` (32 B key + 16 B tag) and 12-byte `dekIv` under `DATA_KEK_ACTIVE`                         | Both rows had 48-byte distinct `dekWrapped`, 12-byte `dekIv`, active `dekKekId` (`4194 ms`)                                                                  | Pass   | `tests/api-db/kripto.test.ts` — `I-B1`                                                           |
| `I-B1b`                         | Create a meeting via the REST API `POST /api/v1/meetings/` (added during review)                                                          | The API path also stores a 48-byte wrapped DEK under `DATA_KEK_ACTIVE`; missing KEK ring -> `503`, nothing created                                | `201`; row has 48-byte `dekWrapped` and active `dekKekId` (`3897 ms`); `503` path covered by `tests/api/meetings-api.test.ts` | Pass   | `tests/api-db/kripto.test.ts` — `I-B1b`                                                          |
| `I-B2`                          | Encrypt transcript with meeting DEK; read as owner vs. non-owner (`other`)                                                                | Owner receives `status: "ok"` plaintext via `GET /api/v1/meetings/[id]/segments/`; non-owner receives `404`                                       | Owner decrypted `"Transkrip sintetis satu."`; non-owner received `404` (`5418 ms`)                                                                           | Pass   | `tests/api-db/kripto.test.ts` — `I-B2`                                                           |
| `I-B3` _(before/after benefit)_ | Rotate KEK (`rotateKek`) on a meeting with 2 segments and a review, then remove the old KEK                                               | `rotateKek` re-wraps 1 DEK, **0** transcript ciphertext bytes change (`segmentBytes` identical), and meeting still decrypts with only the new KEK | `rewrapped: 1`, `segmentBytes` byte-for-byte identical, segment 2 decrypted under new KEK alone (`14558 ms`)                                                 | Pass   | `tests/api-db/kripto.test.ts` — `I-B3`                                                           |
| `I-B4` _(negative)_             | App process no longer holds the KEK wrapping a meeting's DEK                                                                              | `GET /api/v1/meetings/[id]/segments/` fails closed with `status: "unreadable"`, `content: null`, and leaks no plaintext                           | Returned `200` with `status: "unreadable"`, `content: null`, zero plaintext leaked (`7521 ms`)                                                               | Pass   | `tests/api-db/kripto.test.ts` — `I-B4`                                                           |
| `I-B5` _(compromise response)_  | Rotate one meeting's DEK (`rotateMeetingDek`)                                                                                             | Segment ciphertext changes, meeting decrypts normally, Ed25519 review signature stays `"verified"`, and old DEK fails to open new review          | `segments: 1` re-encrypted, `reviewSignature.status === "verified"`, old DEK rejected (`5439 ms`)                                                            | Pass   | `tests/api-db/kripto.test.ts` — `I-B5`                                                           |
| `I-B6`                          | Migrate a pre-envelope static-key row (`dekKekId: null`) via `migrateLegacyMeetings`                                                      | `legacy` drops from `1` to `0`, 1 segment re-encrypted under new DEK, and segment reads cleanly via API                                           | `meetings: 1, segments: 1`, `legacy: 0`, API returned `"Data lama sintetis."` (`3906 ms`)                                                                    | Pass   | `tests/api-db/kripto.test.ts` — `I-B6`                                                           |
| `U-B1` _(negative, 8 cases)_    | Parse malformed KEK rings (missing ring/active ID, unknown active ID, duplicate ID, short key, non-canonical Base64, bad ID, extra field) | `parseKekRing` fails closed and throws on all 8 invalid inputs                                                                                    | All 8 parameterized cases rejected (`0–4 ms` each)                                                                                                           | Pass   | `tests/crypto/envelope.test.ts` — `KEK ring configuration (fail closed)`                         |
| `U-B2`                          | Generate KEK material (`generateKekMaterial`)                                                                                             | Matches `^kek-\d{8}-[0-9a-f]{6}$`, distinct IDs/values, accepted by `parseKekRing`                                                                | Generated unique valid KEKs accepted by `parseKekRing` (`3 ms`)                                                                                              | Pass   | `tests/crypto/envelope.test.ts` — `generates well-formed, unique KEK material`                   |
| `U-B3`                          | Wrap fresh DEK per call and unwrap                                                                                                        | Distinct ciphertexts, 12-byte IV, unwrapped key `extractable: false` with `["decrypt", "encrypt"]`                                                | Non-extractable DEK verified (`4 ms`)                                                                                                                        | Pass   | `tests/crypto/envelope.test.ts` — `wraps a fresh DEK per meeting...`                             |
| `U-B4` _(negative)_             | Move a wrapped DEK from meeting `7` to meeting `8` (AAD binding)                                                                          | `unwrapDek` rejects with generic `"The meeting key could not be unwrapped."`                                                                      | Rejected with exact generic error (`1 ms`)                                                                                                                   | Pass   | `tests/crypto/envelope.test.ts` — `rejects a wrapped DEK moved to another meeting`               |
| `U-B5` _(negative)_             | Unwrap with wrong KEK, relabelled `dekKekId`, or 1-bit-flipped `dekWrapped`                                                               | All 3 tampering/mismatch cases fail closed                                                                                                        | All 3 rejected (`2 ms`)                                                                                                                                      | Pass   | `tests/crypto/envelope.test.ts` — `rejects a wrong KEK, a relabelled KEK id and tampered bytes`  |
| `U-B6`                          | Unit KEK rotation + revocation by removal                                                                                                 | Ciphertext opens under new KEK alone after `rewrapDek`; unrotated wrap fails once old KEK is removed                                              | Post-rotation decrypt succeeded; old wrap rejected (`4 ms`)                                                                                                  | Pass   | `tests/crypto/envelope.test.ts` — `KEK rotation re-wraps under the new KEK...`                   |
| `U-B7`                          | Per-meeting DEK encrypts/decrypts transcripts and reviews                                                                                 | `cipher.kind === "envelope"`, segment and review round-trip cleanly                                                                               | Round-trip passed (`6 ms`)                                                                                                                                   | Pass   | `tests/crypto/envelope.test.ts` — `encrypts transcripts and reviews under the meeting's own DEK` |
| `U-B8` _(negative)_             | Meeting isolation: meeting 2's DEK attempts to open meeting 1's review or seal meeting 1's segment                                        | Review decryption throws generic error; segment seal throws `"Segment does not belong to this meeting."`                                          | Both cross-meeting operations rejected (`2 ms`)                                                                                                              | Pass   | `tests/crypto/envelope.test.ts` — `isolates meetings...`                                         |
| `U-B9` _(negative)_             | Legacy static-key compatibility + half-written key columns (`dekIv: null`) + missing legacy key                                           | Legacy row opens (`kind: "legacy"`); half-written columns throw `"Incomplete meeting key."`; missing legacy key throws                            | All 3 assertions passed (`1 ms`)                                                                                                                             | Pass   | `tests/crypto/envelope.test.ts` — `keeps legacy rows readable with the static key...`            |

### 7.3 Operator Key Setup on the Development Database (2026-12-16)

Run once on the development database `privatesession_dev`, after a verified backup (`pg_dump`, 9 tables, SHA-256 recorded outside Git):

| Step | Command | Result |
| --- | --- | --- |
| 1 | `npm run keys -- kek:new .env.local` | Active KEK `kek-20261216-27b447` added to the ignored `.env.local` (value never printed) |
| 2 | `npm run keys -- sign:new .env.local` | Ed25519 key `rsk-20261216-938127` added; public half and fingerprint written to `lib/crypto/review-keys.json` |
| 3 | Sign and verify a synthetic review with the configured private key against the committed registry | `verified`: the private key in `.env.local` matches the registered public key |
| 4 | `npm run keys -- migrate` | `Migrated 6 legacy meeting(s), 4 segment(s) re-encrypted.` |
| 5 | `npm run keys -- status` | `legacy meetings: 0`, all 6 meetings under `kek-20261216-27b447` |
| 6 | Open every segment with the KEK ring only (`DATA_ENCRYPTION_KEY` deliberately not loaded) | 4/4 segments decrypted |
| 7 | `npm run db:verify` | Passed |

The development database had no saved reviews at that time, so the first signed review is created during the demonstration.

---

## 8. Before / After Benefit Comparison (Rubric B4)

| Dimension                                    | Before Tugas 3 (`v0.2`)                                                                                                  | After Tugas 3 (`v0.3`)                                                                                                                                                                                             | Measured / Tested Proof                                                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Exported review authenticity & integrity** | No signature; exported review is unverifiable plain JSON                                                                 | 64-byte Ed25519 signature over canonical SHA-256 digest + `meetingId` + `ownerId` + `signedAt` + `keyId`, re-verified on every read and export, verifiable offline with `npm run review:verify`                    | `S-A1`–`S-A10` (12/12), `I-A1`–`I-A5` (5/5); `I-A3` proves tampered stored signature blocks export with `409`                        |
| **Master-key (KEK) rotation cost**           | Replacing `DATA_ENCRYPTION_KEY` requires decrypting and re-encrypting **100%** of stored transcript segments and reviews | `rotate-kek` re-wraps only the 48-byte `dekWrapped` + 12-byte `dekIv` + `dekKekId` per meeting; **0 transcript ciphertext bytes rewritten**                                                                        | `I-B3`: `segmentBytes(id)` before and after `rotateKek` are byte-for-byte identical while old KEK is removed                         |
| **Blast radius of one meeting key leak**     | All meetings share one static key; one leak exposes the entire database                                                  | Each meeting has an independent CSPRNG 256-bit DEK bound by AAD `meeting-dek:v1:<meetingId>:<kekId>`                                                                                                               | `I-B1`, `U-B4`, `U-B8`: distinct wrapped DEKs per meeting; cross-meeting unwrap/decrypt rejected                                     |
| **Key-compromise recovery**                  | No rotation or revocation CLI; manual full-database re-encryption required                                               | Dedicated CLI runbooks: `rotate-dek <id>` re-encrypts only the affected meeting (preserving review signatures); `kek:retire` revokes old KEK wraps; `sign:revoke` invalidates compromised signing keys immediately | `I-B4` (fail closed without KEK), `I-B5` (single-meeting DEK rotation preserves `verified` review signature), `S-A5` (`revoked-key`) |

---

## 9. Assumptions, Security Boundaries, and Limitations (Rubric B1)

1. **Server-side cryptography (trusted server boundary):** Encryption, decryption, and Ed25519 signing execute on the Next.js server during authenticated requests. PrivateSession provides encryption at rest and server-issued review attestation, **not** end-to-end encryption or client-side hardware non-repudiation. A compromised application host or privileged operator with root/process access can read plaintext in memory and sign arbitrary reviews while holding `REVIEW_SIGNING_KEY`.
2. **Environment-held keys, no HSM or external KMS:** `DATA_KEKS` and `REVIEW_SIGNING_KEY` reside in git-ignored `.env.local` protected by host OS permissions rather than a hardware security module or external KMS (HashiCorp Vault / Cloud KMS). Moving KEKs to a KMS is a documented review trigger in `ADR-010`.
3. **Self-signed / repository-managed public key registry:** `lib/crypto/review-keys.json` has no X.509 Certificate Authority or transparency log; verifiers must compare `SHA256:` fingerprints out of band (current key `rsk-20261216-938127`, `SHA256:810abd378efe51a5529f6a5b28effa90234232ff4197c9d6ac0ae5a211ac18fb`).
4. **Process restart required for key changes:** Both `lib/crypto/transcript-encryption.server.ts:10-22` and `lib/crypto/review-signing.server.ts:29-36` cache parsed keys once per process lifetime. Adding a KEK, retiring a KEK, or replacing the signing key requires restarting the application process.
5. **Creation path scope (resolved during review, 2026-12-16):** Both creation paths, the UI Server Action (`app/meetings/actions.ts:53-58` -> `lib/meetings/repository.ts:151-166`) and `POST /api/v1/meetings/` (`app/api/v1/meetings/route.ts:115-138`), now store a wrapped per-meeting DEK inside the create transaction. A code review on 2026-12-16 found that the REST path created DEK-less rows; it was fixed the same day and covered by `I-B1b` (DB) plus a unit test for the `503` no-key case. Only rows created before v0.3 remain legacy until `npm run keys -- migrate`.
6. **Backup retention and crypto-shredding window:** Daily GPG-encrypted PostgreSQL backups (`security/backup-restore.md`) retain historical `dekWrapped` values for up to 14 days, so deleting a meeting row only completes cryptographic shredding after older backups expire or the wrapping KEK is retired.
7. **Server clock trust for `signedAt`:** `retiredAt` enforcement (`lib/crypto/review-signature.ts:206-210`) relies on accurate server time (NTP-synchronized on the KKS lab VM, `security/detection/README.md`).
8. **Known local Windows PostgreSQL workstation latency:** On this Windows workstation, PostgreSQL round-trips on ports roughly `5431–5556` intermittently stall about `300 ms` (TCP retransmits), and the TCP dynamic port range is `1024–65535` instead of the Windows default. Automated DB tests (`npm run test:db`) pass (`76/76` across 5 files; 5 `beforeEach` hook timeouts in `tests/api-db/aksi-langsung.test.ts` during the combined run passed `10/10` in isolation) but execute slowly; CI on Ubuntu is unaffected. This host network issue is under investigation.
