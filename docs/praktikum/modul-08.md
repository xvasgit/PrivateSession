# Dokumen Teknis Modul 8 — RESTful API dengan Route Handlers

Nama/NIM : Erlangga Aditya Permana / 105224038  
Repositori : <https://github.com/xvasgit/PrivateSession>  
Branch kerja : `praktikum/modul-08`

---

## 1. Daftar Endpoint

API versi `v1` pada **PrivateSession** melayani dua entitas utama basis data PostgreSQL ([prisma/schema.prisma](../../prisma/schema.prisma)), yaitu **`MeetingSession`** dan **`TranscriptSegment`** (beserta pembacaan catatan tinjauan terenkripsi AES-256-GCM pada `MeetingSession`), dengan total **6 operasi endpoint** di bawah `/api/v1`:

| No  | Metode   | Path (`/api/v1`)                  | Operasi / Fungsi                                                                                                    | Kebutuhan ([docs/kebutuhan.md](../kebutuhan.md)) | Semua Kode Status yang Mungkin                                               | Berkas Route Handler                                                                               |
| --- | -------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 1   | `GET`    | `/api/v1/meetings/`               | Mengambil daftar sesi rapat milik pengguna aktif dengan paginasi (`page`, `limit` maks. 50) dan filter opsional `q` | `MT-01`, `MT-02`, `ACCESS-01`                    | `200`, `400`, `401`, `403`, `405`, `500`                                     | [app/api/v1/meetings/route.ts](../../app/api/v1/meetings/route.ts)                                 |
| 2   | `POST`   | `/api/v1/meetings/`               | Membuat satu `MeetingSession` baru (`sessionCode`, `title`)                                                         | `MT-01`, `MT-02`, `MT-05`, `ACCESS-01`           | `201` (+ header `Location`), `400`, `401`, `403`, `405`, `409`, `422`, `500` | [app/api/v1/meetings/route.ts](../../app/api/v1/meetings/route.ts)                                 |
| 3   | `GET`    | `/api/v1/meetings/{id}/`          | Mengambil detail satu `MeetingSession` beserta status dan hasil dekripsi tinjauan manual                            | `MT-01`, `MT-02`, `MT-03`, `CR-02`, `ACCESS-01`  | `200`, `400`, `401`, `403`, `404`, `405`, `500`                              | [app/api/v1/meetings/[id]/route.ts](../../app/api/v1/meetings/%5Bid%5D/route.ts)                   |
| 4   | `PATCH`  | `/api/v1/meetings/{id}/`          | Mengubah sebagian metadata sesi rapat (`sessionCode` dan/atau `title`, minimal 1 field)                             | `MT-01`, `MT-02`, `MT-05`, `ACCESS-01`           | `200`, `400`, `401`, `403`, `404`, `405`, `409`, `422`, `500`                | [app/api/v1/meetings/[id]/route.ts](../../app/api/v1/meetings/%5Bid%5D/route.ts)                   |
| 5   | `DELETE` | `/api/v1/meetings/{id}/`          | Menghapus satu `MeetingSession` kosong; ditolak `409 Conflict` bila masih memiliki `TranscriptSegment`              | `MT-01`, `MT-02`, `MT-04`, `ACCESS-01`           | `204`, `400`, `401`, `403`, `404`, `405`, `409`, `500`                       | [app/api/v1/meetings/[id]/route.ts](../../app/api/v1/meetings/%5Bid%5D/route.ts)                   |
| 6   | `GET`    | `/api/v1/meetings/{id}/segments/` | Mengambil daftar terurut `TranscriptSegment` terdekripsi milik sesi rapat `{id}`                                    | `MT-01`, `MT-02`, `CR-01`, `CR-02`, `ACCESS-01`  | `200`, `400`, `401`, `403`, `404`, `405`, `500`                              | [app/api/v1/meetings/[id]/segments/route.ts](../../app/api/v1/meetings/%5Bid%5D/segments/route.ts) |

**Catatan umum:**

- Seluruh path menggunakan _trailing slash_ kanonis mengikuti konfigurasi `trailingSlash: true` pada [next.config.ts](../../next.config.ts) agar permintaan langsung diproses tanpa pengalihan `308 Permanent Redirect`.
- Metode yang tidak diekspor pada suatu path (misalnya `PUT /api/v1/meetings/{id}/`) otomatis dijawab `405 Method Not Allowed` oleh Next.js 16, dan `OPTIONS` dihasilkan otomatis beserta header `Allow`.
- Seluruh respons membawa header `Cache-Control: no-store`, dan data terenkripsi (`reviewCiphertext`, `reviewIv`, `contentCiphertext`, `iv`) maupun `ownerId` tidak pernah dikembalikan secara mentah di respons JSON.

