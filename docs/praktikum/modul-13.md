# Dokumen Teknis Modul 13 — Container, Deployment, dan CI/CD

Nama/NIM : Erlangga Aditya Permana / 105224038  
Repositori : <https://github.com/xvasgit/PrivateSession>  
URL produksi (HTTPS) : <https://privatesession-three.vercel.app/>  
Tautan run CI terakhir : <https://github.com/xvasgit/PrivateSession/actions/runs/52229898569> (push ke `main`, hijau)  
Branch kerja : `praktikum/modul-13`

**Penyesuaian terhadap contoh modul**

| Contoh modul                                               | Produk ini                            | Alasan                                                                                                              |
| ---------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `BUILD_STANDALONE=1`                                       | `PRIVATESESSION_CONTAINER_BUILD=1`    | Sudah dipakai sejak Tugas 2 KKS                                                                                     |
| Nilai tiruan pada baris `RUN` tahap builder                | Tidak ada                             | Build tidak membaca basis data maupun secret                                                                        |
| `AUTH_SECRET_CI` dan `SANDI_UJI` sebagai repository secret | Dibuat acak pada setiap run           | Tidak ada secret yang dapat bocor, dan pull request Dependabot menjalankan uji yang sama                            |
| `/api/health`                                              | `/api/health/`                        | Produk memakai `trailingSlash: true`. Tanpa garis miring jawabannya 308, yang oleh sebagian platform dianggap sehat |
| `next build` setelah `migrate deploy`                      | Ditambah `scripts/prepare-release.ts` | Mengisi katalog kosong dan membuat akun pertama tanpa menyimpan connection string produksi di laptop                |
| Tangkapan layar aturan `main` dan cookie                   | Keluaran teks `gh api` dan `curl`     | Dapat disalin dan diulang; nilai cookie disensor                                                                    |

---

## 1. Konfigurasi dan Secrets

**Variabel aplikasi**

| Nama                    | Kegunaan                                                   | Rahasia | Lokal                                                                  | CI                                            | Produksi (Vercel)                       |
| ----------------------- | ---------------------------------------------------------- | ------- | ---------------------------------------------------------------------- | --------------------------------------------- | --------------------------------------- |
| `DATABASE_URL`          | Koneksi PostgreSQL aplikasi                                | Ya      | `.env.local`, `.env.test`; di compose dirakit dari `POSTGRES_PASSWORD` | Ditulis di `ci.yml`, basis data sekali pakai  | Integrasi Neon (_pooled_)               |
| `BETTER_AUTH_SECRET`    | Menandatangani cookie sesi                                 | Ya      | `.env.local`, `.env.docker`                                            | Acak, dibuat konfigurasi uji                  | Nilai baru di pengaturan Vercel         |
| `BETTER_AUTH_URL`       | Origin yang dipercaya                                      | Tidak   | `http://localhost:3000`                                                | Diisi konfigurasi uji                         | Domain HTTPS produksi                   |
| `DATA_KEKS`             | Kunci pembungkus (KEK) untuk kunci enkripsi tiap meeting   | Ya      | `.env.local`, `.env.docker`                                            | Acak, dibuat konfigurasi uji                  | Kunci baru di pengaturan Vercel         |
| `DATA_KEK_ACTIVE`       | Id KEK aktif                                               | Tidak   | Sama dengan `DATA_KEKS`                                                | Diisi konfigurasi uji                         | Pengaturan Vercel                       |
| `REVIEW_SIGNING_KEY`    | Kunci privat Ed25519 untuk tinjauan                        | Ya      | `.env.local`                                                           | Dibuat dengan `keys sign:new` pada setiap run | Kunci baru di pengaturan Vercel         |
| `REVIEW_SIGNING_KEY_ID` | Id kunci; kunci publiknya di `lib/crypto/review-keys.json` | Tidak   | `.env.local`                                                           | Sama dengan di atas                           | Pengaturan Vercel                       |
| `DATA_ENCRYPTION_KEY`   | Kunci lama sebelum skema KEK                               | Ya      | `.env.local`                                                           | Acak, dibuat konfigurasi uji                  | Tidak diisi, karena tidak ada data lama |
| `CUACA_API_URL`         | Alamat Open-Meteo                                          | Tidak   | Kosong (bawaan)                                                        | Host `.invalid`                               | Kosong (bawaan)                         |

