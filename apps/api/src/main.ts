import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NodeAdapter, type NestNodeApplication } from '@nestjs/platform-node';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import pino from 'pino';

import { loadAppConfig } from '#config/env.config.js';
import { AppModule } from '#modules/app/app.module.js';

async function bootstrap() {
  const cfg = loadAppConfig();
  const logger = pino({ level: cfg.LOG_LEVEL });
  const adapter = new NodeAdapter();

  const app = await NestFactory.create<NestNodeApplication>(AppModule, adapter, {
    logger: false,
  });

  app.enableCors({
    origin: cfg.CORS_ORIGINS.split(',').map((s) => s.trim()),
    credentials: true,
    exposedHeaders: ['ETag', 'x-request-id'],
  });

  app.setGlobalPrefix('api/v1', {
    exclude: [
      { path: 'health', method: RequestMethod.GET },
      { path: 'health/ready', method: RequestMethod.GET },
    ],
  });

  if (cfg.APP_ENV !== 'production') {
    const swaggerCfg = new DocumentBuilder()
      .setTitle('TorobVilla API')
      .setDescription('Multi-platform vacation rental arbitrage, PostGIS geometry & intent engine')
      .setVersion('1.0')
      .build();
    const document = SwaggerModule.createDocument(app, swaggerCfg);
    SwaggerModule.setup('docs', app, document);
  }

  await app.listen(cfg.PORT, cfg.HOST);
  logger.info({ host: cfg.HOST, port: cfg.PORT }, 'TorobVilla API listening');
}

void bootstrap();
