import { NO_STORE_HEADERS, problem } from "../../../../lib/api/problem";
import { ambilSesi } from "../../../../lib/dal";
import { boleh } from "../../../../lib/otorisasi";
import { getPrisma } from "../../../../lib/prisma";

const INSTANCE = "/api/v1/pengguna/";

/** ADMIN-only account list (Module 10): shows the difference between 401 and 403. */
export async function GET() {
  const p = await ambilSesi();
  if (!p) {
    return problem(401, "Unauthorized", {
      detail: "Authentication is required to access this resource.",
      instance: INSTANCE,
    });
  }
  if (!boleh(p, "pengguna:lihat")) {
    return problem(403, "Forbidden", {
      detail: p.wajibGantiSandi
        ? "Change your initial password before accessing the API."
        : "Your role does not have permission for this operation.",
      instance: INSTANCE,
    });
  }
  try {
    // Minimal DTO: never select password hashes, session tokens or meetings.
    const rows = await getPrisma().user.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
      },
    });
    return Response.json(
      {
        data: rows.map((row) => ({
          ...row,
          createdAt: row.createdAt.toISOString(),
        })),
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch {
    console.error("GET /api/v1/pengguna failed.");
    return problem(500, "Internal Server Error", {
      detail: "An unexpected server error occurred.",
      instance: INSTANCE,
    });
  }
}
