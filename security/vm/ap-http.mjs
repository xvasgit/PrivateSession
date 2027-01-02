/**
 * HTTPS test cases of the v1.0 assessment against the owned lab VM (T1 in roe.md):
 * AP-01 access, AP-02 sign-in and sessions, AP-03 input, AP-12 errors and headers,
 * AP-13 lockout of other users. Run from the laptop, in this repository:
 *
 *   node security/vm/ap-http.mjs > security/evidence/<name>.txt
 *   node security/vm/ap-http.mjs limit     only the sign-in limit (AP-13)
 *
 * Needs the accounts made by `assess-vm.sh accounts`. Their passwords are read over
 * SSH into memory and never printed. Limits: at most 5 requests per second, except
 * for the short sign-in limit check; at most 20 password attempts per run.
 * Exit code 1 = at least one result differs from the expected result.
 */
import { execFileSync } from "node:child_process";
import https from "node:https";
import { homedir } from "node:os";
import { join } from "node:path";
import tls from "node:tls";
import { chromium } from "@playwright/test";

const HOST = "192.168.56.10"; // the only host in scope; deliberately not configurable
const BASE = `https://${HOST}`;
// Recorded in security/tls-check.txt. The lab certificate is self-signed, so it is pinned.
const CERT_SHA256 =
  "18:2C:E2:E3:71:AB:DA:75:DD:00:66:BE:00:7A:19:B2:49:C6:1E:0B:B3:AD:5A:DB:72:A1:5D:80:AB:26:90:B1";
const COOKIE = "__Secure-private-session.session_token";

const SSH = [
  "-i",
  join(homedir(), ".ssh", "privatesession-kks"),
  "-p",
  "2222",
  "vboxuser@127.0.0.1",
];
const ssh = (command) =>
  execFileSync("ssh", [...SSH, command], { encoding: "utf8" });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const now = () =>
  new Date().toLocaleString("sv-SE", { timeZone: "Asia/Jakarta" }) + " WIB";

const totals = { ok: 0, different: 0 };
function part(title) {
  console.log(`\n== ${title}`);
}
function check(what, expected, got, ok = String(expected) === String(got)) {
  totals[ok ? "ok" : "different"]++;
  console.log(`${ok ? "ok       " : "DIFFERENT"} ${what}`);
  console.log(`          expected ${expected} | got ${got}`);
}
const note = (text) => console.log(`info      ${text}`);

// --- HTTP ------------------------------------------------------------------
const pem = await new Promise((resolve, reject) => {
  const socket = tls.connect(
    { host: HOST, port: 443, rejectUnauthorized: false },
    () => {
      const cert = socket.getPeerCertificate();
      socket.end();
      if (cert.fingerprint256 !== CERT_SHA256)
        return reject(new Error("STOP: unexpected certificate on the target."));
      const base64 = cert.raw.toString("base64").match(/.{1,64}/g);
      resolve(
        `-----BEGIN CERTIFICATE-----\n${base64.join("\n")}\n-----END CERTIFICATE-----\n`,
      );
    },
  );
  socket.on("error", reject);
});
const agent = new https.Agent({ ca: pem, keepAlive: true, maxSockets: 1 });

let last = 0;
async function send(method, path, { cookie, headers = {}, body, fast } = {}) {
  if (!fast) await sleep(Math.max(0, last + 220 - Date.now()));
  last = Date.now();
  const payload =
    body === undefined || typeof body === "string" || Buffer.isBuffer(body)
      ? body
      : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const request = https.request(
      BASE + path,
      {
        method,
        agent,
        headers: {
          ...(cookie ? { cookie } : {}),
          ...(payload === undefined
            ? {}
            : {
                "content-type": "application/json",
                "content-length": Buffer.byteLength(payload),
              }),
          ...headers,
        },
      },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let json;
          try {
            json = JSON.parse(text);
          } catch {}
          resolve({
            status: response.statusCode,
            headers: response.headers,
            text,
            json,
            ms: Date.now() - last,
          });
        });
      },
    );
    request.on("error", reject);
    request.end(payload);
  });
}
const api = (method, path, who, body, extra = {}) =>
  send(method, `/api/v1${path}`, { cookie: who, body, ...extra });
