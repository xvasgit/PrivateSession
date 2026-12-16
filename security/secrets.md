# Secrets Management & History Audit (`R-11`)

- **Date:** 2026-12-16 (WIB)
- **Related risk:** `R-11` (`T-11`, Public Repository Secrets Leakage — [risk-register.md](risk-register.md))
- **Policy:** Secret values live exclusively in ignored local files (`.env.local`, `.env.test`) or ephemeral runtime environments. No secret value is ever committed, logged, screenshotted, or quoted in documentation.

## 1. Secret & Configuration Inventory

Names are taken directly from [`.env.example`](../.env.example). No values are stored in Git.

| Variable name              | Category                    | Purpose                                                                                                                                                                        | Storage location                                                                                                             | Generation / provenance                                                                           |
| -------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`             | Secret (credentialed DSN)   | PostgreSQL connection string for application (`privatesession_dev`) or isolated test (`*_test`) database                                                                       | Ignored `.env.local` / `.env.test`                                                                                           | Provisioned locally by the student/operator during PostgreSQL setup                               |
| `SHADOW_DATABASE_URL`      | Secret (credentialed DSN)   | Disposable PostgreSQL shadow database for Prisma migration authoring (`privatesession_shadow`)                                                                                 | Ignored `.env.local`                                                                                                         | Provisioned locally by the student/operator                                                       |
| `DATA_ENCRYPTION_KEY`      | Secret (cryptographic key)  | Persistent Base64-encoded 32-byte AES-256-GCM key for encrypting/decrypting transcripts and reviews (`lib/crypto/transcript-encryption.ts`, `lib/crypto/review-encryption.ts`) | Ignored `.env.local` (auto-generated ephemerally in memory during `test:db` if omitted); protected recovery copy outside Git | Generated locally by the student via Node.js CSPRNG (`crypto.randomBytes(32).toString('base64')`) |
| `BETTER_AUTH_SECRET`       | Secret (signing key)        | Persistent signing secret (≥32 characters) for Better Auth (`lib/auth/server.ts`), strictly separate from `DATA_ENCRYPTION_KEY`                                                | Ignored `.env.local` / `.env.test`                                                                                           | Generated locally by the student via Node.js CSPRNG (`crypto.randomBytes(48).toString('base64')`) |
| `BETTER_AUTH_URL`          | Configuration (non-secret)  | Exact application origin used for `baseURL` and `trustedOrigins` (`lib/auth/core.ts`)                                                                                          | Ignored `.env.local` / `.env.test`                                                                                           | Set by the student/operator for the local or VM origin                                            |
| `BOOTSTRAP_ADMIN_EMAIL`    | Bootstrap input (synthetic) | One-time synthetic email for initial ADMIN provisioning (`scripts/bootstrap-accounts.ts`)                                                                                      | Supplied temporarily in `.env.local`; remove immediately after running `npm run auth:bootstrap`                              | Chosen by the student using synthetic `.invalid` / `@contoh.test` addresses                       |
| `BOOTSTRAP_ADMIN_PASSWORD` | Secret (initial credential) | One-time initial ADMIN password (`12–128` characters) for `scripts/bootstrap-accounts.ts`                                                                                      | Supplied temporarily in `.env.local`; remove immediately after bootstrap; mandatory replacement on first login               | Generated privately by the student                                                                |
| `LEGACY_MEMBER_PASSWORD`   | Secret (initial credential) | One-time initial password (`12–128` characters) for the legacy synthetic member account in `scripts/bootstrap-accounts.ts`                                                     | Supplied temporarily in `.env.local`; remove immediately after bootstrap                                                     | Generated privately by the student                                                                |
| `CUACA_API_URL`            | Configuration (non-secret)  | Keyless Open-Meteo forecast endpoint (`lib/eksternal/cuaca.ts`); pointed at a `.invalid` host in `.env.test`                                                                   | Ignored `.env.local` / `.env.test`                                                                                           | Configured by the student/operator (defaults to Open-Meteo)                                       |
| `CUACA_API_KEY`            | Secret placeholder (unused) | Optional API key slot if a keyed weather provider replaces keyless Open-Meteo in the future                                                                                    | Not populated currently; if adopted, ignored `.env.local` only                                                               | Issued by future external provider (not used today)                                               |

Additionally, the isolated container lab in [`compose.kks.yaml`](../compose.kks.yaml) requires runtime-only shell environment variables (`KKS_POSTGRES_PASSWORD`, `KKS_DB_PASSWORD`, `KKS_DATA_ENCRYPTION_KEY`, `KKS_AUTH_SECRET`) with fail-closed `${VAR:?...}` syntax and no committed default values.

## 2. Controls in Place

1. **`.gitignore` exclusions ([`.gitignore`](../.gitignore) lines 13–23):**
   ```gitignore
   # Local configuration and cryptographic secrets
   .env
   .env.*
   !.env.example
   *.pem
   *.key
   *.p12
   *.pfx
   secrets/
   cookies.txt
   *.cookies.txt
   ```
2. **Secret-free template:** [`.env.example`](../.env.example) contains variable names and comments only, with zero secret values.
3. **Server-only module boundaries:** Eight server modules import `"server-only"` on line 1 (`lib/api/auth.server.ts`, `lib/auth/server.ts`, `lib/auth/session.server.ts`, `lib/crypto/transcript-encryption.server.ts`, `lib/dal.ts`, `lib/eksternal/cuaca.ts`, `lib/prisma.ts`, `lib/templates/catalog.ts`), causing Next.js builds to fail if server secrets, database clients, or key loaders are imported into client components.
4. **Zero `NEXT_PUBLIC_` secrets:** Verified on 2026-12-16 by recursively searching `app/`, `components/`, `lib/`, and `next.config.ts` for `NEXT_PUBLIC_` (0 matches).
5. **Scoped `.gitleaksignore` ([`.gitleaksignore`](../.gitleaksignore)):** Contains exactly **one** fingerprint (`a84b6018a1a90a81d03e4f303b3dfc7145a63a93:docs/praktikum/modul-10.md:generic-api-key:367`) with a justification comment explaining that it is a synthetic `@contoh.test` password inside a rejected `404` sign-up curl documentation example, never a real credential. No broad path or rule suppressions are used.
6. **Automated CI secrets scan ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)):** A dedicated `secrets-scan` job checks out full history (`fetch-depth: 0`) and runs `gitleaks/gitleaks-action@v2` with `GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}` on every push and pull request.

## 3. Gitleaks Audit Evidence (Before / After)

Both runs executed `gitleaks git --redact --report-format json --report-path security/gitleaks.json -v .` using `github.com/zricethezav/gitleaks/v8 v8.30.1` against the full Git history of `meeting-companion/` (`2026-12-16`). Working-tree untracked `.env*` files were never scanned.

| Run    | Commits | Leaks                                                                                     | Exit | Files                                                                                                                                       |
| ------ | ------- | ----------------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| before | 22      | 1 (false positive: `docs/praktikum/modul-10.md:367`, commit `a84b601`, `generic-api-key`) | 1    | [`security/gitleaks-before.json`](gitleaks-before.json), [`security/gitleaks-before-summary.txt`](gitleaks-before-summary.txt)              |
| after  | 22      | 0                                                                                         | 0    | [`security/gitleaks.json`](gitleaks.json), [`security/gitleaks-summary.txt`](gitleaks-summary.txt), [`.gitleaksignore`](../.gitleaksignore) |

`security/gitleaks-before.json` was verified to contain `"Secret": "REDACTED"` with zero unredacted values, and `security/gitleaks.json` contains `[]`.

## 4. Secret Leak Rotation & Incident Procedure

If a real secret is ever committed or exposed:

1. **Assume permanent compromise and revoke/rotate immediately:**
   - `BETTER_AUTH_SECRET`: generate a new 48-byte CSPRNG secret, update local/server env, restart the app, and purge active `Session` rows so all users re-authenticate.
   - `DATABASE_URL` / `SHADOW_DATABASE_URL`: rotate the PostgreSQL role password (`ALTER ROLE ... WITH PASSWORD ...`) and update runtime configuration.
   - `DATA_KEKS` (app `v0.3`): add a new KEK with `npm run keys -- kek:new .env.local`, restart, run `npm run keys -- rotate-kek`, confirm with `status` that no meeting uses the leaked KEK, remove it with `kek:retire`, restart; if the database or a backup may also have been copied, run `rotate-dek <id>` for the affected meetings (runbook in `docs/kriptografi/tugas-3.md` section 6.5).
   - `REVIEW_SIGNING_KEY` (app `v0.3`): `npm run keys -- sign:revoke <key-id>`, then `sign:new .env.local`, commit `lib/crypto/review-keys.json` and publish the new fingerprint.
   - `DATA_ENCRYPTION_KEY` (pre-`v0.3` rows and the lab VM build `03939d3`): set up the KEK ring and run `npm run keys -- migrate`, which moves every legacy meeting to its own DEK, then destroy the compromised key copy.
   - Account passwords or future external API keys: revoke the key at the provider or force password reset (`mustChangePassword = true`) and delete all sessions for the affected account.
2. **Audit impact:** Review application, database, and host logs for unauthorized access between exposure and rotation.
3. **Decide on Git history rewrite:** Evaluate `git filter-repo` only **after** rotation is complete, weighing the disruption to immutable academic milestone tags (`v0.1`, `sec-0.1`, `v0.2`, `sec-0.2`, `v0.3`, `sec-0.3`).
4. **Prevent recurrence:** Verify `.gitignore`, confirm CI `secrets-scan` blocks future leaks, and ensure GitHub push protection is enabled.
5. **Follow the incident playbook:** Coordinate containment, evidence preservation, and post-incident review using the KKS Part B incident response playbooks in [`playbooks/`](playbooks/).

## 5. GitHub Repository Recommendation (User Action)

- **Enable GitHub Secret Scanning and Push Protection** in repository settings (`Settings → Code security` on `xvasgit/PrivateSession`) so accidental secret commits are blocked before reaching the remote.
- **Status:** Pending user action on GitHub; **not** claimed enabled in this document.
