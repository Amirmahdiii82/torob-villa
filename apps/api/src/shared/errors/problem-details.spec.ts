import { HttpStatus } from '@nestjs/common';
import { describe, expect, it } from 'vitest';

import { ErrorCode } from '#errors/error.code.js';
import { buildProblemDetails } from '#errors/problem-details.js';

describe('buildProblemDetails', () => {
  it('builds a valid RFC 9457 payload with request metadata and problem type URI', () => {
    const problem = buildProblemDetails({
      status: HttpStatus.BAD_REQUEST,
      code: ErrorCode.ValidationFailed,
      detail: 'guests: must be at least 1',
      requestId: 'req-123',
      apiVersion: 'v1',
    });

    expect(problem.status).toBe(400);
    expect(problem.code).toBe(ErrorCode.ValidationFailed);
    expect(problem.type).toBe('/problems/validation-failed');
    expect(problem.title).toBe('Validation Failed');
    expect(problem.requestId).toBe('req-123');
    expect(problem.apiVersion).toBe('v1');
    expect(problem.detail).toBe('guests: must be at least 1');
    expect(Number.isNaN(Date.parse(problem.timestamp))).toBe(false);
  });

  it('falls back to about:blank and HTTP status title for generic codes', () => {
    const problem = buildProblemDetails({
      status: HttpStatus.NOT_FOUND,
      code: ErrorCode.NotFound,
      detail: 'Villa not found',
      requestId: 'req-404',
      apiVersion: 'v1',
    });

    expect(problem.type).toBe('about:blank');
    expect(problem.title).toBe('Not Found');
  });
});