const signIn = (email, password, extra = {}) =>
  send("POST", "/api/auth/sign-in/email/", {
    headers: { origin: BASE },
    body: { email, password },
    ...extra,
  });
const sessionCookie = (response) => {
  const line = (response.headers["set-cookie"] ?? []).find((c) =>
    c.startsWith(`${COOKIE}=`),
  );
  return { pair: line?.split(";")[0], flags: line?.split(";").slice(1) };
};

// --- Server Actions, called the way a browser does but without opening the form
async function actionId(name, page, cookie) {
  const html = (await send("GET", page, { cookie })).text;
  const scripts = new Set(html.match(/\/_next\/static\/[^"\\ ]+?\.js/g));
  for (const path of scripts) {
    const js = (await send("GET", path)).text;
    const id = js.match(
      new RegExp(
        `createServerReference\\)?\\("([0-9a-f]{40,})"[^;]*?"${name}"`,
      ),
    )?.[1];
    if (id) return id;
  }
  throw new Error(`Server Action ${name} was not found in the page scripts.`);
}
async function action(id, page, cookie, fields, headers = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields))
    form.set(`_1_${key}`, String(value));
  form.set("0", '[{},"$K1"]');
  const encoded = new Response(form);
  const response = await send("POST", page, {
    cookie,
    headers: {
      accept: "text/x-component",
      origin: BASE,
      "next-action": id,
      "content-type": encoded.headers.get("content-type"),
      ...headers,
    },
    body: Buffer.from(await encoded.arrayBuffer()),
  });
  const message = response.text.match(/"message":"([^"]*)"/)?.[1];
  const redirect = response.headers["x-action-redirect"];
  return {
    ...response,
    result: redirect
      ? "done (redirect)"
      : (message ?? `HTTP ${response.status}`),
  };
}

// --- start -----------------------------------------------------------------
const accounts = JSON.parse(ssh("cat ~/assessment/accounts.json"));
if (
  Object.values(accounts).some((a) => !/^ap-[a-z]+@contoh\.test$/.test(a.email))
)
  throw new Error("STOP: only ap-*@contoh.test accounts are in scope.");
const commit = ssh(
  "grep -h '^commit ' $(ls -t ~/rebuild-*.txt | grep -v detail | head -1)",
).replace(/^commit\s+/, "");
console.log(
  "HTTPS checks AP-01, AP-02, AP-03, AP-12, AP-13 (security/vm/ap-http.mjs)",
);
console.log(`time   ${now()}`);
console.log(`target ${BASE} (T1), commit ${commit.trim()}`);
console.log(
  `tool   Node.js ${process.version}, Playwright Chromium; certificate pinned`,
);
console.log("Passwords, cookies and tokens are never printed.");

let attempts = 0;
const login = async (name) => {
  const response = await signIn(accounts[name].email, accounts[name].password);
  const cookie = sessionCookie(response);
  if (response.status !== 200 || !cookie.pair)
    throw new Error(
      `STOP: ${name} could not sign in (HTTP ${response.status}).`,
    );
  return { ...response, cookie: cookie.pair, flags: cookie.flags };
};
// A visitor at another address: the same request sent from the VM itself. The body
// goes through standard input, so the password is not in any process list.
const signInFromVm = ({ email, password }) =>
  Number(
    execFileSync(
      "ssh",
      [
        ...SSH,
        `curl -sk -o /dev/null -w '%{http_code}' -H 'Origin: ${BASE}' -H 'Content-Type: application/json' --data @- ${BASE}/api/auth/sign-in/email/`,
      ],
      { encoding: "utf8", input: JSON.stringify({ email, password }) },
    ),
  );
