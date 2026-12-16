# KKS Tugas 3 Part A — Encrypted Backup & Timed Restore Drill

- **Date:** 2026-12-16 (WIB)
- **Host & toolchain:** `PrivateSession-KKS` (Ubuntu 24.04.5 LTS), PostgreSQL `16.16`, GnuPG `2.4.4`
- **Primary evidence:** [`backup-restore-drill.txt`](backup-restore-drill.txt), [`vm-config-evidence.txt`](vm-config-evidence.txt) lines 112–127

## 1. Backup Design

| Component                  | Configuration                                                                                                                                                           | Evidence                                                                                                                           |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Backup script              | `/usr/local/sbin/privatesession-backup` running `pg_dump -Fc \| gpg --symmetric --cipher-algo AES256`                                                                   | [`backup-restore-drill.txt`](backup-restore-drill.txt) line 3                                                                      |
| Encryption algorithm       | GPG symmetric **AES-256** (`file(1): PGP symmetric key encrypted data - AES with 256-bit key salt`) wrapping application-layer AES-256-GCM encrypted `BYTEA` columns    | [`backup-restore-drill.txt`](backup-restore-drill.txt) lines 9, 21                                                                 |
| Passphrase storage         | `/etc/privatesession/backup.pass` (`-rw-------`, `root:root`, mode `0600`, `45` bytes; never in Git)                                                                    | [`vm-config-evidence.txt`](vm-config-evidence.txt) line 116                                                                        |
| Backup storage & integrity | `/var/backups/privatesession/*.dump.gpg` + matching `.sha256` checksum, both mode `0600` (`root:root`)                                                                  | [`vm-config-evidence.txt`](vm-config-evidence.txt) lines 124–127; [`backup-restore-drill.txt`](backup-restore-drill.txt) lines 7–8 |
| Schedule                   | Systemd timer `privatesession-backup.timer` → `privatesession-backup.service` daily at **`02:00 WIB`** with `Persistent=true` (next run: `Thu 2026-12-17 02:00:00 WIB`) | [`backup-restore-drill.txt`](backup-restore-drill.txt) lines 4, 32–33                                                              |
| Retention                  | `14 days` rolling retention                                                                                                                                             | [`backup-restore-drill.txt`](backup-restore-drill.txt) line 4                                                                      |

## 2. 3-2-1 Backup Copy Status

| Copy                                   | Location / Medium                                                                                         | Independent of Primary Host?                 | Verification                                                                                                                                                                                     | Status                                                                                                                                               |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Copy 1** (Primary on-host)           | VM `/var/backups/privatesession/privatesession_vm-20261216-160502.dump.gpg` (`5802` bytes, mode `0600`)   | No (same VM virtual disk as PostgreSQL)      | SHA-256 `3649cf04df5eb60e2198796b618783e7a2a6680ebe6502f28c1da5a50ee0b4ce`; `file(1)` confirms AES-256 PGP symmetric data ([`backup-restore-drill.txt`](backup-restore-drill.txt) lines 7–9, 27) | Complete                                                                                                                                             |
| **Copy 2** (Secondary local copy)      | Laptop `<workspace>/local-backups/vm/privatesession_vm-20261216-160502.dump.gpg` (outside Git repository) | Yes (separate host file system from VM disk) | SHA-256 verified identical to Copy 1 after transfer ([`backup-restore-drill.txt`](backup-restore-drill.txt) line 28)                                                                             | Complete                                                                                                                                             |
| **Copy 3** (Offline / off-site medium) | External USB drive / offline storage medium                                                               | Yes (air-gapped from laptop and VM)          | `privatesession_vm-20261216-160502.dump.gpg` copied to an external USB drive (2026-12-16 22:49 WIB); SHA-256 `3649cf04…0b4ce` identical on VM, laptop and USB; drive disconnected after copy     | **Done** ([`backup-restore-drill.txt`](backup-restore-drill.txt) copy-3 note); backup passphrase escrowed separately in the owner's password manager |

## 3. Timed Restore Drill & Integrity Verification

