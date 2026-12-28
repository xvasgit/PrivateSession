const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];
const SYSTEM_DATABASES = ["", "/", "/postgres", "/template0", "/template1"];

function parse(value: string | undefined): URL {
  try {
    return new URL(value ?? "");
  } catch {
    throw new Error("A valid PostgreSQL connection URL is required.");
  }
}

function isDedicated(url: URL, allowedParams: string[]) {
  return (
    ["postgresql:", "postgres:"].includes(url.protocol) &&
    Boolean(url.username && url.password) &&
    !SYSTEM_DATABASES.includes(decodeURIComponent(url.pathname)) &&
    [...url.searchParams.keys()].every((name) =>
      allowedParams.includes(name),
    ) &&
    (url.searchParams.get("schema") ?? "public") === "public"
  );
}

/**
 * Loopback only. Everything that can delete or rewrite data uses this: seeds,
 * tests, key rotation, and every Prisma command except `migrate deploy/status`.
 */
export function localDatabaseUrl(value: string | undefined): string {
  const url = parse(value);
  if (!LOOPBACK.includes(url.hostname) || !isDedicated(url, ["schema"]))
    throw new Error("Use a dedicated PostgreSQL database on loopback.");
  return url.toString();
}

/**
 * Module 13: also accepts a hosted database, for the running application and
 * for `prisma migrate deploy`. Credentials and rows never cross a network in
 * clear text: a remote host must use TLS. The only exception is a bare service
 * name such as `db`, which exists only inside a Docker Compose network.
 */
export function appDatabaseUrl(value: string | undefined): string {
  const url = parse(value);
  if (LOOPBACK.includes(url.hostname)) return localDatabaseUrl(value);
  const service = /^[a-z][a-z0-9-]*$/i.test(url.hostname);
  const tls = ["require", "verify-full"].includes(
    url.searchParams.get("sslmode") ?? "",
  );
  if (
    !(service || tls) ||
    !isDedicated(url, ["schema", "sslmode", "channel_binding"])
  )
    throw new Error("Use a dedicated PostgreSQL database with TLS.");
  return url.toString();
}

/** node-postgres: always verify the server certificate, whatever the URL says. */
export function verifiedDatabaseUrl(value: string | undefined): string {
  const url = new URL(appDatabaseUrl(value));
  if (url.searchParams.has("sslmode"))
    url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}

/**
 * Chooses the database for one Prisma CLI call. Only `migrate deploy` and
 * `migrate status` may reach a hosted database; `migrate dev`, `migrate reset`
 * and `db push` can drop data, so they stay on loopback even by mistake.
 */
export function prismaDatasource(
  args: string[],
  env: Record<string, string | undefined>,
): { url?: string; shadowDatabaseUrl?: string } {
  const [group, action] = args.filter((arg) => !arg.startsWith("-"));
  if (group !== "migrate" && group !== "db" && group !== "studio") return {};

  if (group === "migrate" && (action === "deploy" || action === "status")) {
    const url = appDatabaseUrl(env.DATABASE_URL);
    // Neon: migrations need the direct connection, not the pooler. Ignored for
    // a local DATABASE_URL, so a test run can never migrate production.
    const direct =
      !LOOPBACK.includes(new URL(url).hostname) && env.DATABASE_URL_UNPOOLED;
    return { url: direct ? appDatabaseUrl(direct) : url };
  }

  const url = localDatabaseUrl(env.DATABASE_URL);
  if (group !== "migrate") return { url };
  if (!env.SHADOW_DATABASE_URL)
    throw new Error(
      "Configure both local development and shadow database URLs before migrations.",
    );
  const shadowDatabaseUrl = localDatabaseUrl(env.SHADOW_DATABASE_URL);
  if (
    decodeURIComponent(new URL(url).pathname) ===
    decodeURIComponent(new URL(shadowDatabaseUrl).pathname)
  )
    throw new Error(
      "Development and shadow databases must have different names.",
    );
  return { url, shadowDatabaseUrl };
}
