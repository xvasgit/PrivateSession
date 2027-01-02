# AI Usage Log

## 2026-10-13 — Codex Engineering Onboarding

- Tool / Agent: Codex (OpenAI coding agent), Core Software Engineer & Project Structure Maintainer.
- Purpose: Customized contributor initialization, multi-agent role registration, and Tugas 1 shared-repository planning.
- Prompt summary: Create `AGENTS.md` and root `.codex/` storage, read existing Markdown excluding assignment PDFs, preserve other agents' entries, and identify whether all courses can share a repository and its Git root.
- AI output: `AGENTS.md`, `.codex/config.toml`, `.codex/README.md`, `.codex/skills/README.md`, `.codex/monorepo-plan.md`, and additive Codex entries in `RULES.md` and `PROGRESS.md`.
- Changes / interpretation: Distinguished existing documentation from planned source/tooling; proposed conventions where no history exists; retained the current separate Git/scaffolding step.
- Agent verification: Compared the recommendation with all existing course summaries; checked official Codex configuration and skill discovery documentation; checked generated files, guide length, and preservation of existing shared entries. Runtime build/tests are unavailable before scaffolding.
- Human verification / edits: Pending user review; no student verification or implementation execution is claimed.

## 2026-10-13 — Markdown Extension Normalization

- Tool / Agent: Codex, Core Software Engineer & Project Structure Maintainer.
- Purpose / prompt: Explain root `AGENTS.md` placement and change uppercase Markdown extensions to lowercase.
- AI output: Four filename renames; matching course-document heading and monorepo-plan reference edits; appended progress and AI usage entries.
- Verification: Checked official instruction discovery documentation, filename inventory, and references. Preserved course content and historical log entries. No runtime tests were needed for these documentation changes.
- Human verification / edits: Pending user review.

## 2026-10-13 — Meeting Assistant Tugas 1 Foundation

- Tool / Agent: Codex, Core Software Engineer & Project Structure Maintainer.
- User prompt / scope: Initialize one project repository for all three courses' Tugas 1. User selected a consented, privacy-first desktop meeting assistant with on-device processing and encrypted local sessions.
- AI output: Root Git initialization, frontend/routes/components, synthetic fixtures, local Web Crypto AES-GCM component, 15 unit tests, 9 viewport browser checks, build/lint/format tooling, CI, architectural/course evidence documents, and KKS inventory/DFD/12 threats/five risks. Generated screenshots and Lighthouse JSON reports.
- Changes / rationale: Chose static export for future desktop frontend reuse; used standard Web Crypto with CSPRNG and session-bound AAD; kept the actual demo ephemeral and future native features explicitly planned. Preserved other agents' entries and excluded assignment PDFs from inspection.
- Verification / corrections: Lint/typecheck/format/build passed; 15 unit and 9 browser checks passed; all critical tests passed. Fixed an ambiguous E2E alert selector and selected ESLint 9 for current Next.js plugin compatibility. Three desktop Lighthouse Accessibility scores were 100. Production dependency audit reported zero vulnerabilities. See `docs/evidence/verification.md` and `EVALUASI.md`.
- Human verification / edits: Pending user review and oral-defense preparation. No student verification, native capability, hosted CI result, or production-vault security is claimed.

## 2026-10-13 — Static Export Verification Follow-up

- Tool / Agent: Codex, Core Software Engineer & Project Structure Maintainer.
- Purpose: Ensure browser checks exercise the built desktop-compatible static frontend.
- Output: Playwright now starts `npm start`; setup/evidence documentation records build-before-test ordering.
- Verification: 9/9 production-static browser checks passed after the earlier 9/9 development-server run. Initial local commit is `712679c`; human review and hosted publication remain pending.

## 2026-10-13 — Clean Repository Layout Migration

- Tool / Agent: Codex, Core Software Engineer & Project Structure Maintainer.
- User authorization / purpose: Separate Tugas 1 project deliverables from local course/agent instructions; restart local Git with one clean initial commit and preserve a recoverable backup.
- Output: Moved four course summaries and the assignment PDF directory into ignored `instructions/`; excluded agent directories and root guidance/progress; updated active local references and self-contained README collaboration guidance. Retained project code, tests, tooling, documentation, evidence, and this academic AI log.
- Preservation: Old Git metadata and both prior commits remain in a sibling backup outside the repository. Earlier entries and historical commit IDs are retained as an audit trail; those IDs refer to the backed-up original history.
- Verification: SHA-256 equality for all 19 moved files; prior log contents retained; no application/tooling changes; publishable documentation links and ignore boundaries checked. Lint/typecheck/formatting, 15 unit tests, static build, and nine browser checks passed. Windows sandbox build access required approved execution outside the sandbox.
- Human verification / remaining scope: User review pending. No GitHub remote, push, or milestone tag is created by this migration.

## 2026-10-13 — Separate Application Git Root from Agent Workspace

- Tool / Agent: Codex, Core Software Engineer & Project Structure Maintainer.
- User authorization / purpose: Move all application and Tugas 1 deliverables into `meeting-companion/`, keep agent/course material in the outer workspace, delete the obsolete outer Git metadata, and create one fresh inner initial commit.
- Output: Relocated the 65 project files and installed dependencies; removed obsolete local-guidance exclusions; configured Next.js `agentRules: false`; updated active workspace references and standalone/local README commands. Regenerated only disposable build/test caches. No application feature or public interface changed.
- Preservation / history: Course instructions, source, committed evidence, and prior log entries were preserved. Current outer history `30f2323` was deleted as requested; the earlier sibling backup holding the two original commits was left untouched. Historical entries retain their original paths and commit references.
- Verification: Lint/types/formatting, 15 unit tests, static build, and nine browser checks passed from the new app directory. Development returned HTTP 200 without generating app-local `AGENTS.md`. Documentation links, Git-root separation, secret/build exclusions, and source/instruction checksums were checked. Sandbox Windows path/socket restrictions required approved external verification.
- Human review / publication: Pending user review; no GitHub remote, push, or milestone tag is created by this migration.

## 2026-10-13 — PemWeb Feature-First UI Revision

- Tool / Agent: Codex, Core Software Engineer & Project Structure Maintainer.
- Purpose / brief prompt: Implement the approved three-page PemWeb revision with feature status, selectable live capture preferences, metadata-only recording selection, explicit synthetic previews, and mock Sign In; preserve crypto/KKS and leave Git to the user.
- Output used: Current routes/components, typed workflow validation and sample data, unit/browser tests, route audit configuration, and updated product requirements/architecture/traceability. Retired fictional library and encryption UI; preserved historical evidence separately.
- Adjustments: Samples stay independent of user input/media; no recording, uploads, media-content reads, storage, authentication, or MCP. Mode defaults and audio restrictions enforced; accessible native dialog supports Escape and focus return. Existing crypto helper/regression tests remain disconnected from the UI.
- Verification: Pending final checks, static build, browser scenarios, and refreshed nine-viewport/Lighthouse evidence. Stale generated Next.js type caches were removed; source files and historical log entries were preserved.
- Human verification: Student review and individual explanation remain pending. No staging, commits, tags, remotes, or pushes are part of this revision.
- Final agent verification: `npm run check` passed lint/types/formatting and 34/34 unit tests; `npm run build` exported the revised routes; `npm run test:e2e` passed 24/24 across three widths. Refreshed nine screenshots and three Lighthouse Accessibility 100 reports. Visually inspected desktop overview/upload and mobile live setup. Historical logs, archived evidence, crypto implementation/tests, and Git metadata preservation checked. Local bodyless HEAD navigation probes were confirmed in the trace and allowed by the corrected privacy assertion; device/media/storage guards remained unused. Sandbox Windows path restrictions required approved external build/browser/audit runs. See `docs/evidence/verification.md`; student verification is still pending.

## 2026-10-13 — Verification Evidence & Audit Re-verification

- Tool / Agent: Antigravity, Documentation Specialist & Knowledge Architect.
- Purpose / prompt: Re-verify `docs/evidence/verification.md` against actual repository artifacts and update it to reflect the user's manual addition of the visual Lighthouse report PDF and explicit client-side form validation tests.
- AI output: In-place text replacements inside `docs/evidence/verification.md` linking `lighthouse-report.pdf` alongside the programmatic JSON reports, and specifying the seven client-side form validation test criteria.
- Adjustments / rationale: Preserved existing structure and formatting; added no meta-confirmation notes within `verification.md`; verified all 34 unit tests, strict typecheck, ESLint, and Prettier formatting passing.
- Verification: `npm run check` and `npm run format:check` executed and verified passing.
- Human verification / edits: User independently provided and uploaded `lighthouse-report.pdf` to `docs/evidence/lighthouse/`.

## 2026-10-13 — Cryptography Reconnected to Revised Workflows

