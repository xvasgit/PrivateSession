# Dokumen Teknis Modul 12 — Pengujian Otomatis

Nama/NIM : Erlangga Aditya Permana / 105224038  
Repositori : <https://github.com/xvasgit/PrivateSession>  
Branch kerja : `praktikum/modul-12`  
Pustaka : Vitest 5.0.4, @vitest/coverage-v8 5.0.4, Playwright 1.64.0 (Chromium), Next.js 16.4.5, Prisma 7.10.1, PostgreSQL 18, Node.js 24

**Penyesuaian terhadap contoh modul.** Entitas "item" pada modul adalah **meeting** (`MeetingSession`) di produk ini.

| Contoh modul                       | Produk ini                                         | Alasan                                                                                                |
| ---------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Basis data `produk_uji`            | `privatesession_test`                              | Sudah dipakai sejak Modul 9; penjaga memeriksa akhiran `_test`, bukan `_uji`                          |
| `tests/integrasi/`, `e2e/`         | `tests/api-db/`, `tests/e2e/`                      | Mengikuti struktur repositori yang sudah ada                                                          |
| `loadEnv` dari Vite                | `muatEnvUji()`, hanya membaca `.env.test`          | `loadEnv` pada mode `test` juga membaca `.env.local`, sehingga kunci lab dapat ikut terpakai saat uji |
| `vite-tsconfig-paths`              | `resolve.tsconfigPaths: true`                      | Alias `@/` sudah didukung bawaan Vite 8                                                               |
| `prisma migrate reset --force`     | `prisma migrate deploy` + `TRUNCATE` di seed       | Hasil data sama, tanpa perintah yang menghapus seluruh skema                                          |
| `trace: "on-first-retry"`          | `trace: "off"`                                     | Berkas trace menyimpan cookie sesi dan isian formulir                                                 |
| `npm run build` di dalam webServer | `npm run e2e` menjalankan build sebelum Playwright | CI sudah membangun aplikasi pada langkah tersendiri                                                   |

---

## 1. Strategi Pengujian

### 1.1 Fitur Inti

| Fitur                                              | Unit                                                                                                                                                           | Integrasi (PostgreSQL uji)                                                                                                                                                                                     | End-to-end                                                                                                                   | Skenario negatif                                                                                  |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| CRUD meeting milik sendiri                         | [`schema.test.ts`](../../tests/meetings/schema.test.ts) (25), [`meetings.test.ts`](../../tests/database/meetings.test.ts) (36, Server Action dengan `vi.mock`) | [`meetings.test.ts`](../../tests/api-db/meetings.test.ts) (14)                                                                                                                                                 | [`alur-inti.spec.ts`](../../tests/e2e/alur-inti.spec.ts), [`meetings.spec.ts`](../../tests/e2e/meetings.spec.ts)             | Judul 2 atau 81 karakter, `ownerId` sisipan, kode ganda, hapus meeting yang masih memiliki segmen |
| Autentikasi dan otorisasi                          | [`otorisasi.test.ts`](../../tests/otorisasi.test.ts) (21), [`auth.test.ts`](../../tests/auth.test.ts) (15)                                                     | [`sesi.test.ts`](../../tests/api-db/sesi.test.ts) (12), [`akses-tidak-sah.test.ts`](../../tests/api-db/akses-tidak-sah.test.ts) (27), [`aksi-langsung.test.ts`](../../tests/api-db/aksi-langsung.test.ts) (14) | [`akses-tidak-sah.spec.ts`](../../tests/e2e/akses-tidak-sah.spec.ts), [`accounts.spec.ts`](../../tests/e2e/accounts.spec.ts) | 401, 403, 404, cookie palsu, sesi kedaluwarsa, akun dinonaktifkan, percobaan login ke-11          |
| Transkrip terenkripsi dan tinjauan bertanda tangan | [`tests/crypto/`](../../tests/crypto/) (67)                                                                                                                    | [`kripto.test.ts`](../../tests/api-db/kripto.test.ts) (12)                                                                                                                                                     | [`meetings.spec.ts`](../../tests/e2e/meetings.spec.ts)                                                                       | Ciphertext diubah, kunci salah, dan tanda tangan tidak cocok harus gagal tanpa menampilkan teks   |
| Katalog template agenda                            | [`otorisasi.test.ts`](../../tests/otorisasi.test.ts) (izin `template:*`)                                                                                       | [`templates.test.ts`](../../tests/api-db/templates.test.ts) (14)                                                                                                                                               | [`alur-inti.spec.ts`](../../tests/e2e/alur-inti.spec.ts) (tamu membaca katalog)                                              | MEMBER membuat template: 403 dan tidak ada baris baru                                             |