Executed on `2026-12-16` on `PrivateSession-KKS` into a newly created isolated database (`privatesession_restore`) without disturbing the live `privatesession_vm` database ([`backup-restore-drill.txt`](backup-restore-drill.txt) lines 11–25):

1. **Checksum verification:** `sha256sum -c` against `privatesession_vm-20261216-160502.dump.gpg.sha256` → **`checksum ok`** (`backup-restore-drill.txt` line 13).
2. **Decrypt and restore:** Piped `gpg` decryption directly into `pg_restore --no-owner --role=privatesession_app` into `privatesession_restore` (no unencrypted dump written to disk).
3. **Recorded timing:**
   - Start: `2026-12-16 16:05:04 +0700`
   - End: `2026-12-16 16:05:06 +0700`
   - **Measured restore duration:** **`1.38 s`** (`backup-restore-drill.txt` lines 12–16).
4. **Row-count & ciphertext integrity check:**

| Table               | Source (`privatesession_vm`) | Restored (`privatesession_restore`) | Match |
| ------------------- | ---------------------------: | ----------------------------------: | ----- |
| `User`              |                            2 |                                   2 | Yes   |
| `MeetingSession`    |                            2 |                                   2 | Yes   |
| `TranscriptSegment` |                            3 |                                   3 | Yes   |
| `AgendaTemplate`    |                            4 |                                   4 | Yes   |
| `Account`           |                            2 |                                   2 | Yes   |

All `3` restored `TranscriptSegment` rows retained non-empty `BYTEA` ciphertext, confirming application-layer AES-256-GCM encryption remained intact through dump, GPG encryption, decryption, and restore ([`backup-restore-drill.txt`](backup-restore-drill.txt) lines 18–21).

5. **Negative test (wrong passphrase):** Attempting `gpg` decryption with an incorrect passphrase was **rejected** ([`backup-restore-drill.txt`](backup-restore-drill.txt) lines 23–24), confirming backup confidentiality fails closed.

## 4. RTO / RPO Evaluation

| Metric                             | Target           | Measured / Configured                                               | Assessment                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------- | ---------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **RTO** (Recovery Time Objective)  | **≤ 30 minutes** | **`1.38 s`** (database decrypt + `pg_restore` on synthetic dataset) | **Met for DB restore.** Note that full-service RTO in a real outage also includes retrieving Copy 2/3 if the VM is lost, verifying or re-provisioning the service environment, supplying escrowed keys (`backup.pass`, `DATA_ENCRYPTION_KEY`, `BETTER_AUTH_SECRET`), restarting PostgreSQL / `privatesession.service` / `nginx`, and running smoke verification. Those operational steps stay within 30 minutes only when escrowed keys are readily available. |
| **RPO** (Recovery Point Objective) | **≤ 24 hours**   | Daily schedule at `02:00 WIB` (`Persistent=true`)                   | **Met by schedule.** Maximum potential data loss between successful scheduled runs is 24 hours; PostgreSQL WAL archiving / point-in-time recovery is not configured in this lab.                                                                                                                                                                                                                                                                               |

## 5. Key Escrow Risk

Neither the GPG backup passphrase (`/etc/privatesession/backup.pass`) nor the application-layer content encryption key (`DATA_ENCRYPTION_KEY` in `/etc/privatesession/app.env`) is included inside any `.dump.gpg` backup archive ([`backup-restore-drill.txt`](backup-restore-drill.txt) line 30):

- **Loss of `backup.pass`:** Every `.dump.gpg` archive becomes permanently undecryptable, rendering backups unusable.
- **Loss of `DATA_ENCRYPTION_KEY`:** PostgreSQL tables can still be restored from `.dump.gpg`, but every restored `TranscriptSegment` and `MeetingSession` review ciphertext fails AES-256-GCM authentication and remains permanently unreadable.
- **Required control (residual manual process):** Both secrets must be escrowed **separately from the backup media**, offline (e.g., an encrypted password vault or sealed offline recovery record), and verified periodically before any key rotation (KEK→DEK hierarchy and rotation are planned for Kripto Tugas 3).
