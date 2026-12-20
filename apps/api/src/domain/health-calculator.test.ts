import { describe, expect, it } from 'vitest';
import { calculateHealthResult } from './health-calculator.js';

const baseInput = {
  sex: 'FEMALE' as const,
  goal: 'LOSE_WEIGHT' as const,
  ageYears: 32,
  heightCm: 165,
  weightKg: 70,
  targetWeightKg: 64,
  exerciseDaysPerWeek: 3,
  strengthDaysPerWeek: 1,
  dailyStepsBand: 'MEDIUM' as const,
  sleepHours: 6.5,
  sleepQuality: 'FAIR' as const,
  stressLevel: 3,
  energyLevel: 'MEDIUM' as const,
  smokingStatus: 'NEVER' as const,
  alcoholFrequency: 'OCCASIONAL' as const,
  vegetableFruitLevel: 'LOW' as const,
  sugaryDrinksPerWeek: 9,
  breakfastFrequency: 'SOMETIMES' as const,
  proteinIntakeLevel: 'UNSURE' as const,
  healthFlags: ['NONE'] as ('NONE')[],
  planExperience: 'TRIED_NOT_SUSTAINED' as const,
  focusAreas: ['STRESS'] as ('STRESS')[],
};

describe('calculateHealthResult', () => {
  it('calculates deterministic core metrics and a forecast curve', () => {
    const result = calculateHealthResult(
      baseInput,
      new Date('2026-01-01T00:00:00.000Z'),
    );

    expect(result.bmi).toBe(25.7);
    expect(result.bmiCategory).toBe('OVERWEIGHT');
    expect(result.recommendedIntakeMinKcal).toBeLessThan(
      result.recommendedIntakeMaxKcal,
    );
    expect(result.estimatedTargetDate).toMatch(/^2026-/);
    expect(result.forecastCurve[0]?.weightKg).toBe(70);
    expect(result.forecastCurve.at(-1)?.weightKg).toBe(64);
    expect(result.dimensionScores.activity).toBeGreaterThan(0);
    expect(result.recommendations.map((item) => item.code)).toContain(
      'REDUCE_SUGARY_DRINKS',
    );
    expect(result.recommendations.map((item) => item.code)).toContain(
      'MAKE_PLAN_SMALLER',
    );
  });

  it('does not generate a target date for maintain mode', () => {
    const result = calculateHealthResult({
      ...baseInput,
      goal: 'MAINTAIN',
      targetWeightKg: 70,
    });

    expect(result.estimatedTargetDate).toBeNull();
    expect(result.forecastCurve).toEqual([]);
  });

  it('blocks unsafe weight-loss predictions', () => {
    const result = calculateHealthResult({
      ...baseInput,
      weightKg: 50,
      targetWeightKg: 43,
    });

    expect(result.estimatedTargetDate).toBeNull();
    expect(result.warnings.join('')).toContain('BMI 偏低');
  });

  it('blocks calorie gaps and predictions when a medical safety flag is present', () => {
    const result = calculateHealthResult({
      ...baseInput,
      healthFlags: ['PREGNANCY_OR_BREASTFEEDING'],
    });

    expect(result.estimatedTargetDate).toBeNull();
    expect(result.forecastCurve).toEqual([]);
    expect(result.recommendations[0]?.code).toBe('MEDICAL_REVIEW');
    expect(result.warnings.join('')).toContain('个体化评估');
  });
});
