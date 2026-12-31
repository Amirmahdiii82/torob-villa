import { HttpStatus, Injectable } from '@nestjs/common';
import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';

import { matchesIfNoneMatch, weakEtagFor } from '#http/etag.js';
import { resolveApiVersion, resolveRequestId, X_REQUEST_ID_HEADER } from '#http/request-id.js';

const NO_BODY_STATUSES = new Set<number>([HttpStatus.NO_CONTENT, HttpStatus.NOT_MODIFIED]);

@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<IncomingMessage & { id?: string }>();
    const res = http.getResponse<ServerResponse>();
    const startedAt = performance.now();

    const requestId = req.id ?? resolveRequestId(req.headers[X_REQUEST_ID_HEADER]);
    req.id = requestId;
    res.setHeader(X_REQUEST_ID_HEADER, requestId);

    return next.handle().pipe(
      map((data: unknown) => {
        if (
          res.writableEnded ||
          res.headersSent ||
          data === undefined ||
          NO_BODY_STATUSES.has(res.statusCode)
        ) {
          return data;
        }

        if (req.method === 'GET') {
          const etag = weakEtagFor(data);
          res.setHeader('ETag', etag);
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          if (matchesIfNoneMatch(req.headers['if-none-match'], etag)) {
            res.statusCode = HttpStatus.NOT_MODIFIED;
            return undefined;
          }
        }

        return {
          timestamp: new Date().toISOString(),
          apiVersion: resolveApiVersion(req.url ?? ''),
          requestId,
          status: res.statusCode,
          tookMs: Number((performance.now() - startedAt).toFixed(2)),
          data,
        };
      }),
    );
  }
}
