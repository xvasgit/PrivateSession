import { describe, expect, it } from "vitest";
import {
  meetingCreateApiSchema,
  meetingListQuerySchema,
  meetingPatchApiSchema,
  positiveId,
} from "../../lib/meetings/schema";

// Module 12, case table from Tugas Pendahuluan no. 2: valid, boundary, rejected.
const sah = { sessionCode: "UJI-A", title: "Rapat sintetis A" };

describe("meetingCreateApiSchema", () => {
  it.each([
    ["data lengkap", sah],
    ["judul tepat 3 karakter", { ...sah, title: "abc" }],
    ["judul tepat 80 karakter", { ...sah, title: "a".repeat(80) }],
    ["kode tepat 64 karakter", { ...sah, sessionCode: "x".repeat(64) }],
  ])("menerima %s", (_, data) => {
    expect(meetingCreateApiSchema.parse(data)).toEqual(data);
  });

  it.each([
    ["judul 2 karakter", { ...sah, title: "ab" }, "title", "too_small"],
    [
      "judul 81 karakter",
      { ...sah, title: "a".repeat(81) },
      "title",
      "too_big",
    ],
    // Passes only if .trim() runs before .min(3).
    [
      "judul 2 karakter + spasi",
      { ...sah, title: "   ab   " },
      "title",
      "too_small",
    ],
    ["judul bukan string", { ...sah, title: 12345 }, "title", "invalid_type"],
    ["kode kosong", { ...sah, sessionCode: "" }, "sessionCode", "too_small"],
    [
      "kode 65 karakter",
      { ...sah, sessionCode: "x".repeat(65) },
      "sessionCode",
      "too_big",
    ],
    ["kode tidak dikirim", { title: sah.title }, "sessionCode", "invalid_type"],
  ])("menolak %s pada field yang tepat", (_, data, field, code) => {
    const issues = meetingCreateApiSchema.safeParse(data).error?.issues;
    expect(issues).toHaveLength(1);
    expect(issues![0]).toMatchObject({ path: [field], code });
  });

  it("menolak field tambahan ownerId (mass assignment)", () => {
    const issues = meetingCreateApiSchema.safeParse({
      ...sah,
      ownerId: "u-lain",
    }).error?.issues;
    expect(issues).toHaveLength(1);
    expect(issues![0]).toMatchObject({
      code: "unrecognized_keys",
      keys: ["ownerId"],
    });
  });
});

describe("meetingPatchApiSchema", () => {
  it("menerima satu field saja", () => {
    expect(meetingPatchApiSchema.parse({ title: "Judul baru" })).toEqual({
      title: "Judul baru",
    });
  });
  it.each([
    ["objek kosong", {}],
    ["field tambahan ownerId", { title: "Judul baru", ownerId: "u-lain" }],
  ])("menolak %s", (_, data) => {
    expect(meetingPatchApiSchema.safeParse(data).success).toBe(false);
  });
});

describe("id dan query", () => {
  it.each([
    ["1", true],
    ["2147483647", true],
    ["2147483648", false],
    ["0", false],
    ["01", false],
    ["1.5", false],
  ])("id %s: %s", (id, hasil) => {
    expect(positiveId.safeParse(id).success).toBe(hasil);
  });
  it.each([
    ["1", true],
    ["50", true],
    ["51", false],
    ["0", false],
  ])("limit=%s: %s", (limit, hasil) => {
    expect(meetingListQuerySchema.safeParse({ limit }).success).toBe(hasil);
  });
});
