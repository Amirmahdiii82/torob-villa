import { HttpStatus } from '@nestjs/common';

export enum ErrorCode {
  ValidationFailed = 'VALIDATION_FAILED',
  NotFound = 'NOT_FOUND',
  VillaNotFound = 'VILLA_NOT_FOUND',
  RateLimited = 'RATE_LIMITED',
  ServiceUnavailable = 'SERVICE_UNAVAILABLE',
  InternalError = 'INTERNAL_ERROR',
}

const PROBLEM_TYPES: ReadonlyMap<ErrorCode, { type: string; title: string }> = new Map([
  [ErrorCode.ValidationFailed, { type: '/problems/validation-failed', title: 'Validation Failed' }],
  [ErrorCode.VillaNotFound, { type: '/problems/villa-not-found', title: 'Villa Not Found' }],
  [ErrorCode.RateLimited, { type: '/problems/rate-limited', title: 'Too Many Requests' }],
]);

export function problemMetaForErrorCode(
  code: ErrorCode,
): { type: string; title: string } | undefined {
  return PROBLEM_TYPES.get(code);
}

export function errorCodeForStatus(status: number): ErrorCode {
  if (status === HttpStatus.BAD_REQUEST) return ErrorCode.ValidationFailed;
  if (status === HttpStatus.NOT_FOUND) return ErrorCode.NotFound;
  if (status === HttpStatus.TOO_MANY_REQUESTS) return ErrorCode.RateLimited;
  if (status === HttpStatus.SERVICE_UNAVAILABLE) return ErrorCode.ServiceUnavailable;
  return ErrorCode.InternalError;
}