**Variabel migrasi, uji, dan container**

| Nama                                                                          | Kegunaan                                | Rahasia | Lokal                              | CI                                | Produksi (Vercel)                                                       |
| ----------------------------------------------------------------------------- | --------------------------------------- | ------- | ---------------------------------- | --------------------------------- | ----------------------------------------------------------------------- |
| `DATABASE_URL_UNPOOLED`                                                       | Koneksi langsung untuk `migrate deploy` | Ya      | Tidak dipakai                      | Tidak dipakai                     | Integrasi Neon                                                          |
| `SHADOW_DATABASE_URL`                                                         | Basis data bayangan `migrate dev`       | Ya      | `.env.local`                       | Tidak dipakai                     | Tidak dipakai                                                           |
| `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, `LEGACY_MEMBER_PASSWORD` | Akun pertama, sekali pakai              | Ya      | Diberikan saat perintah dijalankan | Tidak dipakai                     | Hanya saat rilis pertama; sudah dihapus setelah kata sandi awal diganti |
| `SANDI_UJI`                                                                   | Kata sandi akun E2E sintetis            | Ya      | `.env.test`                        | Acak pada setiap run              | Tidak dipakai                                                           |
| `POSTGRES_PASSWORD`                                                           | Kata sandi PostgreSQL container         | Ya      | `.env`                             | Ditulis di `ci.yml`, sekali pakai | Tidak dipakai                                                           |
| `PRIVATESESSION_CONTAINER_BUILD`                                              | Mengaktifkan output standalone          | Tidak   | Ditulis di `Dockerfile`            | Tidak dipakai                     | Tidak dipakai                                                           |

Integrasi Neon juga menambahkan variabel lain (misalnya `PG*` dan `POSTGRES_*`) yang tidak dibaca aplikasi. Tidak ada variabel berawalan `NEXT_PUBLIC_`. Setiap lingkungan memiliki secret sendiri, sehingga kebocoran di satu lingkungan tidak membuka lingkungan lain.

```console
$ git ls-files | grep -E '(^|/)\.env'
.env.example
.env.test.example
```

Kedua berkas hanya berisi nama variabel dan komentar.

**Health check.** [`app/api/health/route.ts`](../../app/api/health/route.ts) menjalankan `SELECT 1` pada setiap permintaan (`await connection()`), menjawab 200 atau 503 dengan `Cache-Control: no-store`, dan tidak menyebutkan penyebab galat kepada klien.

## 2. Container

### 2.1 Tahap Dockerfile

| Tahap     | Isi                                                                                                                                               | Ikut ke image akhir |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| `deps`    | `npm ci --ignore-scripts`. Hanya bergantung pada `package.json` dan lockfile, sehingga cache tetap dipakai selama keduanya tidak berubah          | Tidak               |
| `builder` | OpenSSL, mesin migrasi Prisma, kode sumber, `prisma generate`, dan `next build`. Dipakai juga oleh layanan `migrate` karena memerlukan Prisma CLI | Tidak               |
| `runner`  | `.next/standalone`, `.next/static`, dan `public`; berjalan sebagai pengguna 1000 (`node`)                                                         | Ya                  |

`.next/static` dan `public` disalin sendiri karena output standalone tidak memuatnya. Image dasar disematkan ke _digest_, sehingga build berikutnya memakai isi yang sama.

**`.dockerignore`** memakai daftar izin: baris pertama `**` menolak semua berkas, lalu hanya masukan build yang diizinkan (`app/`, `components/`, `lib/`, `public/`, migrasi, dan konfigurasi). Berkas `.env*`, `*.pem`, dan `*.key` ditolak lagi di akhir. Dengan cara ini, berkas rahasia baru tetap tertolak walaupun namanya tidak terduga.

### 2.2 Ukuran dan Isi Image

Lengkap di [`m13-image.txt`](../bukti/m13-image.txt).

```console
REPOSITORY:TAG                  SIZE
privatesession:v0.3             398MB
privatesession-migrate:latest   1.99GB
```

Image akhir berukuran sekitar seperlima tahap `builder`. Output standalone hanya membawa berkas yang benar-benar diimpor: 26 entri di `node_modules`, tanpa Prisma CLI, TypeScript, ESLint, Vitest, dan Playwright. Pemeriksaan di dalam image menemukan 0 berkas `.env` dan 0 kode sumber TypeScript, `docker history` tidak memuat secret, dan pengguna `node` tidak dapat menulis ke `/app`.

### 2.3 docker compose dan Health Check

Lengkap di [`m13-compose.txt`](../bukti/m13-compose.txt). [`compose.yaml`](../../compose.yaml) menjalankan `db`, `migrate`, dan `app` secara berurutan: `migrate` menunggu `service_healthy`, dan `app` menunggu `service_completed_successfully`.

```console
$ docker compose ps -a
SERVICE   IMAGE                    STATUS
app       privatesession:v0.3      Up 31 seconds (healthy)
db        postgres:18-alpine       Up 42 seconds (healthy)
migrate   privatesession-migrate   Exited (0) 32 seconds ago
```

| Keadaan                   | `/api/health/` | Isi                                        | Status `app`                             |
| ------------------------- | -------------- | ------------------------------------------ | ---------------------------------------- |
| Basis data hidup          | 200            | `{"status":"ok","waktu":"..."}`            | healthy                                  |
| `docker compose stop db`  | 503            | `{"status":"gagal","komponen":"database"}` | unhealthy setelah tiga pemeriksaan gagal |
| `docker compose start db` | 200            | `{"status":"ok","waktu":"..."}`            | kembali healthy tanpa restart            |

Port `db` tidak dibuka ke host, port aplikasi hanya terbuka di `127.0.0.1`, dan sistem berkas `app` hanya-baca.

## 3. Migrasi Basis Data

### 3.1 Keluaran

Di compose:

```console
5 migrations found in prisma/migrations
Applying migration `20261102152914_init_meeting_transcripts`
Applying migration `20261105143000_add_meeting_review`
Applying migration `20261106010000_add_accounts_ownership`
Applying migration `20261205014229_add_agenda_templates`
Applying migration `20261216142756_kripto_envelope_and_review_signature`
All migrations have been successfully applied.
```

Di produksi (log build Vercel):

```console
Applying migration `20261102152914_init_meeting_transcripts`
Applying migration `20261105143000_add_meeting_review`
Applying migration `20261106010000_add_accounts_ownership`
Applying migration `20261205014229_add_agenda_templates`
Applying migration `20261216142756_kripto_envelope_and_review_signature`
All migrations have been successfully applied.
Release: 4 agenda templates added.
Release: first accounts ready; remove BOOTSTRAP_* now.
```

### 3.2 Alasan Hanya `migrate deploy`

- **`migrate dev`** membuat migrasi baru dan dapat meminta reset basis data bila riwayatnya tidak cocok.
- **`db push`** mengubah skema tanpa berkas migrasi. Perubahannya tidak tercatat dan dapat menghapus kolom beserta isinya.
- **`migrate deploy`** hanya menjalankan SQL yang sudah ditinjau di pull request dan diuji di CI, lalu mencatatnya di `_prisma_migrations`.

Aturan ini juga dijaga oleh kode. `prismaDatasource()` di [`lab-config.ts`](../../lib/database/lab-config.ts) hanya memberi `migrate deploy` dan `migrate status` akses ke host jarak jauh. Perintah lain ditolak sebelum terhubung:

| Kontrol yang dirusak sengaja                             | Uji yang menjadi merah |
| -------------------------------------------------------- | ---------------------- |
| `db push` dan `migrate dev` diizinkan ke host jarak jauh | 7 dari 37              |
| TLS tidak diwajibkan untuk host jarak jauh               | 4 dari 37              |
| Konfigurasi sesi dibaca sebelum `headers()`              | 1 dari 2               |
| `/api/health/` menjawab 200 saat basis data gagal        | 1 dari 2               |

Keluaran lengkap ada di [`m13-mutasi.txt`](../bukti/m13-mutasi.txt).

**Risiko yang tersisa.** `migrate deploy` tetap menjalankan `DROP COLUMN` bila tertulis di migrasi, sehingga SQL harus ditinjau. Selain itu, migrasi selesai sebelum versi baru aktif. Selama jeda itu versi lama berjalan dengan skema baru, jadi kolom sebaiknya dihapus pada rilis setelah kode berhenti memakainya.

## 4. Continuous Integration

### 4.1 Isi `ci.yml` dan Alasan Urutan

[`ci.yml`](../../.github/workflows/ci.yml) berjalan pada setiap pull request dan push ke `main`, dengan layanan `postgres:18` sekali pakai.

| No  | Langkah                             | Alasan posisinya                                                                                        |
| --- | ----------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 1   | `npm ci`                            | Semua langkah lain memerlukan dependensi. Gagal bila lockfile tidak sinkron                             |
| 2   | `lint`, `typecheck`, `format:check` | Murah dan tidak memerlukan basis data                                                                   |
| 3   | `test:unit`                         | Logika, skema Zod, dan matriks akses, tanpa basis data                                                  |
| 4   | `prisma migrate deploy`             | Membuktikan migrasi dapat dibangun dari basis data kosong; syarat langkah 5 dan 8                       |
| 5   | `test:cakupan`                      | Uji unit dan integrasi dengan ambang cakupan 70% baris dan 60% cabang                                   |
| 6   | Kredensial E2E sekali pakai         | Kunci tanda tangan harus terdaftar sebelum build, karena kunci publiknya ikut dibundel                  |
| 7   | `npm run build`                     | Dijalankan setelah pemeriksaan murah lulus. Sengaja tanpa secret autentikasi, sama seperti build Docker |
| 8   | Seed dan `test:e2e`                 | Paling lambat; memerlukan basis data, build, dan Chromium                                               |

Laporan Playwright diunggah sebagai artifact selama 7 hari.

**Keamanan pipeline.** `GITHUB_TOKEN` hanya memiliki `contents: read`. Workflow tidak memakai repository secret. Action pihak ketiga (`gitleaks`) disematkan ke hash commit, karena tag dapat dipindahkan.

### 4.2 Bukti Run

| Run                       | Hasil                | Tautan                                                                            |
| ------------------------- | -------------------- | --------------------------------------------------------------------------------- |
| Pull request, pertama     | Hijau                | [52217321942](https://github.com/xvasgit/PrivateSession/actions/runs/52217321942) |
| Asersi sengaja disalahkan | Merah di `test:unit` | [52217971319](https://github.com/xvasgit/PrivateSession/actions/runs/52217971319) |
| Asersi dikembalikan       | Hijau                | [52222998740](https://github.com/xvasgit/PrivateSession/actions/runs/52222998740) |

Pada run merah, harapan status 503 di `tests/health.test.ts` diganti menjadi 200. Uji gagal dengan `expected 503 to be 200` (1 gagal, 308 lulus), dan semua langkah sesudahnya dilewati, termasuk build dan E2E. Setelah dipulihkan, `uji` kembali hijau dalam 3 menit 34 detik, dengan 99 uji E2E lulus.

### 4.3 Status Check Wajib pada `main`

```console
$ gh api repos/xvasgit/PrivateSession/rules/branches/main \
    --jq '.[] | select(.type=="required_status_checks") | .parameters.required_status_checks'
