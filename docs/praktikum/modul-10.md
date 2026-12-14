# Dokumen Teknis Modul 10 — Autentikasi dan Otorisasi

Nama/NIM : Erlangga Aditya Permana / 105224038  
Repositori : <https://github.com/xvasgit/PrivateSession>  
Branch kerja : `praktikum/modul-10`  
Pustaka : better-auth 1.7.18 (adaptor Prisma 7, PostgreSQL 18), Next.js 16.4.5

> **Catatan bukti.** Semua keluaran pada dokumen ini berasal dari perintah yang benar-benar dijalankan pada 13 Desember 2026. Akun dan data yang dipakai bersifat sintetis (`*@contoh.test`, `*@example.invalid`). Uji curl dijalankan pada server pengembangan yang terhubung ke basis data uji `privatesession_test`, bukan basis data pengembangan. Nilai cookie sesi dan kata sandi tidak dicantumkan.

---

## 1. Rancangan Autentikasi

### 1.1 Metode Masuk dan Strategi Sesi

| Aspek                | Isi                                                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Metode masuk         | Email dan kata sandi melalui Better Auth (`POST /api/auth/sign-in/email/`). Formulir ada di `/sign-in/`.                                                                                    |
| Pendaftaran          | **Dinonaktifkan** (`disableSignUp: true`). PrivateSession menyimpan transkrip rapat privat, sehingga akun dibuat ADMIN (undangan), bukan lewat formulir publik. Lihat bagian 5.3.           |
| Strategi sesi        | Sesi basis data (tabel `Session`). Peramban hanya menerima token acak; data sesi tetap di server sehingga sesi dapat dicabut dengan menghapus barisnya.                                     |
| Masa berlaku         | 8 jam absolut (`expiresIn: 28800`), tanpa perpanjangan otomatis (`disableSessionRefresh`) dan tanpa _cookie cache_, sehingga penonaktifan akun langsung berlaku pada permintaan berikutnya. |
| Pencabutan           | Keluar menghapus sesi saat ini; ganti kata sandi dan penonaktifan akun menghapus seluruh sesi pengguna tersebut.                                                                            |
| Nama cookie          | `private-session.session_token` (awalan `__Secure-` di mode produksi). Nama ini berbeda dari contoh modul (`better-auth.session_token`) karena `cookiePrefix: "private-session"`.           |
| Atribut cookie       | `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=28800`, dan `Secure` di mode produksi.                                                                                                       |
| Pesan galat netral   | Email tidak terdaftar dan kata sandi salah menghasilkan respons yang sama (`401 Invalid email or password`).                                                                                |
| Pembatasan percobaan | _Rate limit_ berbasis basis data: masuk 10 kali per 10 detik, ganti kata sandi 5 kali per 10 detik.                                                                                         |

Atribut cookie hasil masuk (nilai token disensor):

```text
set-cookie: private-session.session_token=<disensor>; Max-Age=28800; Path=/; HttpOnly; SameSite=Lax
```

Pesan galat masuk untuk dua kasus berbeda:

```text
### kata sandi salah
{"message":"Invalid email or password","code":"INVALID_EMAIL_OR_PASSWORD"}  [401]
### email tidak terdaftar
{"message":"Invalid email or password","code":"INVALID_EMAIL_OR_PASSWORD"}  [401]
```

### 1.2 Hash Kata Sandi

Kata sandi di-hash oleh fungsi bawaan pustaka (`hashPassword` dari `better-auth/crypto`), yang memakai **scrypt** dari `node:crypto`: N=16384, r=16, p=1, panjang kunci 64 byte, dan _salt_ acak 16 byte per pengguna, dengan normalisasi NFKC. Hasilnya disimpan sebagai `salt:hash` pada kolom `Account.password` (`providerId = "credential"`), bukan pada tabel `User`. Tidak ada kode hashing yang ditulis sendiri.

Batas panjang kata sandi adalah **12 sampai 128 karakter** (`minPasswordLength: 12`). Batas bawah ini lebih ketat daripada bawaan 8 karena aplikasi menyimpan data rapat yang sensitif.

### 1.3 Pembuatan Akun ADMIN dan Kolom Peran

- Akun ADMIN pertama dibuat oleh skrip server [scripts/bootstrap-accounts.ts](../../scripts/bootstrap-accounts.ts) (`npm run auth:bootstrap`). Skrip membaca email dan kata sandi awal dari variabel lingkungan lokal, lalu membuat ADMIN dengan `mustChangePassword = true`. Pola ini setara dengan `prisma/jadikan-admin.ts` pada modul: ADMIN tidak pernah dibuat lewat formulir umum.
- ADMIN membuat akun MEMBER melalui Server Action di `/admin/accounts/`. Kode server selalu menulis `role: "MEMBER"`; nilai peran tidak dibaca dari formulir.
- Di [lib/auth/core.ts](../../lib/auth/core.ts), `role`, `status`, dan `mustChangePassword` didaftarkan sebagai `additionalFields` dengan `input: false`, sehingga endpoint Better Auth tidak menerima nilainya dari body permintaan. Basis data juga memasang `CHECK (role IN ('MEMBER','ADMIN'))`.
- Formulir profil memakai skema Zod `.strict()`, sehingga kunci tambahan seperti `role` ditolak, bukan diabaikan diam-diam.

Alasannya: peran adalah keputusan otorisasi. Bila peran dapat diisi dari input, siapa pun dapat menaikkan haknya sendiri (_privilege escalation_, OWASP A01:2025).

## 2. Matriks Akses

### 2.1 Tabel Izin

