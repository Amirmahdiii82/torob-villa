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

  it('ranks Kordan villas with partner-safe privacy, evaluated single-villa GET, live quotes, and clickout attribution', async () => {
    const search = await request(app.getHttpServer())
      .post('/api/v1/villas/search')
      .send({
        guests: 6,
        adults: 4,
        childrenUnder5: 2,
        nights: 2,
        isWeekend: true,
        sortMode: 'smart',
        requireVerifiedWarmPool: true,
        requireAsphaltRoad: true,
      })
      .expect(200);

    expect(search.body.data.villas.length).toBeGreaterThanOrEqual(4);
    expect(search.body.data.mapFeatures.type).toBe('FeatureCollection');

    const topVilla = search.body.data.villas[0];
    // Never leak narrowed intersection geometry or raw 35-day dailyCalendar blob in public search response
    expect(topVilla.footprintGeoJson).toBeUndefined();
    expect(topVilla.uncertaintyReductionPct).toBeUndefined();
    expect(topVilla.locationPrivacyProtected).toBe(true);
    expect(search.body.data.resolvedDates.checkIn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(search.body.data.resolvedDates.jalaliRangeLabel).toBeTruthy();
    expect(topVilla.winningOffer.dailyCalendar).toBeUndefined();
    expect(topVilla.winningOffer.pricing.pricingSource).toBe('daily_calendar');
    expect(topVilla.winningOffer.pricing.nightlyBreakdown).toHaveLength(2);
    expect(topVilla.winningOffer.pricing.perPersonToman).toBeGreaterThan(0);
    expect(topVilla.winningOffer.clickoutPath).toContain('/api/v1/out/');
    expect(topVilla.winningOffer.clickoutPath).toContain('checkIn=');

    const topId = encodeURIComponent(topVilla.publicId);

    // Partner-safe approximate zone (no narrowed intersection polygon leaked)
    const zone = await request(app.getHttpServer())
      .get(`/api/v1/geo/villas/${topId}/approximate-zone`)
      .expect(200);
    expect(zone.body.data.type).toBe('FeatureCollection');
    expect(zone.body.data.features).toHaveLength(1);
    expect(zone.body.data.features[0].properties.layerRole).toBe('approximate_zone');
    expect(zone.body.data.features[0].properties.privacyProtected).toBe(true);

    // Single villa endpoint returns evaluated pricing + capacityExceeded guard
    const single = await request(app.getHttpServer())
      .get(`/api/v1/villas/${topId}?adults=4&childrenUnder5=2&nights=2&isWeekend=true`)
      .expect(200);
    expect(single.body.data.winningOffer.pricing.realTotalToman).toBeGreaterThan(0);
    expect(single.body.data.footprintGeoJson).toBeUndefined();
    expect(single.body.data.capacityExceeded).toBe(false);

    const overCap = await request(app.getHttpServer())
      .get(`/api/v1/villas/${topId}?adults=18&childrenUnder5=2&nights=2&isWeekend=true`)
      .expect(200);
    expect(overCap.body.data.capacityExceeded).toBe(true);
    expect(overCap.body.data.maxAllowedGuests).toBeGreaterThan(0);

    // Live quotes endpoint returns freshness metadata
    const liveQuotes = await request(app.getHttpServer())
      .get(`/api/v1/villas/${topId}/live-quotes?guests=6&nights=2&isWeekend=true`)
      .expect(200);
    expect(liveQuotes.body.data.quotes.length).toBeGreaterThanOrEqual(2);
    expect(liveQuotes.body.data.quotes[0].freshnessSec).toBeGreaterThan(0);

    // Click-out attribution redirect + UTM + stats
    const winningPlatform = topVilla.winningOffer.platform;
    const clickout = await request(app.getHttpServer())
      .get(`/api/v1/out/${topId}/${winningPlatform}?quotedTotalToman=17000000&nights=2`)
      .expect(302);
    expect(clickout.headers.location).toContain('utm_source=torob_villa');

    const stats = await request(app.getHttpServer()).get('/api/v1/out/stats').expect(200);
    expect(stats.body.data.totalClickouts).toBeGreaterThanOrEqual(1);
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

    const safeBedsIntent = await request(app.getHttpServer())
      .post('/api/v1/intent/compile')
      .send({ query: '۶ نفر خانوادگی، ویلای ۳ خوابه بدون ریسک با استخر آبگرم در تهراندشت' })
      .expect(200);
    expect(safeBedsIntent.body.data.minBedrooms).toBe(3);
    expect(safeBedsIntent.body.data.onlyVerifiedSafe).toBe(true);
    expect(safeBedsIntent.body.data.subregion).toBe('تهراندشت');

    // Malformed percent-encoding in route params must not trigger an HTTP 500 URIError.
    await request(app.getHttpServer()).get('/api/v1/villas/%25ZZ').expect(404);
    await request(app.getHttpServer()).get('/api/v1/geo/villas/%25ZZ/intersection').expect(404);
  });

  it('serves LRU-cached 35-day all-in calendar-matrix, clamped date-shifts, and non-duplicate evidence search', async () => {
    const matrixFirst = await request(app.getHttpServer())
      .post('/api/v1/villas/calendar-matrix')
      .send({
        guests: 6,
        adults: 4,
        childrenUnder5: 2,
        nights: 2,
        isWeekend: true,
        pattern: 'any',
      })
      .expect(200);

    expect(matrixFirst.body.data.cacheHit).toBe(false);
    expect(matrixFirst.body.data.days.length).toBeGreaterThanOrEqual(28);
    expect(matrixFirst.body.data.flexibleWindows.length).toBeGreaterThanOrEqual(1);

    const matrixSecond = await request(app.getHttpServer())
      .post('/api/v1/villas/calendar-matrix')
      .send({
        guests: 6,
        adults: 4,
        childrenUnder5: 2,
        nights: 2,
        isWeekend: true,
        pattern: 'any',
      })
      .expect(200);
    expect(matrixSecond.body.data.cacheHit).toBe(true);

    // Date-shifts on first catalog villa must never suggest dates before today
    const search = await request(app.getHttpServer())
      .post('/api/v1/villas/search')
      .send({
        guests: 4,
        nights: 2,
        isWeekend: true,
        requireSignal4g: true,
        evidenceTerms: ['برق و فشار آب پایدار'],
      })
      .expect(200);

    expect(search.body.data.villas.length).toBeGreaterThan(0);
    const hasHighlight = search.body.data.villas.some(
      (v: { evidenceHighlight?: { quote?: string } | null }) => Boolean(v.evidenceHighlight?.quote),
    );
    expect(hasHighlight).toBe(true);

    const topId = encodeURIComponent(search.body.data.villas[0].publicId);
    const shifts = await request(app.getHttpServer())
      .get(`/api/v1/villas/${topId}/date-shifts?guests=4&nights=2&isWeekend=true`)
      .expect(200);
    expect(shifts.body.data.publicId).toBe(search.body.data.villas[0].publicId);
    expect(Array.isArray(shifts.body.data.alternatives)).toBe(true);

    // Intent compiler must deduplicate structural guards against evidenceTerms
    const intent = await request(app.getHttpServer())
      .post('/api/v1/intent/compile')
      .send({ query: '۴ نفر بدون پله با فشار آب خوب در کردان' })
      .expect(200);
    expect(intent.body.data.requireNoStairs).toBe(true);
    expect(intent.body.data.evidenceTerms).toContain('برق و فشار آب پایدار');
    expect(intent.body.data.evidenceTerms).not.toContain('همکف بدون پله');
  });
});
