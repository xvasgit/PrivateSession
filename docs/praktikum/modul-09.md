# Dokumen Teknis Modul 9 — Konsumsi Layanan dan Pengujian API

Nama/NIM : Erlangga Aditya Permana / 105224038  
Repositori : <https://github.com/xvasgit/PrivateSession>  
Branch kerja : `praktikum/modul-09`

> **Catatan bukti.** Keluaran teks pada dokumen ini berasal dari perintah yang benar-benar dijalankan pada 5 dan 8 Desember 2026. Tangkapan layar diambil sendiri pada 8 Desember 2026 dan tersimpan di `docs/praktikum/screenshoot/modul-09/`.

---

## 1. Layanan Eksternal

### 1.1 Identitas Layanan

| Aspek                   | Isi                                                                                                                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nama layanan            | Open-Meteo Weather Forecast API                                                                                                                                                                                                             |
| URL dokumentasi         | <https://open-meteo.com/en/docs>                                                                                                                                                                                                            |
| Endpoint yang dipanggil | `GET https://api.open-meteo.com/v1/forecast?latitude=-6.23&longitude=106.78&current=temperature_2m&timezone=Asia/Jakarta`                                                                                                                   |
| Data yang diambil       | Suhu udara terkini (`current.temperature_2m`, °C) dan waktu pengukuran (`current.time`) di sekitar kampus Universitas Pertamina (koordinat dibulatkan)                                                                                      |
| Ketentuan pemakaian     | Gratis untuk penggunaan nonkomersial, **tanpa kunci API**, dengan batas wajar pemakaian harian; atribusi sumber "Open-Meteo" ditampilkan pada kartu suhu                                                                                    |
| Privasi                 | Hanya koordinat kampus yang tetap dan dibulatkan yang dikirim. **Tidak ada** data pengguna, rapat, transkrip, atau catatan tinjauan yang keluar dari server. Ini menjaga prinsip _privacy-first_ PrivateSession                             |
| Relevansi produk        | Kartu suhu ditampilkan pada katalog templat agenda (`/katalog/`) sebagai konteks ruangan rapat di kampus (misalnya pertimbangan pendingin ruangan sebelum rapat panjang). Layanan ini sengaja tidak menyentuh fitur inti perpustakaan rapat |

### 1.2 Environment Variable

Konfigurasi dibaca dari `process.env` **hanya di server**. Nama variabel tidak memakai awalan `NEXT_PUBLIC_`, sehingga tidak pernah masuk ke bundel JavaScript peramban. `.env.local` dan `.env.test` diabaikan Git (`.env.*`), sedangkan `.env.example` dikecualikan dengan `!.env.example` pada [.gitignore](../../.gitignore).

Potongan [.env.example](../../.env.example) (hanya nama variabel, tanpa nilai):

```dotenv
# Module 9: Open-Meteo forecast endpoint (keyless). Point tests at a .invalid host.
CUACA_API_URL=
# Only needed if a keyed weather provider replaces Open-Meteo.
CUACA_API_KEY=
```

`CUACA_API_KEY` tidak dipakai oleh Open-Meteo. Variabel ini disiapkan bila kelak layanan diganti dengan penyedia berkunci; polanya tetap sama (dibaca di modul `server-only`).

### 1.3 Batas Waktu, Validasi, dan Fallback

Fungsi [lib/eksternal/cuaca.ts](../../lib/eksternal/cuaca.ts) mengikuti nama dan pola Modul 9. Fungsi ini diawali `import "server-only"`, sehingga build gagal bila modul tersebut diimpor oleh Client Component.

```ts
const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
if (!res.ok) {
  console.error("cuaca: status", res.status);
  return null;
}
const parsed = weatherSchema.safeParse(await res.json());
if (!parsed.success) {
  console.error("cuaca: format respons berubah");
  return null;
}
```

| Kegagalan                 | Gejala di kode                                    | Penanganan di PrivateSession                                                                |
| ------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Layanan tidak menjawab    | `fetch` ditolak dengan `TimeoutError` setelah 3 s | `catch`, catat `cuaca: gagal TimeoutError`, kembalikan `null`                               |
| Status 429 atau 5xx       | `res.ok === false`                                | Catat `cuaca: status <kode>`, kembalikan `null`                                             |
| Format respons berubah    | `safeParse` gagal                                 | Catat `cuaca: format respons berubah`, kembalikan `null`; data mentah tidak pernah dipakai  |
| Jaringan atau DNS gagal   | `fetch` ditolak dengan `TypeError`                | `catch`, catat nama galat, kembalikan `null`                                                |
| URL konfigurasi tidak sah | `new URL()` melempar `TypeError`                  | Pembuatan URL berada di dalam `try`, sehingga konfigurasi salah juga berakhir dengan `null` |

Pemanggil memperlakukan `null` sebagai **kondisi sebagian**:

- [app/api/v1/cuaca/route.ts](../../app/api/v1/cuaca/route.ts) mengembalikan `503` dalam format Problem Details (memakai `problem()` dari Modul 8, [lib/api/problem.ts](../../lib/api/problem.ts)).
- [components/weather-card.tsx](../../components/weather-card.tsx) menampilkan pesan `role="status"`, sedangkan katalog tetap dapat dipakai.