Matriks ditulis sebagai data di [lib/otorisasi.ts](../../lib/otorisasi.ts) dan disalin ke [docs/keamanan.md](../keamanan.md). Peran `MEMBER` setara dengan `PENGGUNA` pada modul; nama `MEMBER` dipertahankan karena sudah dilindungi _CHECK constraint_ di basis data.

| Izin (`resource:aksi`)      | Endpoint atau halaman                               | Tamu | MEMBER | ADMIN |
| --------------------------- | --------------------------------------------------- | ---- | ------ | ----- |
| `cuaca:baca`                | `GET /api/v1/cuaca/`                                | Ya   | Ya     | Ya    |
| `template:baca`             | `GET /api/v1/templates/`, `/katalog/`               | Ya   | Ya     | Ya    |
| `template:buat`             | `POST /api/v1/templates/`                           | 401  | 403    | Ya    |
| `template:ubah`             | `PATCH /api/v1/templates/{id}/`                     | 401  | 403    | Ya    |
| `template:hapus`            | `DELETE /api/v1/templates/{id}/`                    | 401  | 403    | Ya    |
| `meeting:daftar`            | `GET /api/v1/meetings/`, `/meetings/`               | 401  | Ya     | Ya    |
| `meeting:buat`              | `POST /api/v1/meetings/`, formulir meeting          | 401  | Ya     | Ya    |
| `meeting:baca`              | `GET /api/v1/meetings/{id}/` (milik sendiri)        | 401  | Ya     | Ya    |
| `meeting:ubah`              | `PATCH /api/v1/meetings/{id}/`, ubah dan tinjauan   | 401  | Ya     | Ya    |
| `meeting:hapus`             | `DELETE /api/v1/meetings/{id}/`, formulir hapus     | 401  | Ya     | Ya    |
| `segmen:baca`               | `GET /api/v1/meetings/{id}/segments/`               | 401  | Ya     | Ya    |
| `segmen:kelola`             | formulir segmen transkrip                           | 401  | Ya     | Ya    |
| `profil:ubah`               | `/account/` (profil sendiri)                        | 401  | Ya     | Ya    |
| `akun:buat-anggota`         | Server Action `/admin/accounts/`                    | 401  | 404    | Ya    |
| `akun:ubah-status-anggota`  | Server Action `/admin/accounts/`                    | 401  | 404    | Ya    |
| `pengguna:lihat`            | `GET /api/v1/pengguna/`, halaman `/admin/accounts/` | 401  | 403    | Ya    |
| Meeting milik pengguna lain | semua endpoint meeting dan segmen dengan `id` asing | 401  | 404    | 404   |

Potongan inti `lib/otorisasi.ts`:

```ts
const IZIN = {
  "template:buat": ADMIN_SAJA,
  "meeting:hapus": SEMUA_PERAN,
  "pengguna:lihat": ADMIN_SAJA,
  // ...
} as const satisfies Record<string, readonly Subjek[]>;

export function boleh(p: Pengguna | null, izin: Izin): boolean {
  const subjek: Subjek = !p || p.wajibGantiSandi ? "TAMU" : p.peran;
  const diizinkan = Object.hasOwn(IZIN, izin) ? IZIN[izin] : undefined;
  return diizinkan?.includes(subjek) ?? false;
}

export function cakupanMeeting(p: Pick<Pengguna, "id">): { ownerId: string } {
  return { ownerId: p.id };
}
```

Prinsip yang diterapkan:

- **Deny by default.** Izin yang tidak tercantum ditolak, termasuk nama izin yang salah ketik (ditolak `tsc --noEmit`) atau kunci prototipe seperti `toString` (ditolak `Object.hasOwn`).
- **Least privilege.** Nilai peran yang tidak dikenal dipetakan ke `MEMBER` (`peranDari`). Akun yang masih memakai kata sandi awal diperlakukan seperti tamu sampai kata sandinya diganti, termasuk ADMIN.
- **Izin yang sengaja tidak ada.** `meeting:kelola-semua` tidak diberikan ke peran apa pun, sehingga ADMIN pun tidak dapat membaca transkrip pengguna lain. `pengguna:ubah-peran` juga tidak ada; peran tidak dapat diubah lewat aplikasi.

### 2.2 Aturan Kepemilikan dan Kode Status

| Data                | Kolom pemilik                    | Aturan                                                                               |
| ------------------- | -------------------------------- | ------------------------------------------------------------------------------------ |
| `MeetingSession`    | `ownerId`                        | Setiap kueri memuat `cakupanMeeting(p)`, untuk semua peran                           |
| `TranscriptSegment` | melalui `MeetingSession.ownerId` | Dibaca dan diubah hanya lewat meeting milik sendiri (`session: cakupanMeeting(...)`) |
| `User` (profil)     | `id`                             | Hanya baris milik pengguna yang masuk                                                |
| `User` (status)     | fungsi ADMIN                     | ADMIN hanya mengubah akun MEMBER, bukan dirinya sendiri atau ADMIN lain              |
| `ownerId` saat buat | dari sesi                        | Body yang memuat `ownerId` ditolak 422 (skema `.strict()`)                           |

| Kode | Kapan dipakai                                                                       |
| ---- | ----------------------------------------------------------------------------------- |
| 401  | Tidak ada sesi, atau sesi tidak sah, kedaluwarsa, dicabut, atau milik akun nonaktif |
| 403  | Sesi sah, tetapi peran tidak memiliki izin, atau kata sandi awal belum diganti      |
| 404  | Objek di luar cakupan pemilik; jawabannya identik dengan ID yang memang tidak ada   |

## 3. Penegakan di Server

### 3.1 Data Access Layer