async function signInLimit() {
  part("AP-02 and AP-13 sign-in limit");
  await sleep(11_000);
  const burst = [];
  for (let i = 0; i < 11; i++) {
    const wrong = `salah-burst-${i}-xxxx`;
    burst.push(
      (await signIn(accounts.ani.email, wrong, { fast: true })).status,
    );
    attempts++;
  }
  const sameAddress = await signIn(
    accounts.budi.email,
    accounts.budi.password,
    { fast: true },
  );
  const otherAddress = signInFromVm(accounts.budi);
  check("11 wrong passwords within 10 s: the last one", 429, burst.at(-1));
  note(`  statuses: ${burst.join(" ")}`);
  check(
    "AP-13: another member at another address, correct password, right after",
    200,
    otherAddress,
  );
  note(
    `  the same member at the address of the attacker: ${sameAddress.status}`,
  );
  check(
    "AP-13: members who are already signed in can work",
    200,
    (await api("GET", "/meetings/", budi)).status,
  );
  await sleep(11_000);
  check(
    "AP-13: the same member at the address of the attacker after 11 s",
    200,
    (await signIn(accounts.budi.email, accounts.budi.password)).status,
  );
}
const first = await login("ani");
const ani = first.cookie;
const budi = (await login("budi")).cookie;
const admin = (await login("admin")).cookie;
if (process.argv[2] === "limit") {
  await signInLimit();
  agent.destroy();
  process.exit(totals.different ? 1 : 0);
}

// --- AP-01 -----------------------------------------------------------------
part("AP-01 setup: meetings of two members (synthetic)");
const save = await actionId("saveMeetingCommand", "/meetings/new/", ani);
const stamp = Date.now().toString(36).toUpperCase();
const create = async (who, code, title) =>
  (
    await api("POST", "/meetings/", who, {
      sessionCode: `${code}-${stamp}`,
      title,
    })
  ).json.id;
const SECRET = "Kalimat rahasia sintetis milik Ani";
const target = await create(ani, "AP01", "Rapat sintetis Ani");
const foreign = await create(budi, "AP01", "Rapat sintetis Budi");
const review = {
  summary: `${SECRET} ringkasan`,
  insights: "Sintetis",
  followUps: "Sintetis",
};
const add = {
  operation: "createSegment",
  sessionId: target,
  sequence: 1,
  content: SECRET,
};
check(
  "control: owner adds a segment through the Server Action",
  "done (redirect)",
  (await action(save, `/meetings/${target}/`, ani, add)).result,
);
check(
  "control: owner saves and signs a review",
  "Review saved.",
  (
    await action(save, `/meetings/${target}/`, ani, {
      operation: "saveReview",
      id: target,
      ...review,
    })
  ).result,
);
const state = async () =>
  JSON.stringify([
    (await api("GET", `/meetings/${target}/`, ani)).json,
    (await api("GET", `/meetings/${target}/segments/`, ani)).json,
  ]);
const before = await state();
const segment = JSON.parse(before)[1].data[0].id;
check("control: owner reads the text back", true, before.includes(SECRET));

