# Changelog

All notable changes to PrivateSession. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [1.0.0] - Unreleased

Final Project release for PAW, Kriptografi and KKS.

### Added

- Public deployment on Vercel and Neon, a container image with Docker Compose, and the health check `GET /api/health/`.
- CI that runs lint, types, unit, database and browser tests against PostgreSQL 18, plus a secret scan.
- Structured security log for rejected access and failed sign-ins, without secrets.
- Release version in the page footer.
- Pages in the meeting library: 20 meetings at a time, newest first.
- Requirements with acceptance criteria, an evaluation plan, rules of engagement and a security assessment plan.
- Repeatable performance measurement (`npm run perf`).
- MIT license and this changelog.

### Changed

- Next.js 16.5.3 and Better Auth 1.7.31.
- Live recording, AI reviews, contextual workspaces and media storage are outside the scope of version 1.0.

### Security

- Sign-in attempts are counted per client address on Vercel; forwarded addresses are ignored everywhere else.
- Accounts that still have their initial password cannot use the meeting API.
- The sign-in form never puts the password in the address bar.
- Sign-in attempts can be counted per client address behind an own proxy (`TRUSTED_PROXY`).
- Disabled accounts get the same answer as a wrong password.
- Input that the database cannot store is refused, and `%` and `_` are plain text in the meeting search.
- Smaller container image on an updated base, without package managers.
- Security assessment with findings, fixes and accepted risks in `security/findings.md`.

## [0.3] - 2026-12-16

### Added

- Ed25519 signature on every saved review, a signed JSON export and an offline check (`npm run review:verify`).
- One data key per meeting, wrapped by a replaceable key-encryption key (`npm run keys`).
- REST API `/api/v1/` with an OpenAPI description, agenda templates and the campus temperature.
- Access matrix for guests, members and administrators, and HTTP security headers.
- Lab server with TLS, firewall, central logs, detection rules, encrypted backups and incident playbooks.

## [0.2] - 2026-11-06

### Added

- PostgreSQL storage for meetings, transcript segments and reviews, encrypted with AES-256-GCM.
- Accounts with email and password, owner-only meetings and member administration.
- Container hardening, image scans and a software bill of materials (`sec-0.2`, 2026-11-08).

## [0.1] - 2026-10-13

### Added

- First public pages, upload validation and the AES-256-GCM component with its tests.
- Product boundary, threat model and asset inventory (`sec-0.1`, 2026-10-14).

[1.0.0]: https://github.com/xvasgit/PrivateSession/compare/v0.3...main
[0.3]: https://github.com/xvasgit/PrivateSession/compare/v0.2...v0.3
[0.2]: https://github.com/xvasgit/PrivateSession/compare/v0.1...v0.2
[0.1]: https://github.com/xvasgit/PrivateSession/releases/tag/v0.1
