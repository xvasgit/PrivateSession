import { NO_STORE_HEADERS, problem } from "../../../../lib/api/problem";
import { requireApiPermission } from "../../../../lib/api/auth.server";
import { getPrisma } from "../../../../lib/prisma";

const INSTANCE = "/api/v1/pengguna/";

/** ADMIN-only account list (Module 10): shows the difference between 401 and 403. */
export async function GET() {
  // Shared gate: 401 without a session, 403 (logged as akses_ditolak) for MEMBER.
  const auth = await requireApiPermission("pengguna:lihat", INSTANCE);
  if (!auth.ok) return auth.response;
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