Route Handler dan kartu suhu sama-sama memanggil `await connection()` sebelum `ambilCuaca()`. Tanpa baris ini, Cache Components mem-prerender `GET /api/v1/cuaca` saat `next build` (lihat Bagian 6, kendala 2).

### 1.4 Keluaran `curl` untuk Kondisi 200 dan 503

Dijalankan pada server produksi lokal (`next start`, port 3101). Header `date`, `connection`, `keep-alive`, `vary`, dan `transfer-encoding` dihilangkan agar ringkas.

**Kondisi normal (200):**

```text
$ curl -i http://127.0.0.1:3101/api/v1/cuaca/
HTTP/1.1 200 OK
cache-control: no-store
content-type: application/json

{"suhuC":29.7,"waktu":"2026-12-05T08:45"}
```

**Kondisi gagal (503).** Server dijalankan ulang dengan `CUACA_API_URL=https://api.open-meteo.invalid/v1/forecast` (domain `.invalid`, RFC 6761):

```text
$ curl -i http://127.0.0.1:3101/api/v1/cuaca/
HTTP/1.1 503 Service Unavailable
cache-control: no-store
content-type: application/problem+json

{"type":"about:blank","title":"Service Unavailable","status":503,"detail":"The weather service cannot be reached. Try again shortly.","instance":"/api/v1/cuaca/"}
```

Log terminal server: `cuaca: gagal TimeoutError` (lihat Bagian 6, kendala 3).

![Keluaran curl GET /api/v1/cuaca 200 OK](screenshoot/modul-09/01-curl-cuaca-200.png)

_Gambar 01. `curl -i` ke `/api/v1/cuaca/` mengembalikan `200 OK`, `cache-control: no-store`, dan JSON suhu (8 Desember 2026)._

![Keluaran curl GET /api/v1/cuaca 503 Problem Details](screenshoot/modul-09/02-curl-cuaca-503.png)

_Gambar 02. Dengan `CUACA_API_URL` sementara diarahkan ke domain `.invalid`, endpoint yang sama mengembalikan `503` dengan `application/problem+json`._

---

## 2. Strategi Cache

### 2.1 Isi `next.config.ts` (Cache Components)

```ts
const config: NextConfig = {
  ...(process.env.PRIVATESESSION_CONTAINER_BUILD === "1"
    ? { output: "standalone" as const }
    : {}),
  agentRules: false,
  // Module 9: only data marked "use cache" is cached; everything else runs per request.
  cacheComponents: true,
  partialPrefetching: true,
  trailingSlash: true,
  poweredByHeader: false,
  reactStrictMode: true,
};
```

Opsi dari modul sebelumnya (`standalone` untuk kontainer KKS, `trailingSlash`, `poweredByHeader`) dipertahankan. Keluaran `npm run build` setelah fitur diaktifkan:

```text
▲ Next.js 16.4.5 (Turbopack)
- Cache Components enabled
- Partial Prefetching enabled
✓ Compiled successfully
✓ Generating static pages using 15 workers (18/18)

Route (app)
├ ƒ /api/v1/cuaca
├ ƒ /api/v1/meetings
├ ƒ /api/v1/meetings/[id]
├ ƒ /api/v1/meetings/[id]/segments
├ ƒ /api/v1/templates
├ ƒ /api/v1/templates/[id]
├ ◐ /katalog
├ ◐ /meetings
...
◐  (Partial Prerender)  prerendered as static HTML with dynamic server-streamed content
ƒ  (Dynamic)            server-rendered on demand
```

### 2.2 Entitas Bersama yang Baru: `AgendaTemplate`

Seluruh data inti PrivateSession (rapat, segmen transkrip, catatan tinjauan terenkripsi, akun) bersifat **per pengguna**. Data seperti ini tidak boleh masuk cache bersama, karena satu salinan cache dapat terkirim ke pengguna lain. Oleh karena itu, modul ini menambahkan entitas publik baru, **`AgendaTemplate`** (templat agenda rapat sintetis seperti _Weekly team standup_ dan _Project kickoff_). Templat ini tampil sama bagi semua pengunjung di `/katalog/`.

- Skema: model `AgendaTemplate` pada [prisma/schema.prisma](../../prisma/schema.prisma), migrasi aditif `prisma/migrations/*_add_agenda_templates` (hanya `CREATE TABLE` dan satu indeks unik `title`). Basis data pengembangan dicadangkan dengan `pg_dump` sebelum migrasi.
- Data awal: empat templat sintetis pada [prisma/data-awal.ts](../../prisma/data-awal.ts), di-_upsert_ berdasarkan judul sehingga `npm run db:seed` aman diulang.
- Fungsi cache: [lib/templates/catalog.ts](../../lib/templates/catalog.ts).

```ts
export const TEMPLATE_CACHE_TAG = "agenda-templates";

export async function listPublicTemplates(category?: TemplateCategory) {
  "use cache";
  cacheLife("hours");
  cacheTag(TEMPLATE_CACHE_TAG);

  const rows = await getPrisma().agendaTemplate.findMany({
    where: category ? { category } : {},
    orderBy: { id: "asc" },
  });
  const items = rows.map(toPublicTemplate);
  // The fetch time is cached with the data so cache refills are observable.
  return { items, fetchedAt: new Date().toISOString() };
}
```

