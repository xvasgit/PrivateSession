import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccessDenied } from "../../lib/auth/authorization";

const mocks = vi.hoisted(() => ({
  identity: vi.fn(),
  verifyActor: vi.fn(),
  openReview: vi.fn(),
  openTranscript: vi.fn(),
  verifySignature: vi.fn(),
  newMeetingKey: vi.fn(),
  prisma: {
    meetingSession: {
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    transcriptSegment: {
      count: vi.fn(),
      groupBy: vi.fn(),
    },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("../../lib/auth/session.server", () => ({
  readIdentity: mocks.identity,
}));
vi.mock("../../lib/auth/authorization", async () => {
  const actual = await vi.importActual<
    typeof import("../../lib/auth/authorization")
  >("../../lib/auth/authorization");
  return {
    ...actual,
    verifyActor: mocks.verifyActor,
  };
});
vi.mock("../../lib/prisma", () => ({
  getPrisma: () => mocks.prisma,
}));
vi.mock("../../lib/crypto/transcript-encryption.server", () => ({
  // Per-meeting cipher (Kripto Part B); the crypto itself is tested in tests/crypto.
  meetingCipher: async () => ({
    openReview: mocks.openReview,
    openTranscript: mocks.openTranscript,
  }),
  newMeetingKey: mocks.newMeetingKey,
  KEYS_NOT_CONFIGURED: "keys-not-configured",
}));
const WRAPPED = {
  dekWrapped: new Uint8Array(48),
  dekIv: new Uint8Array(12),
  dekKekId: "kek-test-a",
};
vi.mock("../../lib/crypto/review-signing.server", () => ({
  verifyStoredReview: mocks.verifySignature,
}));
const VERIFIED = {
  status: "verified",
  keyId: "rsk-test",
  signedAt: "2026-12-16T00:00:00.000Z",
  fingerprint: `SHA256:${"0".repeat(64)}`,
  keyStatus: "active",
};

import {
  GET as listMeetings,
  POST as createMeeting,
} from "../../app/api/v1/meetings/route";
import {
  GET as getMeeting,
  PATCH as patchMeeting,
  DELETE as deleteMeeting,
} from "../../app/api/v1/meetings/[id]/route";
import { GET as listSegments } from "../../app/api/v1/meetings/[id]/segments/route";

const ACTOR = { userId: "user-1", sessionId: "session-1" };

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("REST API v1 /meetings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.identity.mockResolvedValue({
      user: { id: ACTOR.userId, mustChangePassword: false },
      actor: ACTOR,
    });
    mocks.verifyActor.mockResolvedValue({ id: ACTOR.userId });
    mocks.verifySignature.mockResolvedValue(VERIFIED);
    mocks.newMeetingKey.mockResolvedValue(WRAPPED);
    mocks.prisma.$queryRaw.mockResolvedValue([{ id: 1 }]);
    mocks.prisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg === "function") {
        return arg(mocks.prisma);
      }
      return Promise.all(arg as Promise<unknown>[]);
    });
  });

  describe("authentication boundary", () => {
    it("returns 401 Problem Details when unauthenticated", async () => {
      mocks.identity.mockResolvedValue(null);
      const req = new NextRequest("http://localhost:3000/api/v1/meetings/");
      const res = await listMeetings(req);
      expect(res.status).toBe(401);
      expect(res.headers.get("content-type")).toContain(
        "application/problem+json",
      );
      expect(await res.json()).toMatchObject({
        type: "about:blank",
        title: "Unauthorized",
        status: 401,
      });
    });

    it("returns 403 Problem Details when initial password change is required", async () => {
      mocks.identity.mockResolvedValue({
        user: { id: ACTOR.userId, mustChangePassword: true },
        actor: ACTOR,
      });
      const res = await getMeeting(
        new Request("http://localhost:3000/api/v1/meetings/1/"),
        params("1"),
      );
      expect(res.status).toBe(403);
      expect(res.headers.get("content-type")).toContain(
        "application/problem+json",
      );
      expect(await res.json()).toMatchObject({
        status: 403,
        title: "Forbidden",
      });
    });
  });

  describe("GET /api/v1/meetings/", () => {
    it("returns paginated owner-scoped meetings without raw ciphertext", async () => {
      const createdAt = new Date("2026-11-01T10:00:00.000Z");
      mocks.prisma.meetingSession.findMany.mockResolvedValue([
        {
          id: 1,
          sessionCode: "LAB-01",
          title: "Synthetic Lecture",
          createdAt,
        },
      ]);
      mocks.prisma.meetingSession.count.mockResolvedValue(1);
      mocks.prisma.transcriptSegment.groupBy.mockResolvedValue([
        { sessionId: 1, _count: { _all: 2 } },
      ]);

      const req = new NextRequest(
        "http://localhost:3000/api/v1/meetings/?page=1&limit=10",
      );
      const res = await listMeetings(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(await res.json()).toEqual({
        data: [
          {
            id: 1,
            sessionCode: "LAB-01",
            title: "Synthetic Lecture",
            createdAt: "2026-11-01T10:00:00.000Z",
            segmentCount: 2,
          },
        ],
        meta: { page: 1, limit: 10, total: 1 },
      });
    });

    it("returns 400 Problem Details when query limits are invalid", async () => {
      const req = new NextRequest(
        "http://localhost:3000/api/v1/meetings/?limit=500&page=0",
      );
      const res = await listMeetings(req);

      expect(res.status).toBe(400);
      expect(res.headers.get("content-type")).toContain(
        "application/problem+json",
      );
      const body = await res.json();
      expect(body.status).toBe(400);
      expect(body.errors).toHaveProperty("limit");
      expect(body.errors).toHaveProperty("page");
    });
  });

  describe("POST /api/v1/meetings/", () => {
    it("creates a meeting and returns 201 with Location header", async () => {
      const createdAt = new Date("2026-11-02T10:00:00.000Z");
      mocks.prisma.meetingSession.create.mockResolvedValue({
        id: 42,
        sessionCode: "MTG-42",
        title: "Architecture Sync",
        createdAt,
      });

      const req = new Request("http://localhost:3000/api/v1/meetings/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionCode: " MTG-42 ",
          title: " Architecture Sync ",
        }),
      });
      const res = await createMeeting(req);

      expect(res.status).toBe(201);
      expect(res.headers.get("location")).toBe("/api/v1/meetings/42/");
      expect(await res.json()).toEqual({
        id: 42,
        sessionCode: "MTG-42",
        title: "Architecture Sync",
        createdAt: "2026-11-02T10:00:00.000Z",
        segmentCount: 0,
      });
      // Kripto Part B: the new meeting's wrapped DEK is stored in the same transaction.
      expect(mocks.newMeetingKey).toHaveBeenCalledWith(42);
      expect(mocks.prisma.meetingSession.update).toHaveBeenCalledWith({
        where: { id: 42 },
        data: WRAPPED,
      });
    });

    it("returns 503 and creates nothing when meeting encryption keys are missing", async () => {
      mocks.prisma.meetingSession.create.mockResolvedValue({
        id: 43,
        sessionCode: "MTG-43",
        title: "No keys",
        createdAt: new Date(),
      });
      mocks.newMeetingKey.mockRejectedValue(new Error("keys-not-configured"));
      const res = await createMeeting(
        new Request("http://localhost:3000/api/v1/meetings/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionCode: "MTG-43", title: "No keys" }),
        }),
      );
      expect(res.status).toBe(503);
      expect((await res.json()).detail).toBe(
        "Meeting encryption is not available. No meeting was created.",
      );
      expect(mocks.prisma.meetingSession.update).not.toHaveBeenCalled();
    });

    it("returns 400 Problem Details for malformed JSON body", async () => {
      const req = new Request("http://localhost:3000/api/v1/meetings/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"title":',
      });
      const res = await createMeeting(req);

      expect(res.status).toBe(400);
      expect(res.headers.get("content-type")).toContain(
        "application/problem+json",
      );
    });

    it("returns 422 Problem Details for invalid fields or unknown keys", async () => {
      const req = new Request("http://localhost:3000/api/v1/meetings/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionCode: "MTG-1",
          title: "ab",
          category: "unknown",
        }),
      });
      const res = await createMeeting(req);

      expect(res.status).toBe(422);
      expect(res.headers.get("content-type")).toContain(
        "application/problem+json",
      );
      const body = await res.json();
      expect(body.title).toBe("Unprocessable Content");
      expect(body.errors).toBeDefined();
    });

    it("returns 409 Conflict when Prisma raises P2002 on duplicate sessionCode", async () => {
      mocks.prisma.meetingSession.create.mockRejectedValue({ code: "P2002" });

      const req = new Request("http://localhost:3000/api/v1/meetings/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionCode: "MTG-DUP",
          title: "Duplicate Meeting",
        }),
      });
      const res = await createMeeting(req);

      expect(res.status).toBe(409);
      expect(res.headers.get("content-type")).toContain(
        "application/problem+json",
      );
    });

    it("returns 401 when verifyActor throws AccessDenied", async () => {
      mocks.verifyActor.mockRejectedValue(new AccessDenied());

      const req = new Request("http://localhost:3000/api/v1/meetings/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionCode: "MTG-1",
          title: "Valid Title",
        }),
      });
      const res = await createMeeting(req);

      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/v1/meetings/[id]/", () => {
    it("returns meeting with decrypted review when ciphertext is valid", async () => {
      const createdAt = new Date("2026-11-02T10:00:00.000Z");
      mocks.prisma.meetingSession.findUnique.mockResolvedValue({
        id: 7,
        sessionCode: "MTG-7",
        title: "Reviewable Session",
        createdAt,
        reviewCiphertext: Buffer.from("cipher"),
        reviewIv: Buffer.from("iv-12-bytes!"),
        _count: { segments: 1 },
      });
      mocks.openReview.mockResolvedValue({
        summary: "Summary text",
        insights: "Insight text",
        followUps: "",
      });

      const res = await getMeeting(
        new Request("http://localhost:3000/api/v1/meetings/7/"),
        params("7"),
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body).toEqual({
        id: 7,
        sessionCode: "MTG-7",
        title: "Reviewable Session",
        createdAt: "2026-11-02T10:00:00.000Z",
        segmentCount: 1,
        reviewStatus: "ok",
        review: {
          summary: "Summary text",
          insights: "Insight text",
          followUps: "",
        },
        reviewSignature: VERIFIED,
      });
      expect(JSON.stringify(body)).not.toContain("reviewCiphertext");
    });

    it("fails closed without leaking ciphertext when review decryption fails", async () => {
      mocks.prisma.meetingSession.findUnique.mockResolvedValue({
        id: 7,
        sessionCode: "MTG-7",
        title: "Tampered Review",
        createdAt: new Date("2026-11-02T10:00:00.000Z"),
        reviewCiphertext: Buffer.from("tampered"),
        reviewIv: Buffer.from("iv"),
        _count: { segments: 0 },
      });
      mocks.openReview.mockRejectedValue(new Error("Auth tag mismatch"));

      const res = await getMeeting(
        new Request("http://localhost:3000/api/v1/meetings/7/"),
        params("7"),
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.reviewStatus).toBe("unreadable");
      expect(body.review).toBeNull();
    });

    it.each(["abc", "0", "-3", "1.5"])(
      "returns 400 Problem Details for invalid id %s",
      async (badId) => {
        const res = await getMeeting(
          new Request(`http://localhost:3000/api/v1/meetings/${badId}/`),
          params(badId),
        );
        expect(res.status).toBe(400);
        expect(res.headers.get("content-type")).toContain(
          "application/problem+json",
        );
      },
    );

    it("returns 404 Problem Details when meeting is absent", async () => {
      mocks.prisma.meetingSession.findUnique.mockResolvedValue(null);

      const res = await getMeeting(
        new Request("http://localhost:3000/api/v1/meetings/99999/"),
        params("99999"),
      );
      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).toContain(
        "application/problem+json",
      );
      expect(await res.json()).toMatchObject({
        type: "about:blank",
        title: "Not Found",
        status: 404,
        instance: "/api/v1/meetings/99999/",
      });
    });
  });

  describe("PATCH /api/v1/meetings/[id]/", () => {
    it("updates partial fields and returns 200", async () => {
      mocks.prisma.meetingSession.update.mockResolvedValue({
        id: 7,
        sessionCode: "MTG-7",
        title: "Updated Title",
        createdAt: new Date("2026-11-02T10:00:00.000Z"),
        _count: { segments: 0 },
      });

      const res = await patchMeeting(
        new Request("http://localhost:3000/api/v1/meetings/7/", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: " Updated Title " }),
        }),
        params("7"),
      );

      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({
        id: 7,
        title: "Updated Title",
      });
    });

    it("returns 422 when PATCH body is empty object {}", async () => {
      const res = await patchMeeting(
        new Request("http://localhost:3000/api/v1/meetings/7/", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }),
        params("7"),
      );

      expect(res.status).toBe(422);
      expect(mocks.prisma.meetingSession.update).not.toHaveBeenCalled();
    });

    it("returns 404 when Prisma update throws P2025", async () => {
      mocks.prisma.meetingSession.update.mockRejectedValue({ code: "P2025" });

      const res = await patchMeeting(
        new Request("http://localhost:3000/api/v1/meetings/999/", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: "Updated Title" }),
        }),
        params("999"),
      );

      expect(res.status).toBe(404);
    });

    it("returns 409 when Prisma update throws P2002", async () => {
      mocks.prisma.meetingSession.update.mockRejectedValue({ code: "P2002" });

      const res = await patchMeeting(
        new Request("http://localhost:3000/api/v1/meetings/7/", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionCode: "EXISTING" }),
        }),
        params("7"),
      );

      expect(res.status).toBe(409);
    });
  });

  describe("DELETE /api/v1/meetings/[id]/", () => {
    it("deletes an empty meeting and returns 204 No Content", async () => {
      mocks.prisma.meetingSession.findUnique.mockResolvedValue({ id: 7 });
      mocks.prisma.transcriptSegment.count.mockResolvedValue(0);
      mocks.prisma.meetingSession.delete.mockResolvedValue({ id: 7 });

      const res = await deleteMeeting(
        new Request("http://localhost:3000/api/v1/meetings/7/", {
          method: "DELETE",
        }),
        params("7"),
      );

      expect(res.status).toBe(204);
      expect(await res.text()).toBe("");
    });

    it("returns 409 Conflict when meeting still has transcript segments", async () => {
      mocks.prisma.meetingSession.findUnique.mockResolvedValue({ id: 7 });
      mocks.prisma.transcriptSegment.count.mockResolvedValue(2);

      const res = await deleteMeeting(
        new Request("http://localhost:3000/api/v1/meetings/7/", {
          method: "DELETE",
        }),
        params("7"),
      );

      expect(res.status).toBe(409);
      expect(res.headers.get("content-type")).toContain(
        "application/problem+json",
      );
      expect(mocks.prisma.meetingSession.delete).not.toHaveBeenCalled();
    });

    it("returns 404 Not Found when meeting does not exist", async () => {
      mocks.prisma.meetingSession.findUnique.mockResolvedValue(null);

      const res = await deleteMeeting(
        new Request("http://localhost:3000/api/v1/meetings/999/", {
          method: "DELETE",
        }),
        params("999"),
      );

      expect(res.status).toBe(404);
    });
  });

  describe("GET /api/v1/meetings/[id]/segments/", () => {
    it("returns decrypted segments and fails closed on corrupted segments", async () => {
      const t1 = new Date("2026-11-02T10:00:00.000Z");
      const t2 = new Date("2026-11-02T10:01:00.000Z");
      mocks.prisma.meetingSession.findUnique.mockResolvedValue({
        id: 7,
        segments: [
          {
            id: 11,
            sessionId: 7,
            sequence: 1,
            contentCiphertext: Buffer.from("ok"),
            iv: Buffer.from("iv1"),
            createdAt: t1,
          },
          {
            id: 12,
            sessionId: 7,
            sequence: 2,
            contentCiphertext: Buffer.from("bad"),
            iv: Buffer.from("iv2"),
            createdAt: t2,
          },
        ],
      });
      mocks.openTranscript
        .mockResolvedValueOnce("Decrypted line 1")
        .mockRejectedValueOnce(new Error("Invalid tag"));

      const res = await listSegments(
        new Request("http://localhost:3000/api/v1/meetings/7/segments/"),
        params("7"),
      );
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body).toEqual({
        data: [
          {
            id: 11,
            sequence: 1,
            createdAt: "2026-11-02T10:00:00.000Z",
            status: "ok",
            content: "Decrypted line 1",
          },
          {
            id: 12,
            sequence: 2,
            createdAt: "2026-11-02T10:01:00.000Z",
            status: "unreadable",
            content: null,
          },
        ],
      });
      expect(JSON.stringify(body)).not.toContain("Ciphertext");
    });

    it("returns 404 when parent meeting does not exist", async () => {
      mocks.prisma.meetingSession.findUnique.mockResolvedValue(null);

      const res = await listSegments(
        new Request("http://localhost:3000/api/v1/meetings/999/segments/"),
        params("999"),
      );

      expect(res.status).toBe(404);
      expect(await res.json()).toMatchObject({
        instance: "/api/v1/meetings/999/segments/",
      });
    });
  });
});
