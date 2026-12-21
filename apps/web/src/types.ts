export type Sex = 'MALE' | 'FEMALE' | 'UNSPECIFIED';
export type HealthGoal = 'LOSE_WEIGHT' | 'MAINTAIN' | 'GAIN_WEIGHT';
export type AssessmentStep =
  | 'PROFILE'
  | 'BODY'
  | 'ACTIVITY'
  | 'LIFESTYLE'
  | 'NUTRITION'
  | 'HEALTH'
  | 'REVIEW'
  | 'DONE';
export type DailyStepsBand = 'LOW' | 'MEDIUM' | 'HIGH';
export type SleepQuality = 'POOR' | 'FAIR' | 'GOOD';
export type EnergyLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type SmokingStatus = 'NEVER' | 'OCCASIONAL' | 'DAILY';
export type AlcoholFrequency = 'NEVER' | 'OCCASIONAL' | 'WEEKLY' | 'DAILY';
export type VegetableFruitLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type BreakfastFrequency = 'NEVER' | 'SOMETIMES' | 'USUALLY' | 'DAILY';
export type ProteinIntakeLevel = 'LOW' | 'ADEQUATE' | 'HIGH' | 'UNSURE';
export type HealthFlag =
  | 'NONE'
  | 'PREGNANCY_OR_BREASTFEEDING'
  | 'CHRONIC_DISEASE'
  | 'EATING_DISORDER_HISTORY'
  | 'ON_MEDICATION'
  | 'RECENT_SURGERY';
export type PlanExperience =
  | 'NONE'
  | 'TRIED_NOT_SUSTAINED'
  | 'CURRENTLY_CONSISTENT';
export type FocusArea =
  | 'NONE'
  | 'STRENGTH'
  | 'POSTURE'
  | 'STRESS'
  | 'FLEXIBILITY'
  | 'ENERGY';

export interface Assessment {
  id: string;
  status: 'DRAFT' | 'COMPLETED' | 'ABANDONED';
  currentStep: AssessmentStep;
  completedSteps: Array<
    'PROFILE' | 'BODY' | 'ACTIVITY' | 'LIFESTYLE' | 'NUTRITION' | 'HEALTH'
  >;
  progressPercent: number;
  revision: number;
  data: {
    sex: Sex | null;
    goal: HealthGoal | null;
    ageYears: number | null;
    heightCm: number | null;
    weightKg: number | null;
    targetWeightKg: number | null;
    exerciseDaysPerWeek: number | null;
    strengthDaysPerWeek: number | null;
    dailyStepsBand: DailyStepsBand | null;
    sleepHours: number | null;
    sleepQuality: SleepQuality | null;
    stressLevel: number | null;
    energyLevel: EnergyLevel | null;
    smokingStatus: SmokingStatus | null;
    alcoholFrequency: AlcoholFrequency | null;
    vegetableFruitLevel: VegetableFruitLevel | null;
    sugaryDrinksPerWeek: number | null;
    breakfastFrequency: BreakfastFrequency | null;
    proteinIntakeLevel: ProteinIntakeLevel | null;
    healthFlags: HealthFlag[];
    planExperience: PlanExperience | null;
    focusAreas: FocusArea[];
  };
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ForecastPoint {
  date: string;
  weightKg: number;
}

export interface DimensionScores {
  activity: number;
  nutrition: number;
  recovery: number;
  weight: number;
}

export interface Recommendation {
  code: string;
  category: 'ACTIVITY' | 'NUTRITION' | 'SLEEP' | 'STRESS' | 'WEIGHT' | 'MEDICAL';
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  description: string;
  action: string;
}

export interface ResultPresentation {
  accessLevel: 'PREVIEW' | 'FULL';
  result: {
    bmi: number;
    bmiCategory: 'UNDERWEIGHT' | 'NORMAL' | 'OVERWEIGHT' | 'OBESE';
    goal: HealthGoal;
    recommendedIntake?: { minKcal: number; maxKcal: number };
    recommendedIntakeRangeKcal?: number[];
    estimatedWeeklyChangeKg?: number | null;
    estimatedTargetDate?: string | null;
    forecastCurve?: ForecastPoint[];
    bmrKcal?: number;
    tdeeKcal?: number;
    warnings: string[];
    dimensionScores?: DimensionScores | null;
    recommendations?: Recommendation[];
    algorithmVersion?: string;
    computedAt?: string;
  };
  paywall: {
    required: boolean;
    planCode: string | null;
    priceMinor: number | null;
    currency: string | null;
  };
}

export interface CurrentAccount {
  userId: string;
  userType: 'GUEST' | 'REGISTERED';
  subscription: {
    isActive: boolean;
    status: 'ACTIVE' | 'INACTIVE' | 'EXPIRED' | 'CANCELLED';
    planCode: string | null;
    startsAt: string | null;
    expiresAt: string | null;
  };
}

export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

export type AdminRole = 'ADMIN' | 'SUPER_ADMIN';
export type EffectiveSubscriptionStatus =
  | 'ACTIVE'
  | 'INACTIVE'
  | 'EXPIRED'
  | 'CANCELLED';

export interface AdminPrincipal {
  id: string;
  email: string;
  role: AdminRole;
}

export interface AdminUser {
  id: string;
  userType: 'GUEST' | 'REGISTERED';
  createdAt: string;
  assessmentCount: number;
  completedAssessmentCount: number;
  lastSubmittedAt: string | null;
  subscription: {
    status: EffectiveSubscriptionStatus;
    planCode: string | null;
    startsAt: string | null;
    expiresAt: string | null;
  };
}

export interface AdminUsersResponse {
  users: AdminUser[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
  };
  summary: {
    total_users: number;
    active_members: number;
    completed_assessments: number;
  };
}

export interface AdminAuditLog {
  id: string;
  adminEmail: string;
  targetUserId: string | null;
  action: string;
  previousStatus: string | null;
  newStatus: string | null;
  previousExpiresAt: string | null;
  newExpiresAt: string | null;
  reason: string;
  createdAt: string;
}
