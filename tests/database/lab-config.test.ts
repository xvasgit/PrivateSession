import { describe, expect, it } from "vitest";
import {
  appDatabaseUrl,
  localDatabaseUrl,
  prismaDatasource,
  verifiedDatabaseUrl,
} from "../../lib/database/lab-config";

describe("local database boundary", () => {
  it.each(["localhost", "127.0.0.1", "[::1]"])(
    "accepts dedicated loopback databases",
    (host) => {
      const url = `postgresql://synthetic:synthetic@${host}:5432/lab?schema=public`;
      expect(new URL(localDatabaseUrl(url)).hostname).toBe(host);
    },
  );

  it.each([
    undefined,
    "invalid",
    "https://synthetic:synthetic@localhost/lab",
    "postgresql://synthetic:synthetic@example.invalid/lab",
    "postgresql://localhost/lab",
    "postgresql://synthetic:synthetic@localhost/postgres",
    "postgresql://synthetic:synthetic@localhost/template0",
    "postgresql://synthetic:synthetic@localhost/template1",
    "postgresql://synthetic:synthetic@localhost/",
    "postgresql://synthetic:synthetic@localhost/%70ostgres",
    "postgresql://synthetic:synthetic@localhost/lab?host=example.invalid",
    "postgresql://synthetic:synthetic@localhost/lab?schema=other",
  ])(
    "rejects remote, missing, or system-database configuration without echoing credentials",
    (value) => {
      expect(() => localDatabaseUrl(value)).toThrow();
      try {
        localDatabaseUrl(value);
      } catch (error) {
        expect(String(error)).not.toContain("synthetic:synthetic");
      }
    },
  );
});

// Module 13: which connections may leave this machine, and for which command.
const HOSTED =
  "postgresql://synthetic:synthetic@ep-uji.example.invalid/neondb?sslmode=require&channel_binding=require";
const LOCAL = "postgresql://synthetic:synthetic@localhost:5432/lab";
const SHADOW = "postgresql://synthetic:synthetic@localhost:5432/lab_shadow";

describe("application database boundary", () => {
  it.each([
    ["loopback", LOCAL],
    ["a Compose service", "postgresql://synthetic:synthetic@db:5432/lab"],
    ["a hosted database over TLS", HOSTED],
  ])("accepts %s", (_, url) => {
    expect(appDatabaseUrl(url)).toBe(url);
  });

  it.each([
    ["no TLS", "postgresql://synthetic:synthetic@db.example.invalid/lab"],
    [
      "optional TLS",
      "postgresql://synthetic:synthetic@db.example.invalid/lab?sslmode=prefer",
    ],
    ["a private IP without TLS", "postgresql://s:synthetic@10.0.0.5/lab"],
    // node-postgres would resolve this decimal form to a public address.
    ["a numeric host", "postgresql://s:synthetic@134744072/lab"],
    ["a host override", `${HOSTED}&host=other.example.invalid`],
    [
      "a system database",
      "postgresql://s:synthetic@db.example.invalid/postgres?sslmode=require",
    ],
    ["a missing value", undefined],
  ])("rejects %s without echoing the value", (_, url) => {
    expect(() => appDatabaseUrl(url)).toThrow(
      /^(?!.*synthetic)(Use a dedicated|A valid)/,
    );
  });

  it("always verifies the hosted server certificate", () => {
    expect(
      new URL(verifiedDatabaseUrl(HOSTED)).searchParams.get("sslmode"),
    ).toBe("verify-full");
    expect(verifiedDatabaseUrl(LOCAL)).toBe(LOCAL);
  });
});

describe("prismaDatasource", () => {
  it("needs no database for prisma generate", () => {
    expect(prismaDatasource(["generate"], {})).toEqual({});
    expect(prismaDatasource(["generate"], { DATABASE_URL: HOSTED })).toEqual(
      {},
    );
  });

  it("migrate deploy uses the direct hosted connection, without a shadow", () => {
    const direct = HOSTED.replace("ep-uji", "ep-uji-direct");
    expect(
      prismaDatasource(["migrate", "deploy"], {
        DATABASE_URL: HOSTED,
        DATABASE_URL_UNPOOLED: direct,
      }),
    ).toEqual({ url: direct });
  });

  it("a local migrate deploy never follows DATABASE_URL_UNPOOLED", () => {
    expect(
      prismaDatasource(["migrate", "deploy"], {
        DATABASE_URL: LOCAL,
        DATABASE_URL_UNPOOLED: HOSTED,
      }),
    ).toEqual({ url: LOCAL });
  });

  it.each([
    [["migrate", "dev"]],
    [["migrate", "reset", "--force"]],
    [["db", "push"]],
    [["db", "push", "--accept-data-loss"]],
    [["db", "seed"]],
    [["db", "execute"]],
    [["studio"]],
  ])("refuses `prisma %j` on a hosted database", (args) => {
    expect(() =>
      prismaDatasource(args, {
        DATABASE_URL: HOSTED,
        SHADOW_DATABASE_URL: SHADOW,
      }),
    ).toThrow("loopback");
  });

  it("migrate dev needs a separate local shadow database", () => {
    const env = { DATABASE_URL: LOCAL, SHADOW_DATABASE_URL: SHADOW };
    expect(prismaDatasource(["migrate", "dev"], env)).toEqual({
      url: LOCAL,
      shadowDatabaseUrl: SHADOW,
    });
    expect(() =>
      prismaDatasource(["migrate", "dev"], { DATABASE_URL: LOCAL }),
    ).toThrow("shadow");
    expect(() =>
      prismaDatasource(["migrate", "dev"], {
        DATABASE_URL: LOCAL,
        SHADOW_DATABASE_URL: LOCAL,
      }),
    ).toThrow("different names");
  });
});
