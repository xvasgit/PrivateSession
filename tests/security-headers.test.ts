import { describe, expect, it } from "vitest";
import config, { securityHeaders } from "../next.config";

const asMap = (isDev: boolean) =>
  new Map(securityHeaders(isDev).map((h) => [h.key, h.value]));
const directives = (csp: string) =>
  new Map(
    csp.split(";").map((d) => {
      const [name, ...values] = d.trim().split(/\s+/);
      return [name, values] as const;
    }),
  );

describe("HTTP security headers (Tugas 3, OWASP A02/A05)", () => {
  it("applies the header set to every route", async () => {
    const rules = await config.headers!();
    expect(rules).toHaveLength(1);
    expect(rules[0].source).toBe("/:path*");
    expect(rules[0].headers.map((h) => h.key)).toEqual(
      securityHeaders().map((h) => h.key),
    );
  });

  it.each([
    ["X-Frame-Options", "DENY"],
    ["X-Content-Type-Options", "nosniff"],
    ["Referrer-Policy", "same-origin"],
    ["Cross-Origin-Opener-Policy", "same-origin"],
  ])("sends %s: %s", (key, value) => {
    expect(asMap(false).get(key)).toBe(value);
  });

  it("denies camera, microphone, geolocation and screen capture", () => {
    const policy = asMap(false).get("Permissions-Policy")!;
    for (const feature of [
      "camera",
      "microphone",
      "geolocation",
      "display-capture",
    ])
      expect(policy).toContain(`${feature}=()`);
  });

  it("restricts the CSP to the app's own origin and blocks framing and plugins", () => {
    const csp = directives(asMap(false).get("Content-Security-Policy")!);
    expect(csp.get("default-src")).toEqual(["'self'"]);
    expect(csp.get("connect-src")).toEqual(["'self'"]);
    expect(csp.get("object-src")).toEqual(["'none'"]);
    expect(csp.get("frame-ancestors")).toEqual(["'none'"]);
    expect(csp.get("base-uri")).toEqual(["'self'"]);
    expect(csp.get("form-action")).toEqual(["'self'"]);
    for (const [name, values] of csp)
      expect(
        values.some((v) => v.startsWith("http") || v === "*"),
        name,
      ).toBe(false);
  });

  it("allows 'unsafe-eval' only in development", () => {
    const prod = directives(asMap(false).get("Content-Security-Policy")!);
    const dev = directives(asMap(true).get("Content-Security-Policy")!);
    expect(prod.get("script-src")).not.toContain("'unsafe-eval'");
    expect(dev.get("script-src")).toContain("'unsafe-eval'");
  });
});
