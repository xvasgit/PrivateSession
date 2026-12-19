# Dokumen Teknis Modul 11 — Laboratorium Keamanan Aplikasi Web

Nama/NIM : Erlangga Aditya Permana / 105224038  
Repositori : <https://github.com/xvasgit/PrivateSession>  
Branch kerja : `praktikum/modul-11`  
Pustaka : Next.js 16.4.5, better-auth 1.7.18, Prisma 7.10.1 (adaptor PrismaPg), PostgreSQL 18, Vitest 5.0.4, Node.js 24

> **Catatan bukti.** Semua keluaran berasal dari perintah yang benar-benar dijalankan pada 19 Desember 2026 dan disimpan apa adanya di [`docs/bukti/`](../bukti/). Tangkapan layar ada di [`docs/praktikum/screenshoot/modul-11/`](screenshoot/modul-11/). Nilai cookie, kata sandi, dan isi `.env*` tidak dicantumkan. Pada produk ini, "item" pada modul adalah **meeting** (`MeetingSession`).

---

## 1. Pernyataan Batas Etis dan Lingkungan Uji

**Pernyataan batas etis** (dari Tugas Pendahuluan nomor 6, ditulis sebelum pengujian):

1. **Target.** Saya hanya menguji aplikasi PrivateSession milik saya sendiri yang berjalan di laptop saya. Saya tidak mengirim payload ke produk mahasiswa lain, server kampus, layanan pihak ketiga (termasuk Open-Meteo dan GitHub), atau sistem lain mana pun.
2. **Lingkungan.** Server pengembangan lokal di `http://localhost:3000`. Tidak ada uji beban (DoS) dan tidak ada pemindaian ke luar mesin ini.
3. **Data.** Hanya akun dan data sintetis berdomain `contoh.test`. Cookie, token, kata sandi uji, dan isi `.env*` tidak dicantumkan di laporan dan tidak di-commit; berkas cookie disimpan di `.lab/` yang tercantum di `.gitignore`.
4. **Bila menemukan celah pada produk orang lain.** Berhenti menguji, tidak mengakses atau mengubah data apa pun, dan melaporkannya secara pribadi kepada pemilik repositori atau asisten (_responsible disclosure_).
5. **Kepatuhan.** Akses tanpa izin ke sistem elektronik milik orang lain melanggar hukum (antara lain UU ITE Pasal 30) dan aturan akademik.

**Lingkungan uji:**

| Aspek         | Isi                                                                                                                                                                                                                                           |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Target        | `http://localhost:3000` (`npm run dev`), Windows 11, curl dari Git Bash                                                                                                                                                                       |
| Versi         | Next.js 16.4.5 (≥ 16.3.8), better-auth 1.7.18, Prisma 7.10.1, Node.js 24                                                                                                                                                                      |
| Basis data    | PostgreSQL 18 lokal (`privatesession_dev`); hanya baris sintetis                                                                                                                                                                              |
| Akun sintetis | `ani@contoh.test` (MEMBER, pemilik meeting 436) dan `budi@contoh.test` (MEMBER, tanpa meeting)                                                                                                                                                |
| Penyimpangan  | Pendaftaran publik dinonaktifkan (`disableSignUp: true`, Modul 10), sehingga kedua akun dibuat dengan skrip lokal di `.lab/` (tidak di-commit) dan bukan lewat `/api/auth/sign-up/email`. Kata sandi acak, disimpan hanya di `.lab/akun.txt`. |

Bukti "sebelum" dibuat dengan kode rentan sementara bertanda `LAB` (sesuai langkah modul, karena produk sudah aman sejak Modul 10). Kode itu dihapus sebelum commit; `git grep` di [`regresi.txt`](../bukti/regresi.txt) membuktikannya.

## 2. Matriks Akses dan Uji Akses Tidak Sah

### 2.1 Matriks Akses

