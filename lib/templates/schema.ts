import { z } from "zod";
import { storableText } from "../storable-text";

/** Shared agenda template categories; values are part of the public API contract. */
export const TEMPLATE_CATEGORIES = [
  "standup",
  "kickoff",
  "consultation",
  "retrospective",
] as const;

export const templateCategorySchema = z.enum(TEMPLATE_CATEGORIES);

const agendaItem = storableText.trim().min(2).max(120);

export const templateCreateSchema = z.object({
  title: storableText.trim().min(3).max(80),
  category: templateCategorySchema,
  description: storableText.trim().min(3).max(300),
  agendaItems: z.array(agendaItem).min(1).max(12),
  durationMinutes: z.number().int().min(5).max(240),
});

export const templatePatchSchema = templateCreateSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export const templateListQuerySchema = z.object({
  category: templateCategorySchema.optional(),
});

export type TemplateCategory = z.infer<typeof templateCategorySchema>;