Argumen `category` menjadi bagian kunci cache, sehingga `GET /api/v1/templates/?category=standup` memiliki entri sendiri. Mutasi templat ([app/api/v1/templates/route.ts](../../app/api/v1/templates/route.ts) dan [app/api/v1/templates/[id]/route.ts](../../app/api/v1/templates/%5Bid%5D/route.ts)) hanya boleh dilakukan **ADMIN**. Setiap mutasi yang berhasil memanggil `revalidateTag(TEMPLATE_CACHE_TAG, "max")`; mutasi yang gagal validasi tidak memanggilnya.

### 2.3 Tabel Data: Bersama atau Per Pengguna

| Data                                                      | Jenis                                     | Di-cache?                                            | Profil `cacheLife`                                       | Tag                | Fungsi pembatalan                                                                       |
| --------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------- |
| `AgendaTemplate` (katalog `/katalog/`, `GET /templates/`) | **Bersama**, jarang berubah               | **Ya**, `listPublicTemplates()`                      | `'hours'` (stale 5 mnt, revalidate 1 jam, expire 1 hari) | `agenda-templates` | `revalidateTag("agenda-templates", "max")` pada `POST`, `PATCH`, `DELETE` Route Handler |
| Suhu kampus (`/cuaca/`, kartu suhu)                       | Bersama, tetapi cepat usang               | Tidak; `Cache-Control: no-store`, dalam `<Suspense>` | —                                                        | —                  | —                                                                                       |
| `MeetingSession`, `TranscriptSegment`, catatan tinjauan   | **Per pengguna**, terenkripsi AES-256-GCM | **Tidak**, dibaca saat permintaan                    | —                                                        | —                  | — (UI memakai `revalidatePath` pada Server Action Modul 6)                              |
| Akun, sesi Better Auth                                    | **Per pengguna**, rahasia                 | **Tidak**                                            | —                                                        | —                  | —                                                                                       |

**Bukti cache otomatis (API).** Tiga permintaan berturut-turut ke `GET /api/v1/templates/` (jeda 1 detik) mengembalikan `meta.fetchedAt` yang **sama**. Data dilayani dari entri cache, bukan dari kueri baru:

```text
total=4 fetchedAt=2026-12-05T01:51:05.199Z
total=4 fetchedAt=2026-12-05T01:51:05.199Z
total=4 fetchedAt=2026-12-05T01:51:05.199Z
```

### 2.4 Hasil Pengamatan "Data fetched at" Sebelum dan Sesudah `PATCH`

Langkah (Git Bash, server `npm run dev` atau `npm start` aktif; gunakan akun ADMIN lab sintetis):

```bash
ORIGIN="http://localhost:3000"
J="Content-Type: application/json"
# 0. Login ADMIN, cookie disimpan di cookies.txt (diabaikan Git)
curl -s -c cookies.txt -X POST "$ORIGIN/api/auth/sign-in/email/" \
  -H "Origin: $ORIGIN" -H "$J" \
  -d '{"email":"<EMAIL_ADMIN_LAB>","password":"<PASSWORD_ADMIN_LAB>"}' > /dev/null
# 1. Buka http://localhost:3000/katalog/ di peramban, catat "Data fetched at ...", muat ulang 3x.
# 2. Ubah satu templat lewat API:
curl -i -b cookies.txt -X PATCH "$ORIGIN/api/v1/templates/1/" -H "$J" \
  -d '{"title":"Weekly team standup (updated)"}'
# 3. Muat ulang /katalog sekali: data lama masih tampil (stale).
# 4. Muat ulang sekali lagi: judul baru dan waktu baru tampil.
```

| No  | Kejadian                           | Waktu "Data fetched at" (WIB)     | Judul templat #1 yang tampil  |
| --- | ---------------------------------- | --------------------------------- | ----------------------------- |
| 1   | Muat pertama                       | `13.13.04`                        | Weekly team standup           |
| 2   | Muat ulang ke-3 (sebelum `PATCH`)  | `13.13.04` (sama dengan no. 1)    | Weekly team standup           |
| 3   | Muat ulang pertama setelah `PATCH` | `13.13.04` (masih sama, stale) | Weekly team standup           |
| 4   | Muat ulang kedua setelah `PATCH`   | `13.32.32` (waktu baru)           | Weekly team standup (updated) |

Setelah selesai, kembalikan judulnya dengan `PATCH` `{"title":"Weekly team standup"}`, lalu hapus `cookies.txt`.

---

## 3. Kondisi Antarmuka

Halaman [app/katalog/page.tsx](../../app/katalog/page.tsx) memiliki lima kondisi:

