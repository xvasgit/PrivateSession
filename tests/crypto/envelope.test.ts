import { describe, expect, it } from "vitest";
import {
  generateKekMaterial,
  newWrappedDek,
  parseKekRing,
  rewrapDek,
  unwrapDek,
  type WrappedDek,
} from "../../lib/crypto/envelope";
import { cipherForMeeting } from "../../lib/crypto/meeting-cipher";
import { importTranscriptKey } from "../../lib/crypto/transcript-encryption";

const b64 = () =>
  Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64");
const K1 = b64();
const K2 = b64();
const ring = (list: string, active: string) => parseKekRing(list, active);
const review = {
  summary: "Synthetic summary",
  insights: "One insight",
  followUps: "",
};
const row = (id: number, w: WrappedDek | null) => ({
  id,
  dekWrapped: w?.dekWrapped ?? null,
  dekIv: w?.dekIv ?? null,
  dekKekId: w?.dekKekId ?? null,
});

describe("KEK ring configuration (fail closed)", () => {
  it.each([
    ["missing ring", undefined, "kek-a1"],
    ["missing active id", `kek-a1:${K1}`, undefined],
    ["active id not in ring", `kek-a1:${K1}`, "kek-b2"],
    ["duplicate id", `kek-a1:${K1},kek-a1:${K2}`, "kek-a1"],
    ["short key", `kek-a1:${K1.slice(4)}`, "kek-a1"],
    ["non-canonical Base64", `kek-a1:${K1.slice(0, 42)}B=`, "kek-a1"],
    ["bad id", `KEK A:${K1}`, "KEK A"],
    ["extra field", `kek-a1:${K1}:x`, "kek-a1"],
  ])("rejects %s", async (_name, list, active) => {
    await expect(ring(list as string, active as string)).rejects.toThrow();
  });

  it("generates well-formed, unique KEK material", async () => {
    const a = generateKekMaterial();
    const b = generateKekMaterial();
    expect(a.id).toMatch(/^kek-\d{8}-[0-9a-f]{6}$/);
    expect(a.id).not.toBe(b.id);
    expect(a.value).not.toBe(b.value);
    await expect(ring(`${a.id}:${a.value}`, a.id)).resolves.toBeTruthy();
  });
});

describe("DEK wrapping (KEK -> DEK)", () => {
  it("wraps a fresh DEK per meeting and unwraps it as a non-extractable key", async () => {
    const r = await ring(`kek-a1:${K1}`, "kek-a1");
    const one = await newWrappedDek(r, 7);
    const two = await newWrappedDek(r, 7);
    expect(one.dekKekId).toBe("kek-a1");
    expect(one.dekIv.byteLength).toBe(12);
    expect(
      Buffer.from(one.dekWrapped).equals(Buffer.from(two.dekWrapped)),
    ).toBe(false);
    const dek = await unwrapDek(one, r, 7);
    expect(dek.extractable).toBe(false);
    expect(dek.usages.sort()).toEqual(["decrypt", "encrypt"]);
  });

  it("rejects a wrapped DEK moved to another meeting (associated data)", async () => {
    const r = await ring(`kek-a1:${K1}`, "kek-a1");
    const w = await newWrappedDek(r, 7);
    await expect(unwrapDek(w, r, 8)).rejects.toThrow(
      "The meeting key could not be unwrapped.",
    );
  });

  it("rejects a wrong KEK, a relabelled KEK id and tampered bytes", async () => {
    const r1 = await ring(`kek-a1:${K1}`, "kek-a1");
    const w = await newWrappedDek(r1, 7);
    const wrongKey = await ring(`kek-a1:${K2}`, "kek-a1");
    await expect(unwrapDek(w, wrongKey, 7)).rejects.toThrow();
    const both = await ring(`kek-a1:${K1},kek-b2:${K2}`, "kek-a1");
    await expect(
      unwrapDek({ ...w, dekKekId: "kek-b2" }, both, 7),
    ).rejects.toThrow();
    const flipped = Uint8Array.from(w.dekWrapped);
    flipped[0] ^= 1;
    await expect(
      unwrapDek({ ...w, dekWrapped: flipped }, r1, 7),
    ).rejects.toThrow();
  });

  it("KEK rotation re-wraps under the new KEK; removing the old KEK then revokes old wraps", async () => {
    const old = await ring(`kek-a1:${K1}`, "kek-a1");
    const w1 = await newWrappedDek(old, 3);
    const c1 = await cipherForMeeting(row(3, w1), { ring: old });
    const sealed = await c1.sealTranscript("Synthetic line", {
      sessionId: 3,
      sequence: 1,
    });

    const both = await ring(`kek-a1:${K1},kek-b2:${K2}`, "kek-b2");
    const w2 = await rewrapDek(w1, both, 3);
    expect(w2.dekKekId).toBe("kek-b2");

    // The old KEK is retired: only kek-b2 remains in the ring.
    const onlyNew = await ring(`kek-b2:${K2}`, "kek-b2");
    const c2 = await cipherForMeeting(row(3, w2), { ring: onlyNew });
    // Same DEK: ciphertext written before rotation still opens, unchanged.
    await expect(
      c2.openTranscript(sealed, { sessionId: 3, sequence: 1 }),
    ).resolves.toBe("Synthetic line");
    // A wrap that was not rotated is now unusable (revocation by removal).
    await expect(unwrapDek(w1, onlyNew, 3)).rejects.toThrow();
  });
});

describe("meeting cipher", () => {
  it("encrypts transcripts and reviews under the meeting's own DEK", async () => {
    const r = await ring(`kek-a1:${K1}`, "kek-a1");
    const c = await cipherForMeeting(row(5, await newWrappedDek(r, 5)), {
      ring: r,
    });
    expect(c.kind).toBe("envelope");
    const seg = await c.sealTranscript("Synthetic", {
      sessionId: 5,
      sequence: 2,
    });
    await expect(
      c.openTranscript(seg, { sessionId: 5, sequence: 2 }),
    ).resolves.toBe("Synthetic");
    await expect(c.openReview(await c.sealReview(review))).resolves.toEqual(
      review,
    );
  });

  it("isolates meetings: one meeting's DEK cannot open another meeting's data", async () => {
    const r = await ring(`kek-a1:${K1}`, "kek-a1");
    const a = await cipherForMeeting(row(1, await newWrappedDek(r, 1)), {
      ring: r,
    });
    const b = await cipherForMeeting(row(2, await newWrappedDek(r, 2)), {
      ring: r,
    });
    const sealed = await a.sealReview(review);
    await expect(b.openReview(sealed)).rejects.toThrow(
      "The review could not be authenticated or decrypted.",
    );
    await expect(
      b.sealTranscript("x", { sessionId: 1, sequence: 1 }),
    ).rejects.toThrow("Segment does not belong to this meeting.");
  });

  it("keeps legacy rows readable with the static key and rejects half-written key columns", async () => {
    const legacyKey = await importTranscriptKey(b64());
    const legacy = await cipherForMeeting(row(9, null), { legacyKey });
    expect(legacy.kind).toBe("legacy");
    const r = await ring(`kek-a1:${K1}`, "kek-a1");
    const w = await newWrappedDek(r, 9);
    await expect(
      cipherForMeeting({ ...row(9, w), dekIv: null }, { ring: r, legacyKey }),
    ).rejects.toThrow("Incomplete meeting key.");
    await expect(cipherForMeeting(row(9, null), { ring: r })).rejects.toThrow(
      "The legacy data key is not configured.",
    );
  });
});
