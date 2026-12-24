import { describe, expect, it } from "vitest";
import { pastikanBasisDataUji } from "./support/env-uji";

// The guard that keeps destructive tests away from the development database.
const url = (host: string, db: string) =>
  `postgresql://user:synthetic@${host}:5432/${db}`;

describe("pastikanBasisDataUji", () => {
  it("menerima basis data *_test di loopback", () => {
    const value = url("127.0.0.1", "privatesession_test");
    expect(pastikanBasisDataUji(value)).toBe(value);
  });
  it.each([
    ["basis data pengembangan", url("127.0.0.1", "privatesession_dev")],
    ["_test di tengah nama", url("127.0.0.1", "privatesession_test_dev")],
    ["host bukan loopback", url("db.example.invalid", "privatesession_test")],
    ["DATABASE_URL kosong", undefined],
  ])("menolak %s", (_, value) => {
    expect(() => pastikanBasisDataUji(value)).toThrow();
  });
});