| Kondisi  | Implementasi                                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Memuat   | [app/katalog/loading.tsx](../../app/katalog/loading.tsx): kerangka berbentuk judul dan tiga kartu (`animate-pulse`, `aria-busy="true"`, teks `sr-only`) |
| Berhasil | Daftar templat dari cache dan kartu suhu (dialirkan dalam `<Suspense>` sendiri dengan _fallback_ "Loading campus temperature…")                         |
| Kosong   | [components/templates/template-list.tsx](../../components/templates/template-list.tsx): "No agenda templates are available yet." (`role="status"`)      |
| Sebagian | Kartu suhu gagal: pesan `role="status"` "Campus temperature is not available right now. The template catalogue remains usable."                         |
| Galat    | [app/katalog/error.tsx](../../app/katalog/error.tsx) (Client Component, `role="alert"`, `error.digest`, tombol **Try again** → `retry()`)               |

Hasil otomatis yang sudah diperiksa pada server produksi lokal: dengan `CUACA_API_URL` mengarah ke domain `.invalid`, HTML `/katalog/` tetap memuat daftar templat ("Weekly team standup") dan pesan kondisi sebagian. Tangkapan layar berikut menunjukkan setiap kondisi di peramban:

![Kondisi memuat loading.tsx](screenshoot/modul-09/03-katalog-loading.png)

_Gambar 03. Kondisi memuat: kerangka dari `loading.tsx` saat permintaan masih berjalan (Chrome DevTools, throttling Slow 4G). Agar kondisi ini dapat ditangkap, jeda 3 detik ditambahkan sementara setelah `await connection()` di `page.tsx`, lalu dihapus kembali._

![Kondisi sebagian: cuaca gagal, katalog tetap tampil](screenshoot/modul-09/04-katalog-partial-cuaca.png)

_Gambar 04. Kondisi sebagian: layanan cuaca gagal (URL `.invalid`), pesan `role="status"` tampil, dan katalog templat tetap dapat digunakan._

![Kondisi galat error.tsx](screenshoot/modul-09/05-katalog-error-tsx.png)

_Gambar 05. Kondisi galat: `throw` sementara di `page.tsx` ditangkap `error.tsx`, yang menampilkan kode referensi (`error.digest`) dan tombol **Try again**._

![Pemulihan setelah retry()](screenshoot/modul-09/06-katalog-retry.png)

_Gambar 06. Setelah `throw` sementara dihapus, tombol **Try again** (`retry()`) memuat ulang segmen dan katalog tampil kembali._

---

## 4. Pengujian API

### 4.1 Susunan Pengujian

| Berkas uji                                                             | Basis data                    | Teknik tiruan                                                                      | Dijalankan oleh                     |
| ---------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------- |
| [tests/eksternal/cuaca.test.ts](../../tests/eksternal/cuaca.test.ts)   | Tidak                         | `vi.stubGlobal("fetch", vi.fn(...))`, `vi.mock("server-only")`                     | `npm test` (juga CI GitHub Actions) |
| [tests/api/cuaca.test.ts](../../tests/api/cuaca.test.ts)               | Tidak                         | `vi.mock("../../lib/eksternal/cuaca")`, `vi.mock("next/server")` (`connection`)    | `npm test` (juga CI)                |
| [tests/api-db/templates.test.ts](../../tests/api-db/templates.test.ts) | **Ya**, `privatesession_test` | `vi.mock("next/cache")`, `vi.mock("server-only")`, `readIdentity` saja yang ditiru | `npm run test:db`                   |
| [tests/api-db/meetings.test.ts](../../tests/api-db/meetings.test.ts)   | **Ya**, `privatesession_test` | Sama seperti di atas; segmen dienkripsi sungguhan dengan kunci uji acak (CSPRNG)   | `npm run test:db`                   |

Prinsip yang diterapkan:

- **Basis data uji terpisah.** [vitest.db.config.mts](../../vitest.db.config.mts) memuat [tests/api-db/setup.ts](../../tests/api-db/setup.ts). Berkas ini membaca `.env.test` dengan `override`, lalu **menolak berjalan bila nama basis data tidak berakhiran `_test`**, sehingga data pengembangan tidak mungkin terhapus. Data dikosongkan dan diisi ulang dengan data sintetis pada `beforeEach`; `fileParallelism: false` mencegah dua berkas saling menghapus data.
- **Hanya pembacaan cookie yang ditiru.** `readIdentity()` mengembalikan pengguna dan sesi sintetis yang **benar-benar dibuat di basis data uji**, sehingga pemeriksaan `verifyActor()` (kunci baris `FOR UPDATE`, status akun, sesi kedaluwarsa, peran ADMIN) tetap berjalan sungguhan.
- **Kunci enkripsi uji.** Bila `.env.test` tidak memuat `DATA_ENCRYPTION_KEY`, setup membuat kunci acak 32 byte dari CSPRNG (`crypto.randomBytes`). Kunci lab asli tidak pernah dipakai untuk data uji.
- **Nilai harapan dari spesifikasi.** Status `201` dan header `Location`, serta `400`/`404`/`409`/`422`, diturunkan dari [docs/api/openapi.yaml](../../docs/api/openapi.yaml), bukan disalin dari keluaran kode.
- **Uji DB tidak masuk CI.** [vitest.config.ts](../../vitest.config.ts) mengecualikan `tests/api-db/**`, karena runner GitHub Actions tidak memiliki PostgreSQL.

### 4.2 Tabel Endpoint × Skenario × Status Harapan × Hasil

