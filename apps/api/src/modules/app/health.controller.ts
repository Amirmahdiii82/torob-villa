import { Controller, Get, Inject, Optional, ServiceUnavailableException } from '@nestjs/common';

export interface HealthProbeDeps {
  checkDatabase: () => Promise<{
    ok: boolean;
    mode?: 'up' | 'snapshot-mode';
    postgisVersion?: string;
    error?: string;
  }>;
  checkRedis: () => Promise<{ ok: boolean; mode?: 'up' | 'in-memory-fallback'; error?: string }>;
}

export const HEALTH_PROBE_DEPS = Symbol('HEALTH_PROBE_DEPS');

const DEFAULT_DEPS: HealthProbeDeps = {
  checkDatabase: async () => ({ ok: true, mode: 'snapshot-mode', postgisVersion: 'snapshot-mode' }),
  checkRedis: async () => ({ ok: true, mode: 'in-memory-fallback' }),
};

@Controller('health')
export class HealthController {
  private readonly deps: HealthProbeDeps;

  constructor(@Optional() @Inject(HEALTH_PROBE_DEPS) deps?: HealthProbeDeps) {
    this.deps = deps ?? DEFAULT_DEPS;
  }

  @Get()
  async liveness() {
    const [db, redis] = await Promise.all([this.deps.checkDatabase(), this.deps.checkRedis()]);
    const healthy = db.ok && redis.ok;

    return {
      status: healthy ? 'ok' : 'degraded',
      checks: {
        database: db.ok ? (db.mode ?? 'up') : 'down',
        postgis: db.postgisVersion ?? 'unavailable',
        redis: redis.ok ? (redis.mode ?? 'up') : 'down',
      },
    };
  }

  @Get('ready')
  async readiness() {
    const [db, redis] = await Promise.all([this.deps.checkDatabase(), this.deps.checkRedis()]);
    if (!db.ok) {
      throw new ServiceUnavailableException('Database unavailable');
    }
    return {
      status: 'ok',
      checks: {
        database: db.mode ?? 'up',
        postgis: db.postgisVersion ?? 'snapshot-mode',
        redis: redis.ok ? (redis.mode ?? 'up') : 'in-memory-fallback',
      },
    };
  }
}
