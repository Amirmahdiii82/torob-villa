import { z } from 'zod';

const envSchema = z.object({
  APP_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.string().optional().default(''),
  REDIS_URL: z.string().optional().default(''),
  SNAPSHOT_PATH: z.string().default('../../data/snapshots/kordan_canonical.json'),
  OSM_CORRIDOR_PATH: z.string().default('../../data/osm/kordan_corridor_ways.geojson'),
  LLM_API_BASE_URL: z.string().optional().default(''),
  LLM_API_KEY: z.string().optional().default(''),
  LLM_MODEL: z.string().default('gemini-2.5-flash'),
  LLM_TIMEOUT_MS: z.coerce.number().int().min(100).max(15_000).default(1800),
});

export type AppConfig = z.infer<typeof envSchema>;

let cachedConfig: AppConfig | null = null;

export function loadAppConfig(override?: Record<string, string | undefined>): AppConfig {
  if (!override && cachedConfig) {
    return cachedConfig;
  }
  const parsed = envSchema.parse(override ?? process.env);
  if (!override) {
    cachedConfig = parsed;
  }
  return parsed;
}