---

## 2. Implementasi Route Handler dan Validasi

### 2.1 Struktur Folder `app/api/v1/` dan `lib/api/`

```text
app/api/v1/
└── meetings/
    ├── route.ts                     # GET (daftar berpaginasi), POST (buat sesi baru)
    └── [id]/
        ├── route.ts                 # GET (detail + review), PATCH (ubah sebagian), DELETE (hapus kosong)
        └── segments/
            └── route.ts             # GET (daftar segmen transkrip terdekripsi)

lib/api/
├── problem.ts                       # Helper RFC 9457 Problem Details, baca JSON/ID, deteksi kode Prisma
└── auth.server.ts                   # Guard sesi Better Auth (401/403) & deteksi AccessDenied
```

### 2.2 Isi Helper `lib/api/problem.ts` dan `lib/api/auth.server.ts`

Berkas [lib/api/problem.ts](../../lib/api/problem.ts) menyatukan format galat RFC 9457 (`application/problem+json`), pemrosesan body JSON yang aman, pembacaan `await params` untuk Next.js 16, serta pengenalan kode Prisma (`P2002`, `P2003`, `P2025`):

```ts
import { z } from "zod";
import { positiveId } from "../meetings/schema";

export const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export function problem(
  status: number,
  title: string,
  extra: Record<string, unknown> = {},
) {
  return Response.json(
    { type: "about:blank", title, status, ...extra },
    {
      status,
      headers: {
        "Content-Type": "application/problem+json",
        ...NO_STORE_HEADERS,
      },
    },
  );
}

export function validationProblem(error: z.ZodError, instance?: string) {
  const { formErrors, fieldErrors } = z.flattenError(error);
  return problem(422, "Unprocessable Content", {
    detail: formErrors[0] ?? "Request payload failed validation.",
    ...(instance ? { instance } : {}),
    errors: fieldErrors,
  });
}

export async function readJson(request: Request) {
  try {
    return { ok: true as const, data: (await request.json()) as unknown };
  } catch {
    return {
      ok: false as const,
      response: problem(400, "Bad Request", {
        detail: "Request body must be valid JSON.",
      }),
    };
  }
}

export async function readId(params: Promise<{ id: string }>) {
  const parsed = positiveId.safeParse((await params).id);
  return parsed.success ? parsed.data : null;
}
```

Sementara itu, [lib/api/auth.server.ts](../../lib/api/auth.server.ts) memverifikasi sesi aktif Better Auth lewat `readIdentity()` dan mengembalikan `401 Unauthorized` bila belum masuk atau `403 Forbidden` bila akun masih wajib mengganti kata sandi awal (`mustChangePassword: true`). Pada seluruh operasi mutasi (`POST`, `PATCH`, `DELETE`), transaksi Prisma juga memanggil `verifyActor(tx, auth.actor)` untuk mencegah kondisi balap (_race condition_) apabila akun dinonaktifkan atau sesi dicabut di tengah permintaan.

### 2.3 Skema Zod Bersama (`lib/meetings/schema.ts`)

Aturan panjang field dan ID bilangan bulat positif PostgreSQL (`1..2147483647`) ditulis sekali di [lib/meetings/schema.ts](../../lib/meetings/schema.ts) agar dipakai bersama oleh Server Action (Modul 5–7) dan Route Handler (Modul 8):

```ts
export const positiveId = z.preprocess(
  (value) =>
    typeof value === "string" && /^[1-9]\d*$/.test(value)
      ? Number(value)
      : value,
  z.number().int().min(1).max(2147483647),
);

export const meetingSchema = z.object({
  sessionCode: z.string().trim().min(1).max(64),
  title: z.string().trim().min(3).max(80),
});

export const meetingCreateApiSchema = meetingSchema.strict();

export const meetingPatchApiSchema = meetingSchema
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    error: "Provide at least one field to update.",
  });

export const meetingListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  q: z.string().trim().max(80).optional(),
});
```

### 2.4 Aturan Pemetaan Hasil ke Kode Status HTTP

