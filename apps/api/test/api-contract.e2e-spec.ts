import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NodeAdapter, type NestNodeApplication } from '@nestjs/platform-node';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '#modules/app/app.module.js';

describe('TorobVilla HTTP Contract (E2E)', () => {
  let app: NestNodeApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter());
    app.setGlobalPrefix('api/v1', {
      exclude: [
        { path: 'health', method: RequestMethod.GET },
        { path: 'health/ready', method: RequestMethod.GET },
      ],
    });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves standardized JSON envelope on GET /health and Weak ETag 304 on corridor layers', async () => {
    const health = await request(app.getHttpServer()).get('/health').expect(200);
    expect(health.body.data.status).toBe('ok');
    expect(health.headers['x-request-id']).toBeTruthy();

    const firstGeo = await request(app.getHttpServer())
      .get('/api/v1/geo/corridor-layers')
      .expect(200);
    const etag = firstGeo.headers.etag;
    expect(etag).toMatch(/^W\/"/);
    expect(firstGeo.body.data.corridor.features.length).toBeGreaterThan(5);

    await request(app.getHttpServer())
      .get('/api/v1/geo/corridor-layers')
      .set('If-None-Match', etag)
      .expect(304);
  });

  it('ranks canonical Kordan villas, filters by bbox, and returns intersection GeoJSON', async () => {
    const search = await request(app.getHttpServer())
      .post('/api/v1/villas/search')
      .send({
        guests: 6,
        nights: 2,
        isWeekend: true,
        sortMode: 'smart',
        requireVerifiedWarmPool: true,
        requireAsphaltRoad: true,
      })
      .expect(200);

    expect(search.body.data.villas.length).toBeGreaterThanOrEqual(4);
    expect(search.body.data.mapFeatures.type).toBe('FeatureCollection');

    const topId = encodeURIComponent(search.body.data.villas[0].publicId);
    const inter = await request(app.getHttpServer())
      .get(`/api/v1/geo/villas/${topId}/intersection`)
      .expect(200);

    expect(inter.body.data.type).toBe('FeatureCollection');
    expect(
      inter.body.data.features.some(
        (f: { properties: { layerRole: string } }) =>
          f.properties.layerRole === 'intersection_footprint',
      ),
    ).toBe(true);
  });

  it('returns RFC 9457 Problem Details on invalid search payload and compiles Persian intent', async () => {
    const bad = await request(app.getHttpServer())
      .post('/api/v1/villas/search')
      .send({ guests: 0, unknownField: 1 })
      .expect(400);

    expect(bad.headers['content-type']).toContain('application/problem+json');
    expect(bad.body.code).toBe('VALIDATION_FAILED');
    expect(bad.body.type).toBe('/problems/validation-failed');

    const intent = await request(app.getHttpServer())
      .post('/api/v1/intent/compile')
      .send({ query: '۴ نفر وسط هفته چهارباغ برای دورکاری با اینترنت 4G' })
      .expect(200);

    expect(intent.body.data.guests).toBe(4);
    expect(intent.body.data.isWeekend).toBe(false);
    expect(intent.body.data.subregion).toBe('چهارباغ');
    expect(intent.body.data.requireSignal4g).toBe(true);

    // Malformed percent-encoding in route params must not trigger an HTTP 500 URIError.
    await request(app.getHttpServer()).get('/api/v1/villas/%25ZZ').expect(404);
    await request(app.getHttpServer()).get('/api/v1/geo/villas/%25ZZ/intersection').expect(404);
  });
});
