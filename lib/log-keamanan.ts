// Structured security event log (OWASP A09:2025).
// No "server-only" import: lib/auth/core.ts uses this and is also loaded by
// tsx scripts, where that guard throws. Nothing here touches secrets.

export type JenisKejadian = "akses_ditolak" | "login_gagal";
type Nilai = string | number;

// Keys that must never reach the log, even if a caller passes them by mistake.
const KUNCI_TERLARANG =
  /pass(word)?|sandi|token|cookie|secret|rahasia|authorization|session/i;

/**
 * Writes one security event as a single JSON line on stderr. JSON.stringify
 * escapes newlines, so user-controlled values cannot forge extra log lines.
 * Never pass passwords, tokens, cookies or full email addresses.
 */
export function catatKejadian(
  jenis: JenisKejadian,
  data: Record<string, Nilai>,
): void {
  const aman: Record<string, Nilai> = {};
  for (const [kunci, nilai] of Object.entries(data)) {
    if (!KUNCI_TERLARANG.test(kunci)) aman[kunci] = nilai;
  }
  console.warn(
    JSON.stringify({ ...aman, waktu: new Date().toISOString(), jenis }),
  );
}

/** "ani@contoh.test" becomes "a***@contoh.test"; anything else becomes "***". */
export function samarkanEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "***";
  return `${email[0]}***${email.slice(at)}`;
}