Hasil di bawah berasal dari `npm run test:run` pada basis data `privatesession_test` (8 Desember 2026): seluruh 28 uji API berbasis basis data dan 6 uji cuaca lulus.

| No  | Endpoint                              | Skenario (nama uji)                                   | Harapan (`openapi.yaml`) | Hasil    |
| --- | ------------------------------------- | ----------------------------------------------------- | ------------------------ | -------- |
| 1   | `GET /api/v1/cuaca/`                  | Data tersedia (modul cuaca ditiru)                    | `200` + `no-store`       | ✅ Lulus |
| 2   | `GET /api/v1/cuaca/`                  | Layanan gagal (`ambilCuaca` → `null`)                 | `503` Problem Details    | ✅ Lulus |
| 3   | `GET /api/v1/templates/`              | Katalog publik tanpa sesi                             | `200`                    | ✅ Lulus |
| 4   | `GET /api/v1/templates/`              | `?category=transport`                                 | `400`                    | ✅ Lulus |
| 5   | `POST /api/v1/templates/`             | Templat valid (ADMIN), `revalidateTag` dipanggil      | `201` + `Location`       | ✅ Lulus |
| 6   | `POST /api/v1/templates/`             | JSON rusak / `title` kosong / `category` di luar enum | `400` / `422` / `422`    | ✅ Lulus |
| 7   | `POST /api/v1/templates/`             | Judul duplikat                                        | `409`                    | ✅ Lulus |
| 8   | `POST /api/v1/templates/`             | Peran MEMBER / tanpa sesi                             | `403` / `401`            | ✅ Lulus |
| 9   | `PATCH /api/v1/templates/{id}/`       | Ubah judul (ADMIN), `revalidateTag` dipanggil         | `200`                    | ✅ Lulus |
| 10  | `PATCH /api/v1/templates/{id}/`       | `{}` / ID 999999 / ID `abc`                           | `422` / `404` / `400`    | ✅ Lulus |
| 11  | `DELETE /api/v1/templates/{id}/`      | Hapus, lalu hapus lagi                                | `204`, lalu `404`        | ✅ Lulus |
| 12  | `GET /api/v1/meetings/`               | `?page=1&limit=10` milik pemilik                      | `200` + `meta`           | ✅ Lulus |
| 13  | `GET /api/v1/meetings/`               | `?limit=500` / tanpa sesi                             | `400` / `401`            | ✅ Lulus |
| 14  | `POST /api/v1/meetings/`              | Sesi valid                                            | `201` + `Location`       | ✅ Lulus |
| 15  | `POST /api/v1/meetings/`              | `title` = `"ab"`                                      | `422`                    | ✅ Lulus |
| 16  | `GET /api/v1/meetings/{id}/`          | Rapat milik sendiri                                   | `200`                    | ✅ Lulus |
| 17  | `GET /api/v1/meetings/{id}/`          | ID 999999 / rapat milik pengguna lain                 | `404` / `404`            | ✅ Lulus |
| 18  | `PATCH /api/v1/meetings/{id}/`        | Ubah judul / body `{}`                                | `200` / `422`            | ✅ Lulus |
| 19  | `DELETE /api/v1/meetings/{id}/`       | Rapat kosong, lalu `GET`                              | `204`, lalu `404`        | ✅ Lulus |
| 20  | `DELETE /api/v1/meetings/{id}/`       | Rapat masih memiliki segmen                           | `409`                    | ✅ Lulus |
| 21  | `GET /api/v1/meetings/{id}/segments/` | Segmen terenkripsi didekripsi / ID `abc`              | `200` / `400`            | ✅ Lulus |

Fungsi `ambilCuaca` diuji dengan empat skenario tiruan `fetch` (semuanya lulus): respons valid (beserta pemeriksaan URL `current=temperature_2m`, `latitude=-6.23`, `longitude=106.78`), `503`, format berubah, dan `TimeoutError`.

### 4.3 Keluaran `npm run test:run`

Uji tanpa basis data (`npm test`, termasuk 6 uji cuaca baru) sudah dijalankan:

```text
 Test Files  15 passed (15)
      Tests  178 passed (178)
```

Keluaran `npm run test:run` (tahap 1 `npm test`, tahap 2 `npm run test:db`):

```text
> private-session@0.0.0 test:run
> npm test && npm run test:db

 Test Files  15 passed (15)
      Tests  178 passed (178)

> private-session@0.0.0 test:db
> vitest run --config vitest.db.config.mts

 Test Files  2 passed (2)
      Tests  28 passed (28)
```

Rincian `npx vitest run --config vitest.db.config.mts --reporter=verbose` (14 uji `meetings.test.ts`, 14 uji `templates.test.ts`):