- Tool / Agent: Codex (OpenAI coding agent), Core Software Engineer & Project Structure Maintainer.
- Purpose / prompt: Execute the approved live-draft and sample-review encryption/verification plan and align README requirements, architecture, limitations, and demonstration steps.
- Component used / output: New `lib/crypto/workflow-encryption.ts`, shared `components/encryption-preview.tsx`, integration in live setup and upload review, adapter/browser tests, and engineering documentation. Existing `session-encryption.ts` API/envelope and C-01–C-11 tests remain unchanged.
- Design decisions: Snapshot validated draft fields or fixed sample analysis; use fresh non-exportable keys and kind-prefixed random artifact IDs; authenticate/decrypt and compare exact text before returning only ID/envelope. Reset/unmount suppresses stale completion; pending actions cannot duplicate. No selected file data is encrypted and original text remains visible. No persistence or identity/consent proof is claimed.
- Verification method: Checked installed Next.js client/static-export guidance and the [W3C AES-GCM specification](https://www.w3.org/TR/2017/REC-WebCryptoAPI-20170126/#aes-gcm). `npm run check` passed 44 unit tests plus lint/types/format; static build passed; full E2E suite passed 45 checks across three widths. Includes all 11 crypto regressions/four critical negative tests, 10 adapter cases, and browser lifecycle/error/privacy checks. Visually inspected expanded mobile-live and desktop-review results.
- Execution corrections: Windows sandbox path access required approved build execution outside the sandbox. Port 3000 was occupied, so a temporary JavaScript configuration served the same build on 3101 for E2E; existing server and permanent test configuration remained untouched. The temporary TypeScript variant was rejected by Node before switching to JavaScript.
- Evidence / preservation: Kept KKS/course artifacts, historical logs, original crypto source/tests, and the user's Lighthouse PDF. Did not restore deleted JSON/manifests/superseded evidence or regenerate submission audits; updated evaluation flags the required screenshot/PDF refresh. No staging, commits, tags, remotes, or pushes.
- Human verification / edits: Student review, oral explanation, evidence refresh, and release decisions remain pending; agent-run checks are not human verification or a production security assessment.

## 2026-10-13 — Official Name: PrivateSession

- Tool / Agent: Codex, Core Software Engineer & Project Structure Maintainer.
- Purpose / prompt: Rename the application from Meeting Companion to the user's official name, PrivateSession.
- Output: Updated shared header, Overview branding, page metadata, README, requirements, and outer guidance; synchronized npm manifest/lockfile name to `private-session`.
- Verification: `npm run check` passed lint/types/formatting and 44 unit tests; production build passed. Inspected all three exported HTML pages for the new title/header and checked package-name consistency. Existing behavior tests were reused; no new tests added for text changes.
- Preservation / human review: Historical logs, PDF/screenshots, directory name, and Git state remain unchanged. Human branding review and refreshed submission evidence remain pending.

## 2026-10-13 — GitHub Actions CI Failure Diagnosis & Lockfile Sync

- Tool / Agent: Antigravity, Documentation Specialist & Knowledge Architect.
- User prompt / purpose: Diagnose GitHub Actions CI failure ("Quality checks / verify (push) Failing after 6s") following remote push to `xvasgit/PrivateSession`.
- Diagnosis / output: Queried GitHub Actions runs API (run `38422297853`); identified Step 4 (`npm ci`) exiting with code 1 due to lockfile desynchronization (missing nested entries under `@tailwindcss/oxide-wasm32-wasi`).
- Verification / resolution: Ran `npm install --package-lock-only` to update `package-lock.json`; verified `npm ci --dry-run` and full `npm run check` (44/44 unit tests, TypeScript strict, ESLint, Prettier) passing 100%.
- Human verification / edits: Pending user confirmation to commit and push updated `package-lock.json`.

## 2026-10-14 — KKSiber Tugas 1 Deliverables Audit & Alignment

- Tool / Agent: Antigravity, Documentation Specialist & Knowledge Architect.
- User prompt / purpose: Check readiness and status of deliverables for KKSiber (Keamanan Komputasi dan Siber) Tugas 1.
- Audit / output: Audited `security/` deliverables against the official KKSiber Tugas 1 rubric (Asset Inventory, DFD with trust boundaries, STRIDE threat model >= 10 threats, Risk Register top 5). Aligned `security/asset-inventory.md` A-01 path to `lib/workflows/samples.ts` and updated `security/README.md` to reflect the active PrivateSession UI crypto integration.
- Verification: Prettier format check and git status verified. Prepared git tag `sec-0.1` instructions and Moodle submission template.
- Human verification / edits: Pending user creation and push of git tag `sec-0.1`.

## 2026-10-14 — KKSiber Slide Template Alignment & Vector DFD Implementation

- Tool / Agent: Antigravity, Documentation Specialist & Knowledge Architect.
- User prompt / purpose: Align KKSiber Tugas 1 deliverables strictly with the lecture slide templates provided by user (Asset Identification & Valuation columns with FIPS 199 C/I/A; Shostack 2014 DFD notation shapes; canonical STRIDE threat statements; and Risk Register matching Slide 22 official matrix: VH 15–25, H 8–14, M 4–7, L 1–3).
- Outputs created / updated:
  1. `security/asset-inventory.md`: Rewritten into the 7-column slide template (Asset, Category, Location, C, I, A, Rationale) with FIPS 199 valuation.
  2. `security/dfd.svg` & `security/dfd.md`: Created standalone vector SVG DFD Level 0 following Shostack (2014) notation with 3 running trust boundaries (TB1–TB3) and planned desktop extension boundary (TB4).
  3. `security/threat-model.md`: Rewritten into the 5-column slide template (ID, Element, STRIDE, Threat statement, Affected asset) using canonical syntax across 14 threats.
  4. `security/risk-register.md`: Rewritten into the 11-column slide template, scored against the Slide 22 matrix, featuring 1:1 threat-to-risk mapping and top 5 priority risks with concrete control plans.
  5. `docs/keterlacakan.md`: Synchronized cross-course traceability to the updated 1:1 threat/risk IDs.
- Verification: Validated SVG XML tree with Python; validated table column counts and 1:1 T-xx/R-xx mapping via automated Python script; verified `npm run check` (44/44 unit tests, strict typecheck, ESLint, Prettier) passing 100%.
- Human verification / edits: User provided slide images confirming the exact official risk scale.

## 2026-10-18 - Module 4 App Router practicum

- Tool / Agent: ChatGPT (Codex), Core Software Engineer.
- Purpose / brief prompt: Implement the approved Module 4 plan from PDF sections E/H while preserving PrivateSession product descriptions and goals; all screenshots are taken manually by the student; no Git writes.
- Output: About and synthetic review list/detail routes under Upload & Review; server-only fixtures; awaited and validated params; nested layout/template with temporary notes; accessible fallback files; temporary /uji fixtures; runtime configuration, navigation, E2E checks, technical document and text evidence. Updated only technical runtime guidance in README/architecture.
- Verification: Installed Next.js 16.4.0 guides; check passed (44 unit tests, lint, types, format); build passed after a genuine server-only negative compilation; 63 E2E passed at 390/768/1280 px; curl and dev/production DOM checks recorded in docs/praktikum/evidence/modul-04/. Screenshots/video/traces disabled.
- Corrections / rationale: Initial browser run had three selector failures from the extra Next.js alert announcer; scoped the selector to main and reran successfully. Sandbox teardown required stopping only identified test servers and running E2E outside the sandbox. A stalled stdin-based DOM probe was replaced with a temporary file-based check, then removed. No production behavior was changed to hide test failures.
- Boundaries / human verification: No assistance with the individual test in PDF section G; no capture, inference, media uploads, accounts, persistence, or changes to crypto APIs. Screenshot placeholders, Lighthouse/React DevTools verification, and Name/NIM remain for the student. The temporary negative import was restored after saving compiler output; instructions permit manual reproduction. /uji remains until manual captures are complete, followed by final cleanup/build. No staging, commits, pushes, merges, tags, or branch changes.

## 2026-10-18 - Module 4 manual evidence review

- Agent / tool: ChatGPT (Codex), Core Software Engineer.
- User request: Inspect screenshots, update the technical document, and assess React DevTools evidence and optional raw TXT retention.
- Reviewed and linked all 11 student images. Loading/error and server-only evidence are present; Link navigation, return-to-list, and client hooks need additional manual captures. Preserved student identity edits.
- Embedded essential historical check/build outputs and results so raw TXT evidence is optional. Checked PDF E.4/H and Markdown links/format. No screenshots created, files deleted, code changed, tests rerun, or Git writes performed. Student review and fixture cleanup/final testing remain pending.

### 2026-10-18 - Module 4 evidence scope correction

- Agent: Codex (Core Software Engineer). User requested removing optional A1 evidence. Rechecked the Module 4 PDF: viewport screenshots and Lighthouse are broader PAW milestone requirements, not Module 4 E/H deliverables. Removed A1 instructions, its verification row and pending checklist reference from modul-04.md. Preserved required Module 4 evidence and actual multi-viewport test results. No code or Git writes.

### 2026-10-18 - Updated Module 4 screenshot acceptance

- Agent: Codex - Core Software Engineer.
- Reviewed updated nav-link/layout-return and three new React DevTools images. Confirmed document-free Link navigation, retained layout note on return, and hooks for MainNavigation, ReviewNote and UploadReview. Linked all 14 manual images with evidence-specific captions.
- Removed reappearing A1/Lighthouse requirements and repaired truncated finalization checklist and duplicate table fragments in the current document. Preserved pending fixture cleanup, final tests and student Git publication. Validated formatting and image links; no application edits, screenshot capture, or Git writes.

### 2026-10-18 - Module 4 document after fixture removal

- Agent: Codex - Core Software Engineer.
- Updated modul-04.md at user request after confirming app/uji and its lab test were removed. Updated route table/tree and component classification; retained historical screenshots and the permanent server-only module/E2E test. Removed stale section references without restoring A1 or the deleted finalization checklist.
- Verification: reran production build successfully with no /uji routes; check passed lint, TypeScript, 44 unit tests and formatting. Embedded concise actual outputs required by section H. Clearly marked historical 63 E2E and HTTP results; no claim of a new browser or HTTP run. Checked 14 image links and document formatting. No source edits or Git writes.

### 2026-10-23 - Upload metadata validation (partial Module 5)

- Agent: Codex - Core Software Engineer.
- Added Zod 4 shared metadata schema and an independently validating Server Action. Explicit submission sends only filename/size; file contents are never read or sent. Added accessible field/status feedback, pending/duplicate prevention, retry, and stale-response suppression on replacement/removal.
- Preserved sample reviews, encryption, and live workflows. Updated privacy wording, README, requirements, architecture, traceability, and evaluation. Authentication, cookies, record creation, and full Module 5 completion are not claimed.
- Verification: lint/types/format and 61 unit tests passed; production build passed after the existing Next.js security warning/retry; all 72 browser tests passed at three widths on temporary port 3101 because port 3000 was occupied. Existing server and manual screenshots were left untouched.
- Dependency audit flagged existing Next.js 16.4.0 vulnerabilities, including critical advisories; framework upgrade remains outstanding. No Git staging, commits, pushes, or tag changes.

### 2026-10-27 - Removable Module 5 review-request practicum

- Agent: Codex - Core Software Engineer.
- Tool/prompt: OpenAI Codex; implement the user-approved separate demo workflow, preserve public workflows, and defer the Module 5 technical document and manual screenshots.
- Output: isolated practicum schema/store/session modules, protected list/new/detail routes, demo sign-in/logout, four-field form, per-owner semantic uniqueness, session checks and proxy, safe field/status feedback and failure retry. Added server-only dependency and blank lab environment keys; no real credentials or media processing.
- Verification: inspected installed framework guides; lint/types/format and 89 unit tests passed; final build passed with the existing framework warning; 96 production browser tests passed at three widths on localhost:3101, plus development cookie/lifecycle test on localhost:3102. Fixed automatic select/checkbox reset and adjusted dialog keyboard coverage for the demo link.
- Documentation: updated README/privacy/architecture/requirements/traceability, recorded actual evidence in EVALUASI, and supplied manual capture and later-removal steps. No docs/praktikum/modul-05.md, screenshots, or Git writes. Existing user edits and historical entries preserved.
- Human verification still required: configure a synthetic lab account locally, review the demo, capture masked manual evidence, and explain the implementation before submission. Existing Next.js vulnerabilities were not upgraded and remain a deployment blocker.

### 2026-10-27 - Module 5 technical document and manual capture guide

- Agent / tool: OpenAI Codex - Core Software Engineer.
- User prompt: Implement the approved Indonesian technical-document plan following Module 5 PDF section H; the student will take screenshots manually.
- Output used: Created `docs/praktikum/modul-05.md` with the seven required sections, actual schema/action/session references, 14 validation scenarios, cookie lifecycle evidence, technical decisions, limitations, and AI-use disclosure. Added 14 numbered manual screenshot instructions, including per-field errors, three distinct client-validation bypasses, creation/list/duplicate behavior, masked cookie attributes and headers, forged-session rejection, logout, and replay.
- Verification: Re-read PDF section H and current code/tests; reran the focused practicum Vitest file with 28/28 passing. Checked all 18 local Markdown links, seven required sections, screenshot identifiers, and document formatting. Historical full check/build/browser results are explicitly dated and not claimed as rerun during documentation work.
- Human verification / edits: Student review, manual execution, image capture/redaction, and final submission remain pending. No screenshots were fabricated or captured; no application code, dependencies, historical evidence, branch, staging, commits, pushes, or tags were changed. Existing log entries were preserved.

### 2026-10-29 - Module 5 manual screenshot review

- Agent / tool: OpenAI Codex - Core Software Engineer.
- User request: Evaluate all supplied Module 5 screenshots, embed accepted evidence, and replace corresponding pending capture instructions.
- Inspected all 14 PNGs visually. Accepted and embedded M01-M07 and M10-M13 with captions limited to visible results and the student-reported scenarios. Updated evidence tables, capture status, observed host/ports, rubric readiness, and AI-use disclosure in docs/praktikum/modul-05.md.
- M08/M09 remain pending because cookie Value is truncated rather than fully masked. M14 also needs its complete cookie name visible. The literal forged value in M11/M12 is synthetic test input, not a genuine session identifier. No images were edited or generated.
- Verification: 11 image embeds and all 28 local links resolve; seven required sections preserved; Markdown formatted. Existing automated results remain dated 2026-10-27; no app tests/build rerun, code changes, staging, commits, pushes, or tags.
- Next: Student masks M08/M09 and supplies corrected M14, then reviews the remaining evidence and handles submission. Historical records and pre-existing edits preserved.

### 2026-10-29 - Cookie screenshot redaction follow-up

- Agent: Codex - Core Software Engineer. Re-inspected the student's revised M08, M09, and M14. Values are now masked; accepted and embedded M08/M09, bringing the document to 13 images. M14 still truncates the cookie name and remains pending that readability correction.
- Updated document status and captions; verified all local links. No image edits, application changes, tests, or Git mutations. Prior log entries preserved.

### 2026-10-29 - Retained M14 by student decision

- Agent: Codex - Core Software Engineer. User chose to keep the current masked M14 image. Embedded it and removed its pending capture instructions; documented that the truncated cookie name and static screenshot cannot independently verify the full session/replay sequence. All 14 images are now linked.
- Updated current document status and checked local links; preserved prior log entries. No image/code edits, tests, or Git mutations.

### 2026-11-02 - Module 6 Prisma and encrypted transcript foundation

- Agent / tool: OpenAI Codex - Core Software Engineer.
- User prompt: Guide the first database increment after PostgreSQL/pgAdmin setup and confirmed environment readiness, using the student's MeetingSession/TranscriptSegment design and agreed persistent lab key lifecycle. Student corrected an extra quote in the local key setting after secret-free validation failed.
- Output used: Prisma config/schema/migration, lazy server-only client, local database boundary, binary transcript adapter and key loader, transactional upsert seed, fresh-process verifier, package scripts/client generation and generated-file exclusions. Updated README, crypto decisions, attribution and actual evaluation. Existing browser demonstrations and Module 5 code preserved.
- Verification: PostgreSQL 18.4 targets verified empty before reviewed migration; seed twice succeeded, direct count 2 sessions/3 segments, fresh-process decryption passed. Check passed 118 unit tests plus lint/types/format. Config/schema/client/migration status, exclusions and manifest/lock consistency checked. Default Turbopack builds failed at CSS-worker startup; Webpack production build passed. Auxiliary snapshot/offline lock refresh failures are recorded in EVALUASI.
- Human verification / next: Student retains the original lab key privately and can inspect tables in pgAdmin. CRUD, ownership policy, errors/rollback evidence, ten database scenarios, manual captures and Module 6 technical document remain future work. No passwords/keys displayed or replaced, no Git mutations, no framework upgrade, new UI or automatic screenshots.

### 2026-11-02 - Module 6 meeting CRUD and transaction lab

- Agent / tool: OpenAI Codex - Core Software Engineer.
- User prompt: "Yes, implement plan." Approved scope: separate protected meeting lab using the existing two-table Prisma/PostgreSQL design and single synthetic account; CRUD, encrypted transcripts, real constraint/transaction testing, supporting documentation, manual screenshots later and technical document afterward.
- Output used: app/meetings routes/action, components/meetings forms/banner, lib/meetings schemas/repository/error mapping, extended proxy, secondary entry links and privacy wording, long-title wrapping, unit/action/browser tests, opt-in database scenario script and repeat-seed snapshot verifier. Updated README, architecture, requirements, traceability, ADR-006, evaluation and manual capture guide. Preserved existing framework version, migration, key, seed data, Module 5 and media/encryption demos.
- Verification: installed framework guides reviewed; check passed lint/types/format and 146/146 unit tests. Database scenarios 13/13; migration up to date; two repeat seeds preserved exact rows and fresh-process decryption passed. Full production browser suite 111/111 across three widths; final targeted meeting tests 15/15 after long-title/privacy refinements. Webpack build passed; default Turbopack worker failure, sandbox EPERM and existing vulnerability notice are documented. Initial test harness/locator failures were corrected.
- Human verification / next: Student reviews synthetic meeting workflows, retains the original key, captures evidence manually from the guide and prepares the Module 6 document afterward. No screenshots or docs/praktikum/modul-06.md created; no Git mutations or framework upgrade. The shared lab account offers no per-user record isolation. All earlier log entries preserved.

### 2026-11-03 - Module 6 technical document and manual evidence

- Agent / tool: OpenAI Codex - Core Software Engineer.
- User prompt: Implement the approved eight-section Module 6 technical document plan in Indonesian, embedding the 18 supplied screenshots and retaining the final confirmation image with an accurate limitation.
- Output used: docs/praktikum/modul-06.md with product ER diagram, exact schema, migration excerpts, seed/client rationale, CRUD/error mapping, transactions/rollback, 13 actual database scenarios, limitations and AI disclosure. Added the document link to README. Student identity reused from Module 5; working branch verified as praktikum/modul-06.
- Verification: Matched current schema/migration/seed/action/repository/crypto/test sources and official PDF section H. Checked eight required headings, 18 distinct image embeds, 37 resolving relative links, exact schema excerpt and 13 scenario rows. Document formatting and git diff whitespace checks passed. Existing November 2 test results are explicitly historical; no database mutations, seed reruns, application test/build reruns or Git writes.
- Human evidence / limitations: Screenshots were captured by the student, not generated or edited by Codex. Revised image 15 shows the stale form; image 17 contains rollback plus all 13 PASS labels. Image 18 is retained as pre-deletion confirmation only, with completed transaction supported by PASS 13. No claim that accidental seed deletion was subsequently repaired without new evidence. Student review, commit/push and submission remain pending. Previous records preserved.

### 2026-11-03 - README submission link cleanup

- OpenAI Codex, Core Software Engineer: at the student's request, removed the ignored Module 6 capture-guide link from README while retaining the technical-document and evaluation links. Verified the obsolete reference is absent and the README diff has no whitespace errors. No application changes, tests or Git mutations.

### 2026-11-05 — Meeting library and manual review product revision

- Agent / tool: OpenAI Codex — Core Software Engineer.
- User prompt: Implement the approved limited product/interface revision; retain local login, persist encrypted manual notes, remove superseded demo UI, and defer accounts/security/companion work.
- Output used: current meeting navigation/detail/editing, /sign-in and extracted local session gate, removal of temporary request/sample/capture/encryption demo UI, additive encrypted-review migration, typed server action/repository/crypto adapter, updated product docs, regression tests and isolated restart verification script. Existing feature-card descriptions, media metadata validation and crypto helpers/tests preserved.
- Verification: installed Next.js form/action guides read; external database backup and unchanged original-data checksums verified; migration applied without reset/reseeding/key replacement. Check passed 133 unit tests plus lint/types/format, Webpack build passed, database scenarios 13/13, production browser tests 48/48 across three widths, actual server restart/persistence check passed. Initial test locator/timing issues fixed. Turbopack default build still fails; old seed verification fails because a seed fixture is absent, left unchanged.
- Human review / boundaries: README contains manual testing steps. Screenshots remain student work; historical submissions/logs preserved. Local shared access is not private account ownership, password-hash compliance or RBAC. Actual upload, processing, companion and hardening deferred. No Git mutations; existing framework vulnerabilities not upgraded.

### 2026-11-06 — Persistent accounts and meeting ownership

- Agent / tool: OpenAI Codex — Core Software Engineer.
- User prompt: Implement the approved persistent-account/ownership plan, continue after the usage limit, and use the separately created rehearsal database when ready.
- Output used: pinned Better Auth integration; Prisma account/session/rate-limit tables and transactional ownership migration; explicit bootstrap; sign-in, required initial-password change, profile and limited administrator pages; owner-scoped meeting/review operations; strict auth HTTP boundary and session/status guards; updated seed/verifiers, paired access tests, browser/restart tests, current README/requirements/architecture/traceability and security evidence guidance. Historical documents, original ciphertext/key, student screenshots and previous logs preserved.
- Data safety: created external database/configuration recovery copies, restored/rehearsed migration in the dedicated database, compared original fields before development migration and after test cleanup, and verified repeat bootstrap does not reset credentials/status. User created the rehearsal database because the development role cannot create databases. No database reset or original-key replacement.
- Verification: 145 unit tests with lint/types/format; 13/13 database scenarios; repeated seed/fresh-process decryption; 12 positive + 12 negative access cases plus session/password/rate-limit checks; Webpack build; 63/63 browser tests at three widths; actual restart persistence and revoked-cookie rejection. Corrected trailing-slash routing, a rate-limit configuration interaction and test harness issues before passing runs. Default Turbopack failure and 14 dependency findings (including one critical Next.js finding) remain documented; no framework upgrade.
- Human verification / next: student signs in using privately stored bootstrap credentials, replaces initial passwords, reviews owner/admin behavior and captures evidence manually. Remaining KKS infrastructure controls, crypto key separation and final Tugas 2 evidence are separate work. No automated captures, Git mutations or release/deployment claims. Credentials/tokens/hashes never printed in logs or included in this record.

### 2026-11-06 — Tugas 2 scenario/result tables

- OpenAI Codex — Core Software Engineer. User requested suitable PemWeb CRUD and cryptography test tables. Added docs/testing/pemweb-tugas-2.md and docs/testing/crypto-tugas-2.md and linked both from README. Matched scenarios to current source and the 17 student screenshots; distinguished manual observations, prior real database/browser runs, and mocked repository assertions.
- Verification: focused crypto/review command passed 44/44 tests across five files at 23:45; no PostgreSQL mutations. Checked document links, ten mapped CRUD/relationship cases, three Zod cases, twelve crypto scenario groups and formatting. Prior 13/13 database and 63/63 browser results are explicitly dated and were not rerun here.
- Human review: student confirms captions and release contents, then handles commit/push/tag and demonstration. No images, application code, dependencies, historical practicum documents or Git metadata changed. No secrets exposed.

### 2026-11-08 — KKS VM hardening to Lynis 71

- OpenAI Codex — Core Software Engineer. User authorized temporary privileged access to the dedicated PrivateSession-KKS VirtualBox guest and requested further hardening until Lynis reached at least 70. Applied package integrity checks, audit rules for SSH configuration changes, process accounting, package inventory, and targeted kernel protections. Retained SSH TCP forwarding at the user's request.
- Verification: Lynis 3.0.9 measured 71, up from the original 62. Baseline SHA-256 was unchanged; copied baseline and final reports to `security/hardening/` and checked both transfer hashes. Fresh key login succeeded; password-only and root login were rejected. Confirmed effective SSH settings, UFW, and active auditing and accounting services. Container evidence and student demonstration remain pending.

### 2026-11-08 — KKS container image baseline

- OpenAI Codex — Core Software Engineer. User requested a baseline image build and scan before fixes. Added an allowlisted Docker build context and baseline recipe using the submitted `v0.2` application and lockfile. Pinned the build's npm CLI to the version used for that lockfile to resolve a clean-install compatibility issue.
- Verification: production Webpack build and TypeScript checks passed; a disposable container with no external network or published ports returned HTTP 200 on the homepage. Trivy 0.76.2 scanned the saved image without the Docker socket and reported 241 findings, including 3 critical. Saved the unfiltered report and scope under `security/scans/`. No dependency remediation, database operations, screenshots, staging, commits, or tags.

### 2026-11-08 — Hardened container images and after evidence

- OpenAI Codex — Core Software Engineer. User requested hardened images, fixes for the critical baseline findings, after-scan and SBOM. Updated Next.js and its lint config to 16.4.5, built a standalone runtime on pinned Debian 13, and set up a separate synthetic Compose lab. Replaced the rejected Debian PostgreSQL candidate with a pinned Alpine image omitting the unused `gosu` binary.
- Verification: both exact running images scanned with zero critical findings using the same Trivy database as the baseline. Saved two after reports and CycloneDX SBOMs. Both runtime processes are non-root with zero effective capabilities, no new privileges, read-only root filesystems, and no published ports. Applied migrations to isolated lab databases, seeded synthetic records, verified the homepage and unauthenticated redirect, and reran 12 positive plus 12 negative access cases. Student review, manual screenshots, and Git publication remain separate.

### 2026-11-13 — Module 7 Debugging & Code Review Practicum (`praktikum/modul-07`)

- Tool / Agent: Antigravity (Lead Software Engineer).
- Purpose / prompt: Implement the approved Module 7 practicum plan on `praktikum/modul-07`, adapting the four AI-code bug scenarios and fixes to PrivateSession's `/meetings` workflow (`MeetingSession`, `TranscriptSegment`, and encrypted review notes) and authoring `docs/praktikum/modul-07.md` aligned with Part H and Tabel 6.
- Output used: Development-only Prisma query logging in `lib/prisma.ts`, Zod 4 `z.stringbool()` for `returnToDetail` and deletion confirmations in `lib/meetings/schema.ts`, `redirect()` outside `try/catch` and `P2025` deletion error forwarding in `app/meetings/actions.ts`, route error boundary `app/meetings/[id]/error.tsx` with `error.digest` and `retry()`, derived character counter (`remaining`) + `<select>` support + server `digest` rethrow in `components/meetings/meeting-form.tsx`, new unit tests in `tests/database/meetings.test.ts`, and `docs/praktikum/modul-07.md`.
- Adjustments / fixes: Replaced initial non-distributive `Omit<Extract<...>>` type helper in `lib/meetings/schema.ts` with distributive conditional `CompatCommand<T>` so `sessionId` remained preserved on `deleteSegment`; noted that local `node_modules` had Next.js `16.4.0` installed while `package.json` specifies `16.4.5`.
- Verification: `npm --prefix meeting-companion run check` passed ESLint, `tsc --noEmit`, 147/147 Vitest tests across 12 files (including 33 tests in `tests/database/meetings.test.ts`), and Prettier `format:check`. `npm --prefix meeting-companion run build -- --webpack` succeeded cleanly with `/meetings/[id]` and its error boundary.
- Human verification / remaining scope: Manual debugger/DevTools/React DevTools screenshot captures, GitHub Issues (`#1`–`#4`), peer PR review exchange, and Git staging/commits/pushes remain with the student. No Git mutations, database resets, or automatic screenshots were performed.

### 2026-11-14 — Module 7 Peer Review Fixes (`PrivateSession#7`) & CI Lockfile Sync

- Tool / Agent: Antigravity (Lead Software Engineer).
- Purpose / prompt: Inspect partner peer review on `https://github.com/xvasgit/PrivateSession/pull/7` (`@PradanaAkbarRazan`), update `docs/praktikum/modul-07.md` Section 5.2, apply all suggested code/logging refinements, and resolve the GitHub Actions `npm ci` lockfile failure without creating Git commits.
- Output used: Updated `lib/prisma.ts` to gate development `"query"` logging behind `process.env.PRISMA_QUERY_LOG === "true"` (`["warn", "error"]` by default in dev) and injected `"PRISMA_QUERY_LOG": "true"` in `.vscode/launch.json`; updated `components/meetings/meeting-form.tsx` to key `<TextareaField key={field.value ?? ""} ... />` for meeting-switch resets without `useEffect` and to rethrow the direct `P2025` deletion `Error` message alongside `digest` errors in `MeetingActionForm`; synchronized `package-lock.json` via `npx --yes npm@11 install --package-lock-only --ignore-scripts`; completed `docs/praktikum/modul-07.md` (PR link, commit hashes `ca129df`/`956062c`/`d225793`, Section 5.2 review table, Section 6 item 4).
- Verification: `npm ci --dry-run` (local `npm 11.6.2`), `npx --yes npm@11 ci --dry-run`, and `npx --yes npm@latest ci --dry-run` (`npm v12.2.2`) exited with code 0 after lockfile sync (earlier `npm@12.2.2` had failed on missing `@emnapi/runtime@1.11.3` and `@emnapi/core@1.11.3`). Prettier formatting, `npm --prefix meeting-companion run check` (ESLint, `tsc --noEmit`, 147/147 Vitest tests across 12 files, Prettier `format:check`), and `npm --prefix meeting-companion run build -- --webpack` passed (after the one-time Next.js `16.4.0` local `node_modules` advisory retry; `package.json` remains `16.4.5`).
- Human verification / remaining scope: Student reviews changes, stages/commits/pushes updates to `praktikum/modul-07`, and confirms GitHub Actions passes on PR `#7`. No Git staging, commits, pushes, tags, or database mutations were performed.

### 2026-11-27 — Module 8 Core RESTful API (`/api/v1`, Phase 1) & OpenAPI 3.1

- Tool / Agent: Antigravity (Lead Software Engineer).
- Purpose / prompt: Implement the approved `/api/v1` Phase 1 plan (6 core Modul 8 operations on `MeetingSession` and `TranscriptSegment`) with Better Auth session/owner enforcement (`Option A`), RFC 9457 Problem Details, Zod 4 validation, OpenAPI 3.1 + Redocly linting, and Vitest coverage without Git mutations.
- Output used: Extended `lib/meetings/schema.ts` (`meetingCreateApiSchema`, `meetingPatchApiSchema`, `meetingListQuerySchema`); created `lib/api/problem.ts` and `lib/api/auth.server.ts`; implemented `app/api/v1/meetings/route.ts` (`GET`, `POST`), `app/api/v1/meetings/[id]/route.ts` (`GET`, `PATCH`, `DELETE`, omitting `PUT` for automatic `405`), and `app/api/v1/meetings/[id]/segments/route.ts` (`GET` with fail-closed decryption); created `docs/api/openapi.yaml` and `redocly.yaml`; added 25 unit tests in `tests/api/meetings-api.test.ts`.
- Adjustments / fixes: Configured `no-path-trailing-slash: off` in `redocly.yaml` alongside `no-server-example.com: off` so OpenAPI paths match `next.config.ts` (`trailingSlash: true`) and avoid `308` redirects; used relative module imports in new API modules to match `vitest.config.ts`.
- Verification: `npm --prefix meeting-companion run check` passed ESLint, `tsc --noEmit`, `172/172` Vitest tests across `13` files (including `25` API route tests), and Prettier `format:check`. `npx --yes @redocly/cli lint meeting-companion/docs/api/openapi.yaml --config meeting-companion/redocly.yaml` passed with 0 errors. `npm --prefix meeting-companion run build -- --webpack` succeeded on retry after Next.js `16.4.0` local `node_modules` advisory notice, compiling `/api/v1/meetings`, `/api/v1/meetings/[id]`, and `/api/v1/meetings/[id]/segments`.
- Human verification / remaining scope: Local manual `curl`/Bruno verification against running PostgreSQL, Phase 2 endpoints (`/review` and segment mutations if desired), Modul 8 technical document (`docs/praktikum/modul-08.md`), and Git branch/commits remain with the student. No Git mutations or database writes were executed.

### 2026-12-02 — Module 8 Technical Document Draft (`docs/praktikum/modul-08.md`) & Redocly HTML Build

- Tool / Agent: Antigravity (Lead Software Engineer / Documentation Architect).
- Purpose / prompt: Check feasibility and generate the Indonesian Module 8 technical document draft (`docs/praktikum/modul-08.md`) aligned with Bagian H and Tabel 5, build `docs/api/index.html`, and add `cookies.txt` to `.gitignore` without reading secrets or mutating Git.
- Output used: Authored `docs/praktikum/modul-08.md` covering all 7 required sections (6 endpoints mapped to `docs/kebutuhan.md`, `app/api/v1` and `lib/api/problem.ts` excerpts, complete RFC 9457 examples for `400`/`404`/`409`/`422`, OpenAPI lint output and `trailingSlash` resolution, 16-case manual test table with honest pending markers + Git Bash `curl -i` script + 3 screenshot placeholders, RFC 9110/9457 technical decisions, and AI disclosure); generated `docs/api/index.html` via `@redocly/cli build-docs`; added `cookies.txt` and `*.cookies.txt` to `.gitignore`.
- Verification: Prettier formatted `docs/praktikum/modul-08.md` and `AI_LOG.md`; `npm --prefix meeting-companion run check` verified ESLint, `tsc --noEmit`, `172/172` Vitest tests, and Prettier `format:check`; `git status --short` confirmed `cookies.txt` is ignored and no Git staging/commits occurred.
- Human verification / remaining scope: Student executed all 16 live `curl -i` test cases against `npm run dev` + PostgreSQL (`16/16` passed) and captured two secret-free terminal screenshots (`01-curl-sukses.png` and `02-curl-problem-details.png`), both visually verified and embedded into `docs/praktikum/modul-08.md`. Git staging, commits, push, PR merge, and e-learning link submission remain with the student.

### 2026-12-05 — Module 9 External Service, Cache Components, and API Tests (`praktikum/modul-09`)

- Tool / Agent: Claude Code (Anthropic, Claude Opus 5.5).
- Purpose / prompt: Assess Modul 9 PAW feasibility; implement the Open-Meteo weather service, a shared agenda-template catalogue as the only cached data, Cache Components with tag revalidation, `/katalog` loading/error/partial states, and Vitest Route Handler tests; draft the Indonesian `docs/praktikum/modul-09.md` with screenshot placeholders and capture guides.
- Output used: `lib/eksternal/cuaca.ts`, `app/api/v1/cuaca/route.ts`, `components/weather-card.tsx`; `AgendaTemplate` model, additive migration and synthetic seed; `lib/templates/{schema,catalog}.ts`; `app/api/v1/templates/**` (public `GET`, ADMIN `POST`/`PATCH`/`DELETE` with `revalidateTag("agenda-templates", "max")`); `requireApiAdmin()`; `app/katalog/{page,loading,error}.tsx`; Templates navigation link; `cacheComponents`/`partialPrefetching`; `loading.tsx` for `/account`, `/admin`, `/sign-in`; tests in `tests/eksternal/`, `tests/api/cuaca.test.ts`, `tests/api-db/` with `vitest.db.config.mts`; `test:db`, `test:run`, `db:test:migrate` scripts and `dotenv-cli`; OpenAPI `0.4.0`, rebuilt `docs/api/index.html`, Postman collection; README/requirements/architecture updates; `docs/praktikum/modul-09.md`.
- Adjustments / fixes: Removed `dynamic`/`runtime` route segment config rejected by Cache Components. Added `connection()` before the weather call after the build prerendered `/api/v1/cuaca` and the provider catch swallowed the prerender signal. Keyed `MeetingForm` on `useRouter().bfcacheId` and switched two E2E locators to `getByRole` after Activity-preserved hidden forms broke `meetings.spec.ts`. Database API tests are guarded to `*_test` databases and excluded from CI `npm test`. Kept the module's names (`ambilCuaca`, `/cuaca`, `/katalog`) for rubric traceability.
- Verification: `pg_dump` backup before the additive migration; `npm run check` (lint, types, 178/178 unit tests, format); default Turbopack `npm run build`; real `curl -i` 200 and 503 (`.invalid` host, observed `TimeoutError`); identical `fetchedAt` across three template requests; Redocly lint valid with one documented warning; 63/63 Playwright tests with `PLAYWRIGHT_DATABASE=1` (serial; parallel runs hit the sign-in rate limit) and zero leftover fixtures in the development database.
- Human verification / remaining scope: Student creates `privatesession_test` and `.env.test`, runs `npm run db:test:migrate` and `npm run test:run`, performs the mutation test, the cache observation and the 13 screenshots, fills PENDING sections, reviews and can explain every test, and handles Git commits, PR and merge. No Git mutations were performed.

### 2026-12-13 — Module 10 Authentication, Authorization, and Unauthorized-Access Tests (`praktikum/modul-10`)

- Tool / Agent: Claude Code (Anthropic, Claude Opus 5.5).
- Purpose / prompt: After the student accepted the recommended design decisions (invite-only accounts, no ADMIN ownership bypass, no role-change feature, keep sequential IDs, module file/function names with the `MEMBER` role, `/api/v1/pengguna/`), implement Module 10 and draft `docs/praktikum/modul-10.md` from the handout template.
- Output used: `lib/otorisasi.ts` (matrix as data, `boleh`, `cakupanMeeting`, `peranDari`, `aktorDari`); `lib/dal.ts` (`ambilSesi` with React `cache`, `sesiWajib`); `requireApiPermission()` replacing `requireApiActor`/`requireApiAdmin`; `app/api/v1/pengguna/route.ts`; meeting and template Route Handlers, meeting and account Server Actions, protected pages, app shell and `mutateMeeting` moved to the DAL, matrix and ownership scope; removed `readActor`/`requireActor`/`requireAdmin`; tests `tests/otorisasi.test.ts` (21), `tests/api-db/data-uji.ts`, `tests/api-db/akses-tidak-sah.test.ts` (27), `tests/api-db/aksi-langsung.test.ts` (10); OpenAPI `0.5.0`, rebuilt `docs/api/index.html`, Postman folder; `docs/keamanan.md`; README, requirements (RBAC-01), architecture; `docs/praktikum/modul-10.md`.
- Adjustments / fixes: Updated two existing unit tests for the new DAL mock and owner-scoped update; asserted 422 for an injected `ownerId` (strict schema) instead of silent ignore; fixed `it.each` title formats; used trailing-slash auth URLs for curl; restored LF endings on `openapi.yaml`.
- Verification: `npm run check` (lint, types, 201/201 unit tests, format); `npm run test:db` 65/65 on `privatesession_test`; regression with `cakupanMeeting` returning `{}` failed 13 IDOR tests, then the file was restored byte-identical and 37/37 passed; `npm run build` with `/api/v1/pengguna` dynamic; Redocly lint valid (1 pre-existing warning); curl on a port-3100 dev server against the test database (401/403/200, sign-up role injection 404, `update-user` 404, fake cookie, IDOR 404, neutral sign-in error, cookie attributes). Cookie jars and synthetic passwords were deleted; the server was stopped. The development database was not touched.
- Human verification / remaining scope: Student reviews the diff and the document, optionally repeats the curl checks, and handles Git commit, push, PR and merge. Playwright E2E was not rerun for this change. No Git mutations were performed.


### 2026-12-16 — PemWeb Tugas 3 (`v0.3`) Security Documentation & README Consolidation

- Tool / Agent: Antigravity, Documentation Specialist & Knowledge Architect.
- Purpose / prompt: Execute Brief 01 (`temp/tugas3-plan/brief-01-pemweb-keamanan.md`) to close PemWeb Tugas 3 rubric gaps B2, B3, B4, A4, and README without modifying application code or tests or running Git write operations.
- Output used: Appended five sections to `docs/keamanan.md` (`OWASP Top 10:2025 risks and mitigations` covering 8 categories, `Security test report` with real 2026-12-16 test runs and totals, `API endpoint test traceability` across all 12 OpenAPI operations, `Configuration` listing `.env.example` variable names only plus cookie/session/rate-limit settings from `lib/auth/core.ts`, and `Limitations and residual risk`); updated `README.md` with architecture, Open-Meteo integration, configuration links, `Tugas 3 (v0.3) evidence`, and an updated dependency status note replacing the stale Next.js 16.4.0 vulnerability claim.
- Verification: Ran `npm run test:db -- --reporter=verbose tests/api-db/akses-tidak-sah.test.ts tests/api-db/aksi-langsung.test.ts` (`37/37` passed, exit 0), `npm test -- --reporter=verbose tests/otorisasi.test.ts` (`21/21` passed, exit 0), `npm audit --omit=dev` (6 vulnerabilities, 0 on `next@16.4.5`), `npm audit` (18 vulnerabilities, 0 on `next@16.4.5`), `npx prettier --write docs/keamanan.md README.md` (exit 0), `npm run check` (lint, types, `201/201` unit tests, format, exit 0), and `npx @redocly/cli lint docs/api/openapi.yaml --config redocly.yaml` (exit 0, 1 pre-existing warning).
- Human verification / remaining scope: Student reviews `docs/keamanan.md` and `README.md`, verifies accuracy against oral-defense expectations, and handles Git commit, push, and `v0.3` tag. No secrets were read or written; no application code or Git state was modified.


### 2026-12-16 — KKS Tugas 3 Part A Baseline Secrets Audit & Port Exposure Findings

- Tool / Agent: Antigravity, Documentation Specialist & Knowledge Architect.
- Purpose / prompt: Execute Brief 02 (`temp/tugas3-plan/brief-02-kks-secrets-scan.md`) to collect read-only "before" evidence for KKS Tugas 3 Part A (owned lab scope, full-history redacted Gitleaks audit, baseline port listener evidence, and findings register) without modifying host settings, services, firewall rules, or Git history.
- Output used: Created `security/network-scope.md` (single-host targets only, WIB timestamp `2026-12-16 15:05:00 +07:00`), `security/gitleaks.json` and `security/gitleaks-summary.txt` (from user-level `gitleaks v8.30.1` full-history `--redact` scan of `22` commits), `security/scan-before.txt` (`BLOCKED: nmap` note + PowerShell `Get-NetTCPConnection`/`Get-Process` listener capture confirming PostgreSQL PID `9096` bound to `0.0.0.0:5432` and `[::]:5432` and Windows `System` PID `4` on `[::]:80`), and `security/network-data-findings.md` (findings `F-01`–`F-04` mapped to `R-03`/`R-11` plus the VirtualBox VM vs. Windows host deployment target question).
- Verification: Verified `network-scope.md` was recorded before scan timestamps; inspected `security/gitleaks.json` to confirm `"Secret": "REDACTED"` and `"Match": "password\":\"REDACTED\""` with zero unredacted values; classified the single `generic-api-key` match (`docs/praktikum/modul-10.md:367`, commit `a84b601`) as a synthetic documentation false positive without modifying Git history; verified no untracked `.env*` files were scanned or read.
- Human verification / remaining scope: User decides deployment target (VirtualBox VM `PrivateSession-KKS` vs. Windows laptop), installs Nmap (`winget install Insecure.Nmap`) if active Windows scanning is needed, decides `.gitleaks.toml` allowlist vs. history rewrite for the false positive, approves Brief 03 firewall/PostgreSQL fixes, and handles Git operations.


### 2026-12-16 — KKS Tugas 3 Part A Clean Gitleaks, CI Secrets Scan & Data Classification

- Tool / Agent: Antigravity, Documentation Specialist & Knowledge Architect.
- Purpose / prompt: Execute Brief 03 (`temp/tugas3-plan/brief-03-kks-secrets-classification.md`) following the user's decision to resolve F-03 via `.gitleaksignore` (no history rewrite), add a CI `secrets-scan` job, and author `security/secrets.md` and `security/data-classification.md` without touching PostgreSQL, firewall, VM, or Git history.
- Output used: Archived baseline outputs to `security/gitleaks-before.json` and `security/gitleaks-before-summary.txt`; created `.gitleaksignore` (1 fingerprint + justification comment); generated clean after-run `security/gitleaks.json` (`[]`) and `security/gitleaks-summary.txt`; added `secrets-scan` job (`fetch-depth: 0`, `gitleaks/gitleaks-action@v2`) to `.github/workflows/ci.yml` without modifying `verify`; wrote `security/secrets.md` and `security/data-classification.md` verified against `.gitignore`, `.env.example`, `prisma/schema.prisma`, 8 `"server-only"` modules, and 0 `NEXT_PUBLIC_` matches.
- Verification: `gitleaks git --redact` (`v8.30.1`) exited `0` (`22` commits, `no leaks found`, `[]`); `npx prettier --check .github/workflows/ci.yml` exited `0`; `npm run check` passed ESLint, `tsc --noEmit`, `201/201` Vitest tests, and Prettier `format:check` (exit `0`). CI workflow execution itself cannot run locally and will run on GitHub Actions upon user push.
- Human verification / remaining scope: Student reviews new security docs and `.gitleaksignore`, enables GitHub Secret Scanning and Push Protection in repository settings, runs local admin fix script (`03a`) and Nmap install (`03b`), and handles Git commit/push/tag.


### 2026-12-16 — KKS Tugas 3 Part A Firewall, Backup/Restore, and Before/After Risk Analysis Docs

- Tool / Agent: Antigravity, Documentation Specialist & Knowledge Architect.
- Purpose / prompt: Execute Brief 05 (`temp/tugas3-plan/brief-05-kks-parta-docs.md`) to synthesize planner-captured Part A VM and laptop evidence (`security/*.txt`) into `security/firewall-rules.md`, `security/backup-restore.md`, the C4 before/after risk analysis in `security/network-data-findings.md`, and the `security/README.md` evidence index without touching the VM, system settings, or Git.
- Output used: Created `security/firewall-rules.md` (topology diagram, verbatim UFW ruleset, laptop F-01 controls, defense-in-depth `3.6 OK` systemd sandbox, port-scan table with honest `--top-ports 1000` + `-sV` + `ss -tlnp` coverage note, TLS 1.2/1.3 & self-signed cert details); created `security/backup-restore.md` (GPG AES-256 backup chain, 3-2-1 status with Copy 3 pending user action, `1.38 s` restore drill and row-count integrity, RTO/RPO, key escrow risk); updated `security/network-data-findings.md` with `Status (2026-12-16)` for `F-01`–`F-04` and the Slide 22 C4 before/after risk analysis; appended the Part A index to `security/README.md`.
- Verification: `npx prettier --write` on the four Markdown files (exit `0`), secret-pattern grep confirmed zero secret values (only match was the public 64-hex backup SHA-256 checksum), and `npm run check` passed ESLint, `tsc --noEmit`, `201/201` Vitest tests, and Prettier `format:check` (exit `0`).
- Human verification / remaining scope: Student reviews all Part A documents for oral defense, completes Copy 3 offline backup, rotates VM account credential, enables GitHub Push Protection, and handles Git publication and `sec-0.3` tagging once Part B completes.


### 2026-12-16 — KKS Tugas 3 Part A Risk-ID Corrections (`T-18`–`T-20` / `R-18`–`R-20` Addendum)

- Tool / Agent: Antigravity, Documentation Specialist & Knowledge Architect.
- Purpose / prompt: Execute Brief 05b (`temp/tugas3-plan/brief-05b-risk-id-corrections.md`) after planner review identified misattributed risk IDs in the Part A before/after analysis (`R-16`/`R-07` for transport, `R-06` for logging, `R-15` for `F-01`).
- Output used: Appended `## 2026-12-16 addendum — Tugas 3 Part A network, transport, detection and recovery threats` to `security/threat-model.md` (`T-18`–`T-20`) and `security/risk-register.md` (`R-18`–`R-20`, preserving all existing historical rows byte-identical); corrected risk-ID mappings in `security/network-data-findings.md` and `security/README.md` (`R-18` for TLS transport, `R-19` for logging/detection as `Remaining (Part B)`, `R-20` for backup recoverability with `R-13` secondary for backup confidentiality, `F-01` scoped strictly to `R-03`/`R-13`, and VM credential rotation moved to `Risks reduced` with no credential detail).
- Verification: `git diff --stat security/threat-model.md security/risk-register.md` confirmed `2 files changed, 20 insertions(+)` with zero edits to historical rows; `Select-String` across `security/*.md` verified zero remaining misattributed Part A references; Prettier and `npm run check` (`201/201` unit tests, ESLint, `tsc`, Prettier `format:check`) exited `0`.
- Human verification / remaining scope: Student reviews the new `R-18`–`R-20` addendum and updated before/after matrix; no system, VM, or Git-write operations performed.


### 2026-12-16 — KKS Tugas 3 Part B Detection, Alert Analysis, Playbooks, BCP & Simulation Report

- Tool / Agent: Antigravity, Documentation Specialist & Knowledge Architect.
- Purpose / prompt: Execute Brief 07 (`temp/tugas3-plan/brief-07-kks-partb-docs.md`) to synthesize planner-captured Part B VM telemetry, rule tuning, and live incident simulation transcripts (`security/detection/`) into complete Part B documentation without touching the VM, running scripts, or mutating Git.
- Output used: Created `security/detection/README.md`, `security/detection/alerts-analysis.md` (C4 TP/FP/FN table across all 9 alerts/missed detections + tuning + blind spots + confusion matrix), `security/playbooks/pb-01-credential-bruteforce.md`, `security/playbooks/pb-02-data-destruction-restore.md`, `security/playbooks/pb-03-port-scan.md`, `security/bcp.md`, and `security/tabletop-report.md` (C5 executed incident simulation report with `TTD 32 s`, containment `5 s`, `RTO 19 s/45 s`, `RPO 73 s / 1 row`, honest gap analysis, and `IMP-01`–`IMP-06`); appended Part B residual status for `R-19` (`2×4 = 8 High`) to `security/risk-register.md` without altering existing rows; updated `docs/keamanan.md` OWASP A09 status from `planned` to `partial`; appended the Part B evidence index to `security/README.md`.
- Verification: `npx prettier --write` on all new/updated `.md` files (exit `0`), `git diff --stat security/risk-register.md` confirmed `15 insertions(+)` with zero edits to historical rows, secret-pattern grep found zero secret values, and `npm run check` passed ESLint, `tsc --noEmit`, `201/201` Vitest tests, and Prettier `format:check` (exit `0`).
- Human verification / remaining scope: Student reviews all Part B documents for the live demo (re-triggering S1–S3 via `simulate-guessing.sh`), executes `IMP-01`–`IMP-06` per schedule, and handles Git commit/push/tagging.

### 2026-12-16 — Tugas 3 planner work: KKS lab VM, detection stack, incident simulation, PemWeb security headers

- Tool / Agent: Claude Code (Claude Opus 5.5), planner and engineer; agy executed the documentation briefs logged above.
- Purpose / prompt: Plan Tugas 3 for PemWeb, KKS and Kripto; do the work that needs sudo or code myself; verify every agy brief against the real diff and evidence.
- Output used:
  - KKS Part A on the `PrivateSession-KKS` VM over SSH: host-only network `192.168.56.10/24`, NTP, PostgreSQL 16 on loopback, app `03939d3` as a sandboxed systemd service, nginx with TLS 1.2/1.3, UFW segmentation, encrypted backup timer, timed restore drill, and before/after nmap/TLS evidence in `security/*.txt`.
  - Laptop F-01 fix script for the user to run elevated.
  - KKS Part B: an rsyslog central store, the `ps-detect` detector with rules R1–R3 and tuning to v2 (`security/detection/`), `simulate-guessing.sh`, and an executed incident simulation (`incident-sim.sh`, transcript with a correction block for my own harness bug).
  - PemWeb security headers: `securityHeaders()` in `next.config.ts`, a no-nonce CSP per the installed Next.js CSP guide (nonces are incompatible with Partial Prerendering), `tests/security-headers.test.ts` and `tests/e2e/security-headers.spec.ts`, plus the `docs/keamanan.md` A02 row, configuration section and residual rows.
- Verification:
  - `npm run check` (209/209); `npm run build`; public E2E 36 passed and 0 failed on port 3900. Windows reserves TCP 2999–3098 and 3199–3298 on this host, so port 3000 is not available.
  - `test:db` passes, but slowly.
  - A database-backed E2E run against `_test` failed because the spec requires `privatesession_dev`. Against `privatesession_dev` (pg_dump backup taken first) it failed with Prisma timeouts. I removed exactly the 11 fixture users and 8 meetings that run left behind, checked against the pre-run backup.
  - Root cause still open: every PostgreSQL round-trip on :5432 takes ~250 ms, against ~0.3 ms on another loopback port. The suspect is the KKS inbound-block firewall rule; it needs an elevated check.
- Human verification / remaining scope: The user runs the elevated firewall check. The user also rotates the VM password shared in chat, makes the offline backup copy 3, and handles all Git work.


### 2026-12-16 — Kriptografi Tugas 3 Documentation (`ADR-009`/`ADR-010`, `docs/kriptografi/tugas-3.md`, `docs/keamanan.md`, `README.md`)

- Tool / Agent: Antigravity, Documentation Specialist & Knowledge Architect.
- Purpose / prompt: Execute Brief 08 (`temp/tugas3-plan/brief-08-kripto-docs.md`) to document Kriptografi Tugas 3 Part A (Ed25519-signed meeting reviews) and Part B (KEK → DEK per-meeting envelope encryption, rotation, and revocation) against the R3 rubric, real codebase (`file:line`), live unit runs, and planner DB test evidence (`temp/tugas3-plan/reports/kripto-testdb-evidence.txt`), without modifying code, tests, schema, env files, `lib/crypto/review-keys.json`, or Git.
- Output used: Appended `ADR-009` and `ADR-010` to `KEPUTUSAN.md` (explicit criteria comparison tables, consequences, review triggers, test evidence; `ADR-001`–`ADR-008` preserved); created `docs/kriptografi/tugas-3.md` (problem/users/threats, code-cited mechanisms, 6-row key-roles table, Part A & Part B Mermaid data-flow diagrams, public-key authenticity and empty-registry note, key lifecycle + 3 compromise runbooks with exact `npm run keys` commands, A3 & B4 scenario tables, before/after benefit proof, assumptions/security boundaries/limitations including the Windows PostgreSQL latency note); updated named rows in `docs/keamanan.md` (A04, env table, residual single-static-key row) and added `### Kripto Tugas 3 (v0.3)` to `README.md`.
- Verification: Ran `npm test -- --reporter=verbose tests/crypto/review-signature.test.ts` (`12/12` passed) and `tests/crypto/envelope.test.ts` (`16/16` passed); verified `npx prettier --write` on the four changed `.md` files (exit `0`), zero-secret grep (`0` secret values), and `npm run check` (`19/19` files, `237/237` tests, ESLint, `tsc --noEmit`, Prettier `format:check`, exit `0`).
- Human verification / remaining scope: Student generates real local keys with `npm run keys -- kek:new .env.local` and `sign:new .env.local`, commits updated `lib/crypto/review-keys.json`, runs `migrate` and `status`, reviews `docs/kriptografi/tugas-3.md` and `KEPUTUSAN.md` for the ±3-minute demo, and handles Git commit/push/`v0.3` tagging.

### 2026-12-16 — Kripto Tugas 3 implementation and review of brief 08 (Claude Code, planner/engineer)

- Tool / Agent: Claude Code (Claude Opus 5.5). Documentation was written by agy (brief 08) and reviewed by the planner against the code and tests.
- Purpose / prompt: Implement Kripto Tugas 3. The user chose Part A = Ed25519-signed reviews and Part B = per-meeting KEK→DEK envelope encryption.
- Output used:
  - Libraries: `lib/crypto/envelope.ts`, `meeting-cipher.ts`, `review-signature.ts`, the `review-signing.server.ts` and `meeting-crypto.server.ts` server modules, and `lib/meetings/key-rotation.ts`.
  - App integration: the repository and Server Action, API routes and the detail page.
  - New endpoints: `/meetings/{id}/review/signed/` and `/review-keys/`.
  - CLIs: `scripts/keys.ts` and `scripts/verify-review.ts`.
  - An additive migration (dev DB backed up first: `local-backups/before-kripto-envelope-*.dump`) and OpenAPI 0.6.0.
- Verification:
  - `npm run check`: 238/238. `npm run build` passes. Public E2E: 36 passed.
  - DB suites 76/76: 5 `aksi-langsung` tests hit setup timeouts from the workstation's PostgreSQL stalls in the combined run, then passed 10/10 in isolation.
  - After a review fix: 53/53 across `kripto`, `meetings` and `akses`.
  - Evidence: `temp/tugas3-plan/reports/kripto-testdb-evidence.txt`.
- Review finding fixed: brief 08 noted that `POST /api/v1/meetings/` created meetings without a DEK. It now wraps a DEK in the same transaction and returns 503 (creating nothing) when the KEK ring is missing. Covered by `I-B1b` and a unit test. `docs/kriptografi/tugas-3.md` was corrected to match.
- Human verification / remaining scope:
  - The user generates real keys (`npm run keys -- kek:new .env.local`, `sign:new .env.local`) and commits `lib/crypto/review-keys.json`.
  - The planner then runs `keys -- migrate` on the dev DB.
  - The student must be able to explain every module for the demo.

### 2026-12-16 — Kripto key setup verification, dev data migration, offline backup copy (Claude Code)

- After the user generated keys, the planner checked key presence by length and id only, and ran a sign/verify round trip against the committed registry.
- Backed up the dev DB, then ran `npm run keys -- migrate` (6 meetings, 4 segments re-encrypted; 0 legacy left).
- Verified with the KEK ring only (4/4 segments) and with `npm run db:verify`.
- Copied the encrypted VM backup to the user's USB drive with matching SHA-256, and updated the KKS backup docs to mark 3-2-1 copy 3 as done.

### 2026-12-16 — Pre-commit rubric review and documentation fixes for Tugas 3 (Claude Code)

- Purpose: the user asked for a full review against the three Tugas 3 rubrics before committing, then approved applying the redaction and all documentation fixes.
- Review: compared each rubric line with the working tree; ran `npm run check` (238/238) and gitleaks on the committed history (clean) and on all pending files (1 finding: an SSH key fingerprint in a log excerpt).
- Changes: redacted the SSH client key fingerprint in `security/detection/evidence/central-log-excerpts.txt` (line numbers kept, note at the end of the file); updated stale text in `docs/keamanan.md` (revision header, Kripto test count, two new endpoints in the traceability table, result analysis, two residual-risk rows), `README.md` (key setup steps and env names, counts, signed reviews, `v0.3`/`sec-0.3`), `docs/kriptografi/tugas-3.md` (current registry key, operator setup evidence, counts, evidence file now inside the repo), `KEPUTUSAN.md` (`ADR-009`/`ADR-010` evidence), `security/data-classification.md` (sections 2–3 rewritten to the current state), `security/README.md`, `bcp.md`, `secrets.md`, `network-data-findings.md`, `network-scope.md`. Added `docs/kriptografi/bukti-pengujian.txt` (fresh verbose output: 28/28 unit, 12/12 database; local path replaced with `<repo>`).
- Verification: gitleaks on pending files and on history both report no leaks after the redaction; grep finds no remaining "Brief NN"/"planner" wording in repository Markdown; raw evidence logs were left unchanged apart from the redaction.

### 2026-12-17 — Practicum module 11 code changes (Claude Code)

- Tool / Agent: Claude Code (Claude Opus 5.5), planner/engineer.
- Purpose / prompt: The user asked for a feasibility check of practicum module 11 (OWASP lab) against PrivateSession, then for the code changes first.
- Output used: `lib/log-keamanan.ts` (structured security events `akses_ditolak` and `login_gagal`), logging hooks in `lib/api/auth.server.ts`, `lib/api/problem.ts`, the three meeting `[id]` Route Handlers and `lib/auth/core.ts`; `scripts/cek-header.mjs` with `npm run security:headers`; tests `tests/api/meeting-idor.test.ts` and `tests/log-keamanan.test.ts`.
- Verification: `npm run check` 251/251 (lint, types, Prettier clean). Mutation check: removing the owner scope from PATCH makes 3 of 5 IDOR tests fail; the file was restored.
- Human verification / remaining scope: the student reviews the logging fields, decides on `npm audit fix` and triage, takes the XSS "before" screenshots, and handles the `praktikum/modul-11` branch, commit and PR.

### 2026-12-19 — Practicum module 11 evidence and technical document draft (Claude Code)

- Tool / Agent: Claude Code (Claude Opus 5.5), planner/engineer.
- Purpose / prompt: "screenshots done. review it then rename it properly. then proceed": capture the remaining before/after evidence and draft `docs/praktikum/modul-11.md`.
- Output used: `docs/bukti/*.txt`, `docs/praktikum/screenshoot/modul-11/a05-xss-sesudah.png`, `npm audit fix` lockfile update, `app/api/v1/pengguna/route.ts` switched to the shared gate, `scripts/cek-header.mjs` exit fix, `docs/keamanan.md` updates, `docs/praktikum/modul-11.md` draft.
- Verification: every "before" was reproduced with temporary LAB code and every "after" with product code; `git grep` finds no LAB code or unsafe APIs; log lines contain no password, cookie or full email; `npm run check` 251/251.
- Human verification / remaining scope: the student took the XSS "before" screenshots, reviews the draft, and handles the branch, commit and PR.

### 2026-12-19 — PR #12 CI fix: lockfile out of sync on Linux (Claude Code)

- Tool / Agent: Claude Code (Claude Opus 5.5).
- Purpose / prompt: "fix this" with the failing GitHub Actions job link for PR #12.
- Output used: regenerated `package-lock.json` (lockfile-only audit fix from the `v0.3` lockfile, two `@emnapi` entries restored); notes in `docs/bukti/a03-sesudah.txt`, `docs/praktikum/modul-11.md` and `docs/keamanan.md`.
- Verification: Linux `npm ci` in Docker `node:24` reproduced the CI error on the old lockfile and passed on the new one; local `npm ci`, `npm run check` (251/251) and `npm run build` pass; `npm audit --omit=dev` shows only the triaged 3 high.
- Human verification / remaining scope: the student commits and pushes the lockfile and checks that CI is green.

### 2026-12-23 — Practicum module 12: automated tests and technical document draft (Claude Code)

- Tool / Agent: Claude Code (Claude Opus 5.6).
- Purpose / prompt: feasibility check of the module 12 PDF, then "branch sudah dibuat. kerjakan hingga modul-12.md siap" (no screenshots).
- Output used: `vitest.config.mts` (projects `unit` and `integrasi`, coverage thresholds), `playwright.config.ts` (setup project, `*_test` database, port 3100), `tests/support/{env-uji,e2e,data-e2e}.ts`, `prisma/seed-uji.ts`, new specs (`akses-tidak-sah`, `alur-inti`, `auth.setup`), new Vitest files (`meetings/schema`, `env-uji`, `api-db/sesi`) and cases in two existing ones, npm scripts, `.env.test.example`, `.github/dependabot.yml`, `overrides` for `effect` and `mysql2`, `serve` 14.2.8, `docs/bukti/m12-*.txt`, `docs/bukti/audit-modul-12.txt`, `docs/praktikum/modul-12.md`, README and `docs/keamanan.md` updates.
- Verification: `CI=1 npm run uji:semua` exit 0 (282 unit, 375 with integration, 91.96% lines, 99 E2E, no retries); six deliberate control breakages each turned the intended tests red; `npm audit` 0 findings; `npm ci` with the new lockfile passes on Linux.
- Corrected AI mistake: the module 12 preliminary assignment listed HTTP 404 for the `/admin/accounts/` page; the page renders the not-found UI with status 200.
- Human verification / remaining scope: the student reviews the document, commits, opens the pull request and checks CI.

### 2026-12-28 — Practicum module 13: container, CI and deployment preparation (Claude Code)

- Tool / Agent: Claude Code (Claude Opus 5.6).
- Purpose / prompt: feasibility check of the module 13 PDF, Dependabot PR review, then "oke, urutan kerja 1 sebelumnya sudah. lanjut" (Vercel + Neon, text evidence only).
- Output used: three-stage `Dockerfile`, `compose.yaml`, `.dockerignore`, `vercel.json`, `ci.yml` with PostgreSQL 18, Dependabot groups, `/api/health/`, per-command database policy (`lib/database/lab-config.ts`, `prisma.config.ts`, ADR-011), `scripts/prepare-release.ts`, `lib/auth/bootstrap.ts`, session prerender fix, per-environment signing keys in `scripts/keys.ts`, trusted client IP on Vercel, new tests, `docs/bukti/m13-*.txt`, draft `docs/praktikum/modul-13.md`, OpenAPI 0.7.0.
- Verification: every step of `ci.yml` run locally in a clean copy without `.env` files (309 unit, 97 integration, 92.62% lines, 99 E2E); image built from Git-tracked files only; Compose health check 200/503/200; sign-in inside the container; KKS Compose stack still healthy; four broken controls all caught; gitleaks reports only the known allow-listed example.
- Corrected AI mistake: a Compose evidence label claimed three failed health checks while the service was still shown as healthy; the evidence was taken again.
- Human verification / remaining scope: the student commits and pushes, runs the deliberate red CI run, sets the `main` ruleset, creates the Vercel and Neon projects, and enters the production secrets. The document still has `@@` placeholders for those results.

### 2026-12-28 — Practicum module 13: production evidence and final document (Claude Code)

- Tool / Agent: Claude Code (Claude Opus 5.6).
- Purpose / prompt: "saya ingin modul-13.md di push versi final"; guide the CI evidence, `main` ruleset, Vercel and Neon steps, then complete the document.
- Output used: final `docs/praktikum/modul-13.md`, `docs/bukti/m13-produksi.txt`, environment table and version corrections in `docs/keamanan.md` and `README.md`, a local ignored script that prints the session cookie with its value censored.
- Verification: CI green, deliberately red, then green again; required checks read back with `gh api` (the first save had an empty list and was corrected); preview migrated its own Neon branch; read-only production smoke test; cookie has Secure, HttpOnly and SameSite=Lax; `npm audit` reports 0.
- Human verification / remaining scope: the student did all Git writes, account setup, secret entry, the first sign-in and the removal of the bootstrap variables. The AI never received a production password or connection string.

### 2027-01-02 — Final Project stage 1: requirements, evaluation plan and test permission (Claude Code)

- Tool / Agent: Claude Code (Claude Opus 5.6).
- Purpose / prompt: review the three Final Project briefs and the current readiness, then "lakukan tahap 1 hingga siap commit oleh saya".
- Output used: `docs/kebutuhan.md` rewritten as 18 user requirements with priorities and testable criteria plus 6 quality targets; `docs/evaluasi/README.md` (four-dimension plan), `docs/evaluasi/usability-sus.md` and `docs/evaluasi/formulir-sus.md` (Indonesian SUS form); `security/roe.md`, `security/assessment-plan.md` and the test scope in `security/README.md`. No application code changed.
- Scope decision: `CAP-01`, `AI-01`, `WS-01` and `MEDIA-01` were never built and are now listed outside `v1.0`. The document also states the percentage with these four counted as not met.
- Verification: criteria compared with the source code and existing tests; 57 relative links checked; Gitleaks finds nothing in the new files; CVSS v4.0 rating table read on first.org; SUS wording compared between two publications, because the original paper is behind a paywall. No scan or active test was run.
- Not built yet when this was written: the visible release version (`K-17.3`).
- Human verification / remaining scope: the student reviews the requirements, approves the test scope by committing `security/roe.md`, compares the SUS wording with the original paper if campus access allows, and recruits real respondents.

### 2027-01-02 — Final Project stage 2: baseline, improvements and release version (Claude Code)

- Tool / Agent: Claude Code (Claude Opus 5.6).
- Purpose / prompt: after stage 1 was merged, "saya pilih MIT ... ya, lakukan", with a temporary `sudo` password for the lab VM.
- Output used: `scripts/measure-performance.ts` and `scripts/seed-performance.ts`; prerendered headings and fallbacks that keep their size; `lib/meetings/list.ts` with 20 meetings per page, a new index and a segment count for the shown meetings only; `SignOutButton` in its own file; `method="post"` on the sign-in form; release version in the footer; `LICENSE` (MIT), `CHANGELOG.md`, `ATTRIBUTION.md`; `docs/evaluasi/perbaikan.md` with the measurements.
- Lab VM: snapshot, then one encrypted backup with a verified checksum (`security/evidence/00-preparation.txt`). The password was passed through standard input once and is not stored. `security/roe.md` section 8 records this change. No scan was run against the VM.
- Verification: 420/420 unit and database tests (92.72% lines), 105/105 browser tests, lint, types and formatting. The development database was backed up before the migration, and its encrypted fixtures were verified afterwards.
- Corrected AI mistakes: the first measuring script reported an INP of 704 ms because the field was at the edge of the screen and nothing had to be repainted; the script was fixed and the baseline measured again (40 ms). An index alone was planned for the library, but the query plan showed that the count over all users' segments was the real cost. Moving the sign-out button was expected to shrink the download, but the scripts are still prefetched, and the report says so.
- Existing defect found: the sign-in form could put the password in the URL when sent before the scripts had loaded. It was reproduced on the local build, fixed and covered by a test. It gets a CVSS rating in the assessment.
- Human verification / remaining scope: the student reviews the changes and the MIT copyright name, changes the VM password, and merges. All measurements are repeated on the release candidate.

### 2027-01-02 — Final Project stage 3a: lab VM rebuild and assessment scripts (Claude Code)

- Tool / Agent: Claude Code (Claude Opus 5.6).
- Purpose / prompt: "merge sudah ... ya, siapkan skrip nya".
- Output used: `security/vm/rebuild-vm.sh` (backup, clean checkout of one commit, install, keys, build, migrations, start, key migration, rollback on failure) and `security/vm/assess-vm.sh` (the assessment parts that need root). The owner runs both with `sudo`; no password is shared.
- Verification: both scripts were rehearsed on the VM without `sudo`, next to the running application, in a temporary folder with its own database: old build `03939d3` to `17fa889`, the rollback path, the key migration, the restore drill and the cleanup. The rehearsal was removed afterwards. Parts that need root (firewall, SSH, Lynis, the real service) could not be rehearsed.
- Corrected AI mistakes: the rehearsal showed two errors in the first version. `systemd-run` did not accept a relative program path, and it replaced `${...}` inside the account script. Both were fixed and the rehearsal repeated.
- Checks without the VM at `17fa889`: `npm audit` 0 findings in production packages and 3 in development packages; Gitleaks full history 0 findings; branch rules and workflow permissions read.
- Human verification / remaining scope: the student runs the scripts on the VM and stores the new key-encryption key in a password manager.

### 2027-01-02 — Final Project stage 3b: security assessment of the release candidate (Claude Code)

- Tool / Agent: Claude Code (Claude Opus 5.6).
- Purpose / prompt: "selesai." (the owner had run the rebuild and assessment scripts on the VM).
- Output used: `security/vm/ap-http.mjs` (126 checks over HTTPS), `tests/api-db/manipulasi.test.ts` (changed stored data), evidence for AP-01 to AP-14, `security/findings.md`, `security/remediation-plan.md`, `security/vm/harden-vm.sh`, and code fixes: sign-in limit per client address behind the VM's own proxy, one answer for every refused sign-in, input checks for NUL characters and the page number, literal search text, updated development packages, actions pinned by commit.
- Verification: type check, lint and 320 unit tests passed on the laptop. The 117 database tests passed in a temporary folder on the VM, because the laptop was short of memory and its PostgreSQL connections timed out. The sign-in limit was compared with and without the fix on a release build.
- Corrected AI mistakes: (1) the assistant typed `lxc list` on the VM to read its state; Ubuntu then installed LXD by itself. It was not used; the removal is a step of `harden-vm.sh`, and the event is recorded in `findings.md`. (2) The first version of the HTTPS script sent forms in the wrong format, which its control cases showed. (3) The first version of the tampering tests opened several connections at once and was too slow.
- Human verification / remaining scope: the student runs `harden-vm.sh`, reviews and merges the change, sets the tag rule. Retest, image scan and the report follow.

### 2027-01-02 — Final Project stage 3c: server fixes, image scan and retest (Claude Code)

- Tool / Agent: Claude Code (Claude Opus 5.6).
- Purpose / prompt: "selesai." (the owner had run `harden-vm.sh` and restarted the VM and the laptop).
- Output used: check of the VM after the restart, Trivy scan of the release image and of the PostgreSQL image, SBOM for `v1.0`, updated base image, removal of the package managers from the final image, a second address in the sign-in limit test, updated findings and plan.
- Verification: V-04 and V-08 are closed after a check on the VM. The new image was started read-only and without capabilities and shows Version 1.0.0. High findings with an available fix went from 39 to 0.
- Corrected AI mistakes: `harden-vm.sh` stopped at step 4 in its first run, because `grep -r` does not follow links and the nginx site is a link. Nothing was damaged; the corrected script finished. The first image build failed because of a network error, which the assistant noticed only when the scan had no image.
- Human verification / remaining scope: the student reviews and merges the change, rebuilds the VM from the merged commit, and sets the tag rule. V-05 is closed after a missed backup has run at a later start.