[lib/dal.ts](../../lib/dal.ts) adalah satu-satunya sumber identitas bagi halaman, Server Action, dan Route Handler.

```ts
export const ambilSesi = cache(async (): Promise<Pengguna | null> => {
  const identity = await readIdentity(); // auth.api.getSession + cek status di DB
  if (!identity) return null;
  return {
    id: identity.user.id,
    peran: peranDari(identity.user.role),
    sesiId: identity.actor.sessionId,
    wajibGantiSandi: identity.user.mustChangePassword,
  };
});

export async function sesiWajib(): Promise<Pengguna> {
  const p = await ambilSesi();
  if (!p) redirect("/sign-in/");
  if (p.wajibGantiSandi) redirect("/account/change-password/");
  return p;
}
```

`readIdentity()` memanggil `getAuth().api.getSession({ headers: await headers() })` dengan _cookie cache_ dimatikan, lalu memeriksa ulang baris `User` (status `ACTIVE`, peran valid). `cache` dari React hanya mencegah pembacaan ganda dalam satu render halaman; di Server Action dan Route Handler, setiap pemanggilan membaca sesi lagi.

### 3.2 Daftar Pintu Masuk

| Pintu masuk                                       | Sesi                           | Izin (`boleh`)                                                 | Kepemilikan di kueri                                       |
| ------------------------------------------------- | ------------------------------ | -------------------------------------------------------------- | ---------------------------------------------------------- |
| Halaman `/meetings/`                              | `sesiWajib()`                  | (semua peran aktif)                                            | `where: cakupanMeeting(p)`                                 |
| Halaman `/meetings/[id]/`, `/meetings/[id]/edit/` | `sesiWajib()`                  | (semua peran aktif)                                            | `where: { id, ...cakupanMeeting(p) }`, lalu `notFound()`   |
| Halaman `/meetings/new/`, `/account/`             | `sesiWajib()`                  | (semua peran aktif)                                            | Data milik sendiri                                         |
| Halaman `/admin/accounts/`                        | `sesiWajib()`                  | `pengguna:lihat`, selain itu `notFound()`                      | Bukan data milik perorangan                                |
| Server Action `saveMeetingCommand`                | `ambilSesi()`                  | izin per operasi (`IZIN_OPERASI`)                              | `mutateMeeting` memakai `cakupanMeeting` pada setiap kueri |
| Server Action `accountCommand`                    | `ambilSesi()`                  | `akun:buat-anggota`, `profil:ubah`, `akun:ubah-status-anggota` | Profil: `id` dari sesi; status: target harus MEMBER        |
| `GET`, `POST /api/v1/meetings/`                   | `requireApiPermission()` → 401 | `meeting:daftar`, `meeting:buat` → 403                         | `cakupanMeeting`; `ownerId` dari sesi                      |
| `GET`, `PATCH`, `DELETE /api/v1/meetings/{id}/`   | `requireApiPermission()` → 401 | `meeting:baca`, `meeting:ubah`, `meeting:hapus` → 403          | `{ id, ...cakupanMeeting(p) }` → 404                       |
| `GET /api/v1/meetings/{id}/segments/`             | `requireApiPermission()` → 401 | `segmen:baca` → 403                                            | Meeting induk dengan `cakupanMeeting` → 404                |
| `POST`, `PATCH`, `DELETE /api/v1/templates/`      | `requireApiPermission()` → 401 | `template:buat`, `template:ubah`, `template:hapus` → 403       | Data bersama; tidak berkepemilikan                         |
| `GET /api/v1/pengguna/`                           | `ambilSesi()` → 401            | `pengguna:lihat` → 403                                         | DTO minimal tanpa hash kata sandi atau token               |

Urutan di setiap Server Action selalu sama: sesi, izin, validasi, lalu mutasi berkepemilikan. Contoh pada [app/meetings/actions.ts](../../app/meetings/actions.ts):

```ts
const p = await ambilSesi(); // 1. sesi
if (!p) return { message: "Please sign in again. No change was made." };
const izin = izinUntuk(form.get("operation")); // 2. izin
if (!izin || !boleh(p, izin))
  return { message: "This operation is not available. No change was made." };
const parsed = commands.safeParse(Object.fromEntries(form)); // 3. validasi
// 4. mutateMeeting(getPrisma(), aktorDari(p), ...) dengan cakupanMeeting
```

Sebagai lapis tambahan, setiap mutasi menjalankan `verifyActor()` di dalam transaksi. Fungsi ini mengunci baris `User` (`FOR UPDATE`), lalu memeriksa ulang status akun, masa berlaku sesi, dan status kata sandi awal sebelum menulis data. Dengan begitu, penonaktifan akun yang terjadi bersamaan tidak dapat diselip oleh permintaan yang sedang berjalan.

### 3.3 Peran `proxy.ts` dan Uji Cookie Palsu

[proxy.ts](../../proxy.ts) hanya memeriksa **keberadaan** cookie sesi pada `/meetings/`, `/account/`, dan `/admin/`, lalu mengalihkan tamu ke `/sign-in/`. Tidak ada kueri basis data. Pemeriksaan ini setara dengan `getSessionCookie()` pada modul, tetapi ditulis langsung dengan nama cookie milik aplikasi.

```text
### halaman tanpa cookie
307 -> http://127.0.0.1:3100/sign-in/

### cookie palsu: proxy meloloskan, DAL menolak
200 ->
NEXT_REDIRECT;replace;/sign-in/;307;

### API dengan cookie palsu
HTTP/1.1 401 Unauthorized
content-type: application/problem+json
{"type":"about:blank","title":"Unauthorized","status":401,"detail":"Authentication is required to access this resource.","instance":"/api/v1/meetings/"}
```

