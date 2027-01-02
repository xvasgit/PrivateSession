import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ identity: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
// Only the cookie lookup is replaced; users, sessions and verifyActor() are real.
vi.mock("../../lib/auth/session.server", () => ({
  readIdentity: mocks.identity,
}));

import { GET as getSegments } from "../../app/api/v1/meetings/[id]/segments/route";
import {
  DELETE,
  GET as getOne,
  PATCH,
} from "../../app/api/v1/meetings/[id]/route";
import { GET as list, POST } from "../../app/api/v1/meetings/route";
import { meetingCipher } from "../../lib/crypto/transcript-encryption.server";
import { getPrisma } from "../../lib/prisma";
import {
  createIdentity,
  ctx,
  get,
  jsonRequest,
  resetDatabase,
} from "./helpers";

const COLLECTION = "/api/v1/meetings/";
let id = "";
let ownerId = "";

async function addSegment(sessionId: number, text: string) {
  const meeting = await getPrisma().meetingSession.findUniqueOrThrow({
    where: { id: sessionId },
  });
  const encrypted = await (
    await meetingCipher(meeting)
  ).sealTranscript(text, { sessionId, sequence: 1 });
  await getPrisma().transcriptSegment.create({
    data: { sessionId, sequence: 1, ...encrypted },
  });
}

beforeEach(async () => {
  await resetDatabase();
  const identity = await createIdentity("MEMBER");
  ownerId = identity.user.id;
  mocks.identity.mockResolvedValue(identity);
  const meeting = await getPrisma().meetingSession.create({
    data: { ownerId, sessionCode: "TEST-01", title: "Synthetic sync" },
  });
  id = String(meeting.id);
});

describe("GET and POST /api/v1/meetings/", () => {
  it("GET 200 returns only the owner's meetings with meta", async () => {
    const res = await list(get(`${COLLECTION}?page=1&limit=10`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveLength(1);
    expect(body.meta).toEqual({ page: 1, limit: 10, total: 1 });
  });

  it("GET treats LIKE wildcards in q as text and refuses unstorable input", async () => {
    const total = async (q: string) =>
      (
        await (
          await list(get(`${COLLECTION}?q=${encodeURIComponent(q)}`))
        ).json()
      ).meta?.total;
    expect(await total("")).toBeGreaterThan(0); // positive control
    for (const q of ["%", "_", "\\"]) expect(await total(q)).toBe(0);
    expect((await list(get(`${COLLECTION}?q=%00`))).status).toBe(400);
    expect((await list(get(`${COLLECTION}?page=100001`))).status).toBe(400);
  });

  it("GET 400 when limit exceeds 50", async () => {
    expect((await list(get(`${COLLECTION}?limit=500`))).status).toBe(400);
  });

  it("GET 401 without a session", async () => {
    mocks.identity.mockResolvedValue(null);
    expect((await list(get(COLLECTION))).status).toBe(401);
  });

  it("POST 201 with a Location header", async () => {
    const res = await POST(
      jsonRequest(
        COLLECTION,
        "POST",
        JSON.stringify({ sessionCode: "TEST-02", title: "Synthetic plan" }),
      ),
    );
    expect(res.status).toBe(201);
    expect(res.headers.get("Location")).toMatch(/^\/api\/v1\/meetings\/\d+\/$/);
  });

  it("POST 422 when the title is shorter than 3 characters", async () => {
    const res = await POST(
      jsonRequest(
        COLLECTION,
        "POST",
        JSON.stringify({ sessionCode: "TEST-03", title: "ab" }),
      ),
    );
    expect(res.status).toBe(422);
    expect(res.headers.get("Content-Type")).toContain(
      "application/problem+json",
    );
  });
});

describe("/api/v1/meetings/{id}/", () => {
  it("GET 200 for an owned meeting", async () => {
    const res = await getOne(get(`${COLLECTION}${id}/`), ctx(id));
    expect(res.status).toBe(200);
    expect((await res.json()).title).toBe("Synthetic sync");
  });

  it("GET 404 for a missing meeting", async () => {
    expect(
      (await getOne(get(`${COLLECTION}999999/`), ctx("999999"))).status,
    ).toBe(404);
  });

  it("GET 404 for another user's meeting (no existence leak)", async () => {
    mocks.identity.mockResolvedValue(await createIdentity("MEMBER"));
    expect((await getOne(get(`${COLLECTION}${id}/`), ctx(id))).status).toBe(
      404,
    );
  });

  it("PATCH 200 updates the title", async () => {
    const res = await PATCH(
      jsonRequest(
        `${COLLECTION}${id}/`,
        "PATCH",
        JSON.stringify({ title: "Synthetic sync v2" }),
      ),
      ctx(id),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).title).toBe("Synthetic sync v2");
  });

  it("PATCH 422 for an empty object", async () => {
    const res = await PATCH(
      jsonRequest(`${COLLECTION}${id}/`, "PATCH", "{}"),
      ctx(id),
    );
    expect(res.status).toBe(422);
  });

  it("DELETE 204 for an empty meeting, then GET 404", async () => {
    expect((await DELETE(get(`${COLLECTION}${id}/`), ctx(id))).status).toBe(
      204,
    );
    expect((await getOne(get(`${COLLECTION}${id}/`), ctx(id))).status).toBe(
      404,
    );
  });

  it("DELETE 409 while transcript segments exist", async () => {
    await addSegment(Number(id), "Synthetic segment.");
    expect((await DELETE(get(`${COLLECTION}${id}/`), ctx(id))).status).toBe(
      409,
    );
  });
});

describe("GET /api/v1/meetings/{id}/segments/", () => {
  it("200 returns decrypted segments", async () => {
    await addSegment(Number(id), "Synthetic segment.");
    const res = await getSegments(get(`${COLLECTION}${id}/segments/`), ctx(id));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toEqual([
      expect.objectContaining({
        sequence: 1,
        status: "ok",
        content: "Synthetic segment.",
      }),
    ]);
  });

  it("400 for a non-numeric id", async () => {
    expect(
      (await getSegments(get(`${COLLECTION}abc/segments/`), ctx("abc"))).status,
    ).toBe(400);
  });
});
