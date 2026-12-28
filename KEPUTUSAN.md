# Engineering & Cryptographic Decisions

## ADR-001 — Shared Static Frontend

Use root Next.js App Router, React, TypeScript, and Tailwind for PAW and future desktop UI reuse. Build as a static export. Avoid server-dependent capture/inference/data storage: privacy-first operations belong on the user's device. Tauri is a candidate; no native shell or model stack is selected. A separate backend/database is not needed for the current Tugas 1 prototype.

## ADR-002 — Authenticated Local Session Encryption

Use standard Web Crypto AES-256-GCM with 128-bit authentication tags, CSPRNG-generated 96-bit nonces, and session-ID AAD. Ciphertext/tag and nonce serialize to hex. Nonce uniqueness per key is mandatory; random generation is appropriate for this limited demo, while production invocation limits/key lifecycle need explicit design.

Authenticated encryption protects confidentiality and detects mutation; encoding/plain hashes alone do not. Standard browser/Node Web Crypto keeps this component portable and avoids custom ciphers. No external crypto dependency is required. See [Web Crypto encryption documentation](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/encrypt).

## ADR-003 — Temporary Demo Keys, Durable Vault Deferred

Generate non-exportable keys per draft in memory; encrypt and authenticate a round trip, then discard the key reference. No key/plaintext persistence or network request occurs. This intentionally demonstrates a component, not a reusable encrypted storage system. Durable key management/recovery, encrypted search, native disk protection, and export authorization must be implemented and tested before real sessions.

Revision note (2026-10-13): these component decisions remain unchanged. The PemWeb revision disconnects encryption from the UI; current pages do not generate draft keys or invoke this workflow. Crypto reintegration is separate future work.

## ADR-004 — Reconnect Prepared Draft and Synthetic Review (2026-10-13)

The later crypto revision supersedes the disconnection status above. Reuse the unchanged AES-GCM helper through a typed workflow adapter and shared client preview. Prepared live drafts contain title/context/mode/source preferences/consent; sample reviews contain only the fixed analysis fixture. Media selection never enters the crypto payload.

Each operation creates a fresh key and kind-prefixed random artifact ID, seals JSON under the existing AAD namespace, decrypts, and compares the exact recovered string before returning only the ID/envelope. Keys are neither displayed nor persisted. API/authentication failures fail closed; unavailable Web Crypto produces a localhost/HTTPS hint. Reset/edit/reprepare invalidates pending UI results.