| Kode Status                 | Kondisi Pemicu pada Route Handler                                                                                                                                                                                                               |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `200 OK`                    | `GET /meetings/`, `GET /meetings/{id}/`, `PATCH /meetings/{id}/`, dan `GET /meetings/{id}/segments/` berhasil.                                                                                                                                  |
| `201 Created`               | `POST /meetings/` berhasil menyimpan `MeetingSession` baru; menyertakan header `Location: /api/v1/meetings/{id}/`.                                                                                                                              |
| `204 No Content`            | `DELETE /meetings/{id}/` berhasil menghapus sesi rapat kosong tanpa isi body.                                                                                                                                                                   |
| `400 Bad Request`           | Bentuk permintaan rusak: body bukan JSON sah (`readJson` gagal), parameter path `id` bukan integer positif (`abc`, `0`, `-3`, `1.5`), atau parameter kueri di luar batas (`limit=500`, `page=0`).                                               |
| `401 Unauthorized`          | Permintaan tidak membawa cookie sesi Better Auth yang aktif, atau `verifyActor` melempar `AccessDenied`.                                                                                                                                        |
| `403 Forbidden`             | Pengguna terautentikasi tetapi masih berstatus `mustChangePassword: true`.                                                                                                                                                                      |
| `404 Not Found`             | `id` valid secara format, namun `MeetingSession` milik pengguna aktif tidak ditemukan (`findUnique` bernilai `null` atau galat Prisma `P2025`).                                                                                                 |
| `405 Method Not Allowed`    | Metode HTTP tidak diekspor pada berkas `route.ts` (misalnya `PUT /api/v1/meetings/{id}/`).                                                                                                                                                      |
| `409 Conflict`              | Bertentangan dengan keadaan data saat ini: duplikasi `@@unique([ownerId, sessionCode])` (Prisma `P2002` pada `POST`/`PATCH`), atau `DELETE /meetings/{id}/` pada sesi yang masih memiliki `TranscriptSegment` (`onDelete: Restrict` / `P2003`). |
| `422 Unprocessable Content` | Sintaks JSON sah, tetapi isi payload gagal validasi skema Zod (`title` < 3 karakter, properti tak dikenal pada `.strict()`, atau body `{}` kosong pada `PATCH`).                                                                                |
| `500 Internal Server Error` | Galat runtime/basis data tak terduga; dicatat aman di log server tanpa membocorkan stack trace, kueri SQL, atau pesan Prisma ke klien.                                                                                                          |

---

## 3. Format Galat Problem Details

Seluruh respons galat mengikuti **RFC 9457 (Problem Details for HTTP APIs)** dengan header `Content-Type: application/problem+json` dan `Cache-Control: no-store`. Berikut contoh respons lengkap (header dan body) yang dihasilkan oleh [lib/api/problem.ts](../../lib/api/problem.ts) untuk empat kode galat utama:

### 3.1 `400 Bad Request` (Parameter Kueri / Sintaks Permintaan Tidak Sah)

Contoh untuk `GET /api/v1/meetings/?limit=500`:

```http
HTTP/1.1 400 Bad Request
Content-Type: application/problem+json
Cache-Control: no-store

{
  "type": "about:blank",
  "title": "Bad Request",
  "status": 400,
  "detail": "Query parameters are invalid.",
  "instance": "/api/v1/meetings/",
  "errors": {
    "limit": ["Too big: expected number to be <=50"]
  }
}
```

_(Untuk body bukan JSON pada `POST`/`PATCH`, respons `400` mengembalikan `"detail": "Request body must be valid JSON."`; untuk parameter path tidak sah seperti `/api/v1/meetings/abc/`, respons `400` mengembalikan `"detail": "Meeting id must be a positive integer."`.)_

### 3.2 `404 Not Found` (Resource Tidak Ditemukan)

Contoh untuk `GET /api/v1/meetings/99999/`:

```http
HTTP/1.1 404 Not Found
Content-Type: application/problem+json
Cache-Control: no-store

{
  "type": "about:blank",
  "title": "Not Found",
  "status": 404,
  "detail": "Meeting session 99999 was not found.",
  "instance": "/api/v1/meetings/99999/"
}
```

### 3.3 `409 Conflict` (Benturan Relasi `DELETE` atau Duplikasi `sessionCode`)

Contoh untuk `DELETE /api/v1/meetings/159/` saat sesi masih memiliki 1 segmen transkrip (`onDelete: Restrict`):