const UNKNOWN = 2147483000;
for (const [who, cookie] of [
  ["member Budi", budi],
  ["administrator", admin],
]) {
  part(`AP-01 ${who} against Ani's meeting`);
  const requests = [
    ["GET", ""],
    ["PATCH", "", { title: "Diambil alih" }],
    ["DELETE", ""],
    ["GET", "segments/"],
    ["GET", "review/signed/"],
  ];
  for (const [method, tail, body] of requests) {
    const real = await api(method, `/meetings/${target}/${tail}`, cookie, body);
    const none = await api(
      method,
      `/meetings/${UNKNOWN}/${tail}`,
      cookie,
      body,
    );
    check(`${method} /api/v1/meetings/{id}/${tail}`, 404, real.status);
    check(
      "  same answer as for an unknown ID",
      true,
      real.status === none.status &&
        real.text.replaceAll(String(target), "N") ===
          none.text.replaceAll(String(UNKNOWN), "N"),
    );
  }
  const list = await api("GET", "/meetings/?limit=50", cookie);
  check(
    "GET /api/v1/meetings/ does not list it",
    false,
    list.json.data.some((m) => m.id === target),
  );
  for (const tail of ["", "edit/"]) {
    const page = await send("GET", `/meetings/${target}/${tail}`, { cookie });
    check(
      `page /meetings/{id}/${tail} shows nothing of it`,
      false,
      page.text.includes(SECRET) || page.text.includes("Rapat sintetis Ani"),
    );
  }
  const commands = [
    {
      operation: "updateMeeting",
      id: target,
      sessionCode: "X",
      title: "Diambil alih",
      returnToDetail: "false",
    },
    {
      operation: "saveReview",
      id: target,
      summary: "Palsu",
      insights: "",
      followUps: "",
    },
    {
      operation: "createSegment",
      sessionId: target,
      sequence: 2,
      content: "Palsu",
    },
    {
      operation: "updateSegment",
      id: segment,
      sessionId: target,
      content: "Palsu",
    },
    {
      operation: "deleteSegment",
      id: segment,
      sessionId: target,
      confirmation: "on",
    },
    { operation: "deleteAll", id: target, confirmation: "on" },
  ];
  // A foreign segment addressed through the attacker's own meeting.
  if (cookie === budi)
    commands.push({
      operation: "updateSegment",
      id: segment,
      sessionId: foreign,
      content: "Palsu",
    });
  for (const fields of commands) {
    const got = await action(save, "/meetings/new/", cookie, fields);
    const refused =
      /no longer available|no longer exists/.test(got.result) ||
      got.status === 500;
    check(
      `Server Action ${fields.operation}${fields.sessionId === foreign ? " via own meeting" : ""}`,
      "refused",
      refused ? "refused" : got.result,
    );
  }
  check(
    "Ani's meeting, segment and review are unchanged",
    true,
    before === (await state()),
  );
}

part("AP-01 roles");
const account = await actionId("accountCommand", "/account/", budi);
check(
  "member lists accounts: GET /api/v1/pengguna/",
  403,
  (await api("GET", "/pengguna/", budi)).status,
);
check(
  "member creates a shared template",
  403,
  (await api("POST", "/templates/", budi, {})).status,
);
check(
  "member opens /admin/accounts/: no account data",
  false,
  (await send("GET", "/admin/accounts/", { cookie: budi })).text.includes(
    accounts.ani.email,
  ),
);
for (const fields of [
  {
    operation: "createMember",
    name: "Palsu",
    email: "ap-palsu@contoh.test",
    password: "synthetic-password-1",
  },
  { operation: "status", userId: "any", status: "DISABLED" },
])
  check(
    `member calls accountCommand ${fields.operation}`,
    "This operation is not available.",
    (await action(account, "/account/", budi, fields)).result,
  );
check(
  "member adds role=ADMIN to the profile form",
  "Check the fields.",
  (
    await action(account, "/account/", budi, {
      operation: "profile",
      name: "Assessment budi",
      role: "ADMIN",
    })
  ).result,
);
check(
  "role of the member afterwards",
  "MEMBER",
  (await send("GET", "/api/auth/get-session/", { cookie: budi })).json.user
    .role,
);
check(
  "owner sent in the body is refused",
  422,
  (
    await api("POST", "/meetings/", budi, {
      sessionCode: "AP01-X",
      title: "Titipan",
      ownerId: "x",
    })
  ).status,
);

