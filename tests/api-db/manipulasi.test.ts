import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

// AP-04 of security/assessment-plan.md: somebody who can write to the database, but
// has no key, changes or moves stored values. Every change must be noticed.
const mocks = vi.hoisted(() => ({ identity: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../../lib/auth/session.server", () => ({
  readIdentity: mocks.identity,
}));

import { GET as getOne } from "../../app/api/v1/meetings/[id]/route";
import { GET as exportSigned } from "../../app/api/v1/meetings/[id]/review/signed/route";
import { GET as getSegments } from "../../app/api/v1/meetings/[id]/segments/route";
import { meetingCrypto } from "../../lib/crypto/meeting-crypto.server";
import { mutateMeeting } from "../../lib/meetings/repository";
import { commands } from "../../lib/meetings/schema";
import { getPrisma } from "../../lib/prisma";
import { createIdentity, ctx, get, resetDatabase } from "./helpers";

let owner: Awaited<ReturnType<typeof createIdentity>>;
let a = 0;
let b = 0;
const TEXT = "Kalimat sintetis rahasia";
const review = { summary: TEXT, insights: "Sintetis", followUps: "Sintetis" };

const run = (command: Record<string, unknown>) =>
  mutateMeeting(
    getPrisma(),
    owner.actor,
    meetingCrypto,
    commands.parse(command),
  );
async function newMeeting(code: string) {
  const path = await run({
    operation: "createMeeting",
    sessionCode: code,
    title: `Rapat ${code}`,
  });
  const id = Number(path.split("/")[2]);
  for (const sequence of [1, 2])
    await run({
      operation: "createSegment",
      sessionId: id,
      sequence,
      content: `${TEXT} ${code} ${sequence}`,
    });
  await run({ operation: "saveReview", id, ...review });
  return id;
}
const meeting = (id: number) =>
  getPrisma().meetingSession.findUniqueOrThrow({ where: { id } });
const segment = (sessionId: number, sequence: number) =>
  getPrisma().transcriptSegment.findUniqueOrThrow({
    where: { sessionId_sequence: { sessionId, sequence } },
  });
const changeMeeting = (data: Record<string, unknown>) =>
  getPrisma().meetingSession.update({ where: { id: a }, data });
const changeSegment = (id: number, data: Record<string, unknown>) =>
  getPrisma().transcriptSegment.update({ where: { id }, data });
/** A copy with one bit changed; negative positions count from the end. */
function flip(bytes: Uint8Array | null, at: number) {
  const copy = Uint8Array.from(bytes!);
  copy[at < 0 ? copy.length + at : at] ^= 1;
  return copy;
}
async function read() {
  // One after the other, so that one database connection is enough.
  const one = await getOne(get(`/x/${a}/`), ctx(String(a)));
  const all = await getSegments(get(`/x/${a}/segments/`), ctx(String(a)));
  const file = await exportSigned(
    get(`/x/${a}/review/signed/`),
    ctx(String(a)),
  );
  const body = await one.json();
  return {
    segments: (await all.json()).data.map((s: { status: string }) => s.status),
    review: body.reviewStatus,
    signature: body.reviewSignature?.status ?? null,
    exported: file.status,
    file,
  };
}

const UNCHANGED = {
  segments: ["ok", "ok"],
  review: "ok",
  signature: "verified",
  exported: 200,
};
const rows = async () => ({
  meetings: await getPrisma().meetingSession.findMany(),
  segments: await getPrisma().transcriptSegment.findMany(),
});
let original: Awaited<ReturnType<typeof rows>>;

beforeAll(async () => {
  await resetDatabase();
  owner = await createIdentity("MEMBER");
  a = await newMeeting("A");
  b = await newMeeting("B");
  original = await rows();
}, 60_000);
beforeEach(() => {
  mocks.identity.mockResolvedValue(owner);
});
// Puts the original rows back, so that every case starts from the same data.
afterEach(async () => {
  const db = getPrisma();
  await db.transcriptSegment.deleteMany();
  for (const { id, ...data } of original.meetings)
    await db.meetingSession.update({ where: { id }, data });
  await db.transcriptSegment.createMany({ data: original.segments });
});

it("AP-04 control: unchanged rows are readable, verified and exported", async () => {
  expect(await read()).toMatchObject(UNCHANGED);
});

