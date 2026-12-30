import { describe, expect, it } from 'vitest';

import { HealthController } from '#modules/app/health.controller.js';

describe('HealthController', () => {
  it('reports ok liveness when database and postgis probes succeed', async () => {
    const controller = new HealthController({
      checkDatabase: async () => ({ ok: true, postgisVersion: '3.7 USE_GEOS=1' }),
      checkRedis: async () => ({ ok: true }),
    });

    const live = await controller.liveness();
    expect(live.status).toBe('ok');
    expect(live.checks.postgis).toBe('3.7 USE_GEOS=1');

    const ready = await controller.readiness();
    expect(ready.status).toBe('ok');
  });

  it('reports degraded on liveness and throws 503 on readiness when database is down', async () => {
    const controller = new HealthController({
      checkDatabase: async () => ({ ok: false, error: 'connection refused' }),
      checkRedis: async () => ({ ok: true }),
    });

    const live = await controller.liveness();
    expect(live.status).toBe('degraded');
    await expect(controller.readiness()).rejects.toThrow(/unavailable/i);
  });

  it('reports snapshot-mode honestly when live PostgreSQL and Redis are not configured', async () => {
    const controller = new HealthController();
    const live = await controller.liveness();
    expect(live.checks.database).toBe('snapshot-mode');
    expect(live.checks.redis).toBe('in-memory-fallback');
  });
});
