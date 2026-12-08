import type { NextConfig } from "next";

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
};

export default config;