Sumber kebenaran ada di [`lib/otorisasi.ts`](../../lib/otorisasi.ts) (_deny by default_); versi lengkap di [`docs/keamanan.md`](../keamanan.md#access-matrix). Ringkasan untuk endpoint yang diuji:

| Aksi                     | Rute                                        | Tamu | MEMBER | ADMIN | Aturan kepemilikan                        |
| ------------------------ | ------------------------------------------- | ---- | ------ | ----- | ----------------------------------------- |
| Daftar dan cari meeting  | `GET /api/v1/meetings/?q=`                  | 401  | Ya     | Ya    | Hanya `ownerId` = pengguna                |
| Baca meeting             | `GET /api/v1/meetings/{id}/`                | 401  | Ya     | Ya    | Milik sendiri; selain itu 404             |
| Ubah meeting             | `PATCH /api/v1/meetings/{id}/`, form edit   | 401  | Ya     | Ya    | Milik sendiri; selain itu 404             |
| Hapus meeting            | `DELETE /api/v1/meetings/{id}/`             | 401  | Ya     | Ya    | Milik sendiri; selain itu 404             |
| Segmen transkrip         | `GET /api/v1/meetings/{id}/segments/`       | 401  | Ya     | Ya    | Mengikuti meeting induk                   |
| Kelola template agenda   | `POST/PATCH/DELETE /api/v1/templates/`      | 401  | 403    | Ya    | Data bersama                              |
| Daftar akun              | `GET /api/v1/pengguna/`                     | 401  | 403    | Ya    | Khusus ADMIN                              |
| Meeting milik orang lain | endpoint meeting mana pun dengan `id` asing | 401  | 404    | 404   | Tidak ada peran yang melewati, ADMIN juga |

### 2.2 Uji PATCH Budi terhadap Meeting Ani

**Sebelum** (kode LAB: `where: { id }` tanpa `ownerId`), dari [`a01-sebelum.txt`](../bukti/a01-sebelum.txt):

```text
$ curl -i -b .lab/budi.txt -X PATCH -d {"title":"Diubah oleh Budi"} http://localhost:3000/api/v1/meetings/436/   # meeting 436 milik Ani
HTTP/1.1 200 OK
{"id":436,"sessionCode":"LAB-XSS","title":"Diubah oleh Budi","createdAt":"2026-12-19T10:08:46.981Z","segmentCount":0}
```

**Perbaikan** di [`app/api/v1/meetings/[id]/route.ts`](../../app/api/v1/meetings/[id]/route.ts):

```ts
const updated = await getPrisma().$transaction(async (tx) => {
  await verifyActor(tx, auth.actor); // sesi masih aktif? (dikunci baris)
  return tx.meetingSession.update({
    where: { id, ...cakupanMeeting(auth.pengguna) }, // { id, ownerId }
    data: parsed.data, // skema Zod .strict(): ownerId di body ditolak 422
    // ...
  });
});
// P2025 (tidak ada baris yang cocok) -> meetingNotFoundProblem(...) = 404 + log akses_ditolak
```

**Sesudah**, dari [`a01-sesudah.txt`](../bukti/a01-sesudah.txt):

```text
Budi -> meeting 436 (milik Ani)   HTTP/1.1 404 Not Found  {"title":"Not Found","status":404,"detail":"Meeting session 436 was not found."}
Budi -> meeting 999999 (tidak ada) HTTP/1.1 404 Not Found  {"title":"Not Found","status":404,"detail":"Meeting session 999999 was not found."}
Ani  -> meeting 436 (pemilik sah)  HTTP/1.1 200 OK         {"id":436,...,"title":"LAB XSS milik Ani"}
```

Respons untuk meeting milik orang lain dan meeting yang tidak ada identik, dan pemilik sah tetap dapat mengubah meetingnya.

### 2.3 Uji Vitest IDOR

[`tests/api/meeting-idor.test.ts`](../../tests/api/meeting-idor.test.ts) memanggil handler `PATCH` langsung dengan sesi dan Prisma di-mock (tanpa basis data). Keluaran dari [`a01-vitest.txt`](../bukti/a01-vitest.txt):

```text
 ✓ returns 401 without a session and never touches the database
 ✓ Budi cannot rename Ani's meeting: 404, query scoped to Budi, event logged
 ✓ ADMIN is scoped to its own meetings too (no bypass)
 ✓ the owner Ani can still rename her meeting (control does not break legitimate access)
 ✓ rejects an ownerId smuggled into the body with 422 (mass assignment)
      Tests  5 passed (5)

# Mutasi: ownerId dihapus sementara dari where PATCH
 × Budi cannot rename Ani's meeting: 404, query scoped to Budi, event logged
 × ADMIN is scoped to its own meetings too (no bypass)
 × the owner Ani can still rename her meeting (control does not break legitimate access)
      Tests  3 failed | 2 passed (5)
```

Uji gagal ketika kode rentan dikembalikan, jadi uji ini benar-benar menangkap IDOR. Versi berbasis basis data untuk skenario yang sama sudah ada sejak Modul 10 (`tests/api-db/akses-tidak-sah.test.ts`).

## 3. Analisis dan Mitigasi Injection (A05)

### 3.1 SQL Injection

**Kode rentan (LAB)**, sementara di `GET /api/v1/meetings/`:

```ts
// LAB, VULNERABLE: q concatenated into SQL text
const lab = await prisma.$queryRawUnsafe(
  `SELECT id, "sessionCode", title FROM "MeetingSession"
   WHERE "ownerId" = '${auth.pengguna.id}' AND title ILIKE '%${q}%'`,
);
```

**Payload dan bukti sebelum** ([`a05-sql-sebelum.txt`](../bukti/a05-sql-sebelum.txt)), sebagai Budi yang tidak memiliki meeting:

```text
$ curl -s -G -b .lab/budi.txt --data-urlencode "q=LAB" .../api/v1/meetings/              -> jumlah baris: 0
$ curl -s -G -b .lab/budi.txt --data-urlencode "q=%' OR 1=1 -- " .../api/v1/meetings/    -> jumlah baris: 7
{"id":1,"sessionCode":"LAB-M06-LECTURE","title":"Synthetic database lecture"}
{"id":159,"sessionCode":"LAB-M06-REVIEW","title":"Synthetic prototype review"}
...
```

Klausa menjadi `"ownerId" = '<budi>' AND title ILIKE '%%' OR 1=1 --%'`. `AND` dievaluasi lebih dulu daripada `OR`, sehingga kondisi selalu benar dan Budi melihat meeting milik **semua** pengguna. Dampaknya lebih berat daripada contoh modul: injeksi menembus filter kepemilikan (A05 sekaligus A01).

**Kode perbaikan** (kode produk, [`app/api/v1/meetings/route.ts`](../../app/api/v1/meetings/route.ts) dan [`lib/meetings/schema.ts`](../../lib/meetings/schema.ts)):

```ts
q: z.string().trim().max(80).optional(), // batas panjang
// ...
const where = {
  ...cakupanMeeting(auth.pengguna),
  ...(q ? { OR: [
    { title: { contains: q, mode: "insensitive" as const } },
    { sessionCode: { contains: q, mode: "insensitive" as const } },
  ] } : {}),
};
prisma.meetingSession.findMany({ where, /* ... */ });
```

Raw SQL yang tersisa di produk hanya tagged template `$queryRaw` untuk kunci `FOR UPDATE`, misalnya `` tx.$queryRaw`SELECT id FROM "MeetingSession" WHERE id = ${id} AND "ownerId" = ${...} FOR UPDATE` ``. Setiap `${}` menjadi parameter _prepared statement_.

**Bukti sesudah** ([`a05-sql-sesudah.txt`](../bukti/a05-sql-sesudah.txt)):

```text
Budi, q=%' OR 1=1 --       HTTP/1.1 200 OK            jumlah baris: 0
Ani,  q=LAB                HTTP/1.1 200 OK            jumlah baris: 1 (meeting 436 miliknya)
q sepanjang 81 karakter    HTTP/1.1 400 Bad Request   "Too big: expected string to have <=80 characters"
$ git grep -n "queryRawUnsafe\|executeRawUnsafe\|dangerouslySetInnerHTML" -- app components lib
(exit 1 = tidak ada temuan)
```

### 3.2 Stored XSS

Payload disimpan sebagai judul meeting Ani (judul boleh 3–80 karakter):

```html
<img src="x" onerror="alert('XSS ' + document.domain)" />
```

**Kode rentan (LAB)**, sementara di `app/meetings/[id]/page.tsx`:

```tsx
{
  /* LAB, VULNERABLE: user HTML rendered as-is */
}
<p dangerouslySetInnerHTML={{ __html: row.title }} />;
```

**Bukti sebelum:** dialog `localhost:3000 says — XSS localhost` muncul. Panel Elements menunjukkan `<img src="x" onerror=...>` hasil sisipan di dalam `<p>`, sedangkan `<h1>` di atasnya (dirender JSX) menampilkan payload yang sama sebagai teks yang di-escape.

![Dialog alert XSS sebelum perbaikan](screenshoot/modul-11/a05-xss-sebelum-alert.png)

![Panel Elements: elemen img hasil sisipan](screenshoot/modul-11/a05-xss-sebelum-elements.png)

**Perbaikan:** baris LAB dihapus. Judul hanya dirender sebagai teks JSX (`<PageHeading title={row.title} />` → `<h1>{title}</h1>`), sehingga React meng-escape `<`, `>`, dan tanda kutip. Produk tidak memakai `dangerouslySetInnerHTML` di mana pun.

**Bukti sesudah:** payload tampil sebagai teks. Playwright mencatat 0 dialog dan 0 elemen `img[onerror]` di `<main>`.

![Payload tampil sebagai teks setelah perbaikan](screenshoot/modul-11/a05-xss-sesudah.png)

## 4. Konfigurasi dan Rantai Pasok (A02, A03)

### 4.1 Header dan CSP

Skrip [`scripts/cek-header.mjs`](../../scripts/cek-header.mjs) (`npm run security:headers`) memeriksa lima header, lima direktif CSP, dan ketiadaan `X-Powered-By`; kode keluar 1 bila ada masalah.

| Kondisi                                                    | Hasil                                                                                                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Sebelum (LAB: `headers()` kosong, `poweredByHeader: true`) | 5 header dan 5 direktif `HILANG`, `BOCOR x-powered-by: Next.js`, `GAGAL 11 masalah`, exit 1 ([`a02-sebelum.txt`](../bukti/a02-sebelum.txt)) |
| Sesudah (konfigurasi produk)                               | Semua `OK`, `LULUS`, exit 0 pada `/`, `/sign-in/`, dan `/api/v1/templates/` ([`a02-sesudah.txt`](../bukti/a02-sesudah.txt))                 |

CSP yang terpasang (mode pengembangan; `'unsafe-eval'` hanya saat `NODE_ENV=development`):

```text
default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline';
img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self';
form-action 'self'; frame-ancestors 'none'
```

Header lain: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), display-capture=(), browsing-topics=()`, `Cross-Origin-Opener-Policy: same-origin`.

Alasan isinya:

- **`default-src 'self'` tanpa sumber pihak ketiga.** Produk tidak memuat skrip, font, atau gambar dari luar; data cuaca diambil di server.
- **`frame-ancestors 'none'`, `object-src 'none'`, `base-uri` dan `form-action 'self'`.** Menutup _clickjacking_, plugin, pembajakan `<base>`, dan pengiriman formulir ke domain lain.
- **`Referrer-Policy: same-origin`**, lebih ketat daripada contoh modul (`strict-origin-when-cross-origin`), karena URL `/meetings/436/` memuat ID meeting yang tidak perlu dikirim ke situs lain.
- **CSP statis, bukan nonce.** Produk memakai Cache Components dengan _Partial Prerendering_. CSP berbasis nonce di `proxy.ts` memaksa setiap halaman dirender dinamis per permintaan dan menghilangkan _prerender_ statis, sesuai panduan Next.js terpasang. Konsekuensinya `'unsafe-inline'` pada `script-src` masih ada, sehingga _inline event handler_ seperti `onerror` **tidak** diblokir CSP. Bukti XSS di atas menunjukkan hal ini: dialog tetap muncul walau CSP aktif. Pertahanan utama terhadap XSS adalah _escaping_ React, sedangkan CSP menjadi lapisan kedua untuk skrip eksternal.
- **HSTS** tidak dikirim aplikasi. Header ini dipasang oleh nginx (terminator TLS) di VM lab KKS.

### 4.2 Pemeriksaan Secrets

Dari [`a02-secrets.txt`](../bukti/a02-secrets.txt) (nilai rahasia tidak dibaca atau dicetak):

| Pemeriksaan                                              | Hasil                                             |
| -------------------------------------------------------- | ------------------------------------------------- |
| `git ls-files \| grep -i "\.env"`                        | hanya `.env.example`                              |
| `git log --all --oneline -- .env .env.local .env.test`   | 0 baris; secret tidak pernah masuk riwayat        |
| Variabel `NEXT_PUBLIC_` di `.env.local`                  | 0                                                 |
| `git check-ignore` untuk `.env.local` dan `.lab/`        | keduanya diabaikan (`.gitignore` baris 15 dan 35) |
| Panjang `BETTER_AUTH_SECRET`                             | 64 karakter acak                                  |
| Nama variabel rahasia di bundel klien `.next/dev/static` | 0 berkas                                          |

Riwayat Git juga dipindai gitleaks pada CI (job `secrets-scan`, Tugas 3 KKS; lihat `security/secrets.md`). Karena tidak ada secret yang pernah ter-commit, rotasi tidak diperlukan.

### 4.3 Audit Dependensi dan Triase

| Tahap                                                   | Hasil `npm audit --omit=dev --audit-level=high`                                                                                                                        |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sebelum ([`a03-sebelum.txt`](../bukti/a03-sebelum.txt)) | 6 temuan: 1 critical (`cross-spawn` 7.1.0), 3 high (`effect` → `@prisma/config` → `prisma`), 2 moderate (`fast-uri`, `semver` di bawah `sharp`)                        |
| `npm audit fix` (tanpa `--force`)                       | Hanya `package-lock.json` berubah: `cross-spawn` 7.1.2, `fast-uri` 3.1.9, `semver`, dan `vite` 8.4.4 diperbarui. Versi Next.js, Better Auth, dan Prisma tidak berubah. |
| Sesudah ([`a03-sesudah.txt`](../bukti/a03-sesudah.txt)) | 3 high, satu rantai: `effect@3.20.0` ← `@prisma/config@7.10.1` ← `prisma@7.10.1`                                                                                       |

**Triase temuan tersisa.** Satu-satunya perbaikan yang ditawarkan adalah `npm audit fix --force`, yang menurunkan Prisma ke 6.12.0 (perubahan mayor yang merusak Prisma 7 dan adaptor PrismaPg), jadi tidak dijalankan. `effect` dipakai `@prisma/config` untuk memuat `prisma.config.ts` saat CLI Prisma (`generate`, `migrate`), bukan pada jalur permintaan HTTP. Celahnya berupa ReDoS pada `Schema.TemplateLiteral` dengan pola yang ditulis pengembang, bukan masukan pengguna. Rencana: naikkan Prisma ketika rilis 7.x memakai `effect` > 3.22.0, dipantau lewat `npm audit` di CI.

`npm ci` di CI langsung menangkap masalah rantai pasok yang nyata. Lockfile hasil `npm audit fix` pertama dibuat di Windows, dan npm memangkas entri opsional lintas platform (`@emnapi/core`, `@emnapi/runtime`, dependensi paket WASM `sharp` dan Tailwind). Akibatnya job `verify` pada PR #12 gagal di langkah `npm ci` dengan `Missing: @emnapi/runtime@1.11.3 from lock file`. Perbaikannya: `npm audit fix --package-lock-only` dijalankan dari lockfile `v0.3` di folder bersih tanpa `node_modules`, lalu dua entri `@emnapi` dikembalikan apa adanya dari lockfile `v0.3`. Hasilnya diverifikasi dengan `npm ci` di Linux (`node:24` di Docker, sama seperti GitHub Actions): exit 0. Advisori baru `vite` 8.3.x (critical, terbit setelah audit awal) ikut tertutup karena vite naik ke 8.4.4. Rincian ada di bagian akhir `a03-sesudah.txt`.

`npm audit signatures` gagal dua kali karena registry mengembalikan JSON tidak valid untuk atestasi `import-in-the-middle@3.5.2` (`FETCH_ERROR`); kegagalan ini tercatat apa adanya di `a03-sesudah.txt`.

## 5. Autentikasi dan Log (A07, A09)

### 5.1 Pembatasan Percobaan Login

Konfigurasi di [`lib/auth/core.ts`](../../lib/auth/core.ts) (sudah ada sejak Modul 10):

```ts
advanced: { ipAddress: { ipAddressHeaders: [] } }, // abaikan X-Forwarded-For yang dapat dipalsukan
rateLimit: {
  enabled: true, // bawaan Better Auth hanya aktif di produksi
  storage: "database", // hitungan bertahan saat server dimulai ulang
  window: 10,
  max: 100,
  customRules: {
    "/sign-in/email": { window: 10, max: 10 },
    "/change-password": { window: 10, max: 5 },
  },
},
```

| Kondisi                                               | 12 percobaan kata sandi salah untuk `budi@contoh.test`                                                                           |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Sebelum (LAB: `enabled: false`, server dimulai ulang) | 12×401 ([`a07-sebelum.txt`](../bukti/a07-sebelum.txt))                                                                           |
| Sesudah                                               | 10×401, lalu 2×429; percobaan ke-13: `429 Too Many Requests`, `x-retry-after: 9` ([`a07-sesudah.txt`](../bukti/a07-sesudah.txt)) |

Pesan galat seragam ([`a07-pesan-seragam.txt`](../bukti/a07-pesan-seragam.txt)): `budi@contoh.test` dan `tidakada@contoh.test` sama-sama mendapat `401 {"message":"Invalid email or password","code":"INVALID_EMAIL_OR_PASSWORD"}`, sehingga keberadaan akun tidak bocor.

**Mengapa 10 per 10 detik, bukan 5 per 60 detik seperti modul.** Dengan batas modul, delapan percobaan menghasilkan 5×401 dan 3×429; dengan batas produk, perulangan diperpanjang menjadi 12 percobaan agar 429 terlihat. Batas 10/10 detik dipertahankan karena uji E2E Playwright yang ada menunggu 11 detik setelah 429 lalu mencoba lagi, dan karena di belakang satu alamat IP (laptop, atau `127.0.0.1` saat header IP diabaikan) semua pengguna berbagi satu kuota. Secara rata-rata 10/10 detik (60 per menit) lebih longgar daripada 5 per menit, jadi ini dicatat sebagai risiko yang belum ditutup (bagian 6). Penyimpanan basis data dipilih agar penyerang tidak dapat mengatur ulang hitungan dengan memaksa server mulai ulang, berbeda dengan penyimpanan memori bawaan.

Temuan saat uji: _hot reload_ tidak mengganti instans Better Auth yang sudah dibuat (`instance ??= createAuthentication(...)` di `lib/auth/server.ts`), sehingga perubahan `rateLimit` baru berlaku setelah server dimulai ulang (sesuai tabel _troubleshooting_ modul).

### 5.2 Log Kejadian Keamanan

Modul baru [`lib/log-keamanan.ts`](../../lib/log-keamanan.ts):

```ts
const KUNCI_TERLARANG =
  /pass(word)?|sandi|token|cookie|secret|rahasia|authorization|session/i;