Penjelasan: dengan cookie `private-session.session_token=palsu`, proxy meloloskan permintaan karena cookie ada. Halaman lalu memanggil `sesiWajib()`, yang memvalidasi token ke tabel `Session` dan gagal. Karena halaman memakai _streaming_ (Cache Components), kode HTTP sudah terkirim 200 dan pengalihan dikirim sebagai instruksi `NEXT_REDIRECT` ke `/sign-in/`, sehingga peramban tetap berakhir di halaman masuk tanpa melihat data. Route Handler dengan cookie palsu menjawab 401. Ini menunjukkan mengapa proxy tidak boleh menjadi satu-satunya pemeriksaan (bandingkan CVE-2025-29927).

## 4. Bukti Uji Akses Tidak Sah

### 4.1 Tabel Skenario

Data uji dibuat per tes oleh [tests/api-db/data-uji.ts](../../tests/api-db/data-uji.ts): MEMBER A (pemilik meeting), MEMBER B, ADMIN, dan ADMIN yang belum mengganti kata sandi awal (`SANDI_AWAL`). Uji hanya mengganti `ambilSesi` dengan `vi.mock`; matriks, kueri Prisma, dan `verifyActor()` tetap asli.

| No  | Peran                      | Permintaan                                                    | Status diharapkan               | Status aktual                   |
| --- | -------------------------- | ------------------------------------------------------------- | ------------------------------- | ------------------------------- |
| 1   | Tamu                       | `DELETE /api/v1/meetings/{id A}/`                             | 401, meeting tetap ada          | 401, meeting tetap ada          |
| 2   | SANDI_AWAL                 | `DELETE /api/v1/meetings/{id A}/`                             | 403, meeting tetap ada          | 403, meeting tetap ada          |
| 3   | MEMBER B                   | `DELETE /api/v1/meetings/{id A}/` (IDOR)                      | 404, meeting tetap ada          | 404, meeting tetap ada          |
| 4   | ADMIN                      | `DELETE /api/v1/meetings/{id A}/`                             | 404, meeting tetap ada          | 404, meeting tetap ada          |
| 5   | MEMBER A                   | `DELETE /api/v1/meetings/{id A}/`                             | 204, meeting terhapus           | 204, meeting terhapus           |
| 6   | Tamu, B, ADMIN             | `PATCH /api/v1/meetings/{id A}/`                              | 401, 404, 404; judul tetap      | 401, 404, 404; judul tetap      |
| 7   | MEMBER A                   | `PATCH /api/v1/meetings/{id A}/`                              | 200, judul berubah              | 200, judul berubah              |
| 8   | Tamu, B, ADMIN             | `GET /api/v1/meetings/{id A}/`                                | 401, 404, 404                   | 401, 404, 404                   |
| 9   | Tamu, B                    | `GET /api/v1/meetings/{id A}/segments/`                       | 401, 404; transkrip tidak bocor | 401, 404; transkrip tidak bocor |
| 10  | MEMBER B                   | 404 meeting A dibandingkan 404 ID yang tidak ada              | Body identik                    | Body identik                    |
| 11  | MEMBER B                   | `GET /api/v1/meetings/`                                       | 200, daftar kosong              | 200, daftar kosong              |
| 12  | MEMBER B                   | `POST /api/v1/meetings/` dengan `ownerId` milik A             | 422, tidak ada baris baru       | 422, tidak ada baris baru       |
| 13  | Tamu, A, SANDI_AWAL, ADMIN | `GET /api/v1/pengguna/`                                       | 401, 403, 403, 200              | 401, 403, 403, 200              |
| 14  | ADMIN                      | `GET /api/v1/pengguna/` (isi respons)                         | Hanya 6 kolom DTO               | Hanya 6 kolom DTO               |
| 15  | Tamu, A, ADMIN             | `POST /api/v1/templates/`                                     | 401, 403, 201                   | 401, 403, 201                   |
| 16  | Tamu, B, ADMIN             | Server Action `updateMeeting` dengan `id` milik A             | Ditolak; judul tetap            | Ditolak; judul tetap            |
| 17  | MEMBER B                   | Server Action `createSegment` ke meeting A                    | Ditolak; segmen tetap 0         | Ditolak; segmen tetap 0         |
| 18  | MEMBER B                   | Server Action `deleteAll` meeting A                           | Ditolak; meeting tetap ada      | Ditolak; meeting tetap ada      |
| 19  | MEMBER A                   | Server Action `createMember`                                  | Ditolak; jumlah akun tetap      | Ditolak; jumlah akun tetap      |
| 20  | MEMBER A                   | Server Action `status` untuk menonaktifkan B                  | Ditolak; B tetap aktif          | Ditolak; B tetap aktif          |
| 21  | MEMBER A                   | Server Action `profile` dengan tambahan `role=ADMIN`          | Ditolak; peran tetap MEMBER     | Ditolak; peran tetap MEMBER     |
| 22  | Tamu                       | `POST /api/auth/sign-up/email/` dengan `role: "ADMIN"` (curl) | Ditolak; tidak ada akun baru    | 404; tidak ada akun baru        |

Uji matriks murni di [tests/otorisasi.test.ts](../../tests/otorisasi.test.ts) memeriksa setiap sel izin untuk tamu, MEMBER, dan ADMIN (16 baris `it.each`), _deny by default_, pemetaan peran, dan cakupan meeting untuk ADMIN. Uji ini juga berjalan di CI karena tidak membutuhkan basis data.

### 4.2 Keluaran `npx vitest run` (Seluruh Uji Lulus)

Uji Modul 10 berbasis basis data (`--reporter=verbose`, durasi per tes dihapus):

