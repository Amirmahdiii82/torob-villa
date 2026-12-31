import { z } from 'zod';

export const villaSearchRequestSchema = z
  .object({
    guests: z.number().int().min(1).max(20).default(4),
    adults: z.number().int().min(1).max(20).optional(),
    childrenUnder5: z.number().int().min(0).max(10).default(0),
    nights: z.number().int().min(1).max(14).default(2),
    isWeekend: z.boolean().default(true),
    dayType: z.enum(['weekday', 'weekend', 'mixed', 'peak']).optional(),
    checkIn: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    checkOut: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    weekdayNights: z.number().int().min(0).max(14).optional(),
    weekendNights: z.number().int().min(0).max(14).optional(),
    peakNights: z.number().int().min(0).max(14).optional(),
    maxBudgetToman: z.number().int().positive().optional(),
    subregion: z.string().min(1).max(40).optional(),
    bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
    sortMode: z.enum(['smart', 'lowest_real', 'bait_trap']).default('smart'),
    requireVerifiedWarmPool: z.boolean().default(false),
    requireAsphaltRoad: z.boolean().default(false),
    requireSignal4g: z.boolean().default(false),
    requireNoStairs: z.boolean().default(false),
    onlyInstantBook: z.boolean().default(false),
    onlyAvailable: z.boolean().default(true),
    minBedrooms: z.number().int().min(1).max(10).optional(),
    onlyVerifiedSafe: z.boolean().default(false),
    propertyType: z.enum(['villa', 'cabin', 'duplex', 'garden_villa']).optional(),
    vibe: z.string().min(1).max(30).optional(),
    amenities: z.array(z.string().min(1).max(30)).max(10).optional(),
    evidenceTerms: z.array(z.string().min(1).max(40)).max(6).optional(),
  })
  .strict();

export type VillaSearchRequestBody = z.infer<typeof villaSearchRequestSchema>;

export const calendarMatrixRequestSchema = villaSearchRequestSchema
  .extend({
    pattern: z.enum(['any', 'weekday', 'weekend']).default('any'),
  })
  .strict();

export type CalendarMatrixRequestBody = z.infer<typeof calendarMatrixRequestSchema>;
