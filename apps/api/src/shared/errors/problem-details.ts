import { HttpStatus } from '@nestjs/common';

import { ErrorCode, problemMetaForErrorCode } from '#errors/error.code.js';

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  timestamp: string;
  apiVersion: string;
  requestId: string;
  code: ErrorCode;
}

const STATUS_TITLES: ReadonlyMap<number, string> = new Map([
  [HttpStatus.BAD_REQUEST, 'Bad Request'],
  [HttpStatus.UNAUTHORIZED, 'Unauthorized'],
  [HttpStatus.FORBIDDEN, 'Forbidden'],
  [HttpStatus.NOT_FOUND, 'Not Found'],
  [HttpStatus.CONFLICT, 'Conflict'],
  [HttpStatus.TOO_MANY_REQUESTS, 'Too Many Requests'],
  [HttpStatus.INTERNAL_SERVER_ERROR, 'Internal Server Error'],
  [HttpStatus.SERVICE_UNAVAILABLE, 'Service Unavailable'],
]);

export function buildProblemDetails(params: {
  status: number;
  code: ErrorCode;
  detail: string;
  requestId: string;
  apiVersion: string;
}): ProblemDetails {
  const meta = problemMetaForErrorCode(params.code);

  return {
    type: meta?.type ?? 'about:blank',
    title: meta?.title ?? STATUS_TITLES.get(params.status) ?? `HTTP ${params.status}`,
    status: params.status,
    detail: params.detail,
    timestamp: new Date().toISOString(),
    apiVersion: params.apiVersion,
    requestId: params.requestId,
    code: params.code,
  };
}
