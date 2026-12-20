export const sexValues = ['MALE', 'FEMALE', 'UNSPECIFIED'] as const;
export type Sex = (typeof sexValues)[number];

export const goalValues = ['LOSE_WEIGHT', 'MAINTAIN', 'GAIN_WEIGHT'] as const;
export type HealthGoal = (typeof goalValues)[number];

export const stepValues = [
  'PROFILE',
  'BODY',
  'ACTIVITY',
  'LIFESTYLE',
  'NUTRITION',
  'HEALTH',
  'REVIEW',
  'DONE',
] as const;
export type AssessmentStep = (typeof stepValues)[number];

export type AssessmentStatus = 'DRAFT' | 'COMPLETED' | 'ABANDONED';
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
export type CompletedStep =
  | 'PROFILE'
  | 'BODY'
  | 'ACTIVITY'
  | 'LIFESTYLE'
  | 'NUTRITION'
  | 'HEALTH';

export interface AssessmentRow {
  id: string;
  user_id: string;
  status: AssessmentStatus;
  current_step: AssessmentStep;
  sex: Sex | null;
  goal: HealthGoal | null;
  age_years: number | null;
  height_cm: string | number | null;
  weight_kg: string | number | null;
  target_weight_kg: string | number | null;
  exercise_days_per_week: number | null;
  strength_days_per_week: number | null;
  daily_steps_band: DailyStepsBand | null;
  sleep_hours: string | number | null;
  sleep_quality: SleepQuality | null;
  stress_level: number | null;
  energy_level: EnergyLevel | null;
  smoking_status: SmokingStatus | null;
  alcohol_frequency: AlcoholFrequency | null;
  vegetable_fruit_level: VegetableFruitLevel | null;
  sugary_drinks_per_week: number | null;
  breakfast_frequency: BreakfastFrequency | null;
  protein_intake_level: ProteinIntakeLevel | null;
  health_flags: HealthFlag[] | string;
  plan_experience: PlanExperience | null;
  focus_areas: FocusArea[] | string;
  revision: number;
  submitted_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface AssessmentData {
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
}

export interface AssessmentView {
  id: string;
  status: AssessmentStatus;
  currentStep: AssessmentStep;
  completedSteps: CompletedStep[];
  progressPercent: number;
  revision: number;
  data: AssessmentData;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const numberOrNull = (value: string | number | null): number | null =>
  value === null ? null : Number(value);

const isoOrNull = (value: Date | string | null): string | null =>
  value === null ? null : new Date(value).toISOString();

export function healthFlagsFor(row: Pick<AssessmentRow, 'health_flags'>) {
  const value = row.health_flags;
  if (Array.isArray(value)) return value as HealthFlag[];
  if (!value || value === '{}') return [] as HealthFlag[];

  return value
    .replace(/^\{|\}$/g, '')
    .split(',')
    .map((flag) => flag.replace(/^"|"$/g, '') as HealthFlag)
    .filter(Boolean);
}

export function focusAreasFor(row: Pick<AssessmentRow, 'focus_areas'>) {
  const value = row.focus_areas;
  if (Array.isArray(value)) return value as FocusArea[];
  if (!value || value === '{}') return [] as FocusArea[];

  return value
    .replace(/^\{|\}$/g, '')
    .split(',')
    .map((area) => area.replace(/^"|"$/g, '') as FocusArea)
    .filter(Boolean);
}

export function completedStepsFor(row: AssessmentRow) {
  const completed: CompletedStep[] = [];

  if (
    row.sex !== null &&
    row.goal !== null &&
    row.plan_experience !== null &&
    focusAreasFor(row).length > 0
  ) {
    completed.push('PROFILE');
  }

  if (
    row.age_years !== null &&
    row.height_cm !== null &&
    row.weight_kg !== null &&
    row.target_weight_kg !== null
  ) {
    completed.push('BODY');
  }

  if (
    row.exercise_days_per_week !== null &&
    row.strength_days_per_week !== null &&
    row.daily_steps_band !== null
  ) {
    completed.push('ACTIVITY');
  }

  if (
    row.sleep_hours !== null &&
    row.sleep_quality !== null &&
    row.stress_level !== null &&
    row.energy_level !== null &&
    row.smoking_status !== null &&
    row.alcohol_frequency !== null
  ) {
    completed.push('LIFESTYLE');
  }

  if (
    row.vegetable_fruit_level !== null &&
    row.sugary_drinks_per_week !== null &&
    row.breakfast_frequency !== null &&
    row.protein_intake_level !== null
  ) {
    completed.push('NUTRITION');
  }

  if (healthFlagsFor(row).length > 0) {
    completed.push('HEALTH');
  }

  return completed;
}

export function currentStepFor(row: AssessmentRow): AssessmentStep {
  if (row.status === 'COMPLETED') {
    return 'DONE';
  }

  const completed = completedStepsFor(row);
  if (!completed.includes('PROFILE')) return 'PROFILE';
  if (!completed.includes('BODY')) return 'BODY';
  if (!completed.includes('ACTIVITY')) return 'ACTIVITY';
  if (!completed.includes('LIFESTYLE')) return 'LIFESTYLE';
  if (!completed.includes('NUTRITION')) return 'NUTRITION';
  if (!completed.includes('HEALTH')) return 'HEALTH';
  return 'REVIEW';
}

export function toAssessmentView(row: AssessmentRow): AssessmentView {
  const completedSteps = completedStepsFor(row);

  return {
    id: row.id,
    status: row.status,
    currentStep: currentStepFor(row),
    completedSteps,
    progressPercent: Math.round((completedSteps.length / 6) * 100),
    revision: row.revision,
    data: {
      sex: row.sex,
      goal: row.goal,
      ageYears: row.age_years,
      heightCm: numberOrNull(row.height_cm),
      weightKg: numberOrNull(row.weight_kg),
      targetWeightKg: numberOrNull(row.target_weight_kg),
      exerciseDaysPerWeek: row.exercise_days_per_week,
      strengthDaysPerWeek: row.strength_days_per_week,
      dailyStepsBand: row.daily_steps_band,
      sleepHours: numberOrNull(row.sleep_hours),
      sleepQuality: row.sleep_quality,
      stressLevel: row.stress_level,
      energyLevel: row.energy_level,
      smokingStatus: row.smoking_status,
      alcoholFrequency: row.alcohol_frequency,
      vegetableFruitLevel: row.vegetable_fruit_level,
      sugaryDrinksPerWeek: row.sugary_drinks_per_week,
      breakfastFrequency: row.breakfast_frequency,
      proteinIntakeLevel: row.protein_intake_level,
      healthFlags: healthFlagsFor(row),
      planExperience: row.plan_experience,
      focusAreas: focusAreasFor(row),
    },
    submittedAt: isoOrNull(row.submitted_at),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}
