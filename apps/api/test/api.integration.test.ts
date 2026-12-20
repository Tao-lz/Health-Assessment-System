import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { config as defaultConfig } from '../src/config.js';

const databaseUrl = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('assessment API integration', () => {
  let app: FastifyInstance;
  let pool: Pool;

  beforeAll(async () => {
    pool = new Pool({ connectionString: databaseUrl });
    await pool.query(`
      TRUNCATE payments, subscriptions, assessment_results, assessments,
               user_sessions, admin_audit_logs, admin_sessions, admin_users, users
      RESTART IDENTITY CASCADE
    `);
    app = await buildApp({
      pool,
      logger: false,
      settings: {
        ...defaultConfig,
        nodeEnv: 'test',
        databaseUrl: databaseUrl!,
        enableMockPay: true,
        mockSubscriptionDays: 30,
        adminEmail: 'admin@test.local',
        adminPassword: 'integration-admin-password',
      },
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('persists progress, restores it, gates results and activates membership', async () => {
    const session = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions/guest',
    });
    expect(session.statusCode).toBe(201);
    const cookie = session.headers['set-cookie']?.toString().split(';')[0];
    expect(cookie).toContain('health_session=');
    const userId = session.json().user.id as string;

    const initial = await app.inject({
      method: 'GET',
      url: '/api/v1/assessments/current',
      headers: { cookie },
    });
    expect(initial.json()).toEqual({ assessment: null });

    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/assessments',
      headers: { cookie },
    });
    expect(created.statusCode).toBe(201);
    const assessmentId = created.json().assessment.id as string;
    expect(created.json().assessment.revision).toBe(0);

    const profile = await app.inject({
      method: 'PUT',
      url: `/api/v1/assessments/${assessmentId}/steps/profile`,
      headers: { cookie },
      payload: {
        sex: 'FEMALE',
        goal: 'LOSE_WEIGHT',
        planExperience: 'TRIED_NOT_SUSTAINED',
        focusAreas: ['STRESS', 'POSTURE'],
        expectedRevision: 0,
      },
    });
    expect(profile.statusCode).toBe(200);
    expect(profile.json().assessment.currentStep).toBe('BODY');

    const body = await app.inject({
      method: 'PUT',
      url: `/api/v1/assessments/${assessmentId}/steps/body`,
      headers: { cookie },
      payload: {
        ageYears: 32,
        heightCm: 165,
        weightKg: 70,
        targetWeightKg: 64,
        expectedRevision: 1,
      },
    });
    expect(body.statusCode).toBe(200);
    expect(body.json().assessment.progressPercent).toBe(33);

    const staleRevision = await app.inject({
      method: 'PUT',
      url: `/api/v1/assessments/${assessmentId}/steps/body`,
      headers: { cookie },
      payload: {
        ageYears: 33,
        heightCm: 165,
        weightKg: 70,
        targetWeightKg: 64,
        expectedRevision: 1,
      },
    });
    expect(staleRevision.statusCode).toBe(409);
    expect(staleRevision.json().error.code).toBe('REVISION_CONFLICT');

    const activity = await app.inject({
      method: 'PUT',
      url: `/api/v1/assessments/${assessmentId}/steps/activity`,
      headers: { cookie },
      payload: {
        exerciseDaysPerWeek: 3,
        strengthDaysPerWeek: 1,
        dailyStepsBand: 'MEDIUM',
        expectedRevision: 2,
      },
    });
    expect(activity.statusCode).toBe(200);
    expect(activity.json().assessment.currentStep).toBe('LIFESTYLE');
    expect(activity.json().assessment.completedSteps).toEqual([
      'PROFILE',
      'BODY',
      'ACTIVITY',
    ]);

    const lifestyle = await app.inject({
      method: 'PUT',
      url: `/api/v1/assessments/${assessmentId}/steps/lifestyle`,
      headers: { cookie },
      payload: {
        sleepHours: 6.5,
        sleepQuality: 'FAIR',
        stressLevel: 3,
        energyLevel: 'MEDIUM',
        smokingStatus: 'NEVER',
        alcoholFrequency: 'OCCASIONAL',
        expectedRevision: 3,
      },
    });
    expect(lifestyle.statusCode).toBe(200);
    expect(lifestyle.json().assessment.currentStep).toBe('NUTRITION');

    const nutrition = await app.inject({
      method: 'PUT',
      url: `/api/v1/assessments/${assessmentId}/steps/nutrition`,
      headers: { cookie },
      payload: {
        vegetableFruitLevel: 'LOW',
        sugaryDrinksPerWeek: 9,
        breakfastFrequency: 'SOMETIMES',
        proteinIntakeLevel: 'UNSURE',
        expectedRevision: 4,
      },
    });
    expect(nutrition.statusCode).toBe(200);
    expect(nutrition.json().assessment.currentStep).toBe('HEALTH');

    const health = await app.inject({
      method: 'PUT',
      url: `/api/v1/assessments/${assessmentId}/steps/health`,
      headers: { cookie },
      payload: {
        healthFlags: ['NONE'],
        expectedRevision: 5,
      },
    });
    expect(health.statusCode).toBe(200);
    expect(health.json().assessment.currentStep).toBe('REVIEW');
    expect(health.json().assessment.progressPercent).toBe(100);

    // A new request with the same browser cookie simulates reopening the page.
    const restored = await app.inject({
      method: 'GET',
      url: '/api/v1/assessments/current',
      headers: { cookie },
    });
    expect(restored.json().assessment).toMatchObject({
      id: assessmentId,
      currentStep: 'REVIEW',
      data: {
        weightKg: 70,
        exerciseDaysPerWeek: 3,
        strengthDaysPerWeek: 1,
        sleepHours: 6.5,
        sugaryDrinksPerWeek: 9,
        healthFlags: ['NONE'],
      },
    });

    const secondSession = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions/guest',
    });
    const secondCookie = secondSession.headers['set-cookie']?.toString().split(';')[0];
    const foreignRead = await app.inject({
      method: 'GET',
      url: `/api/v1/assessments/${assessmentId}`,
      headers: { cookie: secondCookie },
    });
    expect(foreignRead.statusCode).toBe(404);

    const submitted = await app.inject({
      method: 'POST',
      url: `/api/v1/assessments/${assessmentId}/submit`,
      headers: { cookie },
      payload: { expectedRevision: 6 },
    });
    expect(submitted.statusCode).toBe(200);
    expect(submitted.json().assessment.status).toBe('COMPLETED');
    expect(submitted.json().presented.accessLevel).toBe('PREVIEW');
    expect(submitted.json().presented.result.forecastCurve).toBeNull();

    const preview = await app.inject({
      method: 'GET',
      url: `/api/v1/assessments/${assessmentId}/result`,
      headers: { cookie },
    });
    expect(preview.statusCode).toBe(200);
    expect(preview.headers['cache-control']).toBe('private, no-store');
    expect(preview.json()).toMatchObject({
      accessLevel: 'PREVIEW',
      result: {
        bmi: 25.7,
        recommendedIntake: null,
        estimatedTargetDate: null,
        forecastCurve: null,
        dimensionScores: null,
        recommendations: null,
      },
      paywall: {
        required: true,
        planCode: 'FULL_REPORT',
      },
    });

    const paymentPayload = {
      assessmentId,
      planCode: 'FULL_REPORT',
    };
    const payment = await app.inject({
      method: 'POST',
      url: '/api/v1/pay',
      headers: {
        cookie,
        'idempotency-key': 'integration-payment-key-001',
      },
      payload: paymentPayload,
    });
    expect(payment.statusCode).toBe(200);
    expect(payment.json().subscription.status).toBe('ACTIVE');

    const paymentRetry = await app.inject({
      method: 'POST',
      url: '/api/v1/payments/mock/confirm',
      headers: {
        cookie,
        'idempotency-key': 'integration-payment-key-001',
      },
      payload: paymentPayload,
    });
    expect(paymentRetry.statusCode).toBe(200);
    expect(paymentRetry.json().payment.id).toBe(payment.json().payment.id);

    const paymentCount = await pool.query<{ count: string }>(
      'SELECT count(*) FROM payments',
    );
    expect(Number(paymentCount.rows[0]?.count)).toBe(1);

    const full = await app.inject({
      method: 'GET',
      url: `/api/v1/assessments/${assessmentId}/result`,
      headers: { cookie },
    });
    expect(full.statusCode).toBe(200);
    expect(full.json()).toMatchObject({
      accessLevel: 'FULL',
      result: {
        bmi: 25.7,
        recommendedIntake: {
          minKcal: expect.any(Number),
          maxKcal: expect.any(Number),
        },
        estimatedTargetDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      },
      paywall: {
        required: false,
      },
    });
    expect(full.json().result.forecastCurve.length).toBeGreaterThan(2);
    expect(full.json().result.dimensionScores.activity).toEqual(expect.any(Number));
    expect(full.json().result.recommendations.length).toBeGreaterThan(3);
    expect(
      full
        .json()
        .result.recommendations.map((item: { code: string }) => item.code),
    ).toContain(
      'REDUCE_SUGARY_DRINKS',
    );

    const deniedAdminAccess = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/users',
      headers: { cookie },
    });
    expect(deniedAdminAccess.statusCode).toBe(401);

    const adminLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/auth/login',
      payload: {
        email: 'admin@test.local',
        password: 'integration-admin-password',
      },
    });
    expect(adminLogin.statusCode).toBe(200);
    const adminCookie = adminLogin.headers['set-cookie']
      ?.toString()
      .split(';')[0];
    expect(adminCookie).toContain('health_admin_session=');

    const managedUsers = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/users?query=${userId}`,
      headers: { cookie: adminCookie },
    });
    expect(managedUsers.statusCode).toBe(200);
    expect(managedUsers.json().users[0]).toMatchObject({
      id: userId,
      subscription: {
        status: 'ACTIVE',
      },
    });

    const cancelMembership = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/users/${userId}/subscription`,
      headers: { cookie: adminCookie },
      payload: {
        status: 'CANCELLED',
        reason: 'integration test cancellation',
      },
    });
    expect(cancelMembership.statusCode).toBe(200);

    const previewAfterCancel = await app.inject({
      method: 'GET',
      url: `/api/v1/assessments/${assessmentId}/result`,
      headers: { cookie },
    });
    expect(previewAfterCancel.json().accessLevel).toBe('PREVIEW');

    const reactivateMembership = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/users/${userId}/subscription`,
      headers: { cookie: adminCookie },
      payload: {
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
        reason: 'integration test manual grant',
      },
    });
    expect(reactivateMembership.statusCode).toBe(200);

    const fullAfterGrant = await app.inject({
      method: 'GET',
      url: `/api/v1/assessments/${assessmentId}/result`,
      headers: { cookie },
    });
    expect(fullAfterGrant.json().accessLevel).toBe('FULL');

    const auditLogs = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/audit-logs?limit=10',
      headers: { cookie: adminCookie },
    });
    expect(auditLogs.statusCode).toBe(200);
    expect(auditLogs.json().logs).toHaveLength(2);

    const noDraft = await app.inject({
      method: 'GET',
      url: '/api/v1/assessments/current',
      headers: { cookie },
    });
    expect(noDraft.json()).toEqual({ assessment: null });
  });
});