describe("AP-04 changed transcript rows", () => {
  it.each<[string, () => Promise<unknown>, string[]]>([
    [
      "one bit of the ciphertext",
      async () => {
        const s = await segment(a, 1);
        await changeSegment(s.id, {
          contentCiphertext: flip(s.contentCiphertext, 0),
        });
      },
      ["unreadable", "ok"],
    ],
    [
      "one bit of the authentication tag",
      async () => {
        const s = await segment(a, 1);
        await changeSegment(s.id, {
          contentCiphertext: flip(s.contentCiphertext, -1),
        });
      },
      ["unreadable", "ok"],
    ],
    [
      "one bit of the IV",
      async () => {
        const s = await segment(a, 1);
        await changeSegment(s.id, { iv: flip(s.iv, 0) });
      },
      ["unreadable", "ok"],
    ],
    [
      "two segments of one meeting swapped",
      async () => {
        const [one, two] = [await segment(a, 1), await segment(a, 2)];
        for (const [to, from] of [
          [one, two],
          [two, one],
        ])
          await changeSegment(to.id, {
            contentCiphertext: from.contentCiphertext,
            iv: from.iv,
          });
      },
      ["unreadable", "unreadable"],
    ],
    [
      "a segment moved in from another meeting",
      async () =>
        changeSegment((await segment(b, 2)).id, { sessionId: a, sequence: 3 }),
      ["ok", "ok", "unreadable"],
    ],
  ])("notices %s", async (_, change, segments) => {
    await change();
    expect((await read()).segments).toEqual(segments);
  });
});

describe("AP-04 changed keys, review and signature", () => {
  const LOST = { segments: ["unreadable", "unreadable"], review: "unreadable" };
  it.each<[string, () => Promise<unknown>, Record<string, unknown>]>([
    [
      "one bit of the wrapped key",
      async () =>
        changeMeeting({ dekWrapped: flip((await meeting(a)).dekWrapped, 0) }),
      LOST,
    ],
    [
      "the wrapped key of another meeting",
      async () => {
        const { dekWrapped, dekIv, dekKekId } = await meeting(b);
        await changeMeeting({ dekWrapped, dekIv, dekKekId });
      },
      LOST,
    ],
    [
      "one bit of the review",
      async () =>
        changeMeeting({
          reviewCiphertext: flip((await meeting(a)).reviewCiphertext, 0),
        }),
      { review: "unreadable", signature: null },
    ],
    [
      "one bit of the signature",
      async () =>
        changeMeeting({
          reviewSignature: flip((await meeting(a)).reviewSignature, 0),
        }),
      { review: "ok", signature: "invalid" },
    ],
    [
      "the signature of the same text in another meeting",
      async () => {
        const { reviewSignature, reviewSignedAt } = await meeting(b);
        await changeMeeting({ reviewSignature, reviewSignedAt });
      },
      { review: "ok", signature: "invalid" },
    ],
    [
      "a different signing time",
      () => changeMeeting({ reviewSignedAt: new Date("2026-01-01T00:00:00Z") }),
      { review: "ok", signature: "invalid" },
    ],
  ])("notices %s and refuses the export", async (_, change, expected) => {
    await change();
    const after = await read();
    expect(after).toMatchObject(expected);
    expect(after.exported).toBe(409);
    expect(JSON.stringify(await after.file.json())).not.toContain(TEXT);
  });

  it("the offline check accepts the export and refuses an edited copy", async () => {
    const file = await (await read()).file.json();
    const folder = mkdtempSync(join(tmpdir(), "ap-04-"));
    const verify = (content: unknown) => {
      writeFileSync(join(folder, "review.json"), JSON.stringify(content));
      try {
        execFileSync(
          process.execPath,
          [
            "--import",
            "tsx",
            "scripts/verify-review.ts",
            join(folder, "review.json"),
            join(folder, "registry.json"),
          ],
          { stdio: "pipe" },
        );
        return 0;
      } catch (error) {
        return (error as { status: number }).status;
      }
    };
    try {
      writeFileSync(
        join(folder, "registry.json"),
        process.env.REVIEW_KEYS_TEST_REGISTRY!,
      );
      expect(verify(file)).toBe(0);
      expect(
        verify({ ...file, review: { ...file.review, summary: "Diubah" } }),
      ).toBe(1);
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
});

describe("AP-04 known limits (accepted, see security/findings.md)", () => {
  it("does not notice an older version of the same segment or a deleted row", async () => {
    const old = await segment(a, 1);
    await run({
      operation: "updateSegment",
      id: old.id,
      sessionId: a,
      content: "Versi baru",
    });
    await changeSegment(old.id, {
      contentCiphertext: old.contentCiphertext,
      iv: old.iv,
    });
    await getPrisma().transcriptSegment.delete({
      where: { id: (await segment(a, 2)).id },
    });
    expect((await read()).segments).toEqual(["ok"]);
  });

  it("control: the restored rows are valid again after all cases", async () => {
    expect(await read()).toMatchObject(UNCHANGED);
  });
});
