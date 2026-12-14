import { revalidateTag } from "next/cache";
import {
  isAccessDenied,
  requireApiPermission,
} from "../../../../../lib/api/auth.server";
import {
  isPrismaCode,
  NO_STORE_HEADERS,
  problem,
  readId,
  readJson,
  validationProblem,
} from "../../../../../lib/api/problem";
import { verifyActor } from "../../../../../lib/auth/authorization";
import { getPrisma } from "../../../../../lib/prisma";
import {
  TEMPLATE_CACHE_TAG,
  toPublicTemplate,
} from "../../../../../lib/templates/catalog";
import { templatePatchSchema } from "../../../../../lib/templates/schema";

type Ctx = { params: Promise<{ id: string }> };

const ADMIN_ONLY = "Only administrators can change shared agenda templates.";
const instanceFor = (id: string | number) => `/api/v1/templates/${id}/`;

function invalidTemplateId(instance: string) {
  return problem(400, "Bad Request", {
    detail: "Template id must be a positive integer.",
    instance,
  });
}

function templateNotFound(id: number) {
  return problem(404, "Not Found", {
    detail: `Agenda template ${id} was not found.`,
    instance: instanceFor(id),
  });
}

function failure(error: unknown, id: number, operation: string) {
  if (isAccessDenied(error)) {
    return problem(401, "Unauthorized", {
      detail: "Session is no longer active. Please sign in again.",
      instance: instanceFor(id),
    });
  }
  if (isPrismaCode(error, "P2025")) return templateNotFound(id);
  if (isPrismaCode(error, "P2002")) {
    return problem(409, "Conflict", {
      detail: "A template with this title already exists.",
      instance: instanceFor(id),
    });
  }
  console.error(`${operation} /api/v1/templates/{id} failed.`);
  return problem(500, "Internal Server Error", {
    detail: "An unexpected server error occurred.",
    instance: instanceFor(id),
  });
}

/** Partially updates a shared template (ADMIN only) and marks the cache stale. */
export async function PATCH(request: Request, { params }: Ctx) {
  const raw = (await params).id;
  const id = await readId(params);
  if (id === null) return invalidTemplateId(instanceFor(raw));

  const auth = await requireApiPermission(
    "template:ubah",
    instanceFor(id),
    ADMIN_ONLY,
  );
  if (!auth.ok) return auth.response;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = templatePatchSchema.safeParse(body.data);
  if (!parsed.success) return validationProblem(parsed.error, instanceFor(id));

  try {
    const updated = await getPrisma().$transaction(async (tx) => {
      await verifyActor(tx, auth.actor, true);
      return tx.agendaTemplate.update({ where: { id }, data: parsed.data });
    });
    revalidateTag(TEMPLATE_CACHE_TAG, "max");
    return Response.json(toPublicTemplate(updated), {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    return failure(error, id, "PATCH");
  }
}

/** Deletes a shared template (ADMIN only) and marks the cache stale. */
export async function DELETE(_request: Request, { params }: Ctx) {
  const raw = (await params).id;
  const id = await readId(params);
  if (id === null) return invalidTemplateId(instanceFor(raw));

  const auth = await requireApiPermission(
    "template:hapus",
    instanceFor(id),
    ADMIN_ONLY,
  );
  if (!auth.ok) return auth.response;

  try {
    await getPrisma().$transaction(async (tx) => {
      await verifyActor(tx, auth.actor, true);
      await tx.agendaTemplate.delete({ where: { id } });
    });
    revalidateTag(TEMPLATE_CACHE_TAG, "max");
    return new Response(null, { status: 204, headers: NO_STORE_HEADERS });
  } catch (error) {
    return failure(error, id, "DELETE");
  }
}