### 1.2 Alasan Pemilihan Lapisan

- **CRUD meeting.** Batas panjang dan field sisipan diuji di unit karena hanya melibatkan skema Zod; 25 kasus selesai dalam milidetik. Kode ganda dan larangan hapus berasal dari _constraint_ PostgreSQL, sehingga mock tidak dapat membuktikannya dan harus diuji di lapisan integrasi. E2E hanya membuktikan bahwa formulir, Server Action, dan daftar tersambung.
- **Autentikasi dan otorisasi.** Matriks akses adalah data murni, cocok untuk tabel kasus unit. Filter pemilik ada di dalam kueri, sehingga dibuktikan dengan dua akun dan baris sungguhan. E2E mengulang penolakan lewat HTTP karena penyerang memanggil endpoint langsung, tanpa melewati tombol di halaman.
- **Kripto.** Sebagian besar uji ada di unit karena fungsi enkripsi tidak bergantung pada server. Integrasi memeriksa bahwa yang tersimpan benar-benar ciphertext.
- **Katalog.** Halamannya _async Server Component_, yang belum didukung Vitest, sehingga dibuktikan lewat E2E.

## 2. Konfigurasi dan Data Uji

### 2.1 Project Vitest

[`vitest.config.mts`](../../vitest.config.mts) menggantikan dua berkas konfigurasi lama:

```ts
projects: [
  { extends: true, test: { name: "unit", include: ["tests/**/*.test.ts"], exclude: ["tests/api-db/**", "node_modules/**"] } },
  { extends: true, test: { name: "integrasi", include: ["tests/api-db/**/*.test.ts"],
      setupFiles: ["tests/api-db/setup.ts"], fileParallelism: false, clearMocks: true, /* ... */ } },
],
```

- **`unit`** tidak menyentuh basis data atau berkas `.env`, sehingga dapat berjalan di CI tanpa PostgreSQL (`npm test`).
- **`integrasi`** memakai `fileParallelism: false` karena semua berkas memakai satu basis data uji dan mengosongkannya di `beforeEach`. Bila paralel, satu berkas dapat menghapus akun yang sedang dipakai berkas lain.

| Skrip                                  | Isi                                                              |
| -------------------------------------- | ---------------------------------------------------------------- |
| `npm run test:unit` / `test:integrasi` | Satu project saja                                                |
| `npm run test:cakupan`                 | Kedua project dengan laporan cakupan dan ambang                  |
| `npm run db:uji`                       | Migrasi basis data uji, lalu seed sintetis                       |
| `npm run e2e`                          | `db:uji`, build produksi, lalu Playwright                        |
| `npm run uji:semua`                    | Lint, tipe, unit, Prettier, migrasi uji, cakupan, build, dan E2E |

### 2.2 Penjaga, Fixture, dan Seed

**Penjaga.** [`tests/support/env-uji.ts`](../../tests/support/env-uji.ts) dipakai bersama oleh integration test, seed, dan Playwright, karena ketiganya menghapus data:

```ts
export function pastikanBasisDataUji(value: string | undefined): string {
  const url = localDatabaseUrl(value); // hanya loopback
  if (!decodeURIComponent(new URL(url).pathname).endsWith("_test"))
    throw new Error("DATABASE_URL in .env.test must name a *_test database.");
  return url;
}
```

Penjaga memeriksa **akhiran** nama, bukan `includes`, sehingga `privatesession_test_dev` tetap ditolak. Penjaga ini diuji sendiri di [`env-uji.test.ts`](../../tests/env-uji.test.ts) (5 uji).

**Kunci sekali pakai.** Rahasia sesi dan kunci enkripsi data dibuat acak untuk setiap kali uji. Pengecualiannya kunci tanda tangan tinjauan pada E2E: build produksi hanya menerima kunci publik yang terdaftar di `lib/crypto/review-keys.json`, sehingga kunci privat pasangannya tetap dibaca dari `.env.local`. Saya tidak melonggarkan pemeriksaan itu demi uji.

