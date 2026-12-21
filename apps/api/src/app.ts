import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { Pool } from 'pg';
import { z, ZodError, type ZodType } from 'zod';
import { createAdminAuthenticator, createAuthenticator } from './auth.js';
import { config as defaultConfig, type AppConfig } from './config.js';
import { AppError } from './lib/errors.js';
import { AssessmentService, type StepInput } from './services/assessment-service.js';
import { AdminService } from './services/admin-service.js';
import { PaymentService } from './services/payment-service.js';
import { SessionService } from './services/session-service.js';

const profileSchema = z
  .object({
    sex: z.enum(['MALE', 'FEMALE', 'UNSPECIFIED']),
    goal: z.enum(['LOSE_WEIGHT', 'MAINTAIN', 'GAIN_WEIGHT']),
    planExperience: z.enum([
      'NONE',
      'TRIED_NOT_SUSTAINED',
      'CURRENTLY_CONSISTENT',
    ]),
    focusAreas: z
      .array(
        z.enum([
          'NONE',
          'STRENGTH',
          'POSTURE',
          'STRESS',
          'FLEXIBILITY',
          'ENERGY',
        ]),
      )
      .min(1)
      .max(6)
      .refine((areas) => new Set(areas).size === areas.length, '改善目标不能重复')
      .refine(
        (areas) => !(areas.includes('NONE') && areas.length > 1),
        '“没有其他目标”不能与其他选项同时选择',
      ),
    expectedRevision: z.number().int().min(0),
  })
  .strict();

const bodySchema = z
  .object({
    ageYears: z.number().int().min(18).max(100),
    heightCm: z.number().min(100).max(250),
    weightKg: z.number().min(30).max(350),
    targetWeightKg: z.number().min(30).max(350),
    expectedRevision: z.number().int().min(0),
  })
  .strict();

const activitySchema = z
  .object({
    exerciseDaysPerWeek: z.number().int().min(0).max(7),
    strengthDaysPerWeek: z.number().int().min(0).max(7),
    dailyStepsBand: z.enum(['LOW', 'MEDIUM', 'HIGH']),
    expectedRevision: z.number().int().min(0),
  })
  .strict();

const lifestyleSchema = z
  .object({
    sleepHours: z.number().min(3).max(14),
    sleepQuality: z.enum(['POOR', 'FAIR', 'GOOD']),
    stressLevel: z.number().int().min(1).max(5),
    energyLevel: z.enum(['LOW', 'MEDIUM', 'HIGH']),
    smokingStatus: z.enum(['NEVER', 'OCCASIONAL', 'DAILY']),
    alcoholFrequency: z.enum(['NEVER', 'OCCASIONAL', 'WEEKLY', 'DAILY']),
    expectedRevision: z.number().int().min(0),
  })
  .strict();

const nutritionSchema = z
  .object({
    vegetableFruitLevel: z.enum(['LOW', 'MEDIUM', 'HIGH']),
    sugaryDrinksPerWeek: z.number().int().min(0).max(21),
    breakfastFrequency: z.enum(['NEVER', 'SOMETIMES', 'USUALLY', 'DAILY']),
    proteinIntakeLevel: z.enum(['LOW', 'ADEQUATE', 'HIGH', 'UNSURE']),
    expectedRevision: z.number().int().min(0),
  })
  .strict();

const healthFlagSchema = z.enum([
  'NONE',
  'PREGNANCY_OR_BREASTFEEDING',
  'CHRONIC_DISEASE',
  'EATING_DISORDER_HISTORY',
  'ON_MEDICATION',
  'RECENT_SURGERY',
]);

const healthSchema = z
  .object({
    healthFlags: z
      .array(healthFlagSchema)
      .min(1)
      .max(6)
      .refine((flags) => new Set(flags).size === flags.length, '健康选项不能重复')
      .refine(
        (flags) => !(flags.includes('NONE') && flags.length > 1),
        '“以上都没有”不能与其他选项同时选择',
      ),
    expectedRevision: z.number().int().min(0),
  })
  .strict();

const submitSchema = z
  .object({
    expectedRevision: z.number().int().min(0),
  })
  .strict();

const paymentSchema = z
  .object({
    assessmentId: z.uuid(),
    planCode: z.literal('FULL_REPORT'),
  })
  .strict();

