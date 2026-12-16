/**
 * Kripto Tugas 3 Part B: envelope encryption (KEK -> DEK).
 *
 * Every meeting gets its own random AES-256-GCM data-encryption key (DEK). The
 * DEK is stored only in wrapped form: AES-256-GCM under a key-encryption key
 * (KEK) with a fresh 96-bit IV and associated data that binds the wrap to the
 * meeting id and the KEK id. KEKs live outside the database in a versioned key
 * ring (DATA_KEKS), so rotating a KEK re-wraps 32-byte DEKs instead of
 * re-encrypting every transcript, and removing a retired KEK revokes it.
 *
 * Pure module: callers pass key material explicitly (no env, no server-only),
 * so the app, the key-management CLI and the tests share one implementation.
 */

export type KekRing = {
  readonly activeId: string;
  readonly keys: ReadonlyMap<string, CryptoKey>;
};

export type WrappedDek = {
  dekWrapped: Uint8Array<ArrayBuffer>;
  dekIv: Uint8Array<ArrayBuffer>;
  dekKekId: string;
};

const KEK_ID = /^[a-z][a-z0-9-]{2,39}$/;
const BASE64_32 = /^[A-Za-z0-9+/]{43}=$/;
const WRAP = "AES-GCM";

function fail(): never {
  // One generic message: callers must not learn which check failed.
  throw new Error("The meeting key could not be unwrapped.");
}

/**
 * Parses "id:base64,id:base64" plus the active id into non-extractable KEKs.
 * Rejects malformed ids, non-canonical or wrong-length keys, duplicates and a
 * missing active key, so a typo can never silently fall back to another key.
 */
export async function parseKekRing(
  list: string | undefined,
  activeId: string | undefined,
): Promise<KekRing> {
  if (!list || !activeId)
    throw new Error(
      "Configure DATA_KEKS and DATA_KEK_ACTIVE (see .env.example).",
    );
  const keys = new Map<string, CryptoKey>();
  for (const entry of list.split(",")) {
    const [id, value, ...rest] = entry.trim().split(":");
    if (
      rest.length ||
      !id ||
      !KEK_ID.test(id) ||
      !value ||
      !BASE64_32.test(value) ||
      Buffer.from(value, "base64").toString("base64") !== value
    )
      throw new Error("DATA_KEKS contains a malformed entry.");
    if (keys.has(id)) throw new Error("DATA_KEKS contains a duplicate id.");
    const bytes = Uint8Array.from(Buffer.from(value, "base64"));
    try {
      keys.set(
        id,
        await crypto.subtle.importKey("raw", bytes, WRAP, false, [
          "wrapKey",
          "unwrapKey",
        ]),
      );
    } finally {
      bytes.fill(0);
    }
  }
  if (!keys.has(activeId))
    throw new Error("DATA_KEK_ACTIVE does not name a key in DATA_KEKS.");
  return { activeId, keys };
}

/** Associated data: a wrapped DEK only opens for its own meeting and KEK id. */
export function dekAad(meetingId: number, kekId: string) {
  if (!Number.isInteger(meetingId) || meetingId < 1 || meetingId > 2147483647)
    throw new Error("Meeting id must be a positive PostgreSQL integer.");
  if (!KEK_ID.test(kekId)) throw new Error("Invalid KEK id.");
  return new TextEncoder().encode(`meeting-dek:v1:${meetingId}:${kekId}`);
}

async function wrapWithActive(
  dek: CryptoKey,
  ring: KekRing,
  meetingId: number,
): Promise<WrappedDek> {
  const kek = ring.keys.get(ring.activeId);
  if (!kek) fail();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = await crypto.subtle.wrapKey("raw", dek, kek, {
    name: WRAP,
    iv,
    additionalData: dekAad(meetingId, ring.activeId),
  });
  return {
    dekWrapped: new Uint8Array(wrapped),
    dekIv: iv,
    dekKekId: ring.activeId,
  };
}

/** Generates a fresh DEK (CSPRNG) and returns only its wrapped form. */
export async function newWrappedDek(
  ring: KekRing,
  meetingId: number,
): Promise<WrappedDek> {
  // Extractable only so it can be wrapped once; the raw bytes never leave Web Crypto.
  const dek = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
  return wrapWithActive(dek, ring, meetingId);
}

async function unwrap(
  record: WrappedDek,
  ring: KekRing,
  meetingId: number,
  extractable: boolean,
) {
  const kek = ring.keys.get(record.dekKekId);
  if (!kek || record.dekIv.byteLength !== 12) fail();
  try {
    return await crypto.subtle.unwrapKey(
      "raw",
      record.dekWrapped,
      kek,
      {
        name: WRAP,
        iv: record.dekIv,
        additionalData: dekAad(meetingId, record.dekKekId),
      },
      { name: "AES-GCM", length: 256 },
      extractable,
      ["encrypt", "decrypt"],
    );
  } catch {
    fail();
  }
}

/** Unwraps a meeting DEK as a non-extractable key. Fails closed on any mismatch. */
export function unwrapDek(
  record: WrappedDek,
  ring: KekRing,
  meetingId: number,
) {
  return unwrap(record, ring, meetingId, false);
}

/**
 * KEK rotation step for one meeting: unwrap with whichever ring KEK wrapped it,
 * re-wrap under the active KEK with a new IV. The DEK, and therefore every
 * transcript and review ciphertext, stays unchanged.
 */
export async function rewrapDek(
  record: WrappedDek,
  ring: KekRing,
  meetingId: number,
): Promise<WrappedDek> {
  const dek = await unwrap(record, ring, meetingId, true);
  return wrapWithActive(dek, ring, meetingId);
}

/** Generates a new KEK id + canonical Base64 value (used by the key CLI). */
export function generateKekMaterial(now = new Date()) {
  const stamp = now.toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = Buffer.from(
    crypto.getRandomValues(new Uint8Array(3)),
  ).toString("hex");
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  try {
    return {
      id: `kek-${stamp}-${suffix}`,
      value: Buffer.from(bytes).toString("base64"),
    };
  } finally {
    bytes.fill(0);
  }
}