**Fixture integrasi.** [`buatDataUji()`](../../tests/api-db/data-uji.ts) membuat A dan B (MEMBER), ADMIN, SANDI_AWAL, serta satu meeting milik A.

**Seed E2E.** [`prisma/seed-uji.ts`](../../prisma/seed-uji.ts) membuat data berikut. Id meeting tetap, sehingga uji IDOR tidak bergantung pada urutan _autoincrement_.

| Akun                  | Peran  | Meeting                            |
| --------------------- | ------ | ---------------------------------- |
| `pengguna1@uji.local` | MEMBER | 9001 "Rapat perencanaan pengguna1" |
| `pengguna2@uji.local` | MEMBER | 9002 "Rapat rahasia pengguna2"     |
| `admin@uji.local`     | ADMIN  | tidak ada                          |

```text
$ npm run db:uji
Seed uji selesai: 3 akun, 2 meeting, dan 4 template sintetis.
```

Pada Better Auth, hash kata sandi disimpan di tabel `Account`. Pendaftaran publik dinonaktifkan sejak Modul 10, sehingga seed menulis akun langsung dengan `hashPassword` milik Better Auth, bukan lewat `signUpEmail`.

### 2.3 Playwright

[`playwright.config.ts`](../../playwright.config.ts):

- **Setup project.** [`auth.setup.ts`](../../tests/e2e/auth.setup.ts) login sekali untuk setiap akun dan menyimpan `storageState` ke `playwright/.auth/`, yang diabaikan Git karena berisi cookie sesi yang sah.
- **webServer.** `next start` pada port 3100 terhadap build produksi. `DATABASE_URL` diisi dari `.env.test` melalui `env`; Next.js tidak menimpa variabel yang sudah ada, sehingga basis data pengembangan di `.env.local` tidak terpakai.
- **Project.** `mobile`, `tablet`, dan `desktop`. Uji status HTTP hanya berjalan di `desktop` karena hasilnya tidak bergantung pada lebar layar.
- **Empat worker.** Modul memakai satu worker. Produk ini memakai empat karena uji yang mengubah data membuat akun atau kode acaknya sendiri, sedangkan data seed 9001 dan 9002 hanya dibaca atau dicoba diubah lalu ditolak.
- **Perpindahan basis data.** Sampai Modul 11, E2E berbasis data masih memakai `privatesession_dev`. Pada modul ini seluruhnya pindah ke `privatesession_test`.

## 3. Hasil Vitest

### 3.1 Keluaran

Lengkap di [`m12-unit.txt`](../bukti/m12-unit.txt) dan [`m12-integrasi.txt`](../bukti/m12-integrasi.txt):

```text
$ npm run test:unit                         $ npm run test:integrasi
 Test Files  23 passed (23)                  Test Files  6 passed (6)
      Tests  282 passed (282)                     Tests  93 passed (93)
```

Yang ditambahkan pada modul ini: 31 uji unit (skema Zod 25, penjaga basis data 5, pemilik dari sesi 1) dan 16 uji integrasi (login dan sesi sungguhan 12, segmen transkrip 3, ADMIN membuat anggota 1).

Contoh tabel kasus. Asersinya memeriksa field dan jenis galat, bukan hanya `success === false`:

```ts
it.each([
  ["judul 2 karakter", { ...sah, title: "ab" }, "title", "too_small"],
  [
    "judul 2 karakter + spasi",
    { ...sah, title: "   ab   " },
    "title",
    "too_small",
  ],
  // ...
])("menolak %s pada field yang tepat", (_, data, field, code) => {
  const issues = meetingCreateApiSchema.safeParse(data).error?.issues;
  expect(issues).toHaveLength(1);
  expect(issues![0]).toMatchObject({ path: [field], code });
});
```

Contoh mocking Server Action. Sesi, repository, `next/cache`, dan `next/navigation` diganti tiruan:

```ts
await expect(
  saveMeetingCommand(
    {},
    data({ ...valid, ownerId: "u-lain", userId: "u-lain" }),
  ),
).rejects.toThrow("REDIRECT:/meetings/1/");
expect(mocks.mutate).toHaveBeenCalledWith(
  mocks.db,
  { userId: "synthetic", sessionId: "session" }, // dari sesi, bukan formulir
  {},
  valid, // kunci sisipan dibuang skema
);
```

### 3.2 Bukti Uji Berubah Merah

Setiap kontrol dirusak sementara, uji dijalankan, lalu kode dikembalikan. Keluaran lengkap: [`m12-mutasi.txt`](../bukti/m12-mutasi.txt).

| Kontrol yang dirusak                                          | Lapisan   | Hasil                  | Uji yang gagal                                                     |
| ------------------------------------------------------------- | --------- | ---------------------- | ------------------------------------------------------------------ |
| `app/meetings/actions.ts`: `userId` diambil dari formulir     | Unit      | **1 gagal**, 35 lulus  | `takes the owner from the session, never from the form`            |
| `lib/meetings/schema.ts`: `.trim()` dihapus                   | Unit      | **1 gagal**, 24 lulus  | `menolak judul 2 karakter + spasi`                                 |
| `lib/meetings/schema.ts`: `.strict()` dihapus                 | Unit      | **1 gagal**, 24 lulus  | `menolak field tambahan ownerId (mass assignment)`                 |
| `lib/otorisasi.ts`: `pengguna:lihat` dibuka untuk semua peran | Unit      | **1 gagal**, 20 lulus  | `pengguna:lihat: guest false, MEMBER false, ADMIN true`            |
| `lib/otorisasi.ts`: `cakupanMeeting` tanpa `ownerId`          | Integrasi | **14 gagal**, 27 lulus | GET, PATCH, DELETE, segmen, daftar, dan Server Action oleh B/ADMIN |
| Sama seperti di atas, aplikasi dibangun ulang                 | E2E       | **5 gagal**, 13 lulus  | Kelima skenario objek milik `pengguna2`                            |

Cuplikan kegagalan pertama:

```text
     × takes the owner from the session, never from the form (module 12)
AssertionError: expected "vi.fn()" to be called with arguments: [ {}, …(3) ]
      "sessionId": "session",
-     "userId": "synthetic",
+     "userId": "u-lain",
```

Pada dua baris terakhir, kontrol positif (pemilik 200, ADMIN membaca daftar akun 200) tetap hijau. Jadi uji gagal karena filter pemilik hilang, bukan karena aplikasi rusak seluruhnya.

## 4. Hasil Playwright

### 4.1 Keluaran

Lengkap di [`m12-e2e.txt`](../bukti/m12-e2e.txt), diambil dari `CI=1 npm run uji:semua`:

_(Cuplikan; jalur berkas dipersingkat.)_

```text
Running 99 tests using 4 workers

  ok  2 [setup] › auth.setup.ts › masuk sebagai pengguna2 (2.6s)
  ok  1 [setup] › auth.setup.ts › masuk sebagai pengguna1 (2.6s)
  ok  3 [setup] › auth.setup.ts › masuk sebagai admin (2.6s)
  ok 65 [desktop] › tanpa login › PATCH dengan cookie sesi palsu ditolak 401 (166ms)
  ok 66 [desktop] › sebagai pengguna1 (MEMBER) › peran salah: GET /api/v1/pengguna/ ditolak 403 tanpa daftar email (1.0s)
  ok 80 [desktop] › sebagai pengguna1 (MEMBER) › objek pengguna2: PATCH dan DELETE menghasilkan 404 dan data tetap (1.1s)
  ...
  99 passed (3.6m)
```

### 4.2 Skenario Akses Tidak Sah

Sumber: [`akses-tidak-sah.spec.ts`](../../tests/e2e/akses-tidak-sah.spec.ts). Status aktual sama dengan yang diharapkan pada semua baris.

