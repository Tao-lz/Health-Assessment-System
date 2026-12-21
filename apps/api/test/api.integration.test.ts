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

  async function createGuestDraft() {
    const session = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions/guest',
    });
    const cookie = session.headers['set-cookie']?.toString().split(';')[0]!;
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/assessments',
      headers: { cookie },
    });
    return {
      cookie,
      userId: session.json().user.id as string,
      assessmentId: created.json().assessment.id as string,
    };
  }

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
    expect(submitted.json().presented.result).not.toHaveProperty('forecastCurve');

    // Repeated submission returns the existing result instead of creating another one.
    const duplicateSubmit = await app.inject({
      method: 'POST',
      url: `/api/v1/assessments/${assessmentId}/submit`,
      headers: { cookie },
      payload: { expectedRevision: 0 },
    });
    expect(duplicateSubmit.statusCode).toBe(200);
    const resultCount = await pool.query<{ count: string }>(
      'SELECT count(*) FROM assessment_results WHERE assessment_id = $1',
      [assessmentId],
    );
    expect(Number(resultCount.rows[0]?.count)).toBe(1);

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
      },
      paywall: {
        required: true,
        planCode: 'FULL_REPORT',
      },
    });
    expect(Object.keys(preview.json().result).sort()).toEqual(
      ['bmi', 'bmiCategory', 'goal', 'warnings'].sort(),
    );
    expect(preview.body).not.toContain('recommendedIntake');
    expect(preview.body).not.toContain('estimatedTargetDate');
    expect(preview.body).not.toContain('forecastCurve');
    expect(preview.body).not.toContain('bmrKcal');
    expect(preview.body).not.toContain('tdeeKcal');
    expect(preview.body).not.toContain('dimensionScores');
    expect(preview.body).not.toContain('recommendations');

    const membershipBeforePayment = await app.inject({
      method: 'GET',
      url: '/api/v1/me/membership',
      headers: { cookie },
    });
    expect(membershipBeforePayment.statusCode).toBe(200);
    expect(membershipBeforePayment.json().account).toMatchObject({
      userId,
      userType: 'GUEST',
      subscription: {
        isActive: false,
        status: 'INACTIVE',
        planCode: null,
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

    const membershipAfterPayment = await app.inject({
      method: 'GET',
      url: '/api/v1/me/membership',
      headers: { cookie },
    });
    expect(membershipAfterPayment.json().account).toMatchObject({
      userId,
      subscription: {
        isActive: true,
        status: 'ACTIVE',
        planCode: 'FULL_REPORT',
      },
    });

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
    const membershipAfterCancel = await app.inject({
      method: 'GET',
      url: '/api/v1/me/membership',
      headers: { cookie },
    });
    expect(membershipAfterCancel.json().account.subscription).toMatchObject({
      isActive: false,
      status: 'CANCELLED',
    });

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
    const membershipAfterGrant = await app.inject({
      method: 'GET',
      url: '/api/v1/me/membership',
      headers: { cookie },
    });
    expect(membershipAfterGrant.json().account.subscription.isActive).toBe(true);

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

    const anonymousMembership = await app.inject({
      method: 'GET',
      url: '/api/v1/me/membership',
    });
    expect(anonymousMembership.statusCode).toBe(401);
  });

  it('handles out-of-order steps, stale duplicates and incomplete submission safely', async () => {
    const { cookie, assessmentId, userId } = await createGuestDraft();

    const earlySubmit = await app.inject({
      method: 'POST',
      url: `/api/v1/assessments/${assessmentId}/submit`,
      headers: { cookie },
      payload: { expectedRevision: 0 },
    });
    expect(earlySubmit.statusCode).toBe(409);
    expect(earlySubmit.json().error.code).toBe('ASSESSMENT_INCOMPLETE');

    const activityPayload = {
      exerciseDaysPerWeek: 2,
      strengthDaysPerWeek: 1,
      dailyStepsBand: 'LOW',
      expectedRevision: 0,
    };
    const activityFirst = await app.inject({
      method: 'PUT',
      url: `/api/v1/assessments/${assessmentId}/steps/activity`,
      headers: { cookie },
      payload: activityPayload,
    });
    expect(activityFirst.statusCode).toBe(200);
    expect(activityFirst.json().assessment).toMatchObject({
      currentStep: 'PROFILE',
      completedSteps: ['ACTIVITY'],
      progressPercent: 17,
      revision: 1,
    });

    const staleDuplicate = await app.inject({
      method: 'PUT',
      url: `/api/v1/assessments/${assessmentId}/steps/activity`,
      headers: { cookie },
      payload: activityPayload,
    });
    expect(staleDuplicate.statusCode).toBe(409);
    expect(staleDuplicate.json().error.code).toBe('REVISION_CONFLICT');

    const idempotentReplacement = await app.inject({
      method: 'PUT',
      url: `/api/v1/assessments/${assessmentId}/steps/activity`,
      headers: { cookie },
      payload: { ...activityPayload, expectedRevision: 1 },
    });
    expect(idempotentReplacement.statusCode).toBe(200);
    expect(idempotentReplacement.json().assessment.revision).toBe(2);
    expect(idempotentReplacement.json().assessment.completedSteps).toEqual([
      'ACTIVITY',
    ]);

    const stillIncomplete = await app.inject({
      method: 'POST',
      url: `/api/v1/assessments/${assessmentId}/submit`,
      headers: { cookie },
      payload: { expectedRevision: 2 },
    });
    expect(stillIncomplete.statusCode).toBe(409);

    const assessmentCount = await pool.query<{ count: string }>(
      'SELECT count(*) FROM assessments WHERE user_id = $1',
      [userId],
    );
    expect(Number(assessmentCount.rows[0]?.count)).toBe(1);
  });

  it('allows only one writer when concurrent requests use the same revision', async () => {
    const { cookie, assessmentId } = await createGuestDraft();
    const payload = (sex: 'MALE' | 'FEMALE') => ({
      sex,
      goal: 'MAINTAIN',
      planExperience: 'NONE',
      focusAreas: ['NONE'],
      expectedRevision: 0,
    });

    const responses = await Promise.all([
      app.inject({
        method: 'PUT',
        url: `/api/v1/assessments/${assessmentId}/steps/profile`,
        headers: { cookie },
        payload: payload('FEMALE'),
      }),
      app.inject({
        method: 'PUT',
        url: `/api/v1/assessments/${assessmentId}/steps/profile`,
        headers: { cookie },
        payload: payload('MALE'),
      }),
    ]);

    expect(responses.map((response) => response.statusCode).sort()).toEqual([
      200, 409,
    ]);
    expect(
      responses.find((response) => response.statusCode === 409)?.json().error
        .code,
    ).toBe('REVISION_CONFLICT');

    const stored = await pool.query<{ revision: number; sex: string }>(
      'SELECT revision, sex FROM assessments WHERE id = $1',
      [assessmentId],
    );
    expect(stored.rows[0]?.revision).toBe(1);
    expect(['MALE', 'FEMALE']).toContain(stored.rows[0]?.sex);
  });

  it('rejects out-of-range and injected input without partially changing the draft', async () => {
    const { cookie, assessmentId } = await createGuestDraft();
    const profile = {
      sex: 'FEMALE',
      goal: 'MAINTAIN',
      planExperience: 'NONE',
      focusAreas: ['NONE'],
      expectedRevision: 0,
    };
    const body = {
      ageYears: 30,
      heightCm: 165,
      weightKg: 60,
      targetWeightKg: 60,
      expectedRevision: 0,
    };
    const activity = {
      exerciseDaysPerWeek: 2,
      strengthDaysPerWeek: 1,
      dailyStepsBand: 'MEDIUM',
      expectedRevision: 0,
    };
    const lifestyle = {
      sleepHours: 7,
      sleepQuality: 'FAIR',
      stressLevel: 3,
      energyLevel: 'MEDIUM',
      smokingStatus: 'NEVER',
      alcoholFrequency: 'NEVER',
      expectedRevision: 0,
    };
    const nutrition = {
      vegetableFruitLevel: 'MEDIUM',
      sugaryDrinksPerWeek: 2,
      breakfastFrequency: 'USUALLY',
      proteinIntakeLevel: 'ADEQUATE',
      expectedRevision: 0,
    };
    const health = {
      healthFlags: ['NONE'],
      expectedRevision: 0,
    };

    const invalidRequests = [
      { step: 'profile', payload: { ...profile, sex: 'UNKNOWN' } },
      {
        step: 'profile',
        payload: { ...profile, focusAreas: ['NONE', 'STRESS'] },
      },
      { step: 'profile', payload: { ...profile, focusAreas: [] } },
      { step: 'body', payload: { ...body, ageYears: 17 } },
      { step: 'body', payload: { ...body, ageYears: '30 OR 1=1' } },
      { step: 'body', payload: { ...body, heightCm: 99 } },
      { step: 'body', payload: { ...body, heightCm: '165; DROP TABLE users;' } },
      { step: 'body', payload: { ...body, weightKg: 350.1 } },
      { step: 'body', payload: { ...body, weightKg: Number.NaN } },
      { step: 'body', payload: { ...body, targetWeightKg: 29 } },
      { step: 'body', payload: { ...body, isAdmin: true } },
      { step: 'activity', payload: { ...activity, strengthDaysPerWeek: 8 } },
      {
        step: 'activity',
        payload: { ...activity, dailyStepsBand: 'IMPOSSIBLE' },
      },
      { step: 'lifestyle', payload: { ...lifestyle, sleepHours: 2.5 } },
      { step: 'lifestyle', payload: { ...lifestyle, stressLevel: 6 } },
      { step: 'lifestyle', payload: { ...lifestyle, alcoholFrequency: 'HOURLY' } },
      { step: 'nutrition', payload: { ...nutrition, sugaryDrinksPerWeek: 22 } },
      { step: 'nutrition', payload: { ...nutrition, proteinIntakeLevel: 'MAX' } },
      {
        step: 'health',
        payload: { ...health, healthFlags: ['NONE', 'CHRONIC_DISEASE'] },
      },
      { step: 'health', payload: { ...health, healthFlags: [] } },
      { step: 'health', payload: { ...health, healthFlags: ['ON_MEDICATION', 'ON_MEDICATION'] } },
    ];

    for (const request of invalidRequests) {
      const response = await app.inject({
        method: 'PUT',
        url: `/api/v1/assessments/${assessmentId}/steps/${request.step}`,
        headers: { cookie },
        payload: request.payload,
      });
      expect(response.statusCode, `${request.step}: ${response.body}`).toBe(400);
      expect(response.json().error.code).toBe('VALIDATION_ERROR');
    }

    const invalidStep = await app.inject({
      method: 'PUT',
      url: `/api/v1/assessments/${assessmentId}/steps/admin`,
      headers: { cookie },
      payload: { expectedRevision: 0 },
    });
    expect(invalidStep.statusCode).toBe(400);

    const untouched = await app.inject({
      method: 'GET',
      url: `/api/v1/assessments/${assessmentId}`,
      headers: { cookie },
    });
    expect(untouched.statusCode).toBe(200);
    expect(untouched.json().assessment).toMatchObject({
      revision: 0,
      currentStep: 'PROFILE',
      progressPercent: 0,
      completedSteps: [],
      data: {
        sex: null,
        ageYears: null,
        heightCm: null,
        weightKg: null,
        exerciseDaysPerWeek: null,
        healthFlags: [],
      },
    });

    const usersTable = await pool.query<{ exists: boolean }>(
      `SELECT to_regclass('public.users') IS NOT NULL AS exists`,
    );
    expect(usersTable.rows[0]?.exists).toBe(true);
  });
});