```http
HTTP/1.1 409 Conflict
Content-Type: application/problem+json
Cache-Control: no-store

{
  "type": "about:blank",
  "title": "Conflict",
  "status": 409,
  "detail": "Meeting session 159 still has 1 transcript segment(s).",
  "instance": "/api/v1/meetings/159/"
}
```

_(Untuk konflik kode sesi duplikat `P2002` pada `POST`/`PATCH`, respons `409` mengembalikan `"detail": "Session code already exists in your library (case-sensitive)."`.)_

### 3.4 `422 Unprocessable Content` (JSON Valid, Gagal Validasi Skema Zod)

Contoh untuk `POST /api/v1/meetings/` dengan body `{"sessionCode":"LAB-API-03","title":"ab"}`:

```http
HTTP/1.1 422 Unprocessable Entity
Content-Type: application/problem+json
Cache-Control: no-store

{
  "type": "about:blank",
  "title": "Unprocessable Content",
  "status": 422,
  "detail": "Request payload failed validation.",
  "instance": "/api/v1/meetings/",
  "errors": {
    "title": ["Too small: expected string to have >=3 characters"]
  }
}
```

_(Untuk `PATCH /api/v1/meetings/{id}/` dengan body kosong `{}`, `"detail"` berisi `"Provide at least one field to update."`.)_

---

## 4. Spesifikasi OpenAPI

- **Berkas spesifikasi OpenAPI 3.1.0:** [docs/api/openapi.yaml](../api/openapi.yaml)
- **Konfigurasi Redocly:** [redocly.yaml](../../redocly.yaml)
- **Dokumentasi HTML hasil build (`build-docs`):** [docs/api/index.html](../api/index.html)

### Keluaran `npx @redocly/cli lint`

```text
$ npx --yes @redocly/cli lint meeting-companion/docs/api/openapi.yaml --config meeting-companion/redocly.yaml
validating meeting-companion\docs\api\openapi.yaml...
meeting-companion\docs\api\openapi.yaml: validated in 24ms

Woohoo! Your API description is valid. 🎉
```

### Selisih antara Spesifikasi dan Implementasi beserta Perbaikannya

1. **Aturan Redocly `no-path-trailing-slash` vs konfigurasi Next.js `trailingSlash: true`:**
   - **Temuan awal:** Saat pertama kali menjalankan `npx @redocly/cli lint`, aturan bawaan `recommended` (`no-path-trailing-slash`) melaporkan 3 galat pada `/meetings/`, `/meetings/{id}/`, dan `/meetings/{id}/segments/`.
   - **Perbaikan:** Karena [next.config.ts](../../next.config.ts) menerapkan `trailingSlash: true` di seluruh aplikasi (sehingga permintaan tanpa garis miring akhir dialihkan dengan `308 Permanent Redirect`), path pada [openapi.yaml](../api/openapi.yaml) dipertahankan dengan _trailing slash_ kanonis agar konsisten dengan header `Location: /api/v1/meetings/{id}/` dan klien OpenAPI/Bruno tidak terkena redirect `308`. Aturan `no-path-trailing-slash: off` ditambahkan dengan komentar alasan pada [redocly.yaml](../../redocly.yaml) berdampingan dengan `no-server-example.com: off`.
2. **Skema keamanan `cookieAuth` vs `security: []`:**
   - **Penyesuaian produk:** Karena PrivateSession sudah memiliki autentikasi akun persisten Better Auth (`ACCESS-01`) dan `MeetingSession.ownerId` bersifat wajib di PostgreSQL, [openapi.yaml](../api/openapi.yaml) mendefinisikan `components.securitySchemes.cookieAuth` (`in: cookie`, `name: private-session.session_token`) beserta respons `401` dan `403` pada seluruh operasi, alih-alih `security: []`.

---

## 5. Hasil Pengujian Manual

> **Status Pengujian:** Seluruh pengujian otomatis tingkat unit (`25` skenario API pada [tests/api/meetings-api.test.ts](../../tests/api/meetings-api.test.ts), total `172/172` uji Vitest lulus) serta **16 kasus uji manual `curl -i`** terhadap server `npm run dev` dan PostgreSQL lokal pada 2 Desember 2026 telah selesai dan lulus (**16/16 — 100%**).

### 5.1 Tabel Kasus Uji Manual (16 Kasus)

