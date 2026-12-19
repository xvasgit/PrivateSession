// Checks the HTTP security headers of a running instance (OWASP A02:2025).
// Usage: node scripts/cek-header.mjs            (default http://localhost:3000/)
//        TARGET=https://host/ node scripts/cek-header.mjs
// Exits 1 if a header is missing, a required CSP directive is absent, or
// X-Powered-By leaks the framework.
const target = process.env.TARGET ?? "http://localhost:3000/";
const res = await fetch(target, { redirect: "manual" });
// Release the body; calling process.exit() with an open socket trips a libuv assertion on Windows.
await res.body?.cancel();

const required = [
  "content-security-policy",
  "x-content-type-options",
  "referrer-policy",
  "permissions-policy",
  "x-frame-options",
];
const cspDirectives = [
  "default-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];

console.log(`TARGET ${target} -> HTTP ${res.status}`);
let failed = 0;
for (const name of required) {
  const present = res.headers.has(name);
  console.log(`${present ? "OK    " : "HILANG"} ${name}`);
  if (!present) failed++;
}

const csp = res.headers.get("content-security-policy") ?? "";
for (const directive of cspDirectives) {
  const present = csp.includes(directive);
  console.log(`${present ? "OK    " : "HILANG"} csp: ${directive}`);
  if (!present) failed++;
}

if (res.headers.has("x-powered-by")) {
  console.log(`BOCOR  x-powered-by: ${res.headers.get("x-powered-by")}`);
  failed++;
}

console.log(failed ? `GAGAL  ${failed} masalah` : "LULUS  semua header ada");
process.exitCode = failed ? 1 : 0;