| Skenario                  | Permintaan                                    | Akun                | Diharapkan               | Aktual                   | Asersi tambahan                                                   |
| ------------------------- | --------------------------------------------- | ------------------- | ------------------------ | ------------------------ | ----------------------------------------------------------------- |
| Tanpa login (halaman)     | `/meetings/new/` dan `/meetings/9002/`        | tamu                | dialihkan ke `/sign-in/` | dialihkan ke `/sign-in/` | Judul meeting tidak tampil                                        |
| Tanpa login (API)         | `GET /api/v1/meetings/`                       | tamu                | 401                      | 401                      | Respons tidak memuat judul meeting                                |
| Tanpa login (API)         | `POST /api/v1/meetings/`                      | tamu                | 401                      | 401                      | Tidak ada baris baru di basis data                                |
| Cookie sesi palsu         | `PATCH /api/v1/meetings/9002/`                | cookie `forged`     | 401                      | 401                      | Baris 9002 tidak berubah                                          |
| Peran salah               | `GET /api/v1/pengguna/`                       | pengguna1           | 403                      | 403                      | Respons tidak memuat `@uji.local`                                 |
| Peran salah               | `POST /api/v1/templates/`                     | pengguna1           | 403                      | 403                      | Tidak ada template baru                                           |
| Peran salah (halaman)     | `/admin/accounts/`                            | pengguna1           | tampilan "not found"     | tampilan "not found"     | HTML mentah tidak memuat `@uji.local`                             |
| Objek milik pengguna lain | `GET /api/v1/meetings/9002/` dan `/segments/` | pengguna1           | 404                      | 404                      | Tidak memuat judul maupun kode; isi sama dengan id yang tidak ada |
| Objek milik pengguna lain | `PATCH` dan `DELETE /api/v1/meetings/9002/`   | pengguna1           | 404                      | 404                      | Baris 9002 tidak berubah                                          |
| Objek milik pengguna lain | Halaman `/meetings/9002/`                     | pengguna1           | tampilan "not found"     | tampilan "not found"     | HTML mentah tidak memuat judul                                    |
| Objek milik pengguna lain | `GET /api/v1/meetings/9002/`                  | admin               | 404                      | 404                      | ADMIN tidak melewati kepemilikan                                  |
| Kontrol positif           | `GET /api/v1/pengguna/`                       | admin               | 200                      | 200                      | Memuat `pengguna1@uji.local`                                      |
| Kontrol positif           | `GET /api/v1/meetings/9002/`                  | pengguna2 (pemilik) | 200                      | 200                      | Isi cocok dengan seed                                             |

**Pilihan status.** 401 dipakai bila identitas tidak diketahui. 403 dipakai bila identitas sah tetapi perannya tidak berizin, dan keberadaan endpoint tidak perlu dirahasiakan. 404 dipakai untuk objek milik orang lain, karena 403 akan mengonfirmasi bahwa id tersebut ada.

**Halaman tidak mengirim status 404.** Halaman terlarang menampilkan "not found", tetapi status HTTP-nya 200. Ini perilaku Next.js yang terdokumentasi: setelah _streaming_ dimulai, status tidak dapat diubah lagi. Karena itu asersi untuk halaman memeriksa HTML mentah, bukan status. Matriks pada Tugas Pendahuluan saya menulis 404 untuk `/admin/accounts/`; yang benar adalah tampilan "not found" dengan status 200. API tetap mengirim 404 sungguhan.

## 5. Cakupan Kode dan Audit Dependensi

### 5.1 Cakupan

Lengkap di [`m12-cakupan.txt`](../bukti/m12-cakupan.txt). Ambang: baris 70%, cabang 60%.

| Ukuran   | Pengukuran pertama | Akhir      | Ambang |
| -------- | ------------------ | ---------- | ------ |
| Baris    | 81,69%             | **91,96%** | 70%    |
| Cabang   | 72,49%             | **85,37%** | 60%    |
| Fungsi   | 90,74%             | **98,76%** | -      |
| Statemen | 80,14%             | **90,12%** | -      |

| Berkas penting                   | Baris  | Cabang |
| -------------------------------- | ------ | ------ |
| `lib/otorisasi.ts`, `lib/dal.ts` | 100%   | 100%   |
| `lib/meetings/schema.ts`         | 100%   | 100%   |
| `app/meetings/actions.ts`        | 100%   | 96,42% |
| `lib/meetings/repository.ts`     | 87,71% | 76,08% |
| `lib/auth/core.ts`               | 87,5%  | 79,41% |