| No  | Permintaan                                                                                    |    Status Harapan    |               Status Aktual               | Lulus/Gagal |
| --- | --------------------------------------------------------------------------------------------- | :------------------: | :---------------------------------------: | :---------: |
| 1   | `GET /api/v1/meetings/` (tanpa cookie sesi)                                                   |        `401`         |                   `401`                   |    Lulus    |
| 2   | `GET /api/v1/meetings/?page=1&limit=2` (dengan cookie sesi)                                   |        `200`         |                   `200`                   |    Lulus    |
| 3   | `GET /api/v1/meetings/?limit=500` (melebihi batas paginasi 50)                                |        `400`         |                   `400`                   |    Lulus    |
| 4   | `POST /api/v1/meetings/` dengan `{"sessionCode":"LAB-API-02","title":"RESTAPI Test Meeting"}` | `201` (+ `Location`) | `201` (`Location: /api/v1/meetings/286/`) |    Lulus    |
| 5   | `POST /api/v1/meetings/` dengan body rusak `'{"title":'`                                      |        `400`         |                   `400`                   |    Lulus    |
| 6   | `POST /api/v1/meetings/` dengan `{"sessionCode":"LAB-API-03","title":"ab"}`                   |        `422`         |                   `422`                   |    Lulus    |
| 7   | `POST /api/v1/meetings/` dengan `sessionCode` duplikat `"LAB-API-02"` (`P2002`)               |        `409`         |                   `409`                   |    Lulus    |
| 8   | `GET /api/v1/meetings/286/` (sesi baru hasil `POST`)                                          |        `200`         |                   `200`                   |    Lulus    |
| 9   | `GET /api/v1/meetings/abc/` (`id` bukan integer positif)                                      |        `400`         |                   `400`                   |    Lulus    |
| 10  | `GET /api/v1/meetings/99999/` (`id` tidak ditemukan)                                          |        `404`         |                   `404`                   |    Lulus    |
| 11  | `PATCH /api/v1/meetings/286/` dengan `{"title":"REST API Test Revised"}`                      |        `200`         |                   `200`                   |    Lulus    |
| 12  | `PATCH /api/v1/meetings/286/` dengan body kosong `{}`                                         |        `422`         |                   `422`                   |    Lulus    |
| 13  | `PUT /api/v1/meetings/286/` (metode tidak diekspor)                                           |        `405`         |                   `405`                   |    Lulus    |
| 14  | `GET /api/v1/meetings/159/segments/` (sesi bersegmen)                                         |        `200`         |                   `200`                   |    Lulus    |
| 15  | `DELETE /api/v1/meetings/159/` (sesi masih memiliki 1 segmen)                                 |        `409`         |                   `409`                   |    Lulus    |
| 16  | `DELETE /api/v1/meetings/286/` (sesi kosong)                                                  |        `204`         |                   `204`                   |    Lulus    |

**Ringkasan persentase lulus:** **16/16 kasus lulus (100%)** — melampaui target minimal 90%.

### 5.2 Perintah dan Cuplikan Keluaran Uji `curl -i` (Git Bash)

Pengujian dijalankan terhadap server lokal (`npm --prefix meeting-companion run dev`) dengan PostgreSQL aktif di **Git Bash** (`cookies.txt` dihapus):

```bash
API="http://localhost:3000/api/v1"
ORIGIN="http://localhost:3000"
J="Content-Type: application/json"

# 1. Uji tanpa autentikasi (401)
curl -i "$API/meetings/"

# Login sekali ke Better Auth dan simpan cookie sesi lokal
curl -i -c cookies.txt -X POST "http://localhost:3000/api/auth/sign-in/email/" \
  -H "Origin: $ORIGIN" -H "$J" \
  -d '{"email":"<EMAIL_AKUN_LAB>","password":"<PASSWORD_AKUN_LAB>"}'

# 2-3. Daftar sesi (200) dan batas kueri invalid (400)
curl -i -b cookies.txt "$API/meetings/?page=1&limit=2"
curl -i -b cookies.txt "$API/meetings/?limit=500"

# 4-7. Buat sesi (201 + Location), JSON rusak (400), gagal validasi (422), duplikat (409)
curl -i -b cookies.txt -X POST "$API/meetings/" -H "$J" \
  -d '{"sessionCode":"LAB-API-02","title":"RESTAPI Test Meeting"}'
curl -i -b cookies.txt -X POST "$API/meetings/" -H "$J" -d '{"title":'
curl -i -b cookies.txt -X POST "$API/meetings/" -H "$J" \
  -d '{"sessionCode":"LAB-API-03","title":"ab"}'
curl -i -b cookies.txt -X POST "$API/meetings/" -H "$J" \
  -d '{"sessionCode":"LAB-API-02","title":"Duplicate Code Check"}'

# 8-13. Operasi detail, validasi ID, PATCH, dan metode tak diekspor (PUT -> 405)
curl -i -b cookies.txt "$API/meetings/286/"
curl -i -b cookies.txt "$API/meetings/abc/"
curl -i -b cookies.txt "$API/meetings/99999/"
curl -i -b cookies.txt -X PATCH "$API/meetings/286/" -H "$J" \
  -d '{"title":"REST API Test Revised"}'
curl -i -b cookies.txt -X PATCH "$API/meetings/286/" -H "$J" -d '{}'
curl -i -b cookies.txt -X PUT "$API/meetings/286/" -H "$J" \
  -d '{"sessionCode":"LAB-API-02","title":"Should 405"}'

# 14-16. Daftar segmen terdekripsi, tolak hapus sesi bersegmen (409), dan hapus sesi kosong (204)
curl -i -b cookies.txt "$API/meetings/159/segments/"
curl -i -b cookies.txt -X DELETE "$API/meetings/159/"
curl -i -b cookies.txt -X DELETE "$API/meetings/286/"
```