export function catatKejadian(
  jenis: JenisKejadian,
  data: Record<string, Nilai>,
): void {
  const aman: Record<string, Nilai> = {};
  for (const [kunci, nilai] of Object.entries(data)) {
    if (!KUNCI_TERLARANG.test(kunci)) aman[kunci] = nilai;
  }
  console.warn(
    JSON.stringify({ ...aman, waktu: new Date().toISOString(), jenis }),
  );
}

export function samarkanEmail(email: string): string {
  /* "ani@contoh.test" -> "a***@contoh.test" */
}
```

Titik pencatatan:

| Kejadian        | Lokasi                                                                                       | Kapan                                                               |
| --------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `akses_ditolak` | `requireApiPermission` ([`lib/api/auth.server.ts`](../../lib/api/auth.server.ts))            | Matriks akses menolak peran (403), termasuk `GET /api/v1/pengguna/` |
| `akses_ditolak` | `meetingNotFoundProblem` ([`lib/api/problem.ts`](../../lib/api/problem.ts)), 6 titik panggil | Meeting bukan milik peminta atau tidak ada (404)                    |
| `login_gagal`   | _hook_ `after` Better Auth ([`lib/auth/core.ts`](../../lib/auth/core.ts))                    | `/sign-in/email` mengembalikan `APIError`                           |

**Sebelum** ([`a09-sebelum.txt`](../bukti/a09-sebelum.txt)): pada tag `v0.3`, `git grep "catatKejadian\|akses_ditolak\|login_gagal"` tidak menemukan apa pun dan Better Auth berjalan dengan `logger: { disabled: true }`. PATCH Budi dan login gagal hanya menghasilkan 404/401 tanpa jejak.

**Sesudah** ([`a09-sesudah.txt`](../bukti/a09-sesudah.txt)), dibaca dari `.next/dev/logs/next-development.log`:

```json
{"userId":"dac0f713-67cc-4b79-b213-2789cd0d2b4e","meetingId":436,"alasan":"bukan_pemilik_atau_tidak_ada","status":404,"rute":"PATCH /api/v1/meetings/[id]/","waktu":"2026-12-19T10:26:22.463Z","jenis":"akses_ditolak"}
{"userId":"dac0f713-67cc-4b79-b213-2789cd0d2b4e","izin":"pengguna:lihat","alasan":"peran","status":403,"rute":"/api/v1/pengguna/","waktu":"2026-12-19T10:26:22.805Z","jenis":"akses_ditolak"}
{"email":"b***@contoh.test","status":401,"rute":"POST /api/auth/sign-in/email/","waktu":"2026-12-19T10:26:23.299Z","jenis":"login_gagal"}
{"email":"t***@contoh.test","status":401,"rute":"POST /api/auth/sign-in/email/","waktu":"2026-12-19T10:26:23.735Z","jenis":"login_gagal"}
```

Pada baris di atas, kata sandi uji, cookie atau token, dan email lengkap masing-masing muncul 0 kali.

**Data yang sengaja dicatat:** jenis kejadian, waktu ISO 8601, ID pengguna, ID meeting atau izin, alasan, kode status, dan rute (pola rute, bukan URL lengkap).

**Data yang sengaja tidak dicatat:** kata sandi, cookie, token sesi, `BETTER_AUTH_SECRET` atau kunci lain, email lengkap, body permintaan, judul meeting, dan teks transkrip.

Keputusan isi log:

- **Satu baris JSON** lewat `JSON.stringify`, sehingga baris baru di masukan pengguna di-escape dan tidak dapat memalsukan baris log baru. Uji `escapes newlines so input cannot forge a second log line` di [`tests/log-keamanan.test.ts`](../../tests/log-keamanan.test.ts) membuktikannya (8 uji).
- **Daftar kunci terlarang** sebagai pengaman kedua bila pemanggil keliru mengirim `password` atau `cookie`. `jenis` dan `waktu` ditulis terakhir agar tidak dapat ditimpa data pemanggil.
- **`console.warn` ke stderr, tanpa `import "server-only"`.** `lib/auth/core.ts` juga dimuat skrip CLI `tsx`, tempat penjaga itu melempar galat; modul log tidak menyentuh rahasia, jadi aman dimuat di mana pun.
- **404 tetap identik.** Pencatatan terjadi di server; respons untuk meeting milik orang lain dan meeting yang tidak ada tetap sama sehingga ID tidak dapat ditebak.

## 6. Ringkasan Risiko

Tabel lengkap tujuh baris (A01, A05 SQL, A05 XSS, A02, A03, A07, A09) dengan kontrol dan tautan bukti sebelum dan sesudah ada di [`docs/keamanan.md` — Practicum module 11: before/after evidence](../keamanan.md#practicum-module-11-beforeafter-evidence). Baris OWASP A03 dan A09 pada tabel risiko utama juga diperbarui.

Uji regresi ([`regresi.txt`](../bukti/regresi.txt)):

```text
npm run typecheck                      exit 0
npm run lint                           exit 0
npm test (vitest run)                  Test Files 21 passed (21), Tests 251 passed (251)
npm run format:check                   All matched files use Prettier code style!
node scripts/cek-header.mjs            LULUS semua header ada, exit 0
npm audit --omit=dev --audit-level=high 3 high severity vulnerabilities (ditriase, bagian 4.3)
git grep "dangerouslySetInnerHTML|queryRawUnsafe|executeRawUnsafe|LAB, VULNERABLE" -- app components lib   kosong
```

**Risiko yang belum ditutup:**

| Risiko                                                                                               | Alasan dan rencana                                                                                                                |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `'unsafe-inline'` pada `script-src`; _inline event handler_ tidak diblokir                           | Konsekuensi CSP statis yang kompatibel dengan PPR. Mitigasi utama adalah _escaping_ React dan larangan `dangerouslySetInnerHTML`. |
| 3 high pada rantai `effect` → `prisma`                                                               | Hanya alat build/CLI; menunggu rilis Prisma 7.x yang memperbarui `effect`.                                                        |
| Batas login 10 per 10 detik per IP lebih longgar daripada 5 per menit; tidak ada penguncian per akun | Dipertahankan demi uji E2E; kandidat perbaikan: aturan per akun dan jendela yang lebih panjang menjelang `v1.0`.                  |
| Log kejadian hanya di log server aplikasi, belum dikirim ke penyimpanan pusat dan belum memicu alarm | Penyimpanan pusat dan aturan deteksi sudah ada di VM KKS; penerusan log aplikasi tercatat sebagai `IMP-04`.                       |
| Tidak ada pemeriksaan header `Origin` khusus pada Route Handler yang mengubah data                   | `SameSite=Lax` dan `trustedOrigins` Better Auth menahan CSRF lintas situs; tantangan pengayaan modul belum dikerjakan.            |
| `npm audit signatures` belum berhasil                                                                | Galat registry; diulang di CI.                                                                                                    |

## 7. Catatan Pemanfaatan AI

| Aspek                             | Isi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Alat                              | Claude Code (model Claude Opus 5.5) di terminal lokal.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Perintah utama                    | "check feasibility of dokumen teknis modul 11 based on [PDF modul]"; "start with the code changes first"; "how and where to actually capture these shots myself?"; "screenshots done. review it then rename it properly. then proceed".                                                                                                                                                                                                                                                                                  |
| Bagian yang dibantu               | Analisis kesenjangan modul terhadap produk; `lib/log-keamanan.ts` dan titik pencatatannya (`lib/api/auth.server.ts`, `lib/api/problem.ts`, tiga Route Handler meeting `[id]`, `GET /api/v1/pengguna/`, `lib/auth/core.ts`); `scripts/cek-header.mjs`; uji `tests/api/meeting-idor.test.ts` dan `tests/log-keamanan.test.ts`; kode LAB sementara dan pengambilan bukti teks di `docs/bukti/`; tangkapan layar XSS "sesudah" (Playwright); `npm audit fix` beserta triase; pembaruan `docs/keamanan.md`; draf dokumen ini. |
| Bagian yang saya kerjakan sendiri | Dua tangkapan layar XSS "sebelum" (dialog alert dan panel Elements) di peramban; keputusan menerima `npm audit fix` tanpa `--force`; branch, commit, push, dan pull request.                                                                                                                                                                                                                                                                                                                                             |
| Cara verifikasi                   | `npm run check` (251/251, lint, tipe, Prettier); uji mutasi dengan menghapus `ownerId` dari PATCH (3 dari 5 uji gagal, lalu lulus kembali); setiap bukti "sebelum" diulang dengan kode LAB dan "sesudah" dengan kode produk, lalu `git grep` memastikan tidak ada sisa kode LAB; pemeriksaan bahwa baris log tidak memuat kata sandi, cookie, atau email lengkap; meninjau diff sebelum commit.                                                                                                                          |
| Batasan                           | AI tidak menjalankan Git tulis. Tidak ada data nyata, nilai `.env`, kata sandi, atau cookie yang dicantumkan di dokumen atau bukti.                                                                                                                                                                                                                                                                                                                                                                                      |