```text
 ✓ meetings > GET 200 returns only the owner's meetings with meta
 ✓ meetings > GET 400 when limit exceeds 50
 ✓ meetings > GET 401 without a session
 ✓ meetings > POST 201 with a Location header
 ✓ meetings > POST 422 when the title is shorter than 3 characters
 ✓ meetings > GET 200 for an owned meeting
 ✓ meetings > GET 404 for a missing meeting
 ✓ meetings > GET 404 for another user's meeting (no existence leak)
 ✓ meetings > PATCH 200 updates the title
 ✓ meetings > PATCH 422 for an empty object
 ✓ meetings > DELETE 204 for an empty meeting, then GET 404
 ✓ meetings > DELETE 409 while transcript segments exist
 ✓ meetings > segments 200 returns decrypted segments
 ✓ meetings > segments 400 for a non-numeric id
 ✓ templates > GET 200 lists the shared catalogue without a session
 ✓ templates > GET 400 for a category outside the enum
 ✓ templates > POST 201 with Location, and the catalogue cache is marked stale
 ✓ templates > POST rejects malformed JSON
 ✓ templates > POST rejects empty title
 ✓ templates > POST rejects category outside the enum
 ✓ templates > POST 409 for a duplicate title
 ✓ templates > POST 403 for a MEMBER
 ✓ templates > POST 401 without a session
 ✓ templates > PATCH 200 updates the title and marks the cache stale
 ✓ templates > PATCH 422 for an empty object
 ✓ templates > PATCH 404 for a missing template
 ✓ templates > PATCH 400 for a non-numeric id
 ✓ templates > DELETE 204, then DELETE 404
 Test Files  2 passed (2)
      Tests  28 passed (28)
```

![Keluaran npm run test:db](screenshoot/modul-09/07-vitest-run.png)

_Gambar 07. Ringkasan `npm run test:db` pada basis data `privatesession_test`: 2 berkas, 28 uji lulus._

### 4.4 Lint OpenAPI

```text
$ npx @redocly/cli lint docs/api/openapi.yaml --config redocly.yaml
docs\api\openapi.yaml: validated in 48ms

Woohoo! Your API description is valid. 🎉
You have 1 warning.
```

Satu peringatan berasal dari aturan `operation-4xx-response` pada `GET /cuaca/`. Endpoint ini tidak menerima masukan klien (tanpa _query_, _body_, atau sesi), sehingga tidak ada respons 4xx yang realistis. Kode status yang terdokumentasi sengaja hanya `200` dan `503`, sesuai Modul 9. Menambahkan 4xx fiktif justru membuat spesifikasi tidak sesuai implementasi. Dokumentasi HTML dibangun ulang ke [docs/api/index.html](../../docs/api/index.html) (`info.version` naik menjadi `0.4.0`).

![Lint OpenAPI](screenshoot/modul-09/08-redocly-lint.png)

_Gambar 08. Lint Redocly: `openapi.yaml` valid (satu peringatan yang dijelaskan di atas tidak tampak pada potongan gambar)._

### 4.5 Koleksi Postman

Koleksi Postman v2.1 tersimpan di repositori: [docs/api/postman/privatesession-v1.postman_collection.json](../../docs/api/postman/privatesession-v1.postman_collection.json). Isinya 21 permintaan (login, cuaca, templat, dan rapat) dengan variabel `{{baseUrl}}`, `{{meetingId}}`, `{{templateId}}`. Variabel `adminEmail` dan `adminPassword` sengaja kosong dan diisi di _environment_ Postman pribadi, bukan di berkas ini.

Tautan koleksi: <https://github.com/xvasgit/PrivateSession/blob/main/docs/api/postman/privatesession-v1.postman_collection.json>

### 4.6 Bukti Uji Mutasi

Perusakan yang disengaja: pada [lib/api/problem.ts](../../lib/api/problem.ts), fungsi `validationProblem()` diubah sementara dari `problem(422, ...)` menjadi `problem(400, ...)`. Uji `rejects empty title` dan `rejects category outside the enum` **harus gagal** dengan pesan `expected 400 to be 422`.

Saat kode dirusak, lima uji gagal. Karena `validationProblem()` dipakai bersama, kerusakan ikut tertangkap oleh uji rapat, bukan hanya uji templat:

```text
 FAIL  tests/api-db/meetings.test.ts > GET and POST /api/v1/meetings/ > POST 422 when the title is shorter than 3 characters
AssertionError: expected 400 to be 422 // Object.is equality
 FAIL  tests/api-db/meetings.test.ts > /api/v1/meetings/{id}/ > PATCH 422 for an empty object
AssertionError: expected 400 to be 422 // Object.is equality
 FAIL  tests/api-db/templates.test.ts > POST /api/v1/templates/ (ADMIN) > rejects empty title
 FAIL  tests/api-db/templates.test.ts > POST /api/v1/templates/ (ADMIN) > rejects category outside the enum
AssertionError: expected 400 to be 422 // Object.is equality
 FAIL  tests/api-db/templates.test.ts > /api/v1/templates/{id}/ (ADMIN) > PATCH 422 for an empty object
AssertionError: expected 400 to be 422 // Object.is equality
 Test Files  2 failed (2)
      Tests  5 failed | 23 passed (28)
```

Setelah perubahan dikembalikan (`git diff lib/api/problem.ts` kosong):

```text
 Test Files  2 passed (2)
      Tests  28 passed (28)
```

Uji yang **tidak** gagal (misalnya `rejects malformed JSON`, yang memang mengharapkan `400`) menunjukkan bahwa uji membedakan "JSON tidak dapat dibaca" (`400`) dari "data tidak valid" (`422`), sesuai RFC 9457 dan `openapi.yaml`.

### 4.7 Menyiapkan Basis Data Uji (Sekali Saja)

