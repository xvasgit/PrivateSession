import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ identity: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
// Only the cookie lookup is replaced; users, sessions, verifyActor() and all crypto are real.
vi.mock("../../lib/auth/session.server", () => ({
  readIdentity: mocks.identity,
}));

import { GET as getOne } from "../../app/api/v1/meetings/[id]/route";
import { POST as createViaApi } from "../../app/api/v1/meetings/route";
import { GET as getSegments } from "../../app/api/v1/meetings/[id]/segments/route";
import { GET as exportSigned } from "../../app/api/v1/meetings/[id]/review/signed/route";
import { GET as reviewKeys } from "../../app/api/v1/review-keys/route";
import { generateKekMaterial, parseKekRing } from "../../lib/crypto/envelope";
import { meetingCrypto } from "../../lib/crypto/meeting-crypto.server";
import { cipherForMeeting } from "../../lib/crypto/meeting-cipher";
import {
  verifyReview,
  type ReviewKeyRegistry,
} from "../../lib/crypto/review-signature";
import { importTranscriptKey } from "../../lib/crypto/transcript-encryption";
import {
  keyStatus,
  migrateLegacyMeetings,
  rotateKek,
  rotateMeetingDek,
} from "../../lib/meetings/key-rotation";
import { mutateMeeting } from "../../lib/meetings/repository";
import { commands } from "../../lib/meetings/schema";
import { getPrisma } from "../../lib/prisma";
import { createIdentity, ctx, get, resetDatabase } from "./helpers";

type Identity = Awaited<ReturnType<typeof createIdentity>>;
let owner: Identity;
let other: Identity;
const review = {
  summary: "Keputusan sintetis: rilis v0.3",
  insights: "Kunci per rapat",
  followUps: "Rotasi KEK",
};
const testRegistry = (): ReviewKeyRegistry =>
  JSON.parse(process.env.REVIEW_KEYS_TEST_REGISTRY!);
const as = (who: Identity) => mocks.identity.mockResolvedValue(who);
const run = (who: Identity, command: Record<string, unknown>) =>
  mutateMeeting(getPrisma(), who.actor, meetingCrypto, commands.parse(command));

async function newMeeting(code = "KRIPTO-01") {
  const path = await run(owner, {
    operation: "createMeeting",
    sessionCode: code,
    title: "Rapat sintetis kripto",
  });
  return Number(path.split("/")[2]);
}
async function addSegment(id: number, sequence: number, content: string) {
  await run(owner, {
    operation: "createSegment",
    sessionId: id,
    sequence,
    content,
  });
}
const segmentBytes = async (id: number) =>
  (
    await getPrisma().transcriptSegment.findMany({
      where: { sessionId: id },
      orderBy: { sequence: "asc" },
    })
  ).map((s) => Buffer.from(s.contentCiphertext).toString("hex"));

beforeEach(async () => {
  await resetDatabase();
  owner = await createIdentity("MEMBER");
  other = await createIdentity("MEMBER");
  as(owner);
});