```text
 ✓ tests/api-db/akses-tidak-sah.test.ts > DELETE /api/v1/meetings/{id} > tanpa sesi (tamu) menghasilkan 401
 ✓ tests/api-db/akses-tidak-sah.test.ts > DELETE /api/v1/meetings/{id} > sandi awal belum diganti (SANDI_AWAL) menghasilkan 403
 ✓ tests/api-db/akses-tidak-sah.test.ts > DELETE /api/v1/meetings/{id} > pengguna lain (IDOR) (B) menghasilkan 404
 ✓ tests/api-db/akses-tidak-sah.test.ts > DELETE /api/v1/meetings/{id} > ADMIN bukan pemilik (ADMIN) menghasilkan 404
 ✓ tests/api-db/akses-tidak-sah.test.ts > DELETE /api/v1/meetings/{id} > pemilik (A) menghasilkan 204
 ✓ tests/api-db/akses-tidak-sah.test.ts > PATCH /api/v1/meetings/{id} > tanpa sesi (tamu) menghasilkan 401
 ✓ tests/api-db/akses-tidak-sah.test.ts > PATCH /api/v1/meetings/{id} > pengguna lain (IDOR) (B) menghasilkan 404
 ✓ tests/api-db/akses-tidak-sah.test.ts > PATCH /api/v1/meetings/{id} > ADMIN bukan pemilik (ADMIN) menghasilkan 404
 ✓ tests/api-db/akses-tidak-sah.test.ts > PATCH /api/v1/meetings/{id} > pemilik (A) menghasilkan 200
 ✓ tests/api-db/akses-tidak-sah.test.ts > GET /api/v1/meetings/{id} and /segments/ > meeting: tanpa sesi (tamu) menghasilkan 401
 ✓ tests/api-db/akses-tidak-sah.test.ts > GET /api/v1/meetings/{id} and /segments/ > meeting: pengguna lain (IDOR) (B) menghasilkan 404
 ✓ tests/api-db/akses-tidak-sah.test.ts > GET /api/v1/meetings/{id} and /segments/ > meeting: ADMIN bukan pemilik (ADMIN) menghasilkan 404
 ✓ tests/api-db/akses-tidak-sah.test.ts > GET /api/v1/meetings/{id} and /segments/ > meeting: pemilik (A) menghasilkan 200
 ✓ tests/api-db/akses-tidak-sah.test.ts > GET /api/v1/meetings/{id} and /segments/ > segmen: tanpa sesi (tamu) menghasilkan 401
 ✓ tests/api-db/akses-tidak-sah.test.ts > GET /api/v1/meetings/{id} and /segments/ > segmen: pengguna lain (IDOR) (B) menghasilkan 404
 ✓ tests/api-db/akses-tidak-sah.test.ts > GET /api/v1/meetings/{id} and /segments/ > segmen: pemilik (A) menghasilkan 200
 ✓ tests/api-db/akses-tidak-sah.test.ts > GET /api/v1/meetings/{id} and /segments/ > 404 for someone else's meeting is indistinguishable from a missing id
 ✓ tests/api-db/akses-tidak-sah.test.ts > GET and POST /api/v1/meetings/ > lists only the caller's meetings
 ✓ tests/api-db/akses-tidak-sah.test.ts > GET and POST /api/v1/meetings/ > rejects an ownerId injected into the body (mass assignment)
 ✓ tests/api-db/akses-tidak-sah.test.ts > GET /api/v1/pengguna/ (ADMIN only) > sesi tamu menghasilkan 401
 ✓ tests/api-db/akses-tidak-sah.test.ts > GET /api/v1/pengguna/ (ADMIN only) > sesi A menghasilkan 403
 ✓ tests/api-db/akses-tidak-sah.test.ts > GET /api/v1/pengguna/ (ADMIN only) > sesi SANDI_AWAL menghasilkan 403
 ✓ tests/api-db/akses-tidak-sah.test.ts > GET /api/v1/pengguna/ (ADMIN only) > sesi ADMIN menghasilkan 200
 ✓ tests/api-db/akses-tidak-sah.test.ts > GET /api/v1/pengguna/ (ADMIN only) > returns a minimal DTO without password hashes or session tokens
 ✓ tests/api-db/akses-tidak-sah.test.ts > POST /api/v1/templates/ (ADMIN only) > sesi tamu menghasilkan 401
 ✓ tests/api-db/akses-tidak-sah.test.ts > POST /api/v1/templates/ (ADMIN only) > sesi A menghasilkan 403
 ✓ tests/api-db/akses-tidak-sah.test.ts > POST /api/v1/templates/ (ADMIN only) > sesi ADMIN menghasilkan 201
 ✓ tests/api-db/aksi-langsung.test.ts > Server Action saveMeetingCommand called directly > updateMeeting: tanpa sesi (tamu)
 ✓ tests/api-db/aksi-langsung.test.ts > Server Action saveMeetingCommand called directly > updateMeeting: pengguna lain (IDOR) (B)
 ✓ tests/api-db/aksi-langsung.test.ts > Server Action saveMeetingCommand called directly > updateMeeting: ADMIN bukan pemilik (ADMIN)
 ✓ tests/api-db/aksi-langsung.test.ts > Server Action saveMeetingCommand called directly > updateMeeting: pemilik (A)
 ✓ tests/api-db/aksi-langsung.test.ts > Server Action saveMeetingCommand called directly > B cannot add a transcript segment to A's meeting
 ✓ tests/api-db/aksi-langsung.test.ts > Server Action saveMeetingCommand called directly > B cannot delete A's meeting; the row stays
 ✓ tests/api-db/aksi-langsung.test.ts > Server Action accountCommand called directly > MEMBER cannot create a member account
 ✓ tests/api-db/aksi-langsung.test.ts > Server Action accountCommand called directly > MEMBER menonaktifkan anggota lain
 ✓ tests/api-db/aksi-langsung.test.ts > Server Action accountCommand called directly > ADMIN menonaktifkan anggota
 ✓ tests/api-db/aksi-langsung.test.ts > Server Action accountCommand called directly > role injection through the profile form is rejected
 Test Files  2 passed (2)
      Tests  37 passed (37)
```

