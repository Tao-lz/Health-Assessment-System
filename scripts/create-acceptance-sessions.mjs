import { randomUUID } from 'node:crypto';
import process from 'node:process';

const appUrl = (process.argv[2] ?? process.env.APP_URL ?? 'http://localhost:3000')
  .replace(/\/+$/, '');
const apiBase = `${appUrl}/api/v1`;

async function request(path, options = {}, cookie = '') {
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...options.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      `${options.method ?? 'GET'} ${path} failed with ${response.status}: ${JSON.stringify(payload)}`,
    );
  }
  return { response, payload };
}

function cookieFrom(response) {
  const header = response.headers.get('set-cookie');
  if (!header) throw new Error('The API response did not set a session cookie.');
  return header.split(';')[0];
}

async function createCompletedSession({ pay }) {
  const guestCall = await request('/sessions/guest', { method: 'POST' });
  const cookie = cookieFrom(guestCall.response);
  const userId = guestCall.payload.user.id;

  const draftCall = await request(
    '/assessments',
    { method: 'POST' },
    cookie,
  );
  const assessmentId = draftCall.payload.assessment.id;

  const steps = [
    [
      'profile',
      {
        sex: 'FEMALE',
        goal: 'LOSE_WEIGHT',
        planExperience: 'TRIED_NOT_SUSTAINED',
        focusAreas: ['STRESS', 'POSTURE'],
        expectedRevision: 0,
      },
    ],
    [
      'body',
      {
        ageYears: 32,
        heightCm: 165,
        weightKg: 70,
        targetWeightKg: 64,
        expectedRevision: 1,
      },
    ],
    [
      'activity',
      {
        exerciseDaysPerWeek: 3,
        strengthDaysPerWeek: 1,
        dailyStepsBand: 'MEDIUM',
        expectedRevision: 2,
      },
    ],
    [
      'lifestyle',
      {
        sleepHours: 6.5,
        sleepQuality: 'FAIR',
        stressLevel: 4,
        energyLevel: 'MEDIUM',
        smokingStatus: 'NEVER',
        alcoholFrequency: 'OCCASIONAL',
        expectedRevision: 3,
      },
    ],
    [
      'nutrition',
      {
        vegetableFruitLevel: 'LOW',
        sugaryDrinksPerWeek: 8,
        breakfastFrequency: 'SOMETIMES',
        proteinIntakeLevel: 'UNSURE',
        expectedRevision: 4,
      },
    ],
    [
      'health',
      {
        healthFlags: ['NONE'],
        expectedRevision: 5,
      },
    ],
  ];

  for (const [step, body] of steps) {
    await request(
      `/assessments/${assessmentId}/steps/${step}`,
      { method: 'PUT', body: JSON.stringify(body) },
      cookie,
    );
  }

  await request(
    `/assessments/${assessmentId}/submit`,
    { method: 'POST', body: JSON.stringify({ expectedRevision: 6 }) },
    cookie,
  );

  const previewCall = await request(
    `/assessments/${assessmentId}/result`,
    {},
    cookie,
  );

  if (pay) {
    await request(
      '/pay',
      {
        method: 'POST',
        headers: { 'Idempotency-Key': `acceptance-${randomUUID()}` },
        body: JSON.stringify({
          assessmentId,
          planCode: 'FULL_REPORT',
        }),
      },
      cookie,
    );
  }

  const finalResult = pay
    ? (
        await request(
          `/assessments/${assessmentId}/result`,
          {},
          cookie,
        )
      ).payload
    : previewCall.payload;
  const membership = (
    await request('/me/membership', {}, cookie)
  ).payload.account;

  return {
    sessionId: cookie,
    userId,
    assessmentId,
    resultUrl: `${appUrl}/result/${assessmentId}`,
    accessLevel: finalResult.accessLevel,
    membership,
  };
}

try {
  const [unpaid, paid] = [
    await createCompletedSession({ pay: false }),
    await createCompletedSession({ pay: true }),
  ];
  console.log(
    JSON.stringify(
      {
        appUrl,
        generatedAt: new Date().toISOString(),
        unpaid,
        paid,
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