describe("Kripto Part B: per-meeting DEK wrapped by the KEK", () => {
  it("I-B1 gives every new meeting its own wrapped DEK under the active KEK", async () => {
    const a = await newMeeting("KRIPTO-01");
    const b = await newMeeting("KRIPTO-02");
    const rows = await getPrisma().meetingSession.findMany({
      where: { id: { in: [a, b] } },
    });
    for (const row of rows) {
      expect(row.dekKekId).toBe(process.env.DATA_KEK_ACTIVE);
      expect(row.dekIv?.byteLength).toBe(12);
      expect(row.dekWrapped?.byteLength).toBe(48); // 32-byte DEK + 16-byte GCM tag
    }
    expect(
      Buffer.from(rows[0].dekWrapped!).equals(Buffer.from(rows[1].dekWrapped!)),
    ).toBe(false);
  });

  it("I-B1b gives meetings created through POST /api/v1/meetings/ a wrapped DEK too", async () => {
    const res = await createViaApi(
      new Request("http://localhost:3000/api/v1/meetings/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionCode: "API-KRIPTO", title: "Via API" }),
      }),
    );
    expect(res.status).toBe(201);
    const row = await getPrisma().meetingSession.findUniqueOrThrow({
      where: { id: (await res.json()).id },
    });
    expect(row.dekKekId).toBe(process.env.DATA_KEK_ACTIVE);
    expect(row.dekWrapped?.byteLength).toBe(48);
  });

  it("I-B2 encrypts transcripts with the meeting DEK and decrypts them for the owner only", async () => {
    const id = await newMeeting();
    await addSegment(id, 1, "Transkrip sintetis satu.");
    const res = await getSegments(get(`/x/${id}/segments/`), ctx(String(id)));
    expect((await res.json()).data[0]).toMatchObject({
      status: "ok",
      content: "Transkrip sintetis satu.",
    });
    as(other);
    expect(
      (await getSegments(get(`/x/${id}/segments/`), ctx(String(id)))).status,
    ).toBe(404);
  });

  it("I-B3 KEK rotation re-wraps DEKs without touching any transcript ciphertext", async () => {
    const id = await newMeeting();
    await addSegment(id, 1, "Baris satu.");
    await addSegment(id, 2, "Baris dua.");
    await run(owner, { operation: "saveReview", id, ...review });
    const before = await segmentBytes(id);

    const next = generateKekMaterial();
    const ring = await parseKekRing(
      `${process.env.DATA_KEKS},${next.id}:${next.value}`,
      next.id,
    );
    expect(await rotateKek(getPrisma(), ring)).toEqual({ rewrapped: 1 });
    expect(await keyStatus(getPrisma())).toEqual({
      legacy: 0,
      byKek: { [next.id]: 1 },
    });
    expect(await segmentBytes(id)).toEqual(before); // benefit: 0 data bytes rewritten

    // The retired KEK is removed; the meeting still opens with the new KEK alone.
    const onlyNew = await parseKekRing(`${next.id}:${next.value}`, next.id);
    const row = await getPrisma().meetingSession.findUniqueOrThrow({
      where: { id },
    });
    const cipher = await cipherForMeeting(row, { ring: onlyNew });
    const seg = await getPrisma().transcriptSegment.findFirstOrThrow({
      where: { sessionId: id, sequence: 2 },
    });
    await expect(
      cipher.openTranscript(seg, { sessionId: id, sequence: 2 }),
    ).resolves.toBe("Baris dua.");
  });

  it("I-B4 (negative) fails closed when the app no longer holds the KEK of a meeting", async () => {
    const id = await newMeeting();
    await addSegment(id, 1, "Rahasia sintetis.");
    const next = generateKekMaterial();
    const ring = await parseKekRing(
      `${process.env.DATA_KEKS},${next.id}:${next.value}`,
      next.id,
    );
    await rotateKek(getPrisma(), ring); // app process still only knows the old KEK
    const res = await getSegments(get(`/x/${id}/segments/`), ctx(String(id)));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data[0]).toMatchObject({ status: "unreadable", content: null });
    expect(JSON.stringify(body)).not.toContain("Rahasia sintetis.");
  });

  it("I-B5 DEK rotation for one meeting re-encrypts it; signatures stay valid", async () => {
    const id = await newMeeting();
    await addSegment(id, 1, "Isi sintetis.");
    await run(owner, { operation: "saveReview", id, ...review });
    const before = await segmentBytes(id);
    const oldWrap = await getPrisma().meetingSession.findUniqueOrThrow({
      where: { id },
    });
    const ring = await parseKekRing(
      process.env.DATA_KEKS,
      process.env.DATA_KEK_ACTIVE,
    );
    expect(await rotateMeetingDek(getPrisma(), ring, id)).toEqual({
      segments: 1,
    });
    expect(await segmentBytes(id)).not.toEqual(before);
    const res = await getOne(get(`/x/${id}/`), ctx(String(id)));
    const body = await res.json();
    expect(body.review).toEqual(review);
    expect(body.reviewSignature.status).toBe("verified");
    // The old DEK (still unwrappable from the old row) cannot open the new data.
    const now = await getPrisma().meetingSession.findUniqueOrThrow({
      where: { id },
    });
    const oldCipher = await cipherForMeeting(oldWrap, { ring });
    await expect(
      oldCipher.openReview({
        reviewCiphertext: now.reviewCiphertext!,
        reviewIv: now.reviewIv!,
      }),
    ).rejects.toThrow("The review could not be authenticated or decrypted.");
  });

  it("I-B6 migrates a legacy static-key meeting to its own DEK", async () => {
    const legacyKey = await importTranscriptKey(
      process.env.DATA_ENCRYPTION_KEY,
    );
    const row = await getPrisma().meetingSession.create({
      data: { ownerId: owner.user.id, sessionCode: "LEGACY-1", title: "Lama" },
    });
    const legacy = await cipherForMeeting(row, { legacyKey });
    await getPrisma().transcriptSegment.create({
      data: {
        sessionId: row.id,
        sequence: 1,
        ...(await legacy.sealTranscript("Data lama sintetis.", {
          sessionId: row.id,
          sequence: 1,
        })),
      },
    });
    const ring = await parseKekRing(
      process.env.DATA_KEKS,
      process.env.DATA_KEK_ACTIVE,
    );
    expect(await keyStatus(getPrisma())).toMatchObject({ legacy: 1 });
    expect(
      await migrateLegacyMeetings(getPrisma(), { ring, legacyKey }),
    ).toEqual({
      meetings: 1,
      segments: 1,
    });
    expect(await keyStatus(getPrisma())).toMatchObject({ legacy: 0 });
    const res = await getSegments(
      get(`/x/${row.id}/segments/`),
      ctx(String(row.id)),
    );
    expect((await res.json()).data[0]).toMatchObject({
      status: "ok",
      content: "Data lama sintetis.",
    });
  });
});

