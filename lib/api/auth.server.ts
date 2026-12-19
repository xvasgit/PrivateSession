import "server-only";
import { AccessDenied } from "../auth/authorization";
import { ambilSesi } from "../dal";
import { catatKejadian } from "../log-keamanan";
import { aktorDari, boleh, type Izin } from "../otorisasi";
import { problem } from "./problem";

/**
 * Route Handler gate for API v1: session from the DAL (401), then the access
 * matrix (403). Ownership is enforced afterwards in each query (404).
 */
export async function requireApiPermission(
  izin: Izin,
  instance: string,
  forbiddenDetail = "Your role does not have permission for this operation.",
) {
  const pengguna = await ambilSesi();
  if (!pengguna) {
    return {
      ok: false as const,
      response: problem(401, "Unauthorized", {
        detail: "Authentication is required to access this resource.",
        instance,
      }),
    };
  }
  if (!boleh(pengguna, izin)) {
    catatKejadian("akses_ditolak", {
      userId: pengguna.id,
      izin,
      alasan: pengguna.wajibGantiSandi ? "sandi_awal" : "peran",
      status: 403,
      rute: instance,
    });
    return {
      ok: false as const,
      response: problem(403, "Forbidden", {
        detail: pengguna.wajibGantiSandi
          ? "Change your initial password before accessing the API."
          : forbiddenDetail,
        instance,
      }),
    };
  }
  return { ok: true as const, pengguna, actor: aktorDari(pengguna) };
}

export function isAccessDenied(error: unknown): boolean {
  return (
    error instanceof AccessDenied ||
    Boolean(
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: unknown }).code === "ACCESS_DENIED",
    )
  );
}
