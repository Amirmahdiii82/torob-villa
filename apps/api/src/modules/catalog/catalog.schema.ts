import { z } from 'zod';

export const villaSearchRequestSchema = z
  .object({
    guests: z.number().int().min(1).max(20).default(6),
    nights: z.number().int().min(1).max(14).default(2),
    isWeekend: z.boolean().default(true),
    maxBudgetToman: z.number().int().positive().optional(),
    subregion: z.string().min(1).max(40).optional(),
    bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
    sortMode: z.enum(['smart', 'lowest_real', 'bait_trap']).default('smart'),
    requireVerifiedWarmPool: z.boolean().default(true),
    requireAsphaltRoad: z.boolean().default(false),
    requireSignal4g: z.boolean().default(false),
    requireNoStairs: z.boolean().default(false),
  })
  .strict();

export type VillaSearchRequestBody = z.infer<typeof villaSearchRequestSchema>;