```bash
# 1. Buat basis data uji (PostgreSQL 18 lokal)
"/c/Program Files/PostgreSQL/18/bin/createdb.exe" -U postgres privatesession_test

# 2. Buat berkas .env.test (diabaikan Git), isinya:
#    DATABASE_URL="postgresql://<user>:<sandi>@127.0.0.1:5432/privatesession_test?schema=public"
#    CUACA_API_URL=https://api.open-meteo.invalid/v1/forecast
#    (opsional) DATA_ENCRYPTION_KEY=<base64 32 byte acak, BUKAN kunci lab>

# 3. Terapkan migrasi Modul 6–9 ke basis data uji, lalu jalankan uji
npm run db:test:migrate
npm run test:run
```

`CUACA_API_URL` pada `.env.test` sengaja diarahkan ke domain `.invalid`, sehingga uji yang lupa meniru layanan cuaca langsung gagal alih-alih memanggil layanan asli.

---

## 5. Keputusan Teknis

1. **Hanya data bersama yang di-cache.** Templat agenda identik bagi semua pengunjung, sehingga aman disimpan dalam satu entri cache bersama. Data rapat, transkrip, dan tinjauan bersifat per pengguna dan terenkripsi; men-cache-nya berisiko mengirim salinan milik pengguna A kepada pengguna B. Karena itu, `revalidateTag` ditempatkan pada mutasi templat, bukan pada endpoint rapat Modul 8 seperti contoh modul. Endpoint rapat tetap dibaca saat permintaan dan tidak memiliki entri cache yang perlu dibatalkan.
2. **Profil `'hours'`.** Templat jarang berubah, dan setiap perubahan sudah membatalkan cache melalui tag. Profil `'hours'` mengurangi kueri basis data tanpa risiko data basi lama: _revalidate_ 1 jam menjadi jaring pengaman bila ada perubahan di luar API (misalnya `npm run db:seed`).
3. **`revalidateTag(tag, "max")` dan bukan `{ expire: 0 }`.** Mutasi dilakukan melalui Route Handler, dan perubahan templat tidak bersifat kritis-waktu. Pola _stale-while-revalidate_ membuat pengunjung berikutnya tetap mendapat respons cepat (data lama sekali) sambil data baru diambil di latar belakang. `updateTag` tidak tersedia di Route Handler; `revalidatePath` membatalkan seluruh rute, sedangkan tag lebih tepat sasaran (halaman `/katalog/` **dan** `GET /api/v1/templates/` sama-sama memakai `listPublicTemplates`).
4. **Suhu tidak di-cache.** Data suhu cepat usang dan murah diambil. Respons memakai `Cache-Control: no-store`, dan kartu suhu dialirkan dalam `<Suspense>` tersendiri, sehingga kerangka halaman dan daftar templat tidak menunggu Open-Meteo. Pada Tantangan Pengayaan, bila suhu di-cache, nilai `null` dari kegagalan tidak boleh ikut tersimpan. Caranya, pembungkus ber-`"use cache"` harus melempar galat saat `null` (entri yang gagal tidak disimpan), lalu pemanggil di luar cache mengubahnya kembali menjadi `null`. Tantangan ini tidak dikerjakan.
5. **`await connection()` pada katalog.** Halaman `/katalog/` memanggil `connection()` di dalam batas `loading.tsx` sebelum fungsi cache. Akibatnya, `next build` (termasuk di CI tanpa PostgreSQL) tidak perlu menghubungi basis data, sementara entri cache tetap dipakai ulang antarpermintaan saat aplikasi berjalan.
6. **`vi.stubGlobal` vs `vi.mock`.** `vi.stubGlobal("fetch", …)` dipakai untuk menguji **isi** `ambilCuaca` (URL, `res.ok`, validasi Zod, `TimeoutError`) tanpa jaringan. `vi.mock("../../lib/eksternal/cuaca")` dipakai untuk menguji **Route Handler** `GET /api/v1/cuaca` secara terpisah dari implementasi layanannya (cukup mengatur nilai kembalian `null` atau objek). `vi.mock("next/cache")` diperlukan karena `revalidateTag`, `cacheLife`, dan `cacheTag` membutuhkan runtime Next.js, sekaligus membuktikan `revalidateTag` dipanggil (atau tidak dipanggil pada kasus galat). Uji otomatis tidak memanggil Open-Meteo asli karena hasilnya tidak deterministik (suhu berubah, jaringan bisa putus), membebani kuota layanan gratis, dan membuat CI gagal karena faktor luar.
7. **Mutasi templat khusus ADMIN.** Templat dibagikan ke semua pengguna, sehingga perubahannya dibatasi pada ADMIN (`requireApiAdmin()` → `403` untuk MEMBER), lalu diverifikasi ulang di dalam transaksi dengan `verifyActor(tx, actor, true)` yang sudah ada sejak Tugas 2 KKS.

---

## 6. Kendala dan Penyelesaian

