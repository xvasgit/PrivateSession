import { expect, test } from "@playwright/test";

// Tugas 3: the CSP must be sent and must not block the app's own scripts.
for (const path of ["/", "/sign-in/", "/about/", "/upload/"]) {
  test(`${path} sends security headers and runs without CSP violations`, async ({
    page,
  }) => {
    const violations: string[] = [];
    page.on("console", (msg) => {
      if (
        /Content Security Policy|Refused to (load|execute|apply)/i.test(
          msg.text(),
        )
      )
        violations.push(msg.text());
    });
    page.on("pageerror", (err) => violations.push(String(err)));

    const response = await page.goto(path);
    const headers = response!.headers();
    expect(headers["content-security-policy"]).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("same-origin");
    expect(headers["x-powered-by"]).toBeUndefined();

    // Hydration ran: React attached to the document under the enforced CSP.
    await expect
      .poll(() =>
        page.evaluate(() =>
          Array.from(document.querySelectorAll("body *")).some((el) =>
            Object.keys(el).some((k) => k.startsWith("__react")),
          ),
        ),
      )
      .toBe(true);
    expect(violations).toEqual([]);
  });
}
