import { z } from 'zod';

export const compileIntentRequestSchema = z
  .object({
    query: z.string().min(1).max(400),
  })
  .strict();

export type CompileIntentRequestBody = z.infer<typeof compileIntentRequestSchema>;