**Analisis.** Pada pengukuran pertama, `lib/auth/core.ts`, `lib/auth/server.ts`, `lib/auth/session.server.ts`, dan endpoint autentikasi bernilai 0%, walaupun rata-rata baris sudah 81,69% dan melewati ambang. Penyebabnya semua uji lain mengganti `ambilSesi()` dengan tiruan, sehingga login dan pembacaan sesi yang asli tidak pernah dijalankan Vitest. Karena ini kontrol inti, saya menambah `sesi.test.ts`, bukan menurunkan ambang atau mengecualikan berkasnya.

Laporan berikutnya menunjukkan `updateSegment` dan `deleteSegment` di `lib/meetings/repository.ts` belum tersentuh Vitest. Keduanya mengubah transkrip, sehingga saya menambah uji bahwa B tidak dapat mengubah atau menghapus segmen milik A, baik lewat id meeting A maupun lewat id meeting miliknya sendiri.

Baris yang masih belum tercakup:

| Baris                                               | Isi                                           | Penilaian                                                                                 |
| --------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Route Handler, misalnya `meetings/route.ts` 176–177 | Cabang `catch` yang menjawab 500              | Hanya tercapai bila basis data gagal. Risiko rendah; pesannya tetap tanpa detail internal |
| `lib/meetings/repository.ts` 174–185                | Pemilik menghapus meeting lewat Server Action | Dibuktikan E2E di `meetings.spec.ts`, yang tidak dihitung dalam laporan Vitest            |
| `lib/auth/session.server.ts` 29–35                  | `requireIdentity()` untuk halaman akun        | Dibuktikan E2E di `accounts.spec.ts`                                                      |
| `app/account/actions.ts` 55–65                      | Email anggota sudah terpakai (P2002)          | Belum diuji. Bukan jalur akses tidak sah; dicatat sebagai pekerjaan lanjutan              |

### 5.2 Audit Dependensi

Lengkap di [`audit-modul-12.txt`](../bukti/audit-modul-12.txt).

| Perintah                                  | Sebelum                | Sesudah                     |
| ----------------------------------------- | ---------------------- | --------------------------- |
| `npm audit --omit=dev --audit-level=high` | 4 high                 | **0 temuan**, kode keluar 0 |
| `npm audit` (termasuk dev)                | 9 (1 moderate, 8 high) | **0 temuan**, kode keluar 0 |

| Temuan                                                 | Jalur                                   | Tindak lanjut                                                     |
| ------------------------------------------------------ | --------------------------------------- | ----------------------------------------------------------------- |
| `effect` ≤ 3.22.0, ReDoS (GHSA-7589-6fvf-x4pw)         | `prisma` → `@prisma/config`             | `overrides` ke 3.22.6                                             |
| `mysql2` ≤ 3.24.6, SQL injection (GHSA-f763-mv98-7rv9) | `prisma`; _peer_ opsional `better-auth` | `overrides` ke 3.27.0. Produk ini memakai PostgreSQL, bukan MySQL |
| `compression`, `minimatch`, `serve-handler`, `ajv`     | `serve` (devDependency)                 | `serve` 14.2.5 → 14.2.8                                           |

**Alasan `overrides`.** Perbaikan otomatis yang ditawarkan hanya `npm audit fix --force`, yang menaikkan Prisma ke versi mayor 8. Prisma 7.10.1 mengunci versi lama kedua paket, sedangkan versi yang diperbaiki masih berada pada mayor yang sama. Setelah `overrides`, `prisma generate`, `validate`, `migrate deploy`, dan seluruh uji tetap berjalan. `overrides` perlu dihapus ketika Prisma merilis versi yang sudah memakai paket baru.

### 5.3 Dependabot

[`.github/dependabot.yml`](../../.github/dependabot.yml):

```yaml
version: 2
updates:
  - package-ecosystem: "npm"
    directory: "/"
    schedule:
      interval: "weekly"
    open-pull-requests-limit: 5
```

Pembaruan datang sebagai pull request, sehingga diuji CI dan ditinjau sebelum digabungkan. _Security updates_ diaktifkan terpisah di Settings repositori.

## 6. Kendala dan Penyelesaian

