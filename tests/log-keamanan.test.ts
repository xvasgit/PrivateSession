// Practicum module 11 (A09): the security event log must be one parseable
// JSON line per event and must never carry secrets or full email addresses.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { catatKejadian, samarkanEmail } from "../lib/log-keamanan";

describe("security event log", () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => warn.mockRestore());

  it("writes one JSON line with the event type and an ISO 8601 time", () => {
    catatKejadian("akses_ditolak", { userId: "u-1", meetingId: 7 });
    const line = String(warn.mock.calls[0][0]);
    const event = JSON.parse(line);
    expect(event).toMatchObject({
      jenis: "akses_ditolak",
      userId: "u-1",
      meetingId: 7,
    });
    expect(new Date(event.waktu).toISOString()).toBe(event.waktu);
  });

  it("escapes newlines so input cannot forge a second log line", () => {
    catatKejadian("login_gagal", {
      email: 'x\n{"jenis":"login_berhasil"}',
    });
    const line = String(warn.mock.calls[0][0]);
    expect(line.split("\n")).toHaveLength(1);
    expect(JSON.parse(line).jenis).toBe("login_gagal");
  });

  it("drops secret-looking keys and cannot have its type or time overridden", () => {
    catatKejadian("login_gagal", {
      password: "Lab-Budi-2026!",
      sessionToken: "abc",
      cookie: "private-session.session_token=abc",
      jenis: "palsu",
      waktu: "1970",
      rute: "POST /api/auth/sign-in/email/",
    });
    const line = String(warn.mock.calls[0][0]);
    expect(line).not.toMatch(/Lab-Budi|abc|session_token/);
    expect(JSON.parse(line)).toMatchObject({
      jenis: "login_gagal",
      rute: "POST /api/auth/sign-in/email/",
    });
    expect(JSON.parse(line).waktu).not.toBe("1970");
  });

  it.each([
    ["ani@contoh.test", "a***@contoh.test"],
    ["b@contoh.test", "b***@contoh.test"],
    ["not-an-email", "***"],
    ["@contoh.test", "***"],
    ["", "***"],
  ])("masks %j as %j", (input, expected) => {
    expect(samarkanEmail(input)).toBe(expected);
  });
});
