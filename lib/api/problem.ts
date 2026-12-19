import { z } from "zod";
import { catatKejadian } from "../log-keamanan";
import { positiveId } from "../meetings/schema";

export const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

/** Builds an RFC 9457 Problem Details JSON response without internal details. */
export function problem(
  status: number,
  title: string,
  extra: Record<string, unknown> = {},
) {
  return Response.json(
    { type: "about:blank", title, status, ...extra },
    {
      status,
      headers: {
        "Content-Type": "application/problem+json",
        ...NO_STORE_HEADERS,
      },
    },
  );
}

/** Formats a Zod validation failure as a 422 Problem Details response. */
export function validationProblem(error: z.ZodError, instance?: string) {
  const { formErrors, fieldErrors } = z.flattenError(error);
  return problem(422, "Unprocessable Content", {
    detail: formErrors[0] ?? "Request payload failed validation.",
    ...(instance ? { instance } : {}),
    errors: fieldErrors,
  });
}

/** Parses a request body as JSON or returns a 400 Problem Details response. */
export async function readJson(request: Request) {
  try {
    return { ok: true as const, data: (await request.json()) as unknown };
  } catch {
    return {
      ok: false as const,
      response: problem(400, "Bad Request", {
        detail: "Request body must be valid JSON.",
      }),
    };
  }
}

/** Awaits Next.js 16 dynamic route params and validates positive PostgreSQL integer IDs. */
export async function readId(params: Promise<{ id: string }>) {
  const parsed = positiveId.safeParse((await params).id);
  return parsed.success ? parsed.data : null;
}

export function invalidIdProblem(instance?: string) {
  return problem(400, "Bad Request", {
    detail: "Meeting id must be a positive integer.",
    ...(instance ? { instance } : {}),
  });
}

/**
 * 404 for a meeting the caller does not own or that does not exist. With a
 * caller, the miss is also logged as akses_ditolak (OWASP A09); the response
 * stays identical either way so IDs cannot be enumerated.
 */
export function meetingNotFoundProblem(
  id: number,
  instance?: string,
  caller?: { userId: string; rute: string },
) {
  if (caller)
    catatKejadian("akses_ditolak", {
      userId: caller.userId,
      meetingId: id,
      alasan: "bukan_pemilik_atau_tidak_ada",
      status: 404,
      rute: caller.rute,
    });
  return problem(404, "Not Found", {
    detail: `Meeting session ${id} was not found.`,
    instance: instance ?? `/api/v1/meetings/${id}/`,
  });
}

export function isPrismaCode(
  error: unknown,
  code: "P2002" | "P2003" | "P2025",
): boolean {
  return Boolean(
    error &&
    typeof error === "object" &&
    "code" in error &&
    (error as { code?: unknown }).code === code,
  );
}
