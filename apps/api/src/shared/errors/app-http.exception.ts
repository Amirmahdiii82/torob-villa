import { HttpException } from '@nestjs/common';

import type { ErrorCode } from '#errors/error.code.js';

export class AppHttpException extends HttpException {
  readonly code: ErrorCode;

  constructor(status: number, code: ErrorCode, detail: string) {
    super({ code, detail }, status);
    this.code = code;
  }
}
