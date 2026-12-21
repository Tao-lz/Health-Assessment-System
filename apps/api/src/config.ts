import path from 'node:path';
import process from 'node:process';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '..', '..', '.env') });

const optionalBooleanFromEnv = z
  .string()
  .optional()
  .transform((value) =>
    value === undefined ? undefined : value.toLowerCase() === 'true',
  );

const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z
    .string()
    .default('postgres://health:health@localhost:5432/health'),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default('0.0.0.0'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  SESSION_COOKIE_NAME: z.string().default('health_session'),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(30),
  COOKIE_SECURE: optionalBooleanFromEnv,
  ENABLE_MOCK_PAY: optionalBooleanFromEnv,
  MOCK_SUBSCRIPTION_DAYS: z.coerce.number().int().positive().default(30),
  LOG_LEVEL: z.string().default('info'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(20).default(10),
  DB_IDLE_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  DB_CONNECTION_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().min(6).optional(),
  ADMIN_SESSION_TTL_HOURS: z.coerce.number().int().positive().default(12),
  ADMIN_SESSION_COOKIE_NAME: z.string().default('health_admin_session'),
});

const parsed = configSchema.parse(process.env);
const vercelOrigins = [
  process.env.VERCEL_URL,
  process.env.VERCEL_BRANCH_URL,
  process.env.VERCEL_PROJECT_PRODUCTION_URL,
]
  .filter((value): value is string => Boolean(value))
  .map((value) => `https://${value.replace(/^https?:\/\//, '')}`);

export const config = {
  nodeEnv: parsed.NODE_ENV,
  databaseUrl: parsed.DATABASE_URL,
  port: parsed.PORT,
  host: parsed.HOST,
  corsOrigins: [
    ...new Set([
      ...parsed.CORS_ORIGIN.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
      ...vercelOrigins,
    ]),
  ],
  sessionCookieName: parsed.SESSION_COOKIE_NAME,
  sessionTtlDays: parsed.SESSION_TTL_DAYS,
  cookieSecure: parsed.COOKIE_SECURE ?? parsed.NODE_ENV === 'production',
  enableMockPay: parsed.ENABLE_MOCK_PAY ?? parsed.NODE_ENV !== 'production',
  mockSubscriptionDays: parsed.MOCK_SUBSCRIPTION_DAYS,
  logLevel: parsed.LOG_LEVEL,
  dbPoolMax: parsed.DB_POOL_MAX,
  dbIdleTimeoutMs: parsed.DB_IDLE_TIMEOUT_MS,
  dbConnectionTimeoutMs: parsed.DB_CONNECTION_TIMEOUT_MS,
  adminEmail: parsed.ADMIN_EMAIL,
  adminPassword: parsed.ADMIN_PASSWORD,
  adminSessionTtlHours: parsed.ADMIN_SESSION_TTL_HOURS,
  adminSessionCookieName: parsed.ADMIN_SESSION_COOKIE_NAME,
};

export type AppConfig = typeof config;