const adminLoginSchema = z
  .object({
    email: z.string().email().max(200),
    password: z.string().min(6).max(200),
  })
  .strict();

const adminUsersQuerySchema = z.object({
  query: z.string().trim().max(64).optional().default(''),
  status: z
    .enum(['ALL', 'ACTIVE', 'INACTIVE', 'EXPIRED', 'CANCELLED'])
    .optional()
    .default('ALL'),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).optional().default(20),
});

const adminAuditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

const adminSubscriptionSchema = z
  .object({
    status: z.enum(['ACTIVE', 'INACTIVE', 'EXPIRED', 'CANCELLED']),
    startsAt: z
      .string()
      .refine((value) => !Number.isNaN(Date.parse(value)), '开始时间格式不正确')
      .transform((value) => new Date(value))
      .optional(),
    expiresAt: z
      .string()
      .refine((value) => !Number.isNaN(Date.parse(value)), '到期时间格式不正确')
      .transform((value) => new Date(value))
      .optional(),
    reason: z.string().trim().min(2).max(200),
  })
  .strict();

const idParamsSchema = z.object({
  id: z.uuid(),
});

const adminUserParamsSchema = z.object({
  userId: z.uuid(),
});

const stepParamsSchema = z.object({
  id: z.uuid(),
  step: z.enum([
    'profile',
    'body',
    'activity',
    'lifestyle',
    'nutrition',
    'health',
  ]),
});

function parse<T>(schema: ZodType<T>, value: unknown, message = '请求数据格式不正确。') {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      message,
      z.treeifyError(result.error),
    );
  }
  return result.data;
}

function getHeaderValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0];
  return value;
}

export interface BuildAppOptions {
  pool?: Pool;
  settings?: AppConfig;
  logger?: boolean;
}