// --- AP-02 -----------------------------------------------------------------
part("AP-02 sessions");
note(`cookie ${COOKIE}:${first.flags.join(";")}`);
check(
  "cookie flags HttpOnly, Secure, SameSite=Lax",
  true,
  ["HttpOnly", "Secure", "SameSite=Lax"].every((f) =>
    first.flags.some((x) => x.trim() === f),
  ),
);
check("sign-in answer contains no token", '{"success":true}', first.text);
const flip = (text) => text.slice(0, -1) + (text.endsWith("A") ? "B" : "A");
const [value, signature] = decodeURIComponent(
  ani.slice(COOKIE.length + 1),
).split(".");
const forged = {
  "no cookie": undefined,
  "invented token": `${COOKIE}=${"a".repeat(32)}.${"b".repeat(43)}%3D`,
  "real token without signature": `${COOKIE}=${value}`,
  "real token, changed signature": `${COOKIE}=${encodeURIComponent(`${value}.${flip(signature.slice(0, 20))}${signature.slice(20)}`)}`,
};
for (const [name, cookie] of Object.entries(forged)) {
  check(
    `API with ${name}`,
    401,
    (await api("GET", "/meetings/", cookie)).status,
  );
  const page = await send("GET", "/meetings/", { cookie });
  check("  page shows no meeting", false, page.text.includes("Rapat sintetis"));
}
const second = (await login("ani")).cookie;
check("a new sign-in gives a new session token", true, second !== ani);
check(
  "control: the new session works",
  200,
  (await api("GET", "/meetings/", second)).status,
);
check(
  "sign-out",
  200,
  (
    await send("POST", "/api/auth/sign-out/", {
      cookie: second,
      headers: { origin: BASE },
      body: {},
    })
  ).status,
);
check(
  "signed-out cookie is used again",
  401,
  (await api("GET", "/meetings/", second)).status,
);
check(
  "other session of the same user still works",
  200,
  (await api("GET", "/meetings/", ani)).status,
);

part("AP-02 origins and closed endpoints");
const evil = { origin: "https://evil.example" };
check(
  "sign-in from a foreign origin",
  403,
  (await signIn(accounts.ani.email, accounts.ani.password, { headers: evil }))
    .status,
);
const csrf = await action(
  save,
  "/meetings/new/",
  ani,
  {
    operation: "createMeeting",
    sessionCode: `CSRF-${stamp}`,
    title: "Dari situs lain",
  },
  evil,
);
check(
  "Server Action from a foreign origin: nothing created",
  0,
  (await api("GET", `/meetings/?q=CSRF-${stamp}`, ani)).json.meta.total,
);
note(`  answer: HTTP ${csrf.status}`);
for (const path of [
  "sign-up/email",
  "admin/list-users",
  "reset-password",
  "update-user",
])
  check(
    `POST /api/auth/${path}/`,
    404,
    (
      await send("POST", `/api/auth/${path}/`, {
        headers: { origin: BASE },
        body: {},
      })
    ).status,
  );

part("AP-02 sign-in answers");
await sleep(11_000);
const wrong = [];
const unknown = [];
for (let i = 0; i < 3; i++) {
  wrong.push(await signIn(accounts.budi.email, `salah-sintetis-${i}-xx`));
  unknown.push(
    await signIn(`ap-tidak-ada-${i}@contoh.test`, `salah-sintetis-${i}-xx`),
  );
  attempts += 2;
}
const off = await signIn(accounts.off.email, accounts.off.password);
check("wrong password", 401, wrong[0].status);
check(
  "unknown email: same answer",
  true,
  wrong[0].status === unknown[0].status && wrong[0].text === unknown[0].text,
);
check(
  "disabled account, correct password: same answer",
  true,
  off.status === 401 && off.text === wrong[0].text,
);
note(`  answer text: ${wrong[0].text} | disabled: ${off.text}`);
const ms = (list) => list.map((r) => r.ms).join(", ");
note(
  `  time in ms: wrong password ${ms(wrong)}; unknown email ${ms(unknown)}; disabled ${off.ms}`,
);