[{"context":"uji","integration_id":15368},{"context":"secrets-scan","integration_id":15368}]

$ gh pr view 20 --json mergeStateStatus --jq .mergeStateStatus     # uji hijau
CLEAN
$ gh pr view 16 --json mergeStateStatus --jq .mergeStateStatus     # belum ada uji yang hijau
BLOCKED
```

## 5. Deployment dan Uji Asap

**Platform:** Vercel Hobby dan Neon Free, region Singapura (`sin1`).

**Alasan:** Vercel membangun Next.js langsung dari GitHub dan menyediakan HTTPS otomatis. Neon adalah PostgreSQL, sehingga migrasi yang ada dapat dipakai, dan integrasinya memberi koneksi _pooled_ untuk aplikasi serta koneksi langsung untuk migrasi. Web service gratis Render tidur setelah 15 menit, dan migrasinya memerlukan job terpisah.

**Kuota yang diawasi:** jam komputasi Neon, yaitu 100 CU-jam per proyek setiap bulan. Pada 0,25 CU, kuota itu habis dalam 400 jam (sekitar 16–17 hari) bila basis data menyala terus. Karena itu tidak ada pemantau yang memanggil `/api/health/` secara berkala. Kuota lain: penyimpanan Neon 1 GB per proyek, 10 cabang Neon, dan Active CPU Vercel 4 jam per bulan.

**Pemisahan pratinjau:** setiap pratinjau memakai cabang Neon sendiri, misalnya `preview/praktikum/modul-13`. Kelima migrasi berjalan di cabang itu sebelum menyentuh produksi, dan `/api/health/` pratinjau menjawab `ok`. Log build-nya mencatat `Release: account bootstrap not requested`, karena secret produksi hanya diberikan ke environment Production.

**Uji asap** (hanya membaca, dijalankan dari laptop):

```console
$ curl -sI http://privatesession-three.vercel.app/
HTTP/1.0 308 Permanent Redirect
Location: https://privatesession-three.vercel.app/