Seluruh uji proyek (`npm run test:run` = `npm test`, lalu `npm run test:db`):

```text
# npm test (unit, termasuk tests/otorisasi.test.ts: 21 tes; juga berjalan di CI)
 Test Files  16 passed (16)
      Tests  201 passed (201)
# npm run test:db (basis data uji privatesession_test)
 Test Files  4 passed (4)
      Tests  65 passed (65)
```

Pemeriksaan statis juga bersih: `npm run check` (ESLint, `tsc --noEmit`, Vitest, Prettier) lulus, dan `npm run build` berhasil dengan `/api/v1/pengguna` tercatat sebagai rute dinamis (`ƒ`).

### 4.3 Uji Regresi Saat Filter Kepemilikan Dilepas

`cakupanMeeting` diubah sementara agar mengembalikan `{}`, lalu dua berkas uji Modul 10 dijalankan ulang:

```ts
export function cakupanMeeting(p: Pick<Pengguna, "id">): { ownerId: string } {
  return {} as { ownerId: string }; // REGRESI SEMENTARA
}
```

```text
     × pengguna lain (IDOR) (B) menghasilkan 404
     × ADMIN bukan pemilik (ADMIN) menghasilkan 404
     × pengguna lain (IDOR) (B) menghasilkan 404
     × ADMIN bukan pemilik (ADMIN) menghasilkan 404
     × meeting: pengguna lain (IDOR) (B) menghasilkan 404
     × meeting: ADMIN bukan pemilik (ADMIN) menghasilkan 404
     × segmen: pengguna lain (IDOR) (B) menghasilkan 404
     × 404 for someone else's meeting is indistinguishable from a missing id
     × lists only the caller's meetings
     × updateMeeting: pengguna lain (IDOR) (B)
     × updateMeeting: ADMIN bukan pemilik (ADMIN)
     × B cannot add a transcript segment to A's meeting
     × B cannot delete A's meeting; the row stays
⎯⎯⎯⎯⎯⎯ Failed Tests 13 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected 204 to be 404 // Object.is equality
AssertionError: expected 200 to be 404 // Object.is equality
AssertionError: expected [ { id: 358, …(4) } ] to deeply equal []
AssertionError: expected 'Meeting changes saved.' to contain 'no longer available'
AssertionError: expected [Function] to throw error including 'could not be deleted' but got 'REDIRECT:/meetings/'
 Test Files  2 failed (2)
      Tests  13 failed | 24 passed (37)
```

Tiga belas uji IDOR gagal: B berhasil menghapus (204), membaca (200), mengubah, dan menambah segmen ke meeting A. Uji yang tidak bergantung pada kepemilikan (401, 403, dan pemilik sendiri) tetap lulus. Setelah fungsi dikembalikan (berkas identik dengan cadangannya), kedua berkas kembali lulus `37 passed (37)`. Uji yang gagal ketika celah dimunculkan kembali membuktikan bahwa uji tersebut benar-benar memeriksa kepemilikan.

### 4.4 Keluaran curl 401, 403, 200 dan Uji Injeksi Peran

Server pengembangan dijalankan pada port 3100 dengan basis data uji. Tiga akun sintetis (`admin@contoh.test`, `a@contoh.test`, `b@contoh.test`) masuk lewat `POST /api/auth/sign-in/email/`; cookie disimpan di _cookie jar_ (`-c`/`-b`), sehingga nilainya tidak muncul di riwayat perintah. _Cookie jar_ dihapus setelah pengujian.

```text
$ curl -i http://127.0.0.1:3100/api/v1/pengguna/
HTTP/1.1 401 Unauthorized
cache-control: no-store
content-type: application/problem+json

{"type":"about:blank","title":"Unauthorized","status":401,"detail":"Authentication is required to access this resource.","instance":"/api/v1/pengguna/"}

$ curl -i -b jar-a.txt http://127.0.0.1:3100/api/v1/pengguna/        # MEMBER A
HTTP/1.1 403 Forbidden
cache-control: no-store
content-type: application/problem+json

{"type":"about:blank","title":"Forbidden","status":403,"detail":"Your role does not have permission for this operation.","instance":"/api/v1/pengguna/"}

$ curl -i -b jar-admin.txt http://127.0.0.1:3100/api/v1/pengguna/    # ADMIN
HTTP/1.1 200 OK
cache-control: no-store
content-type: application/json

{"data":[{"id":"63568c4f-…","name":"Admin Uji","email":"admin@contoh.test","role":"ADMIN","status":"ACTIVE","createdAt":"2026-12-13T07:20:19.684Z"},{"id":"e09c46ac-…","name":"Anggota A","email":"a@contoh.test","role":"MEMBER","status":"ACTIVE","createdAt":"2026-12-13T07:20:19.772Z"},{"id":"4a28d456-…","name":"Anggota B","email":"b@contoh.test","role":"MEMBER","status":"ACTIVE","createdAt":"2026-12-13T07:20:19.850Z"}]}
```

Respons 401 dan 403 memakai `application/problem+json` dari Modul 8. Respons 200 tidak memuat hash kata sandi, token sesi, atau data meeting.

