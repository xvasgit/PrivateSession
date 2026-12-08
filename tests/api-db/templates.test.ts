import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ identity: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
// Only the cookie lookup is replaced; users, sessions and verifyActor() are real.
vi.mock("../../lib/auth/session.server", () => ({
  readIdentity: mocks.identity,
}));

import { revalidateTag } from "next/cache";
import { DELETE, PATCH } from "../../app/api/v1/templates/[id]/route";
import { GET, POST } from "../../app/api/v1/templates/route";
import { getPrisma } from "../../lib/prisma";
import {
  createIdentity,
  ctx,
  get,
  jsonRequest,
  resetDatabase,
} from "./helpers";

const COLLECTION = "/api/v1/templates/";
const valid = {
  title: "Design review",
  category: "consultation",
  description: "Synthetic design review agenda.",
  agendaItems: ["Context", "Proposal", "Decision"],
  durationMinutes: 30,
};
const post = (body: string) => POST(jsonRequest(COLLECTION, "POST", body));
let id = "";

beforeEach(async () => {
  await resetDatabase();
  const template = await getPrisma().agendaTemplate.create({
    data: {
      title: "Weekly team standup",
      category: "standup",
      description: "Synthetic test fixture.",
      agendaItems: ["Progress", "Blockers"],
      durationMinutes: 15,
    },
  });
  id = String(template.id);
  mocks.identity.mockResolvedValue(await createIdentity("ADMIN"));
});

describe("GET /api/v1/templates/ (public, cached)", () => {
  it("200 lists the shared catalogue without a session", async () => {
    mocks.identity.mockResolvedValue(null);
    const res = await GET(get(COLLECTION));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveLength(1);
    expect(body.meta.fetchedAt).toEqual(expect.any(String));
  });

  it("400 for a category outside the enum", async () => {
    const res = await GET(get(`${COLLECTION}?category=transport`));
    expect(res.status).toBe(400);
    expect(res.headers.get("Content-Type")).toContain(
      "application/problem+json",
    );
  });
});

describe("POST /api/v1/templates/ (ADMIN)", () => {
  it("201 with Location, and the catalogue cache is marked stale", async () => {
    const res = await post(JSON.stringify(valid));
    expect(res.status).toBe(201);
    expect(res.headers.get("Location")).toMatch(
      /^\/api\/v1\/templates\/\d+\/$/,
    );
    expect(revalidateTag).toHaveBeenCalledWith("agenda-templates", "max");
  });

  it.each([
    ["malformed JSON", "{broken", 400],
    ["empty title", JSON.stringify({ ...valid, title: "" }), 422],
    [
      "category outside the enum",
      JSON.stringify({ ...valid, category: "transport" }),
      422,
    ],
  ])("rejects %s", async (_name, body, status) => {
    const res = await post(body);
    expect(res.status).toBe(status);
    expect(res.headers.get("Content-Type")).toContain(
      "application/problem+json",
    );
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("409 for a duplicate title", async () => {
    const res = await post(
      JSON.stringify({ ...valid, title: "Weekly team standup" }),
    );
    expect(res.status).toBe(409);
  });

  it("403 for a MEMBER", async () => {
    mocks.identity.mockResolvedValue(await createIdentity("MEMBER"));
    expect((await post(JSON.stringify(valid))).status).toBe(403);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("401 without a session", async () => {
    mocks.identity.mockResolvedValue(null);
    expect((await post(JSON.stringify(valid))).status).toBe(401);
  });
});

describe("/api/v1/templates/{id}/ (ADMIN)", () => {
  const patch = (target: string, body: unknown) =>
    PATCH(
      jsonRequest(`${COLLECTION}${target}/`, "PATCH", JSON.stringify(body)),
      ctx(target),
    );
  const remove = (target: string) =>
    DELETE(get(`${COLLECTION}${target}/`), ctx(target));

  it("PATCH 200 updates the title and marks the cache stale", async () => {
    const res = await patch(id, { title: "Daily standup (updated)" });
    expect(res.status).toBe(200);
    expect((await res.json()).title).toBe("Daily standup (updated)");
    expect(revalidateTag).toHaveBeenCalledWith("agenda-templates", "max");
  });

  it("PATCH 422 for an empty object", async () => {
    expect((await patch(id, {})).status).toBe(422);
  });

  it("PATCH 404 for a missing template", async () => {
    expect((await patch("999999", { title: "Missing" })).status).toBe(404);
  });

  it("PATCH 400 for a non-numeric id", async () => {
    expect((await patch("abc", { title: "Invalid" })).status).toBe(400);
  });

  it("DELETE 204, then DELETE 404", async () => {
    expect((await remove(id)).status).toBe(204);
    expect(revalidateTag).toHaveBeenCalledWith("agenda-templates", "max");
    expect((await remove(id)).status).toBe(404);
  });
});