| No  | Kendala                                                                              | Penyebab                                                                                                                                               | Penyelesaian                                                                                                      |
| --- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| 1   | E2E gagal tidak menentu (1–2 dari 99) dengan halaman masih "Saving…" setelah 5 detik | Diukur saat E2E berjalan: kueri pada koneksi terbuka 0,8 ms, tetapi membuka koneksi PostgreSQL baru median 420 ms dan maksimum 2,3 detik di laptop ini | Batas asersi dinaikkan dari 5 ke 15 detik untuk E2E berbasis data. Tidak ada asersi yang dilonggarkan             |
| 2   | Login E2E dijawab 429                                                                | Batas 10 login per 10 detik dari Modul 11 berlaku juga untuk uji                                                                                       | Pembantu login menunggu selama `x-retry-after`; `storageState` mengurangi jumlah login. Batasnya tidak dimatikan  |
| 3   | `package-lock.json` hasil npm di Windows membuat `npm ci` gagal di Linux             | npm di Windows membuang entri opsional `@emnapi/core` dan `@emnapi/runtime`, masalah yang sama dengan PR #12                                           | Entri dikembalikan dan `npm ci` diuji di Linux (WSL, Node 24): lockfile lama yang rusak gagal, yang baru berhasil |
| 4   | `dotenv -e .env.test` menampilkan bantuan, bukan menjalankan Prisma                  | Paket `dotenv` 18 dan `dotenv-cli` sama-sama menyediakan perintah `dotenv`, dan setelah `npm ci` yang terpanggil adalah milik `dotenv` 18              | Skrip memanggil `node node_modules/dotenv-cli/cli.js` secara langsung                                             |
| 5   | `Cannot find package '@/lib/auth/server'` di Vitest                                  | Alias `@/` hanya dikenal TypeScript dan Next.js                                                                                                        | `resolve.tsconfigPaths: true` di `vitest.config.mts`                                                              |
| 6   | Playwright lama selesai setelah uji terakhir                                         | Playwright menghentikan server lewat `taskkill`, yang memakan sekitar 40 detik di laptop ini                                                           | Dibiarkan: khusus Windows dan tidak memengaruhi hasil                                                             |

**Batasan.** CI saat ini hanya menjalankan project `unit` dan E2E halaman publik, karena belum ada PostgreSQL di GitHub Actions. Uji integrasi, cakupan, dan E2E berbasis data baru dijalankan secara lokal; pemindahannya ke CI dikerjakan pada Modul 13. E2E hanya memakai Chromium.

## 7. Catatan Pemanfaatan AI

| Aspek                       | Isi                                                                                                                                                                                                                                                                                                                                                                  |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alat                        | Claude Code (model Claude Opus 5.6) di terminal lokal.                                                                                                                                                                                                                                                                                                               |
| Perintah utama              | "lihat [PDF Modul 12] dan cek feasibility sebelum memulai dokumen teknis 12. anggap tidak perlu ada screenshot sama sekali"; "branch sudah dibuat. kerjakan hingga modul-12.md siap."                                                                                                                                                                                |
| Bagian yang dibantu         | Analisis kesenjangan; `vitest.config.mts`, `playwright.config.ts`, skrip npm, penjaga basis data, seed, dan setup login; uji baru pada bagian 3 dan 4; `overrides` dan perbaikan lockfile; `.github/dependabot.yml`; pengambilan bukti; draf dokumen ini.                                                                                                            |
| Cara verifikasi             | Uji buatan AI diperiksa dengan merusak kontrol secara sengaja: enam mutasi pada bagian 3.2 semuanya membuat uji yang tepat menjadi merah. `CI=1 npm run uji:semua` dijalankan dari awal sampai akhir dengan kode keluar 0 ([`m12-uji-semua.txt`](../bukti/m12-uji-semua.txt)). Lockfile diuji di Linux. Kegagalan E2E diukur penyebabnya sebelum batas waktu diubah. |
| Kesalahan AI yang ditemukan | Matriks Tugas Pendahuluan yang disusun dengan bantuan AI menyebut status 404 untuk halaman `/admin/accounts/`. E2E menunjukkan statusnya 200 dengan tampilan "not found", dan dokumen ini memakai hasil yang benar.                                                                                                                                                  |
| Batasan                     | AI tidak menjalankan Git tulis; branch, commit, push, dan pull request saya kerjakan sendiri. Tidak ada data nyata, nilai `.env`, kata sandi, atau cookie di dokumen dan bukti.                                                                                                                                                                                      |