Uji injeksi peran:

```text
$ curl -i -X POST http://127.0.0.1:3100/api/auth/sign-up/email/ \
    -H "Content-Type: application/json" -H "Origin: http://127.0.0.1:3100" \
    -d '{"name":"Penyusup","email":"penyusup@contoh.test","password":"rahasia-uji-12345","role":"ADMIN"}'
HTTP/1.1 404 Not Found

$ curl -i -X POST -b jar-a.txt http://127.0.0.1:3100/api/auth/update-user/ \
    -H "Content-Type: application/json" -H "Origin: http://127.0.0.1:3100" -d '{"role":"ADMIN"}'
HTTP/1.1 404 Not Found

# daftar akun setelah injeksi (dilihat sebagai ADMIN, kolom id/createdAt dihapus)
{"data":[{"name":"Admin Uji","email":"admin@contoh.test","role":"ADMIN","status":"ACTIVE"},{"name":"Anggota A","email":"a@contoh.test","role":"MEMBER","status":"ACTIVE"},{"name":"Anggota B","email":"b@contoh.test","role":"MEMBER","status":"ACTIVE"}]}
```

**Hasil: lulus.** Modul menyatakan uji lulus bila permintaan ditolak atau akun tersimpan sebagai pengguna biasa. Endpoint pendaftaran tidak tersedia (404) karena `disableSignUp: true`, dan `update-user` juga tidak dibuka, sehingga tidak ada jalur untuk mengisi `role`. Akun `penyusup@contoh.test` tidak ada dan peran A tetap MEMBER. Bila pendaftaran kelak dibuka, `input: false` tetap mencegah pengisian `role` (diuji juga lewat formulir profil, skenario 21).

Uji IDOR manual dengan curl (meeting dibuat oleh A, lalu diakses akun lain):

```text
### A membuat meeting
{"id":249,"sessionCode":"CURL-A","title":"Rapat sintetis A","createdAt":"2026-12-13T07:21:05.488Z","segmentCount":0}
### B membaca meeting 249
HTTP/1.1 404 Not Found
{"type":"about:blank","title":"Not Found","status":404,"detail":"Meeting session 249 was not found.","instance":"/api/v1/meetings/249/"}
### B menghapus meeting 249
HTTP/1.1 404 Not Found
{"type":"about:blank","title":"Not Found","status":404,"detail":"Meeting session 249 was not found.","instance":"/api/v1/meetings/249/"}
### ADMIN membaca meeting 249
HTTP/1.1 404 Not Found
{"type":"about:blank","title":"Not Found","status":404,"detail":"Meeting session 249 was not found.","instance":"/api/v1/meetings/249/"}
### A membaca meeting 249
200
```

## 5. Keputusan Teknis

### 5.1 Better Auth atau Auth.js v5

PrivateSession memakai **Better Auth 1.7.18**. Alasannya:

- **Sesi basis data dengan pencabutan langsung.** Penonaktifan akun dan ganti kata sandi harus segera memutus akses ke transkrip. Better Auth menyimpan sesi di tabel `Session`, sehingga pencabutan cukup dengan menghapus baris. Auth.js dengan provider Credentials pada praktiknya memakai sesi JWT, yang tetap berlaku sampai kedaluwarsa kecuali ditambah daftar blokir sendiri.
- **Keamanan kredensial bawaan.** Better Auth menyediakan hash scrypt, batas panjang kata sandi, _rate limit_, perlindungan asal permintaan (`trustedOrigins`), dan `additionalFields` dengan `input: false`. Dokumentasi Auth.js sendiri tidak menganjurkan provider Credentials untuk kata sandi dan menyerahkan hashing kepada pengembang.
- **Status versi.** Auth.js v5 (`next-auth@beta`) masih beta, dan sejak September 2025 proyek itu dikelola tim Better Auth.

Konsekuensinya bagi produk bersama: skema `User`, `Session`, `Account`, `Verification`, dan `RateLimit` mengikuti format Better Auth; endpoint `/api/auth/*` dikelola pustaka; dan versi pustaka dikunci tepat (`1.7.18`, tanpa `^`) karena perubahan minor dapat memengaruhi alur autentikasi. Rujukan: dokumentasi Better Auth (Next.js integration, Email & Password, Session Management) dan panduan Next.js terpasang `node_modules/next/dist/docs/01-app/02-guides/authentication.md` serta `authentication-with-cache-components.md`.

### 5.2 404 atau 403 untuk Objek Milik Pengguna Lain

PrivateSession menjawab **404** untuk meeting milik pengguna lain, sama persis dengan ID yang tidak ada (skenario 10 membandingkan kedua body dan hasilnya identik). Alasannya:

- **ID meeting berurutan** (`autoincrement`), sehingga mudah ditebak. Jawaban 403 akan mengonfirmasi bahwa ID itu ada dan memudahkan enumerasi. Jawaban 404 tidak membocorkan informasi apa pun.
- **Kepemilikan diperiksa di kueri** (`where: { id, ...cakupanMeeting(p) }`), bukan setelah data diambil. Server memang tidak pernah "melihat" baris milik orang lain, sehingga 404 adalah jawaban yang jujur.
- 403 tetap dipakai bila objek tidak menjadi soal, tetapi perannya kurang, misalnya MEMBER pada `POST /api/v1/templates/` atau `GET /api/v1/pengguna/`. Pembedaan ini mengikuti panduan OWASP Authorization Cheat Sheet dan semantik RFC 9110.

Pengamanan tambahan yang direncanakan: mengganti ID meeting berurutan dengan UUID atau CUID agar enumerasi makin sulit, walaupun kepemilikan sudah mencegah aksesnya.

