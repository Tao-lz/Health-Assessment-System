import type {
  AdminAuditLog,
  AdminPrincipal,
  AdminUsersResponse,
  AlcoholFrequency,
  Assessment,
  ApiErrorPayload,
  BreakfastFrequency,
  CurrentAccount,
  DailyStepsBand,
  EnergyLevel,
  FocusArea,
  HealthFlag,
  HealthGoal,
  ProteinIntakeLevel,
  PlanExperience,
  ResultPresentation,
  Sex,
  SleepQuality,
  SmokingStatus,
  VegetableFruitLevel,
} from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';
let ensureSessionPromise: Promise<{
  user: { id: string; type: 'GUEST' | 'REGISTERED' };
  expiresAt: string;
}> | null = null;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  const payload = (await response.json().catch(() => ({}))) as T & ApiErrorPayload;
  if (!response.ok) {
    throw new ApiError(
      payload.error?.message ?? '网络请求失败，请稍后重试。',
      response.status,
      payload.error?.code ?? 'REQUEST_FAILED',
      payload.error?.details,
    );
  }

  return payload;
}

export const api = {
  ensureSession() {
    if (!ensureSessionPromise) {
      ensureSessionPromise = request<{
      user: { id: string; type: 'GUEST' | 'REGISTERED' };
      expiresAt: string;
      }>('/sessions/guest', { method: 'POST' }).finally(() => {
        ensureSessionPromise = null;
      });
    }
    return ensureSessionPromise;
  },

  async currentAssessment() {
    const payload = await request<{ assessment: Assessment | null }>(
      '/assessments/current',
    );
    return payload.assessment;
  },

  async currentMembership() {
    const payload = await request<{ account: CurrentAccount }>('/me/membership');
    return payload.account;
  },

  async createAssessment() {
    const payload = await request<{ assessment: Assessment }>('/assessments', {
      method: 'POST',
    });
    return payload.assessment;
  },

  async getAssessment(assessmentId: string) {
    const payload = await request<{ assessment: Assessment }>(
      `/assessments/${assessmentId}`,
    );
    return payload.assessment;
  },

  async saveProfile(
    assessmentId: string,
    body: {
      sex: Sex;
      goal: HealthGoal;
      planExperience: PlanExperience;
      focusAreas: FocusArea[];
      expectedRevision: number;
    },
  ) {
    const payload = await request<{ assessment: Assessment }>(
      `/assessments/${assessmentId}/steps/profile`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      },
    );
    return payload.assessment;
  },

  async saveBody(
    assessmentId: string,
    body: {
      ageYears: number;
      heightCm: number;
      weightKg: number;
      targetWeightKg: number;
      expectedRevision: number;
    },
  ) {
    const payload = await request<{ assessment: Assessment }>(
      `/assessments/${assessmentId}/steps/body`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      },
    );
    return payload.assessment;
  },

  async saveActivity(
    assessmentId: string,
    body: {
      exerciseDaysPerWeek: number;
      strengthDaysPerWeek: number;
      dailyStepsBand: DailyStepsBand;
      expectedRevision: number;
    },
  ) {
    const payload = await request<{ assessment: Assessment }>(
      `/assessments/${assessmentId}/steps/activity`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      },
    );
    return payload.assessment;
  },

  async saveLifestyle(
    assessmentId: string,
    body: {
      sleepHours: number;
      sleepQuality: SleepQuality;
      stressLevel: number;
      energyLevel: EnergyLevel;
      smokingStatus: SmokingStatus;
      alcoholFrequency: AlcoholFrequency;
      expectedRevision: number;
    },
  ) {
    const payload = await request<{ assessment: Assessment }>(
      `/assessments/${assessmentId}/steps/lifestyle`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      },
    );
    return payload.assessment;
  },

  async saveNutrition(
    assessmentId: string,
    body: {
      vegetableFruitLevel: VegetableFruitLevel;
      sugaryDrinksPerWeek: number;
      breakfastFrequency: BreakfastFrequency;
      proteinIntakeLevel: ProteinIntakeLevel;
      expectedRevision: number;
    },
  ) {
    const payload = await request<{ assessment: Assessment }>(
      `/assessments/${assessmentId}/steps/nutrition`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      },
    );
    return payload.assessment;
  },

  async saveHealth(
    assessmentId: string,
    body: { healthFlags: HealthFlag[]; expectedRevision: number },
  ) {
    const payload = await request<{ assessment: Assessment }>(
      `/assessments/${assessmentId}/steps/health`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      },
    );
    return payload.assessment;
  },

  async submitAssessment(assessmentId: string, expectedRevision: number) {
    return request<{
      assessment: Assessment;
      presented: ResultPresentation;
    }>(`/assessments/${assessmentId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ expectedRevision }),
    });
  },

  async getResult(assessmentId: string) {
    return request<ResultPresentation>(
      `/assessments/${assessmentId}/result`,
    );
  },

  async mockPay(assessmentId: string, planCode: string) {
    return request<{
      payment: {
        id: string;
        status: string;
        amountMinor: number;
        currency: string;
        paidAt: string;
      };
      subscription: {
        status: string;
        planCode: string;
        startsAt: string;
        expiresAt: string;
      };
    }>('/pay', {
      method: 'POST',
      headers: {
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({
        assessmentId,
        planCode,
      }),
    });
  },

  async adminLogin(email: string, password: string) {
    return request<{
      admin: AdminPrincipal;
      expiresAt: string;
    }>('/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  async adminMe() {
    const payload = await request<{ admin: AdminPrincipal }>('/admin/auth/me');
    return payload.admin;
  },

  async adminLogout() {
    return request<{ success: true }>('/admin/auth/logout', {
      method: 'POST',
    });
  },

  async adminUsers(params: {
    query?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }) {
    const search = new URLSearchParams();
    if (params.query) search.set('query', params.query);
    if (params.status) search.set('status', params.status);
    if (params.page) search.set('page', String(params.page));
    if (params.pageSize) search.set('pageSize', String(params.pageSize));
    const suffix = search.size ? `?${search.toString()}` : '';
    return request<AdminUsersResponse>(`/admin/users${suffix}`);
  },

  async adminUpdateSubscription(
    userId: string,
    body: {
      status: 'ACTIVE' | 'INACTIVE' | 'EXPIRED' | 'CANCELLED';
      expiresAt?: string;
      reason: string;
    },
  ) {
    return request<{
      userId: string;
      subscription: {
        status: string;
        planCode: string;
        startsAt: string | null;
        expiresAt: string | null;
        updatedAt: string;
      };
    }>(`/admin/users/${userId}/subscription`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  async adminAuditLogs(limit = 20) {
    const payload = await request<{ logs: AdminAuditLog[] }>(
      `/admin/audit-logs?limit=${limit}`,
    );
    return payload.logs;
  },
};