Cuplikan keluaran aktual `curl -i` terpilih (tanpa menampilkan nilai token cookie):

```http
# Kasus 4 — POST /api/v1/meetings/ (201 Created + header Location)
HTTP/1.1 201 Created
cache-control: no-store
content-type: application/json
location: /api/v1/meetings/286/

{"id":286,"sessionCode":"LAB-API-02","title":"RESTAPI Test Meeting","createdAt":"2026-12-02T07:15:00.271Z","segmentCount":0}

# Kasus 12 — PATCH /api/v1/meetings/286/ dengan body {} (422)
HTTP/1.1 422 Unprocessable Entity
cache-control: no-store
content-type: application/problem+json

{"type":"about:blank","title":"Unprocessable Content","status":422,"detail":"Provide at least one field to update.","instance":"/api/v1/meetings/286/","errors":{}}

# Kasus 13 — PUT /api/v1/meetings/286/ (405 Method Not Allowed)
HTTP/1.1 405 Method Not Allowed

# Kasus 15 — DELETE /api/v1/meetings/159/ (409 Conflict, masih memiliki 1 segmen)
HTTP/1.1 409 Conflict
cache-control: no-store
content-type: application/problem+json

{"type":"about:blank","title":"Conflict","status":409,"detail":"Meeting session 159 still has 1 transcript segment(s).","instance":"/api/v1/meetings/159/"}

# Kasus 16 — DELETE /api/v1/meetings/286/ (204 No Content)
HTTP/1.1 204 No Content
cache-control: no-store
```

### 5.3 Bukti Tangkapan Layar Keluaran `curl -i`

![Keluaran curl -i siklus sukses CRUD API v1](screenshoot/modul-08/01-curl-sukses.png)

**Gambar 01.** Keluaran terminal Git Bash untuk skenario sukses pada `/api/v1`: `GET /api/v1/meetings/?page=1&limit=2` menjawab `200 OK` beserta `data` dan `meta`, `POST /api/v1/meetings/` menjawab `201 Created` dengan header `location: /api/v1/meetings/288/`, `GET /api/v1/meetings/159/segments/` menjawab `200 OK` berisi segmen transkrip terdekripsi (`id: 115`), dan `DELETE /api/v1/meetings/288/` menjawab `204 No Content`.

![Keluaran curl -i respons galat Problem Details RFC 9457](screenshoot/modul-08/02-curl-problem-details.png)

**Gambar 02.** Keluaran terminal Git Bash untuk empat kode galat utama berformat Problem Details (`content-type: application/problem+json`): `GET /api/v1/meetings/abc/` menjawab `400 Bad Request`, `GET /api/v1/meetings/99999/` menjawab `404 Not Found` (`instance: /api/v1/meetings/99999/`), `DELETE /api/v1/meetings/159/` pada sesi bersegmen menjawab `409 Conflict`, dan `POST /api/v1/meetings/` dengan `title: "ab"` menjawab `422` (`title: "Unprocessable Content"` beserta rincian `errors.title`).

---

## 6. Keputusan Teknis dan Kendala

### 6.1 Pemisahan `400 Bad Request` dibanding `422 Unprocessable Content`