This meets the basic component integration goal without adding storage or recovery. Visible plaintext and synthetic fixtures remain accessible; it offers no locked-page or persistent-data protection. Real benefit for saved/exported meeting data requires a later durable key lifecycle. Identity, consent, and sharing authorization remain separate mechanisms. Parameters follow the [W3C AES-GCM API definition](https://www.w3.org/TR/2017/REC-WebCryptoAPI-20170126/#aes-gcm).

## ADR-005 — Local Encrypted Transcript Database Foundation (2026-11-02)

Use the student's proposed MeetingSession/TranscriptSegment schema for the Module 6 local PostgreSQL 18 lab. Keep binary ciphertext plus its GCM tag in `contentCiphertext` and the 12-byte nonce in `iv`; do not persist transcript plaintext or encryption keys in these tables. The new adapter reuses the unchanged AES-GCM helper, whose AAD prefix wraps `transcript-segment:v1:<sessionId>:<sequence>`. Preserve numeric session/sequence identity for a stored segment. Existing browser demonstrations retain their per-operation temporary keys.

A dedicated server-only loader imports a persistent 32-byte Base64 lab key from ignored local environment configuration as a non-exportable CryptoKey. Standalone seed/verification entry points import the same key through the pure adapter, without importing Next.js server-only modules. Environment misconfiguration fails closed; no automatic key generation or replacement. Process restart reimports the configured original key. Key rotation/version migration is deferred; all lab records currently use one version-1 format and one configured key. The operator must retain the original key and a protected separate recovery copy.

This is encryption at rest against disclosure of database contents without the key. It does not protect against the running server/operator, plaintext metadata disclosure, or replay of an older valid ciphertext at the same identity. Random IVs suit this small synthetic lab; production key-use limits and nonce lifecycle need a separate design. Decryption failures return a generic message and no plaintext. The prototype has no per-user ownership columns; no database UI or multi-user authorization is claimed by this foundation.

Use a separate manually created shadow database for migrations, upsert seed data without overwriting existing rows, and keep the seed transactional. The foreign key uses Restrict to prepare the subsequent explicit deletion/rollback exercise; that full CRUD/rollback increment is not implemented here. PostgreSQL connections are restricted to the owned loopback lab. The earlier static-export decision describes the historical Tugas 1 baseline; current Next.js runtime and standalone database tooling are the lab execution model.

## ADR-006 — Shared-Account Meeting Lab and Explicit Transactions (2026-11-02)

The approved Module 6 increment adds independent /meetings routes, linked from Upload & Review and the authenticated practicum list. Preserve the two-table design without owner columns and reuse the single synthetic lab account; all people sharing it access the same records. Every page/action verifies the server session. Production ownership requires a separate schema/authentication design.

Persist only manually entered synthetic text. The server encrypts before storing and authenticates/decrypts for authorized rendering; this is at-rest encryption, with plaintext metadata and no protection against the running server/operator. Existing segment parent/sequence are immutable, and text edits receive fresh IVs. Public crypto demonstrations retain their independent ephemeral keys and never process selected media.

Keep onDelete: Restrict. Ordinary deletion demonstrates the constraint; a separate checkbox-confirmed operation deletes children and parent inside an interactive transaction. A deliberate throw exists only in the integration script to prove complete rollback. Safe Prisma errors support duplicate/relationship/stale-form recovery without exposing submitted values. Keep the current migration and original key; no resets or silent key regeneration.

Module 5 request cleanup must retain the shared session/sign-in/proxy infrastructure while this lab depends on it. The technical document follows implementation and manual evidence capture; no automatic screenshots or Git operations are part of this increment.

## ADR-007 — Meeting Library and Encrypted Manual Review (2026-11-05)

Replace the practicum/sample UI with the meeting library, retaining the existing local single-account gate under local-auth and /sign-in. Preserve the cookie/environment names and eight-hour process-local session semantics; no production password-hash, ownership or RBAC claim. Submitted practicum documents and screenshots are historical, while their obsolete routes are removed. Live capture becomes an informational companion page; recording selection still submits metadata only.

Store summary, insights and follow-ups as a single version-1 encrypted JSON review in two nullable MeetingSession BYTEA fields, rather than introducing an unfinished task/workspace model. Both fields must be null or valid-length populated together. Reuse the original external AES-256-GCM key, fresh 12-byte CSPRNG IV, appended 128-bit tag and review-specific AAD `meeting-session:v1:meeting-review:v1:<id>`. Existing transcript ciphertext/AAD remains compatible. Purpose-specific keys/rotation remain deferred and must not silently invalidate existing records.

Review saves lock the parent row inside a transaction and authenticate any previous review before replacement or clearing. Schema-invalid or unauthenticated stored content blocks editing rather than becoming an empty form; text/key/database failures leave prior bytes unchanged. All three fields save together, whitespace-only values normalize to empty, and all-empty clears both encrypted columns. Metadata remains plaintext; the server/operator can decrypt content and valid-ciphertext replay is not prevented. Preserve the original key and protected database backup outside Git.

## ADR-008 — Persistent Accounts and Owner-Scoped Meetings (2026-11-06)

Replace the shared process-local gate with pinned Better Auth 1.7.18, its Prisma adapter and PostgreSQL-backed accounts/sessions. Use the maintained library's salted scrypt password handling and signed HttpOnly/SameSite=Lax cookies, Secure in production, with an absolute eight-hour lifetime. Disable cookie caching and session renewal. Keep the persistent authentication signing secret separate from the unchanged content-encryption key. Logout revokes its session; successful password changes and account deactivation revoke all sessions. Restart preserves valid database sessions. Native credential HTTP endpoints retain database rate limiting; forwarded-IP headers are not trusted in this loopback configuration, so counters share a per-path bucket. Reverse-proxy identity configuration is deferred.

Provision one initial administrator and the synthetic legacy member through an explicit, repeat-safe local script; there is no public registration. Initial credentials require replacement before meeting/admin access. Members update their own display name/password; administrators create members and activate/deactivate them. Email/role changes, impersonation, account deletion and resetting another account's password remain unavailable. Administrators have no private-content bypass. Return sanitized authentication responses without bearer tokens.

Preserve original IDs, relationships, timestamps, ciphertext, IVs, key and migration history. The transactional accounts migration creates a disabled credential-free legacy member, assigns existing meetings explicitly to it, then requires ownership and per-owner code uniqueness. Bootstrap adds credentials separately. Mutations derive identity from the verified session, recheck active status/session/initial-password restrictions inside the transaction, and enforce parent ownership before content operations. Deactivation and mutations lock the relevant user rows. Missing and inaccessible records have the same response. Seed and tests scope lookups/cleanup by owner.

Before development migration, restore the external PostgreSQL dump into the dedicated rehearsal database, rehearse migration rollback and compare original-field checksums. Retain protected local configuration recovery copies outside Git; Windows DPAPI copies depend on the same Windows user and are not portable exports. Bootstrap must preserve existing credentials/status when rerun. Password hashing does not replace AES-GCM and does not make server-readable content end-to-end encrypted. Purpose-separated content keys, Linux/container hardening, dependency remediation and production recovery remain separate work.

## ADR-009 — Ed25519 Signed Meeting Reviews (2026-12-16)

Context: meeting reviews exported outside PrivateSession (for a supervisor, meeting participants, or a thesis appendix) must be verifiable as unaltered and issued by PrivateSession for that specific meeting and owner, without requiring database access or sharing a server secret.

Alternatives compared against five criteria — offline third-party verifiability, misuse resistance, key and signature size, native Node.js 24 Web Crypto support, and clarity for the demonstration:

| Alternative                        | Offline third-party verify               | Misuse resistance                                         | Key / signature size | Node 24 Web Crypto        | Decision                 |
| ---------------------------------- | ---------------------------------------- | --------------------------------------------------------- | -------------------- | ------------------------- | ------------------------ |
| HMAC-SHA256                        | No (verifier holds secret and can forge) | High, but symmetric                                       | 32 B / 32 B          | Yes                       | Rejected                 |
| ECDSA P-256 (FIPS 186-5)           | Yes                                      | Medium (per-signature nonce risk; signature malleability) | 64 B raw / 64 B      | Yes                       | Not chosen               |
| RSA-PSS 3072                       | Yes                                      | Medium (more parameters: hash, salt length)               | 384 B / 384 B        | Yes                       | Not chosen               |
| X.509 PKI / CA                     | Yes (with chain + CRL/OCSP)              | High if operated well                                     | Varies by key        | Partial (no X.509 parser) | Deferred (Final Project) |
| **Ed25519 (RFC 8032, FIPS 186-5)** | **Yes**                                  | **High (deterministic, no per-signature nonce)**          | **32 B / 64 B**      | **Yes**                   | **Chosen**               |

Decision: use Ed25519 via Web Crypto (`lib/crypto/review-signature.ts`, `lib/crypto/review-signing.server.ts`). On every non-empty review save in `mutateMeeting` (`lib/meetings/repository.ts:82-116`), the server authenticates any existing encrypted review, seals the new review, and signs a domain-separated (`privatesession/review-signature/v1\n`) canonical JSON payload binding `{v, purpose, meetingId, ownerId, reviewSha256, signedAt, keyId}` in the same row update; clearing the review clears all signature columns (`NO_REVIEW`). Reads re-verify the stored signature (`app/api/v1/meetings/[id]/route.ts:81-85`, `app/meetings/[id]/page.tsx:78-81`, `components/meetings/review-signature-badge.tsx`). Owner-only export (`app/api/v1/meetings/[id]/review/signed/route.ts:24-88`) fails closed with HTTP `409` whenever decryption or signature verification fails. Public keys and `SHA256:` fingerprints live in the committed registry `lib/crypto/review-keys.json` (served at `GET /api/v1/review-keys/`) and are verified offline by `scripts/verify-review.ts` (`npm run review:verify -- <file>`).

Consequences: the repository must maintain `lib/crypto/review-keys.json` (since 2026-12-16 it holds the active key `rsk-20261216-938127`, created with `npm run keys -- sign:new .env.local`) and publish key fingerprints out of band because there is no CA. Signing refuses any key not marked `active` in the registry (`lib/crypto/review-signature.ts:158-164`). Lifecycle rules distinguish `retired` keys (still verify signatures dated at or before `retiredAt`, reject newer timestamps) from `revoked` keys (report `revoked-key` for all signatures because a leaked key can back-date `signedAt`). Because the signature covers `reviewSha256` over the canonical plaintext review rather than ciphertext, KEK or DEK rotation does not invalidate existing review signatures. The server clock is trusted for `signedAt`, and changing `REVIEW_SIGNING_KEY` / `REVIEW_SIGNING_KEY_ID` requires an application restart (`lib/crypto/review-signing.server.ts:29-36`).

Review triggers: public or multi-organization deployment (adopt X.509 certificates or a transparency log), multi-user review co-signing requiring end-user non-repudiation (move signing keys to client devices/WebAuthn), or any suspected signing-key leak (execute `sign:revoke` then `sign:new`).

Evidence: `tests/crypto/review-signature.test.ts` (12/12 passed: `S-A1` through `S-A10`, including negative cases `S-A2`, `S-A3`, `S-A4`, `S-A5`, `S-A8` [3 malformed inputs], `S-A9`, and fail-closed `S-A7`/`S-A10`) and `tests/api-db/kripto.test.ts` (`I-A1` through `I-A5`, 5/5 passed, including negative fail-closed export rejection `I-A3` and cross-owner refusal `I-A4`).

## ADR-010 — KEK → DEK Envelope Encryption per Meeting (2026-12-16)

Context: ADR-005 through ADR-007 used a single static `DATA_ENCRYPTION_KEY` for all meetings. Owners need to replace the master key during routine rotation or after a suspected leak without decrypting and re-encrypting every transcript in the database, isolate blast radius so one meeting's key leak does not expose others, and revoke a retired or compromised master key by removing it.

Alternatives compared against five criteria — rotation cost, blast radius, crypto-shredding granularity, operational complexity in the local lab, and testability:

| Alternative                                                                 | Rotation cost                                               | Blast radius                                                          | Crypto-shredding granularity | Lab operational complexity        | Decision                 |
| --------------------------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------- | --------------------------------- | ------------------------ |
| Status quo: single static `DATA_ENCRYPTION_KEY`                             | High (re-encrypt every transcript and review)               | Entire database                                                       | None (all-or-nothing)        | Lowest                            | Rejected                 |
| Per-user DEK                                                                | Low (1 wrap per user)                                       | All meetings of that user                                             | Per user only                | Low                               | Not chosen               |
| AES-KW (RFC 3394) wrap instead of AES-GCM                                   | Low (re-wrap DEKs)                                          | Per meeting, but deterministic wrap without AAD allows cross-row swap | Per meeting                  | Low                               | Rejected                 |
| External KMS (Vault / Cloud KMS)                                            | Low                                                         | Per meeting + hardware/service isolation                              | Per meeting                  | High (unavailable in offline lab) | Deferred (Final Project) |
| **Per-meeting DEK wrapped with AES-256-GCM + AAD under versioned KEK ring** | **Low (re-wrap 32-byte DEK; 0 transcript bytes rewritten)** | **Single meeting**                                                    | **Per meeting**              | **Moderate (env ring + CLI)**     | **Chosen**               |

Decision: introduce two-tier envelope encryption (`lib/crypto/envelope.ts`, `lib/crypto/meeting-cipher.ts`, `lib/crypto/transcript-encryption.server.ts`, `lib/meetings/key-rotation.ts`, `scripts/keys.ts`) with additive nullable columns `dekWrapped`, `dekIv`, and `dekKekId` on `MeetingSession` (`prisma/migrations/20261216142756_kripto_envelope_and_review_signature/migration.sql`). KEKs live outside PostgreSQL in ignored runtime env as a versioned ring `DATA_KEKS=id:base64,...` plus `DATA_KEK_ACTIVE` with strict canonical parsing (`lib/crypto/envelope.ts:40-77`). Each new meeting, whether created through the UI Server Action via `mutateMeeting` (`lib/meetings/repository.ts:151-166`) or through `POST /api/v1/meetings/` (which answers `503` and creates nothing when the KEK ring is missing), generates a fresh CSPRNG 256-bit AES-GCM DEK wrapped under the active KEK using AES-256-GCM, a fresh 96-bit random IV, and AAD `meeting-dek:v1:<meetingId>:<kekId>` (`lib/crypto/envelope.ts:80-119`), preventing wrapped-key transplantation across meetings. Unwrapping yields a non-extractable `CryptoKey` (`lib/crypto/envelope.ts:149-155`), and `cipherForMeeting` binds operations to one meeting ID while rejecting half-written key columns (`lib/crypto/meeting-cipher.ts:45-96`). Pre-envelope rows with all three columns null remain readable via `DATA_ENCRYPTION_KEY` until migrated with `npm run keys -- migrate`.

Consequences: adds three key-wrapping columns (and three review-signature columns) to `MeetingSession`; the KEK ring must be available in server runtime env and is cached per process, so KEK updates require an application restart (`lib/crypto/transcript-encryption.server.ts:10-22`); migration, KEK rotation (`rotate-kek`), and single-meeting compromise rotation (`rotate-dek`) execute per meeting inside `FOR UPDATE` row-locked transactions (`lib/meetings/key-rotation.ts:65-144`); `kek:retire` refuses removal while any meeting still references that KEK (`scripts/keys.ts:117-142`); and encrypted PostgreSQL backups retain prior wrapped DEKs, meaning a deleted meeting is only fully crypto-shredded once older backups age out under the 14-day retention window (`security/backup-restore.md`) or the wrapping KEK is retired.

Review triggers: availability of a managed KMS/HSM, growth to multi-tenant or high-user-count deployment where env-held KEKs are insufficient, or any suspected KEK or DEK compromise.

Evidence: `tests/crypto/envelope.test.ts` (16/16 passed: strict ring parsing, AAD cross-meeting rejection, wrong-KEK/tamper rejection, KEK rotation + revocation by removal, meeting isolation, legacy compatibility) and `tests/api-db/kripto.test.ts` (`I-B1`, `I-B1b` and `I-B2` through `I-B6`, 7/7 passed: `I-B1b` verifies that the REST creation path also stores a wrapped DEK; `I-B3` verifies **0 transcript ciphertext bytes rewritten** on KEK rotation while only the 48-byte `dekWrapped`, 12-byte `dekIv`, and `dekKekId` change; `I-B4` verifies fail-closed unreadable response when the KEK is absent; `I-B5` verifies single-meeting DEK rotation re-encrypts that meeting while keeping its review signature `verified`; and `I-B6` verifies legacy static-key migration).

## ADR-011 — Hosted Database Policy and Vercel + Neon Deployment (2026-12-28)

Context: since ADR-006 every database connection had to be on loopback, so the lab could never touch a remote server by accident. The final project needs a public HTTPS deployment, and Docker Compose reaches PostgreSQL by service name.

Decision: deploy on Vercel Hobby with Neon Free. Keep the loopback rule for everything that can delete or rewrite data, and add a second rule for the running application and `prisma migrate deploy`: a remote host is accepted only with TLS. The rule is chosen per Prisma command in `lib/database/lab-config.ts`, so `migrate dev`, `migrate reset` and `db push` are refused on a hosted database by code, not only by habit.

Alternatives: Render with Docker was rejected because the free service sleeps after 15 minutes and migrations would need a separate job. An `ALLOW_REMOTE_DB` switch was rejected because it could stay enabled and would also open the destructive commands.

Consequences: accounts are bootstrapped during the hosted build, so the production connection string is never stored on a laptop. The function region must stay next to the database (`sin1`). Neon suspends after 5 idle minutes, so the first request afterwards is slower. Production keys exist only in Vercel and the student's own backup; losing `DATA_KEKS` makes stored transcripts unreadable.

Evidence: `tests/database/lab-config.test.ts`, `docs/bukti/m13-mutasi.txt`.
