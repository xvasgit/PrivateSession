// Final Project evaluation (Q-02): Lighthouse mobile, median of N runs, plus one
// scripted interaction for INP. Lab data only.
//
//   npm run perf -- production before     public pages on the production URL
//   npm run perf -- local before          /meetings/ signed in, own build on port 3100
//
// "local" needs a build and the data from `npm run db:uji` + `npm run perf:seed`.
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { cpus, totalmem, version as osVersion } from "node:os";
import { chromium, type Page } from "@playwright/test";
import lighthouse from "lighthouse";
import { AKUN_UJI } from "../tests/support/data-e2e";
import { muatEnvUji } from "../tests/support/env-uji";

const PRODUCTION = "https://privatesession-three.vercel.app";
const LOCAL = "http://localhost:3100";
const CPU_SLOWDOWN = 4; // same factor as the Lighthouse mobile preset

const [target, label, runsText = "5"] = process.argv.slice(2);
const runs = Number(runsText);
if (!["production", "local"].includes(target) || !/^[\w.-]+$/.test(label ?? ""))
  throw new Error("Usage: npm run perf -- production|local <label> [runs]");
if (!Number.isInteger(runs) || runs < 1) throw new Error("Invalid run count.");
const local = target === "local";
const origin = local ? LOCAL : PRODUCTION;
const paths = local ? ["/meetings/"] : ["/", "/sign-in/", "/katalog/"];

// Production runs the newest `main`. MEASURED_COMMIT names an older local build.
const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8" }).trim();
const dirty =
  git("status", "--porcelain", "--", "app", "components", "lib", "prisma") !==
  "";
const commit =
  process.env.MEASURED_COMMIT ??
  (local
    ? `${git("rev-parse", "--short", "HEAD")}${dirty ? " with uncommitted changes" : ""}`
    : git("rev-parse", "--short", "origin/main"));

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
};

async function startLocalServer(): Promise<ChildProcess> {
  const key = () => randomBytes(32).toString("base64");
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "localhost",
      "--port",
      "3100",
    ],
    {
      stdio: "ignore",
      env: {
        ...process.env,
        DATABASE_URL: muatEnvUji(), // guarded: *_test
        BETTER_AUTH_URL: LOCAL,
        BETTER_AUTH_SECRET: key(),
        DATA_ENCRYPTION_KEY: key(),
        DATA_KEKS: `kek-perf:${key()}`,
        DATA_KEK_ACTIVE: "kek-perf",
      },
    },
  );
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) break;
    const ok = await fetch(`${LOCAL}/api/health/`).then(
      (res) => res.ok,
      () => false,
    );
    if (ok) return server;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  server.kill();
  throw new Error("The local server did not become healthy.");
}