- Mengacu pada **RFC 9110** (§15.5.1 dan §15.5.21) serta **RFC 9457**, `400 Bad Request` dipakai ketika **bentuk sintaks atau parameter transport permintaan rusak** sebelum masuk ke aturan domain—yaitu body bukan JSON sah (`request.json()` gagal), parameter path `id` bukan bilangan bulat positif (`abc`, `0`, `-3`, `1.5`), atau parameter kueri paginasi di luar batas (`limit=500`, `page=0`).
- `422 Unprocessable Content` dipakai ketika **sintaks JSON sah dan berhasil di-parsing**, tetapi **isi datanya melanggar aturan validasi domain** di skema Zod (misalnya `title` < 3 karakter, kunci asing ditolak oleh `.strict()`, atau body `{}` kosong pada `PATCH`). Pemisahan ini memudahkan klien membedakan bug serialisasi/routing (`400`) dari galat input per field (`422` dengan anggota ekstensi `errors` hasil `z.flattenError()`).

### 6.2 Penolakan `409 Conflict` pada `DELETE` Sesi Bersegmen (`onDelete: Restrict`) dan Duplikasi `P2002`

- Pada [prisma/schema.prisma](../../prisma/schema.prisma), relasi `TranscriptSegment.sessionId` memakai `onDelete: Restrict` agar catatan transkrip terenkripsi milik pengguna tidak terhapus berantai secara diam-diam.
- Pada `DELETE /api/v1/meetings/{id}/`, server menjalankan transaksi dengan penguncian baris (`SELECT id FROM "MeetingSession" ... FOR UPDATE`), memeriksa keberadaan sesi (`404`), lalu menghitung jumlah `TranscriptSegment`. Jika `segmentCount > 0`, handler menolak secara eksplisit dengan **`409 Conflict`** sesuai RFC 9110 §15.5.10 (konflik terhadap keadaan data saat ini). Mekanisme transaksi ini mencegah _race condition_ sekaligus konsisten dengan keputusan Modul 6 dan Modul 7.
- Pelanggaran indeks unik `@@unique([ownerId, sessionCode])` (Prisma `P2002`) pada `POST` dan `PATCH` juga dipetakan ke `409 Conflict` agar klien mengetahui bahwa kode sesi sudah digunakan.

### 6.3 Batas Maksimum Paginasi (`limit <= 50`) dan Transaksi Pembacaan

- `meetingListQuerySchema` membatasi `limit` pada rentang `1..50` (bawaan `10`) di sisi server sehingga permintaan ekstrem seperti `limit=1000000` ditolak seketika dengan `400 Bad Request` tanpa membebani memori Node.js maupun PostgreSQL.
- `findMany` dan `count` dijalankan dalam satu `prisma.$transaction([...])` agar `data` dan `meta.total` selalu konsisten pada titik pembacaan yang sama.

### 6.4 Struktur Path `/api/v1`, `trailingSlash: true`, Autentikasi Sesi (`ACCESS-01`), dan Dekripsi Fail-Closed (`CR-01`/`CR-02`)

- Penempatan seluruh Route Handler di bawah `app/api/v1/` memisahkan kontrak API dari halaman App Router (`app/meetings/`) serta menyediakan penomoran versi kontrak (perubahan tidak kompatibel ke depan dapat dibuat di `/api/v2/`).
- `PUT` sengaja tidak diekspor pada `app/api/v1/meetings/[id]/route.ts` sehingga Next.js otomatis menjawab `405 Method Not Allowed` dan menghasilkan `OPTIONS` beserta header `Allow`.
- Berbeda dari contoh generik Modul 8 tanpa autentikasi, seluruh endpoint `/api/v1/meetings/**` tetap mewajibkan sesi Better Auth aktif (`requireApiActor` + `verifyActor` dalam transaksi) agar tidak menimbulkan regresi keamanan terhadap persyaratan `ACCESS-01` dan isolasi kepemilikan `ownerId` yang sudah aktif sejak Tugas 2.
- Pembacaan `MeetingSession` dan `TranscriptSegment` tidak pernah menserialisasi byte mentah ciphertext/IV; dekripsi dijalankan dengan `openReview()` / `openTranscript()` dan gagal tertutup (_fail closed_: `status: "unreadable"`, nilai `null`) apabila data terkorupsi atau kunci tidak cocok.

### 6.5 Kendala dan Penyelesaian