await signInLimit();
note(`password attempts in this run: ${attempts} (limit 20)`);

// --- AP-03 -----------------------------------------------------------------
part("AP-03 input on the API");
const XSS = '<img src=x onerror="window.__ap=1"><script>window.__ap=1</script>';
const SQL = "' OR '1'='1' --";
const clean = (r) =>
  !/prisma|postgres|syntax error|SELECT |at .+\.js:\d+|node_modules/i.test(
    r.text,
  );
const post = (body, extra) => api("POST", "/meetings/", ani, body, extra);
const probes = [
  [
    "unknown field",
    422,
    () => post({ sessionCode: "A", title: "Uji", admin: true }),
  ],
  ["wrong type", 422, () => post({ sessionCode: 1, title: ["x"] })],
  [
    "title of 81 characters",
    422,
    () => post({ sessionCode: "A", title: "x".repeat(81) }),
  ],
  ["broken JSON", 400, () => post("{")],
  ["empty body", 400, () => post("")],
  ["JSON array", 422, () => post([])],
  [
    "900 kB title",
    422,
    () => post({ sessionCode: "A", title: "x".repeat(900_000) }),
  ],
  [
    "1.1 MB body",
    413,
    () => post({ sessionCode: "A", title: "x".repeat(1_100_000) }),
  ],
  [
    "NUL character in the title",
    422,
    () => post({ sessionCode: `NUL-${stamp}`, title: "Uji\u0000nol" }),
  ],
  ["NUL character in q", 400, () => api("GET", "/meetings/?q=%00", ani)],
  [
    "id as SQL",
    400,
    () => api("GET", `/meetings/${encodeURIComponent("1 OR 1=1")}/`, ani),
  ],
  ["id 0", 400, () => api("GET", "/meetings/0/", ani)],
  ["id above 2^31", 400, () => api("GET", "/meetings/2147483648/", ani)],
  ["limit 51", 400, () => api("GET", "/meetings/?limit=51", ani)],
  ["page 1e15", 400, () => api("GET", "/meetings/?page=1000000000000000", ani)],
  [
    "template category as SQL",
    400,
    () => api("GET", `/templates/?category=${encodeURIComponent(SQL)}`),
  ],
];
for (const [name, expected, run] of probes) {
  const response = await run();
  check(name, expected, response.status);
  if (!clean(response))
    check("  no internal detail in the answer", true, false);
}
const all = (await api("GET", "/meetings/", ani)).json.meta.total;
const search = (
  await api("GET", `/meetings/?q=${encodeURIComponent(SQL)}`, ani)
).json.meta.total;
check(`q=${SQL} finds nothing (without q: ${all})`, 0, search);
check(
  "q=% is a character, not a wildcard",
  0,
  (await api("GET", "/meetings/?q=%25", ani)).json.meta.total,
);

