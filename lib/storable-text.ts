import { z } from "zod";

/** PostgreSQL text cannot hold NUL; without this check such input ends as a 500. */
export const storableText = z
  .string()
  .refine((value) => !value.includes("\0"), "Remove the invalid character.");
