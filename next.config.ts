import type { NextConfig } from "next";

/**
 * Tugas 3 (OWASP A02/A05): HTTP security headers for every route.
 *
 * Nonce-based CSP is incompatible with Partial Prerendering (Cache Components),
 * so this follows the "Without Nonces" policy from the installed Next.js CSP
 * guide: inline scripts stay allowed for the framework's hydration payload, and
 * `'unsafe-eval'` is added only in development (React debugging). The app loads
 * no third-party scripts, styles, fonts, frames or media. HSTS is sent by the
 * TLS terminator (nginx on the lab VM), not here, because local HTTP E2E runs
 * would otherwise be affected.
 */
export function securityHeaders(
  isDev = process.env.NODE_ENV === "development",
) {
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    // Paths contain private meeting IDs; nothing needs a cross-origin referrer.
    { key: "Referrer-Policy", value: "same-origin" },
    {
      key: "Permissions-Policy",
      value:
        "camera=(), microphone=(), geolocation=(), display-capture=(), browsing-topics=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
}

const config: NextConfig = {
  ...(process.env.PRIVATESESSION_CONTAINER_BUILD === "1"
    ? { output: "standalone" as const }
    : {}),
  agentRules: false,
  // Module 9: only data marked "use cache" is cached; everything else runs per request.
  cacheComponents: true,
  partialPrefetching: true,
  trailingSlash: true,
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders() }];
  },
};

export default config;