| No  | Kendala                                                                                                                                                                                                                                                                                                                                             | Penyelesaian                                                                                                                                                                                                                                                                                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Setelah `cacheComponents: true`, build gagal: `Route segment config "runtime" is not compatible with nextConfig.cacheComponents` (juga `dynamic = "force-dynamic"`) pada seluruh Route Handler Modul 8                                                                                                                                              | Menghapus `export const dynamic` dan `export const runtime` sesuai panduan _Migrating to Cache Components_. Runtime Node.js sudah menjadi bawaan, dan Route Handler yang membaca sesi/basis data otomatis berjalan saat permintaan                                                                      |
| 2   | Saat build muncul log `cuaca: gagal Error`: `GET /api/v1/cuaca` ikut di-prerender, dan `catch` di `ambilCuaca` menelan sinyal prerender. Akibatnya, respons 503 bisa "terbekukan" di hasil build                                                                                                                                                    | Menambahkan `await connection()` sebelum `ambilCuaca()` pada Route Handler dan kartu suhu. Tabel rute build kini menandai `/api/v1/cuaca` sebagai `ƒ (Dynamic)`                                                                                                                                         |
| 3   | Modul memperkirakan domain `.invalid` menghasilkan `TypeError`, tetapi di laptop Windows ini resolusi DNS menggantung, sehingga log yang muncul `cuaca: gagal TimeoutError` dan respons 503 baru keluar setelah ±3 detik                                                                                                                            | Perilaku ini justru membuktikan `AbortSignal.timeout(3000)` bekerja. Keduanya ditangani cabang `catch` yang sama                                                                                                                                                                                        |
| 4   | Build gagal dengan _blocking route_ pada `/account/change-password` (membaca sesi di luar `<Suspense>`)                                                                                                                                                                                                                                             | Menambahkan `loading.tsx` pada segmen `app/account/`, `app/admin/`, dan `app/sign-in/`                                                                                                                                                                                                                  |
| 5   | Uji berbasis basis data tidak dapat berjalan di GitHub Actions (tidak ada PostgreSQL) dan berisiko menghapus data pengembangan                                                                                                                                                                                                                      | Konfigurasi terpisah `vitest.db.config.mts` + skrip `npm run test:db`; setup menolak basis data yang namanya tidak berakhiran `_test`; `npm test` di CI mengecualikan `tests/api-db/**`                                                                                                                 |
| 6   | Nama skrip `db:test` dari modul sudah dipakai skenario basis data Modul 6                                                                                                                                                                                                                                                                           | Migrasi basis data uji memakai skrip baru `db:test:migrate` (`dotenv -e .env.test -o -- prisma migrate deploy`)                                                                                                                                                                                         |
| 7   | Proyek memakai impor relatif pada kode server dan uji, bukan alias `@/`                                                                                                                                                                                                                                                                             | `vite-tsconfig-paths` tidak diperlukan; pola impor relatif yang sudah ada dipertahankan                                                                                                                                                                                                                 |
| 8   | Dengan Cache Components, Next.js menyembunyikan rute yang pernah dikunjungi (React `<Activity>`, `display: none`), bukan melepasnya. Uji Playwright `meetings.spec.ts` menemukan formulir `/meetings/new` yang tersembunyi sehingga pengisian _Meeting title_ di halaman edit gagal; formulir buat rapat juga menyimpan nilai lama saat dibuka lagi | `MeetingForm` diberi `key={useRouter().bfcacheId}` sehingga navigasi baru selalu memulai formulir kosong (tombol _back/forward_ tetap memulihkan draf). Uji memakai `getByRole("textbox", …)` yang hanya membaca pohon aksesibilitas (elemen tersembunyi tidak ikut). Hasil: 63/63 uji Playwright lulus | _   |     |

---

## 7. Catatan Pemanfaatan AI

| Aspek               | Keterangan                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alat                | Claude Code (Anthropic), model Claude Opus 5.5                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Perintah utama      | Memeriksa kelayakan Dokumen Teknis Modul 9 terhadap PDF modul; menerapkan layanan cuaca, entitas templat agenda sebagai data bersama yang di-cache, Cache Components, dan uji Vitest; menyusun draf `docs/praktikum/modul-09.md` dalam Bahasa Indonesia beserta panduan tangkapan layar                                                                                                                                                                                                                                                                                               |
| Bagian yang dipakai | `lib/eksternal/cuaca.ts`, `app/api/v1/cuaca/route.ts`, `components/weather-card.tsx`, model/migrasi/seed `AgendaTemplate`, `lib/templates/*`, `app/api/v1/templates/**`, `app/katalog/*`, `requireApiAdmin()`, perubahan `next.config.ts` dan Route Handler Modul 8, berkas uji `tests/eksternal`, `tests/api/cuaca.test.ts`, `tests/api-db/*`, `vitest.db.config.mts`, OpenAPI, koleksi Postman, dan draf dokumen ini                                                                                                                                                                |
| Cara verifikasi     | `npm run check` (ESLint, `tsc --noEmit`, 178/178 uji, Prettier); `npm run build` dengan Cache Components; `curl -i` nyata ke `/api/v1/cuaca/` (200 dan 503); tiga permintaan `GET /api/v1/templates/` dengan `fetchedAt` identik; lint Redocly; 63/63 uji Playwright (tiga lebar layar, termasuk alur akun dan rapat berbasis basis data) lulus setelah Cache Components aktif.|
