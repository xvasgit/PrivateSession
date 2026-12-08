import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getPrisma } from "../prisma";
import type { TemplateCategory } from "./schema";

/** Cache tag shared by the cached reader and every template mutation. */
export const TEMPLATE_CACHE_TAG = "agenda-templates";

export type PublicTemplate = {
  id: number;
  title: string;
  category: string;
  description: string;
  agendaItems: string[];
  durationMinutes: number;
  updatedAt: string;
};

type TemplateRow = Omit<PublicTemplate, "updatedAt"> & { updatedAt: Date };

/** Serializes one row into the public API shape (no internal timestamps beyond updatedAt). */
export function toPublicTemplate(row: TemplateRow): PublicTemplate {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    description: row.description,
    agendaItems: row.agendaItems,
    durationMinutes: row.durationMinutes,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Shared, public catalogue: identical for every visitor, so it may enter the
 * shared cache. Never cache per-user meetings, transcripts, or reviews here.
 * The category argument is part of the cache key.
 */
export async function listPublicTemplates(category?: TemplateCategory) {
  "use cache";
  cacheLife("hours");
  cacheTag(TEMPLATE_CACHE_TAG);

  const rows = await getPrisma().agendaTemplate.findMany({
    where: category ? { category } : {},
    orderBy: { id: "asc" },
  });
  const items = rows.map(toPublicTemplate);
  // The fetch time is cached with the data so cache refills are observable.
  return { items, fetchedAt: new Date().toISOString() };
}