$ curl -sI https://privatesession-three.vercel.app/
HTTP/1.1 200 OK
Content-Security-Policy: default-src 'self'; ... frame-ancestors 'none'
Permissions-Policy: camera=(), microphone=(), geolocation=(), ...
Referrer-Policy: same-origin
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
X-Content-Type-Options: nosniff
X-Frame-Options: DENY

$ curl -si https://privatesession-three.vercel.app/api/health/
HTTP/1.1 200 OK
Cache-Control: no-store
{"status":"ok","waktu":"2026-12-28T05:18:07.996Z"}

$ curl -s https://privatesession-three.vercel.app/api/v1/meetings/
{"type":"about:blank","title":"Unauthorized","status":401,"detail":"Authentication is required to access this resource.","instance":"/api/v1/meetings/"}
```

| Alamat tanpa login                            | Kode               |
| --------------------------------------------- | ------------------ |
| `/katalog/`, `/api/v1/templates/`             | 200                |
| `/meetings/`, `/account/`, `/admin/accounts/` | 307 ke `/sign-in/` |
| `/api/v1/meetings/`, `/api/v1/pengguna/`      | 401                |
| `/.env`                                       | 404                |

Keluaran lengkap ada di [`m13-produksi.txt`](../bukti/m13-produksi.txt).

**Cookie sesi produksi** (nilai disensor):

```console
POST /api/auth/sign-in/email/ -> 200
Set-Cookie: __Secure-private-session.session_token=<disensor>; Max-Age=28800; Path=/; HttpOnly; Secure; SameSite=Lax
POST /api/auth/sign-out/ -> 200
```

## 6. Kendala dan Penyelesaian

| No  | Kendala                                                                                          | Penyebab                                                                                                                                                                                                                     | Penyelesaian                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Build tanpa secret berhasil, tetapi pengguna yang sudah login selalu dikembalikan ke `/sign-in/` | `readIdentity()` membaca konfigurasi sebelum `headers()`. Tanpa konfigurasi, galatnya ditangkap dan dianggap "belum login", sehingga `/meetings`, `/account`, dan `/admin/accounts` di-_prerender_ sebagai pengalihan statis | `headers()` dibaca lebih dulu di luar `try`, ditambah uji regresi. CI juga membangun tanpa secret lalu menjalankan E2E               |
| 2   | Aplikasi dan migrasi menolak host `db` dan Neon                                                  | Penjaga dari Modul 6 hanya menerima `localhost`                                                                                                                                                                              | Aturan dibagi dua: perintah yang dapat merusak data tetap lokal, sedangkan aplikasi dan `migrate deploy` boleh jarak jauh dengan TLS |
| 3   | `migrate deploy` meminta `SHADOW_DATABASE_URL`                                                   | `prisma.config.ts` mewajibkannya untuk semua perintah migrasi                                                                                                                                                                | Hanya diwajibkan untuk `migrate dev`                                                                                                 |
| 4   | Folder migrasi tidak ada di dalam image                                                          | `.dockerignore` hanya mengizinkan `schema.prisma`. Di laptop masalah ini tidak terlihat, karena `Dockerfile.dockerignore` lokal lebih longgar dan didahulukan Docker                                                         | Migrasi ditambahkan ke daftar izin. Build diuji dari salinan berkas yang dilacak Git saja                                            |
| 5   | Kunci tanda tangan produksi akan memensiunkan kunci lab                                          | `keys sign:new` memensiunkan semua kunci aktif                                                                                                                                                                               | Kini hanya kunci lama milik berkas env yang sama yang dipensiunkan                                                                   |
| 6   | Jatah percobaan login dihitung bersama untuk semua pengunjung                                    | Alamat IP dari header diabaikan karena dapat dipalsukan                                                                                                                                                                      | Di Vercel dipakai `x-vercel-forwarded-for`, yang selalu ditimpa platform; di tempat lain perilakunya tetap                           |
| 7   | Ruleset `main` sudah aktif, tetapi PR dengan CI merah tetap dapat di-merge                       | Daftar check wajib masih kosong (`"required_status_checks": []`), karena belum ada check yang ditambahkan                                                                                                                    | `uji` dan `secrets-scan` dipilih dari GitHub Actions, lalu aturan diperiksa ulang lewat `gh api`                                     |
| 8   | Secret produksi sempat masuk juga ke environment Preview                                         | Environment belum dibatasi saat berkas env diimpor                                                                                                                                                                           | Dihapus sebelum ada deployment yang memakainya, lalu diimpor ulang untuk Production saja dengan tipe rahasia                         |

**Batasan.** Deployment pratinjau tidak diberi secret autentikasi, sehingga login di sana tidak tersedia. Neon tidur setelah 5 menit tanpa aktivitas, sehingga permintaan pertama sesudahnya lebih lambat.

## 7. Catatan Pemanfaatan AI

| Aspek                       | Isi                                                                                                                                                                                                                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alat                        | Claude Code (model Claude Opus 5.6) di terminal lokal                                                                                                                                                                                                                           |
| Perintah utama              | "check the feasibility of doktek 13 [PDF Modul 13]"; "cek semua PR dependabot itu, apakah aman untuk di merge semua"; "oke, urutan kerja 1 sebelumnya sudah. lanjut. tetap vercel + neon, pakai teks saja"                                                                      |
| Bagian yang dibantu         | Analisis kesenjangan; `Dockerfile`, `compose.yaml`, `.dockerignore`, `ci.yml`, `vercel.json`; endpoint health check; kebijakan koneksi basis data; skrip rilis; uji baru; pengambilan bukti; draf dokumen ini                                                                   |
| Cara verifikasi             | Image dibangun dari salinan bersih, bukan dari folder kerja. Seluruh langkah CI dijalankan lokal tanpa berkas `.env` sebelum push. Empat kontrol dirusak sengaja dan semuanya tertangkap uji. `permissions`, perintah migrasi, dan secret di setiap berkas konfigurasi ditinjau |
| Kesalahan AI yang ditemukan | AI awalnya memberi label "setelah tiga pemeriksaan gagal" pada keluaran `docker compose ps` yang masih menampilkan `app` healthy. Bukti diambil ulang dengan menunggu status unhealthy yang sebenarnya                                                                          |
| Batasan                     | AI tidak menjalankan Git tulis dan tidak masuk ke akun Vercel atau Neon. Commit, push, pull request, aturan `main`, dan pengisian secret saya kerjakan sendiri. Tidak ada nilai rahasia di dokumen dan bukti                                                                    |