describe("Kripto Part A: Ed25519-signed reviews in the main flow", () => {
  it("I-A1 signs the review on save and reports it verified on read", async () => {
    const id = await newMeeting();
    await run(owner, { operation: "saveReview", id, ...review });
    const row = await getPrisma().meetingSession.findUniqueOrThrow({
      where: { id },
    });
    expect(row.reviewSignature?.byteLength).toBe(64);
    expect(row.reviewSigningKeyId).toBe(process.env.REVIEW_SIGNING_KEY_ID);
    const body = await (await getOne(get(`/x/${id}/`), ctx(String(id)))).json();
    expect(body.reviewSignature).toMatchObject({
      status: "verified",
      keyId: process.env.REVIEW_SIGNING_KEY_ID,
    });
  });

  it("I-A2 exports a signed review that verifies offline with the public registry", async () => {
    const id = await newMeeting();
    await run(owner, { operation: "saveReview", id, ...review });
    const res = await exportSigned(
      get(`/x/${id}/review/signed/`),
      ctx(String(id)),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain("attachment");
    const file = await res.json();
    const published = await (await reviewKeys()).json();
    const registry = {
      version: 1,
      keys: [...published.keys],
    } as ReviewKeyRegistry;
    expect(registry.keys.map((k) => k.keyId)).toContain(
      process.env.REVIEW_SIGNING_KEY_ID,
    );
    const offline = await verifyReview(file.attestation, registry, {
      meetingId: id,
      ownerId: owner.user.id,
      review: file.review,
    });
    expect(offline.status).toBe("verified");
    // Editing the exported review breaks verification.
    const edited = await verifyReview(file.attestation, testRegistry(), {
      meetingId: id,
      ownerId: owner.user.id,
      review: { ...file.review, summary: "Diubah" },
    });
    expect(edited.status).toBe("invalid");
  });

  it("I-A3 (negative) flags a tampered stored signature and refuses to export it", async () => {
    const id = await newMeeting();
    await run(owner, { operation: "saveReview", id, ...review });
    const row = await getPrisma().meetingSession.findUniqueOrThrow({
      where: { id },
    });
    const bad = Uint8Array.from(row.reviewSignature!);
    bad[0] ^= 0x01;
    await getPrisma().meetingSession.update({
      where: { id },
      data: { reviewSignature: bad },
    });
    const body = await (await getOne(get(`/x/${id}/`), ctx(String(id)))).json();
    expect(body.reviewStatus).toBe("ok");
    expect(body.reviewSignature.status).toBe("invalid");
    const res = await exportSigned(
      get(`/x/${id}/review/signed/`),
      ctx(String(id)),
    );
    expect(res.status).toBe(409);
    expect(JSON.stringify(await res.json())).not.toContain(review.summary);
  });

  it("I-A4 (negative) does not export another owner's review", async () => {
    const id = await newMeeting();
    await run(owner, { operation: "saveReview", id, ...review });
    as(other);
    const res = await exportSigned(
      get(`/x/${id}/review/signed/`),
      ctx(String(id)),
    );
    expect(res.status).toBe(404);
  });

  it("I-A5 clears the signature together with the review", async () => {
    const id = await newMeeting();
    await run(owner, { operation: "saveReview", id, ...review });
    await run(owner, {
      operation: "saveReview",
      id,
      summary: "",
      insights: "",
      followUps: "",
    });
    const row = await getPrisma().meetingSession.findUniqueOrThrow({
      where: { id },
    });
    expect([
      row.reviewCiphertext,
      row.reviewSignature,
      row.reviewSignedAt,
      row.reviewSigningKeyId,
    ]).toEqual([null, null, null, null]);
  });
});