1. **Redocly menolak _trailing slash_ pada `openapi.yaml` (`no-path-trailing-slash`):**
   - **Penyebab:** [next.config.ts](../../next.config.ts) memakai `trailingSlash: true`, sedangkan preset `recommended` Redocly melarang `/` di akhir path.
   - **Penyelesaian:** Mempertahankan path kanonis berakhiran `/` di `openapi.yaml` (menghindari `308`) dan menonaktifkan aturan `no-path-trailing-slash` dengan komentar alasan di [redocly.yaml](../../redocly.yaml).
2. **Sesi cookie pada `curl` yang bersifat _stateless_ dan risiko commit `cookies.txt`:**
   - **Penyebab:** `curl` tidak menyimpan cookie antarperintah, sementara menyimpan cookie ke `cookies.txt` di dalam folder repositori berisiko ikut ter-stage bila tidak diabaikan Git.
   - **Penyelesaian:** Menggunakan opsi `-c cookies.txt` / `-b cookies.txt` saat pengujian lokal (atau header `Cookie:` langsung) serta menambahkan `cookies.txt` dan `*.cookies.txt` ke [.gitignore](../../.gitignore).
3. **Resolusi impor modul pada Vitest:**
   - **Penyebab:** [vitest.config.ts](../../vitest.config.ts) tidak memasang plugin alias `@/`, sehingga pengujian unit langsung terhadap Route Handler memerlukan jalur impor relatif.
   - **Penyelesaian:** Menggunakan impor relatif pada `lib/api/*` dan `app/api/v1/**` (selaras dengan `app/meetings/actions.ts`), sehingga Next.js build maupun Vitest berjalan mulus tanpa mengubah konfigurasi test runner.

---

## 7. Catatan Pemanfaatan AI

- **Alat yang digunakan:** Antigravity (model pengembang & perencana perangkat lunak) serta referensi dokumentasi terpasang Next.js 16 (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` dan `trailingSlash.md`).
- **Perintah utama:** Merancang dan mengimplementasikan 6 operasi inti RESTful API `/api/v1` pada `MeetingSession` dan `TranscriptSegment` dengan Better Auth (`Option A`), RFC 9457 Problem Details, skema Zod 4 bersama, spesifikasi OpenAPI 3.1 + Redocly lint/build-docs, suite uji unit Vitest, serta menyusun draf dokumen teknis Modul 8 sesuai Bagian H dan Tabel 5.
- **Bagian yang dihasilkan / disusun bersama AI:**
  - Perluasan skema API (`meetingCreateApiSchema`, `meetingPatchApiSchema`, `meetingListQuerySchema`) di [lib/meetings/schema.ts](../../lib/meetings/schema.ts)
  - Helper RFC 9457 & auth guard di [lib/api/problem.ts](../../lib/api/problem.ts) dan [lib/api/auth.server.ts](../../lib/api/auth.server.ts)
  - Route Handlers di [app/api/v1/meetings/route.ts](../../app/api/v1/meetings/route.ts), [app/api/v1/meetings/[id]/route.ts](../../app/api/v1/meetings/%5Bid%5D/route.ts), dan [app/api/v1/meetings/[id]/segments/route.ts](../../app/api/v1/meetings/%5Bid%5D/segments/route.ts)
  - Kontrak OpenAPI 3.1 di [docs/api/openapi.yaml](../api/openapi.yaml), [redocly.yaml](../../redocly.yaml), dan hasil build HTML [docs/api/index.html](../api/index.html)
  - 25 kasus uji unit API di [tests/api/meetings-api.test.ts](../../tests/api/meetings-api.test.ts) dan draf dokumen ini di `docs/praktikum/modul-08.md`
- **Cara memverifikasi:**
  - `npm --prefix meeting-companion run check` (ESLint, `tsc --noEmit`, `172/172` uji Vitest lintas `13` berkas termasuk `25` uji API baru, dan Prettier `format:check`).
  - `npx --yes @redocly/cli lint meeting-companion/docs/api/openapi.yaml --config meeting-companion/redocly.yaml` (`0` galat) dan `npx --yes @redocly/cli build-docs ... -o meeting-companion/docs/api/index.html`.
  - `npm --prefix meeting-companion run build -- --webpack` (kompilasi produksi bersih untuk `/api/v1/meetings`, `/api/v1/meetings/[id]`, dan `/api/v1/meetings/[id]/segments`).
  - Verifikasi manual oleh mahasiswa terhadap server lokal + PostgreSQL menggunakan `curl -i` (16 kasus lulus 100%) beserta tangkapan layar keluaran `curl -i` pada Bagian 5.
