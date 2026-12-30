import { Catch, HttpException, HttpStatus } from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';

import { AppHttpException } from '#errors/app-http.exception.js';
import { ErrorCode, errorCodeForStatus } from '#errors/error.code.js';
import { buildProblemDetails } from '#errors/problem-details.js';
import { resolveApiVersion, resolveRequestId, X_REQUEST_ID_HEADER } from '#http/request-id.js';

function extractHttpDetail(exception: HttpException): string {
  const body = exception.getResponse();
  if (typeof body === 'string') return body;
  if (typeof body === 'object' && body !== null) {
    const record = body as Record<string, unknown>;
    if (typeof record.detail === 'string') return record.detail;
    if (typeof record.message === 'string') return record.message;
    if (Array.isArray(record.message)) {
      const joined = record.message.filter((v): v is string => typeof v === 'string').join('; ');
      if (joined) return joined;
    }
  }
  return exception.message;
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<IncomingMessage & { id?: string }>();
    const res = ctx.getResponse<ServerResponse>();

    const requestId = req.id ?? resolveRequestId(req.headers[X_REQUEST_ID_HEADER]);
    const apiVersion = resolveApiVersion(req.url ?? '');

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = ErrorCode.InternalError;
    let detail = 'Unexpected internal error';

    if (exception instanceof AppHttpException) {
      status = exception.getStatus();
      code = exception.code;
      detail = extractHttpDetail(exception);
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      code = errorCodeForStatus(status);
      detail = extractHttpDetail(exception);
    }

    const problem = buildProblemDetails({ status, code, detail, requestId, apiVersion });
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/problem+json; charset=utf-8');
    res.setHeader(X_REQUEST_ID_HEADER, requestId);
    res.end(JSON.stringify(problem));
  }
}
