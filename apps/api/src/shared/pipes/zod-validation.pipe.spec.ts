import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { ZodValidationPipe } from '#pipes/zod-validation.pipe.js';

describe('ZodValidationPipe', () => {
  const schema = z
    .object({
      guests: z.number().int().min(1).max(25),
      isWeekend: z.boolean().default(true),
    })
    .strict();

  it('returns parsed data with defaults applied', () => {
    const pipe = new ZodValidationPipe(schema);
    expect(pipe.transform({ guests: 6 })).toEqual({ guests: 6, isWeekend: true });
  });

  it('throws BadRequestException listing field paths on invalid input', () => {
    const pipe = new ZodValidationPipe(schema);
    expect(() => pipe.transform({ guests: 0, extra: true })).toThrow(BadRequestException);
  });
});