### 5.3 Penyimpangan dari Contoh Modul

| Contoh modul                                         | PrivateSession                                 | Alasan                                                                                                    |
| ---------------------------------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Pendaftaran publik `/daftar`                         | Dinonaktifkan; ADMIN membuat MEMBER            | Data transkrip privat; akun hanya lewat undangan. Uji injeksi peran tetap lulus karena permintaan ditolak |
| ADMIN mengelola semua item (`item:kelola-semua`)     | ADMIN tidak dapat mengakses meeting orang lain | _Least privilege_ dan privasi transkrip terenkripsi; wewenang ADMIN terbatas pada akun dan templat        |
| `pengguna:ubah-peran`                                | Tidak ada                                      | Mengurangi jalur _privilege escalation_; ADMIN dibuat lewat skrip server                                  |
| Peran `PENGGUNA`                                     | `MEMBER`                                       | Sudah dilindungi _CHECK constraint_ di basis data                                                         |
| Kata sandi minimal 8, sesi 7 hari                    | Minimal 12, sesi 8 jam tanpa perpanjangan      | Data sensitif; risiko sesi yang tertinggal di perangkat bersama                                           |
| Cookie `better-auth.session_token`, halaman `/masuk` | `private-session.session_token`, `/sign-in/`   | `cookiePrefix` khusus dan kode aplikasi berbahasa Inggris                                                 |

## 6. Kendala dan Penyelesaian

| No  | Kendala                                                                                                                     | Penyelesaian                                                                                                                                                                     |
| --- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Uji unit lama gagal setelah refaktor: `expected { where: { id: 1 } }`, tetapi kueri kini memuat `ownerId`.                  | Perubahan ini memang disengaja (setiap kueri kini berkepemilikan), jadi ekspektasi uji di `tests/database/review.test.ts` diperbarui menjadi `{ id: 1, ownerId: actor.userId }`. |
| 2   | Uji _mass assignment_ diharapkan 201 dengan `ownerId` diabaikan, tetapi hasilnya 422.                                       | Skema API memakai `.strict()`, sehingga kunci asing ditolak. Perilaku ini lebih aman; uji diubah untuk memastikan 422 dan tidak ada baris baru.                                  |
| 3   | Judul uji `it.each` tampil sebagai `menghasilkan NaN`.                                                                      | Format `%s menghasilkan %i` mengambil kolom kedua (string). Judul diganti menjadi `%s (%s) menghasilkan %i`.                                                                     |
| 4   | Masuk dengan curl menghasilkan 308, sehingga cookie tidak tersimpan dan semua permintaan menjadi 401.                       | Aplikasi memakai _trailing slash_. Endpoint diganti menjadi `/api/auth/sign-in/email/`.                                                                                          |
| 5   | Nama cookie dan halaman masuk berbeda dari contoh modul.                                                                    | Perintah curl dan uji cookie palsu memakai `private-session.session_token` dan `/sign-in/`.                                                                                      |
| 6   | Uji curl membutuhkan akun dengan kata sandi yang diketahui, tetapi basis data pengembangan tidak boleh tersentuh.           | Server pengembangan dijalankan di port 3100 dengan `DATABASE_URL` dari `.env.test` (basis data `privatesession_test`) dan akun sintetis acak; server dihentikan setelah uji.     |
| 7   | Proxy di Next.js 16 berbeda dari middleware lama, dan Cache Components menuntut pembacaan sesi di dalam batas `<Suspense>`. | Membaca panduan terpasang di `node_modules/next/dist/docs/`; `proxy.ts` tetap optimistik, dan `npm run build` memastikan semua halaman berstatus _Partial Prerender_.            |

## 7. Catatan Pemanfaatan AI

| Aspek               | Isi                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alat                | Claude Code (model Claude Opus 5.5) di terminal lokal.                                                                                                                                                                                                                                                                                                                                                                                    |
| Perintah utama      | "check the feasibility of Dokumen Teknis 10"; "check for these criteria: user, session, and role table … user1 is unable to access user2 private things"; "before implementing, is there any decision i need to make?"; "my decision is based on your recommendations … implement it and also for the modul-10.md based on the template from the pdf".                                                                                    |
| Bagian yang dibantu | Analisis kesenjangan terhadap modul; keputusan desain (lihat bagian 5.3, saya pilih rekomendasi AI); `lib/otorisasi.ts`, `lib/dal.ts`, `requireApiPermission`, `GET /api/v1/pengguna/`; refaktor halaman, Server Action, dan Route Handler; uji `tests/otorisasi.test.ts`, `tests/api-db/akses-tidak-sah.test.ts`, `tests/api-db/aksi-langsung.test.ts`; OpenAPI 0.5.0, koleksi Postman, `docs/keamanan.md`, dan draf dokumen ini.        |
| Cara verifikasi     | Menjalankan `npm run check`, `npm run test:run`, `npm run build`, dan lint Redocly; uji regresi dengan melepas `cakupanMeeting` (13 uji gagal, lalu lulus kembali); uji curl manual 401/403/200, cookie palsu, injeksi peran, dan IDOR pada basis data uji; meninjau diff sebelum commit. Keluaran di dokumen ini disalin apa adanya dari terminal; hanya nilai cookie disensor, ID pengguna disingkat, dan baris galat regresi dicuplik. |
| Batasan             | AI tidak menjalankan Git (branch, commit, push, dan PR dilakukan sendiri). Tidak ada data nyata, nilai `.env`, kata sandi, atau cookie yang dikirim ke AI atau dicantumkan di dokumen.                                                                                                                                                                                                                                                    |
