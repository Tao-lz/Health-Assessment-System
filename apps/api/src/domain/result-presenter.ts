import type {
  DimensionScores,
  ForecastPoint,
  HealthInput,
  HealthResult,
  Recommendation,
} from './health-calculator.js';
import type { HealthGoal } from './assessment.js';

export interface StoredResult {
  algorithm_version: string;
  bmi: string | number;
  bmi_category: HealthResult['bmiCategory'];
  bmr_kcal: string | number;
  tdee_kcal: string | number;
  recommended_intake_min_kcal: string | number;
  recommended_intake_max_kcal: string | number;
  estimated_weekly_change_kg: string | number;
  estimated_target_date: string | Date | null;
  forecast_curve: ForecastPoint[];
  warnings: string[];
  dimension_scores: DimensionScores | Record<string, never>;
  recommendations: Recommendation[];
  computed_at: Date | string;
}

const asDateString = (value: string | Date | null): string | null => {
  if (value === null) return null;
  if (typeof value === 'string') return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
};

export function presentResult(
  stored: StoredResult,
  goal: HealthGoal,
  isMember: boolean,
) {
  const dimensionScores =
    stored.dimension_scores &&
    'activity' in stored.dimension_scores &&
    typeof stored.dimension_scores.activity === 'number'
      ? stored.dimension_scores
      : null;
  const recommendations = Array.isArray(stored.recommendations)
    ? stored.recommendations
    : [];
  const preview = {
    bmi: Number(stored.bmi),
    bmiCategory: stored.bmi_category,
    goal,
    recommendedIntake: null,
    recommendedIntakeRangeKcal: null,
    estimatedWeeklyChangeKg: null,
    estimatedTargetDate: null,
    forecastCurve: null,
    bmrKcal: null,
    tdeeKcal: null,
    warnings: stored.warnings,
    dimensionScores: null,
    recommendations: null,
  };

  if (!isMember) {
    return {
      accessLevel: 'PREVIEW' as const,
      result: preview,
      paywall: {
        required: true as const,
        planCode: 'FULL_REPORT',
        priceMinor: 1990,
        currency: 'CNY',
      },
    };
  }

  const recommendedIntake = {
    minKcal: Number(stored.recommended_intake_min_kcal),
    maxKcal: Number(stored.recommended_intake_max_kcal),
  };

  return {
    accessLevel: 'FULL' as const,
    result: {
      bmi: Number(stored.bmi),
      bmiCategory: stored.bmi_category,
      goal,
      recommendedIntake,
      recommendedIntakeRangeKcal: [recommendedIntake.minKcal, recommendedIntake.maxKcal],
      estimatedWeeklyChangeKg: Number(stored.estimated_weekly_change_kg),
      estimatedTargetDate: asDateString(stored.estimated_target_date),
      forecastCurve: stored.forecast_curve,
      bmrKcal: Number(stored.bmr_kcal),
      tdeeKcal: Number(stored.tdee_kcal),
      warnings: stored.warnings,
      dimensionScores,
      recommendations,
      algorithmVersion: stored.algorithm_version,
      computedAt: new Date(stored.computed_at).toISOString(),
    },
    paywall: {
      required: false as const,
      planCode: null,
      priceMinor: null,
      currency: null,
    },
  };
}

export type PresentedResult = ReturnType<typeof presentResult>;
export type { HealthInput };