export async function buildApp(options: BuildAppOptions = {}) {
  const settings = options.settings ?? defaultConfig;
  const ownsPool = !options.pool;
  const pool =
    options.pool ??
    new Pool({
      connectionString: settings.databaseUrl,
      max: settings.dbPoolMax,
      idleTimeoutMillis: settings.dbIdleTimeoutMs,
      connectionTimeoutMillis: settings.dbConnectionTimeoutMs,
    });

  const app = Fastify({
    logger:
      options.logger === false
        ? false
        : {
            level: settings.logLevel,
          },
    trustProxy: settings.nodeEnv === 'production',
    bodyLimit: 64 * 1024,
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
  });
  await app.register(cors, {
    origin: settings.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'OPTIONS'],
  });
  await app.register(cookie);
  await app.register(rateLimit, {
    max: 300,
    timeWindow: '1 minute',
  });

  const sessions = new SessionService(pool, settings);
  const assessments = new AssessmentService(pool);
  const payments = new PaymentService(pool, settings);
  const admins = new AdminService(pool, settings);
  const authenticate = createAuthenticator(sessions, settings);
  const authenticateAdmin = createAdminAuthenticator(admins, settings);
  await admins.bootstrap(settings.adminEmail, settings.adminPassword);

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      });
    }

    if (error instanceof ZodError) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: '请求数据格式不正确。',
          details: z.treeifyError(error),
        },
      });
    }

    if (
      typeof error === 'object' &&
      error !== null &&
      'statusCode' in error &&
      typeof error.statusCode === 'number' &&
      error.statusCode >= 400 &&
      error.statusCode < 500
    ) {
      return reply.code(error.statusCode).send({
        error: {
          code: 'BAD_REQUEST',
          message: '请求内容无法解析。',
        },
      });
    }

    request.log.error({ err: error }, 'Unhandled request error');
    return reply.code(500).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: '服务暂时不可用，请稍后重试。',
      },
    });
  });

  app.get('/api/v1/health', async (_request, reply) => {
    await pool.query('SELECT 1');
    return reply.send({ status: 'ok', service: 'health-assessment-api' });
  });

  app.post('/api/v1/sessions/guest', async (request, reply) => {
    const existingToken = request.cookies[settings.sessionCookieName];
    const existing = await sessions.find(existingToken);

    if (existing) {
      return reply.send({
        user: {
          id: existing.userId,
          type: existing.userType,
        },
        expiresAt: existing.expiresAt.toISOString(),
      });
    }

    const created = await sessions.createGuest();
    reply.setCookie(settings.sessionCookieName, created.token, {
      path: '/',
      httpOnly: true,
      secure: settings.cookieSecure,
      sameSite: 'lax',
      maxAge: settings.sessionTtlDays * 24 * 60 * 60,
    });

    return reply.code(201).send({
      user: {
        id: created.userId,
        type: created.userType,
      },
      expiresAt: created.expiresAt.toISOString(),
    });
  });

  app.post(
    '/api/v1/admin/auth/login',
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
      const body = parse(adminLoginSchema, request.body);
      const loggedIn = await admins.login(body.email, body.password);
      reply.setCookie(settings.adminSessionCookieName, loggedIn.token, {
        path: '/api/v1/admin',
        httpOnly: true,
        secure: settings.cookieSecure,
        sameSite: 'strict',
        maxAge: settings.adminSessionTtlHours * 60 * 60,
      });
      return reply.send({
        admin: loggedIn.admin,
        expiresAt: loggedIn.expiresAt.toISOString(),
      });
    },
  );

  app.get(
    '/api/v1/admin/auth/me',
    { preHandler: authenticateAdmin },
    async (request, reply) => reply.send({ admin: request.admin }),
  );

  app.post(
    '/api/v1/admin/auth/logout',
    { preHandler: authenticateAdmin },
    async (request, reply) => {
      await admins.logout(request.cookies[settings.adminSessionCookieName]);
      reply.clearCookie(settings.adminSessionCookieName, {
        path: '/api/v1/admin',
      });
      return reply.send({ success: true });
    },
  );

  app.get(
    '/api/v1/admin/users',
    { preHandler: authenticateAdmin },
    async (request, reply) => {
      const query = parse(adminUsersQuerySchema, request.query);
      const result = await admins.listUsers(query);
      return reply.send(result);
    },
  );

  app.patch(
    '/api/v1/admin/users/:userId/subscription',
    { preHandler: authenticateAdmin },
    async (request, reply) => {
      const { userId } = parse(adminUserParamsSchema, request.params);
      const body = parse(adminSubscriptionSchema, request.body);
      const input = {
        status: body.status,
        reason: body.reason,
        ...(body.startsAt ? { startsAt: body.startsAt } : {}),
        ...(body.expiresAt ? { expiresAt: body.expiresAt } : {}),
      };
      const result = await admins.updateSubscription(
        request.admin,
        userId,
        input,
      );
      return reply.send(result);
    },
  );

  app.get(
    '/api/v1/admin/audit-logs',
    { preHandler: authenticateAdmin },
    async (request, reply) => {
      const { limit } = parse(adminAuditQuerySchema, request.query);
      const logs = await admins.listAuditLogs(limit);
      return reply.send({ logs });
    },
  );

  app.get(
    '/api/v1/assessments/current',
    { preHandler: authenticate },
    async (request, reply) => {
      const assessment = await assessments.getCurrentDraft(request.auth.userId);
      return reply.send({ assessment });
    },
  );

  app.get(
    '/api/v1/me/membership',
    { preHandler: authenticate },
    async (request, reply) => {
      const account = await assessments.getCurrentAccount(
        request.auth.userId,
        request.auth.userType,
      );
      reply.header('Cache-Control', 'private, no-store');
      return reply.send({ account });
    },
  );

  app.post(
    '/api/v1/assessments',
    { preHandler: authenticate },
    async (request, reply) => {
      const assessment = await assessments.createDraft(request.auth.userId);
      return reply.code(201).send({ assessment });
    },
  );

  app.get(
    '/api/v1/assessments/:id',
    { preHandler: authenticate },
    async (request, reply) => {
      const { id } = parse(idParamsSchema, request.params);
      const assessment = await assessments.getAssessment(request.auth.userId, id);
      return reply.send({ assessment });
    },
  );

  app.put(
    '/api/v1/assessments/:id/steps/:step',
    { preHandler: authenticate },
    async (request, reply) => {
      const { id, step } = parse(stepParamsSchema, request.params);
      let input: StepInput;
      let expectedRevision: number;

      if (step === 'profile') {
        const parsed = parse(profileSchema, request.body);
        input = {
          step: 'PROFILE',
          sex: parsed.sex,
          goal: parsed.goal,
          planExperience: parsed.planExperience,
          focusAreas: parsed.focusAreas,
        };
        expectedRevision = parsed.expectedRevision;
      } else if (step === 'body') {
        const parsed = parse(bodySchema, request.body);
        input = {
          step: 'BODY',
          ageYears: parsed.ageYears,
          heightCm: parsed.heightCm,
          weightKg: parsed.weightKg,
          targetWeightKg: parsed.targetWeightKg,
        };
        expectedRevision = parsed.expectedRevision;
      } else if (step === 'activity') {
        const parsed = parse(activitySchema, request.body);
        input = {
          step: 'ACTIVITY',
          exerciseDaysPerWeek: parsed.exerciseDaysPerWeek,
          strengthDaysPerWeek: parsed.strengthDaysPerWeek,
          dailyStepsBand: parsed.dailyStepsBand,
        };
        expectedRevision = parsed.expectedRevision;
      } else if (step === 'lifestyle') {
        const parsed = parse(lifestyleSchema, request.body);
        input = {
          step: 'LIFESTYLE',
          sleepHours: parsed.sleepHours,
          sleepQuality: parsed.sleepQuality,
          stressLevel: parsed.stressLevel,
          energyLevel: parsed.energyLevel,
          smokingStatus: parsed.smokingStatus,
          alcoholFrequency: parsed.alcoholFrequency,
        };
        expectedRevision = parsed.expectedRevision;
      } else if (step === 'nutrition') {
        const parsed = parse(nutritionSchema, request.body);
        input = {
          step: 'NUTRITION',
          vegetableFruitLevel: parsed.vegetableFruitLevel,
          sugaryDrinksPerWeek: parsed.sugaryDrinksPerWeek,
          breakfastFrequency: parsed.breakfastFrequency,
          proteinIntakeLevel: parsed.proteinIntakeLevel,
        };
        expectedRevision = parsed.expectedRevision;
      } else {
        const parsed = parse(healthSchema, request.body);
        input = {
          step: 'HEALTH',
          healthFlags: parsed.healthFlags,
        };
        expectedRevision = parsed.expectedRevision;
      }

      const assessment = await assessments.saveStep(
        request.auth.userId,
        id,
        input,
        expectedRevision,
      );
      return reply.send({ assessment });
    },
  );

  app.post(
    '/api/v1/assessments/:id/submit',
    { preHandler: authenticate },
    async (request, reply) => {
      const { id } = parse(idParamsSchema, request.params);
      const { expectedRevision } = parse(submitSchema, request.body);
      const submitted = await assessments.submit(
        request.auth.userId,
        id,
        expectedRevision,
      );
      return reply.send(submitted);
    },
  );

  app.get(
    '/api/v1/assessments/:id/result',
    { preHandler: authenticate },
    async (request, reply) => {
      const { id } = parse(idParamsSchema, request.params);
      const presented = await assessments.getResult(request.auth.userId, id);
      reply.header('Cache-Control', 'private, no-store');
      return reply.send(presented);
    },
  );

  const confirmPayment = async (
    request: FastifyRequest,
    reply: FastifyReply,
  ) => {
    const body = parse(paymentSchema, request.body);
    const rawKey = getHeaderValue(request.headers['idempotency-key']);
    const idempotencyKey = rawKey?.trim() || randomUUID();

    if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
      throw new AppError(
        400,
        'INVALID_IDEMPOTENCY_KEY',
        'Idempotency-Key 长度必须在 8 到 128 个字符之间。',
      );
    }

    const result = await payments.confirmMockPayment(
      request.auth.userId,
      body.assessmentId,
      body.planCode,
      idempotencyKey,
    );
    reply.header('Idempotency-Key', idempotencyKey);
    return reply.send(result);
  };

  app.post(
    '/api/v1/pay',
    { preHandler: authenticate },
    confirmPayment,
  );
  app.post(
    '/api/v1/payments/mock/confirm',
    { preHandler: authenticate },
    confirmPayment,
  );

  app.setNotFoundHandler((_request, reply) => {
    reply.code(404).send({
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: '请求的接口不存在。',
      },
    });
  });

  if (ownsPool) {
    app.addHook('onClose', async () => {
      await pool.end();
    });
  }

  return app;
}