part("AP-03 stored HTML in a browser");
const created = await post({ sessionCode: `<b>${stamp}</b>`, title: XSS });
check("HTML is accepted as text", 201, created.status);
const hostile = created.json.id;
await action(save, `/meetings/${hostile}/`, ani, {
  operation: "createSegment",
  sessionId: hostile,
  sequence: 1,
  content: XSS + SQL,
});
await action(save, `/meetings/${hostile}/`, ani, {
  operation: "saveReview",
  id: hostile,
  summary: XSS,
  insights: "javascript:window.__ap=1",
  followUps: XSS,
});
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ ignoreHTTPSErrors: true }); // same pinned host
  await context.addCookies([
    {
      name: COOKIE,
      value: ani.slice(COOKIE.length + 1),
      domain: HOST,
      path: "/",
      secure: true,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  const page = await context.newPage();
  const problems = [];
  page.on(
    "console",
    (m) => m.type() === "error" && problems.push(m.text().slice(0, 160)),
  );
  page.on("pageerror", (e) => problems.push(e.message.slice(0, 160)));
  for (const path of [
    `/meetings/${hostile}/`,
    `/meetings/${hostile}/edit/`,
    "/meetings/",
    `/meetings/?q=${encodeURIComponent(XSS)}`,
  ]) {
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    const seen = await page.evaluate(() => ({
      ran: "__ap" in window,
      injected: document.querySelectorAll('img[src="x"]').length,
      shown:
        document.body.innerText.includes("onerror=") ||
        [...document.querySelectorAll("input, textarea")].some((e) =>
          e.value.includes("onerror="),
        ),
    }));
    check(
      `${path.replace(String(hostile), "{id}").slice(0, 40)}: probe not run, not in the DOM`,
      "false 0",
      `${seen.ran} ${seen.injected}`,
    );
    note(`  shown as text: ${seen.shown}`);
    await sleep(1000);
  }
  check("console errors or CSP violations", 0, problems.length);
  problems.forEach((p) => note(`  ${p}`));
} finally {
  await browser.close();
}

// --- AP-12 -----------------------------------------------------------------
part("AP-12 errors and headers");
const leak = /node_modules|\bat .+:\d+:\d+|prisma|postgres|Next\.js \d/i;
for (const [method, path, expected] of [
  ["GET", "/tidak-ada/", 404],
  ["GET", "/api/v1/tidak-ada/", 404],
  ["GET", "/.env", 404],
  ["GET", "/.git/config", 404],
  ["GET", "/package.json", 404],
  ["GET", "/_next/static/..%2f..%2fpackage.json", 404],
  ["PUT", "/api/v1/meetings/", 405],
  ["DELETE", "/api/health/", 405],
  ["TRACE", "/", 405],
]) {
  let response = await send(method, path);
  // trailingSlash: true answers the other spelling with one redirect.
  if (response.status === 308)
    response = await send(method, response.headers.location.replace(BASE, ""));
  check(`${method} ${path}`, expected, response.status);
  if (leak.test(response.text))
    check("  no internal detail in the answer", true, false);
}
const home = await send("GET", "/");
for (const name of [
  "strict-transport-security",
  "content-security-policy",
  "x-frame-options",
  "x-content-type-options",
  "referrer-policy",
  "permissions-policy",
  "cross-origin-opener-policy",
])
  check(
    `header ${name}`,
    "present",
    home.headers[name] ? "present" : "missing",
  );
note(
  `  strict-transport-security: ${home.headers["strict-transport-security"]}`,
);
note(
  `  server: ${home.headers.server}; x-powered-by: ${home.headers["x-powered-by"] ?? "none"}`,
);
check(
  "no version in the server header",
  false,
  /\d/.test(home.headers.server ?? ""),
);
for (const path of [
  "/meetings/",
  `/meetings/${target}/`,
  "/account/",
  `/api/v1/meetings/${target}/`,
  "/api/auth/get-session/",
]) {
  const value = (await send("GET", path, { cookie: ani })).headers[
    "cache-control"
  ];
  check(
    `private answer ${path.replace(String(target), "{id}")} is not stored`,
    "no-store",
    value,
    /no-store/.test(value),
  );
}

// --- end: remove the meetings of this run ------------------------------------
part("Clean up and result");
for (const [name, cookie] of [
  ["ani", ani],
  ["budi", budi],
]) {
  const mine = async () =>
    (await api("GET", "/meetings/?limit=50", cookie)).json.data;
  for (const { id } of await mine())
    await action(save, "/meetings/new/", cookie, {
      operation: "deleteAll",
      id,
      confirmation: "on",
    });
  note(`meetings of ${name} left: ${(await mine()).length}`);
}
console.log(`time   ${now()}`);
console.log(`RESULT ${totals.ok} as expected, ${totals.different} different`);
agent.destroy();
process.exitCode = totals.different ? 1 : 0;