async function signIn(): Promise<string> {
  const res = await fetch(`${LOCAL}/api/auth/sign-in/email/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: LOCAL },
    body: JSON.stringify({
      email: AKUN_UJI.pengguna1.email,
      password: process.env.SANDI_UJI,
    }),
  });
  if (!res.ok) throw new Error(`Sign-in failed: HTTP ${res.status}.`);
  return res.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

/** Longest interaction in ms; with fewer than 50 interactions this is the INP. */
async function interactionDelay(page: Page, act: () => Promise<void>) {
  await page.evaluate(() => {
    const store = window as unknown as { slowest: number };
    store.slowest = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        if ((entry as unknown as { interactionId: number }).interactionId)
          store.slowest = Math.max(store.slowest, entry.duration);
    }).observe({
      type: "event",
      durationThreshold: 16,
    } as PerformanceObserverInit);
  });
  await act();
  await page.waitForTimeout(500);
  return page.evaluate(
    () => (window as unknown as { slowest: number }).slowest,
  );
}

const reservation = createServer();
await new Promise<void>((resolve) =>
  reservation.listen(0, "127.0.0.1", resolve),
);
const port = (reservation.address() as AddressInfo).port;
await new Promise((resolve) => reservation.close(resolve));

let server: ChildProcess | undefined;
// The installed Chrome with a clean temporary profile: no extensions.
const browser = await chromium.launch({
  channel: "chrome",
  args: [`--remote-debugging-port=${port}`],
});
try {
  if (local) server = await startLocalServer();
  const cookie = local ? await signIn() : undefined;
  const pages = [];
  for (const path of paths) {
    const url = `${origin}${path}`;
    await fetch(url, { headers: cookie ? { cookie } : {} }); // wake the server and its database
    const all: Record<string, number>[] = [];
    for (let run = 1; run <= runs; run++) {
      const result = await lighthouse(url, {
        port,
        output: "json",
        logLevel: "error",
        onlyCategories: ["performance", "accessibility"],
        extraHeaders: cookie ? { Cookie: cookie } : undefined,
      });
      if (!result || result.lhr.runtimeError)
        throw new Error(`Lighthouse failed for ${path}.`);
      const { audits, categories, finalDisplayedUrl } = result.lhr;
      if (new URL(finalDisplayedUrl).pathname !== path)
        throw new Error(`${path} was redirected to ${finalDisplayedUrl}.`);
      const value = (id: string) => audits[id].numericValue ?? 0;
      const requests = (
        audits["network-requests"].details as unknown as {
          items: { resourceType: string; transferSize: number }[];
        }
      ).items;
      const size = (type: string) =>
        requests
          .filter((item) => item.resourceType === type)
          .reduce((sum, item) => sum + item.transferSize, 0) / 1024;
      const row = {
        performance: Math.round((categories.performance.score ?? 0) * 100),
        accessibility: Math.round((categories.accessibility.score ?? 0) * 100),
        lcpMs: Math.round(value("largest-contentful-paint")),
        cls: Number(value("cumulative-layout-shift").toFixed(4)),
        tbtMs: Math.round(value("total-blocking-time")),
        fcpMs: Math.round(value("first-contentful-paint")),
        serverMs: Math.round(value("server-response-time")),
        scriptKiB: Number(size("Script").toFixed(1)),
        documentKiB: Number(size("Document").toFixed(1)),
      };
      all.push(row);
      console.log(path, run, JSON.stringify(row));
    }
    const keys = Object.keys(all[0]);
    pages.push({
      path,
      median: Object.fromEntries(
        keys.map((key) => [key, median(all.map((row) => row[key]))]),
      ),
      runs: all,
    });
  }

  // INP: type in a form and press its button. Browser validation stops the empty
  // submit, so nothing is sent to the server.
  const context = await browser.newContext({
    viewport: { width: 412, height: 823 },
    extraHTTPHeaders: cookie ? { Cookie: cookie } : undefined,
  });
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOWDOWN });
  const form = local
    ? {
        path: "/meetings/new/",
        field: "Meeting title",
        button: "Create meeting",
      }
    : { path: "/sign-in/", field: "Email", button: "Sign in" };
  const delays = [];
  for (let run = 1; run <= runs; run++) {
    await page.goto(`${origin}${form.path}`, { waitUntil: "networkidle" });
    const main = page.getByRole("main");
    // A field at the edge of the screen needs no repaint, and the browser then
    // reports the time until some later frame. Keep the form in view.
    await main
      .getByLabel(form.field, { exact: true })
      .evaluate((field) => field.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(300);
    delays.push(
      await interactionDelay(page, async () => {
        await main
          .getByLabel(form.field, { exact: true })
          .pressSequentially("synthetic", { delay: 60 });
        await main
          .getByRole("button", { name: form.button, exact: true })
          .click();
      }),
    );
  }
  const interaction = {
    ...form,
    cpuSlowdown: CPU_SLOWDOWN,
    medianMs: median(delays),
    runsMs: delays,
  };
  console.log("interaction", JSON.stringify(interaction));

  const report = {
    label,
    target: origin,
    measuredAt: new Date().toISOString(),
    commit,
    tool: "Lighthouse 13.9.1, mobile preset with simulated throttling",
    chrome: browser.version(),
    node: process.version,
    machine: `${cpus()[0].model.trim()}, ${Math.round(totalmem() / 2 ** 30)} GB RAM, ${osVersion()}`,
    pages,
    interaction,
  };
  await mkdir("docs/evaluasi/data", { recursive: true });
  const file = `docs/evaluasi/data/performa-${target}-${label}.json`;
  await writeFile(file, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Saved ${file}`);
} finally {
  await browser.close();
  server?.kill();
}
