import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { z } from "zod";
import {
  isAccessDenied,
  requireApiPermission,
} from "../../../../lib/api/auth.server";
import {
  isPrismaCode,
  NO_STORE_HEADERS,
  problem,
  readJson,
  validationProblem,
} from "../../../../lib/api/problem";
import { verifyActor } from "../../../../lib/auth/authorization";
import { getPrisma } from "../../../../lib/prisma";
import {
  listPublicTemplates,
  TEMPLATE_CACHE_TAG,
  toPublicTemplate,
} from "../../../../lib/templates/catalog";
import {
  templateCreateSchema,
  templateListQuerySchema,
} from "../../../../lib/templates/schema";

const INSTANCE = "/api/v1/templates/";

/** Public shared catalogue, served from the tagged Cache Components entry. */
export async function GET(request: NextRequest) {
  const query = templateListQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  if (!query.success) {
    return problem(400, "Bad Request", {
      detail: "Query parameters are invalid.",
      instance: INSTANCE,
      errors: z.flattenError(query.error).fieldErrors,
    });
  }
  try {
    const { items, fetchedAt } = await listPublicTemplates(query.data.category);
    return Response.json(
      { data: items, meta: { total: items.length, fetchedAt } },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch {
    console.error("GET /api/v1/templates failed.");
    return problem(500, "Internal Server Error", {
      detail: "An unexpected server error occurred.",
      instance: INSTANCE,
    });
  }
}

/** Creates a shared template (ADMIN only) and marks the catalogue cache stale. */
export async function POST(request: Request) {
  const auth = await requireApiPermission(
    "template:buat",
    INSTANCE,
    "Only administrators can change shared agenda templates.",
  );
  if (!auth.ok) return auth.response;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = templateCreateSchema.safeParse(body.data);
  if (!parsed.success) return validationProblem(parsed.error, INSTANCE);

  try {
    const created = await getPrisma().$transaction(async (tx) => {
      await verifyActor(tx, auth.actor, true);
      return tx.agendaTemplate.create({ data: parsed.data });
    });
    revalidateTag(TEMPLATE_CACHE_TAG, "max");
    return Response.json(toPublicTemplate(created), {
      status: 201,
      headers: {
        Location: `/api/v1/templates/${created.id}/`,
        ...NO_STORE_HEADERS,
      },
    });
  } catch (error) {
    if (isAccessDenied(error)) {
      return problem(401, "Unauthorized", {
        detail: "Session is no longer active. Please sign in again.",
        instance: INSTANCE,
      });
    }
    if (isPrismaCode(error, "P2002")) {
      return problem(409, "Conflict", {
        detail: "A template with this title already exists.",
        instance: INSTANCE,
      });
    }
    console.error("POST /api/v1/templates failed.");
    return problem(500, "Internal Server Error", {
      detail: "An unexpected server error occurred.",
      instance: INSTANCE,
    });
  }
}
