import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';

import {
  compileIntentRequestSchema,
  type CompileIntentRequestBody,
} from '#modules/intent/intent.schema.js';
import { IntentCompilerService } from '#modules/intent/services/intent-compiler.service.js';
import { ZodValidationPipe } from '#pipes/zod-validation.pipe.js';

@Controller('intent')
export class IntentController {
  constructor(private readonly compiler: IntentCompilerService) {}

  @Post('compile')
  @HttpCode(HttpStatus.OK)
  compile(@Body(new ZodValidationPipe(compileIntentRequestSchema)) body: CompileIntentRequestBody) {
    return this.compiler.compile(body.query);
  }
}
