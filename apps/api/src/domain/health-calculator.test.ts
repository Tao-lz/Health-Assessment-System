import { describe, expect, it } from 'vitest';
import {
  calculateHealthResult,
  InvalidHealthInputError,
  type HealthInput,
} from './health-calculator.js';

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

  it('accepts valid lower and upper boundary inputs without NaN or infinite output', () => {
    const lower = calculateHealthResult({
      ...baseInput,
      ageYears: 18,
      heightCm: 100,
      weightKg: 30,
      targetWeightKg: 30,
      exerciseDaysPerWeek: 0,
      strengthDaysPerWeek: 0,
      sleepHours: 3,
      stressLevel: 1,
      sugaryDrinksPerWeek: 0,
      goal: 'MAINTAIN',
      healthFlags: ['NONE'],
      focusAreas: ['NONE'],
      planExperience: 'NONE',
    });
    const upper = calculateHealthResult({
      ...baseInput,
      ageYears: 100,
      heightCm: 250,
      weightKg: 350,
      targetWeightKg: 350,
      exerciseDaysPerWeek: 7,
      strengthDaysPerWeek: 7,
      sleepHours: 14,
      stressLevel: 5,
      sugaryDrinksPerWeek: 21,
      goal: 'MAINTAIN',
    });

    for (const result of [lower, upper]) {
      expect(Number.isFinite(result.bmi)).toBe(true);
      expect(Number.isFinite(result.bmrKcal)).toBe(true);
      expect(Number.isFinite(result.tdeeKcal)).toBe(true);
      expect(result.dimensionScores.activity).toBeGreaterThanOrEqual(0);
      expect(result.dimensionScores.activity).toBeLessThanOrEqual(100);
    }
  });

  it.each([
    ['missing height', { heightCm: undefined }, 'heightCm', 'REQUIRED'],
    ['missing weight', { weightKg: undefined }, 'weightKg', 'REQUIRED'],
    ['missing age', { ageYears: undefined }, 'ageYears', 'REQUIRED'],
    ['height below range', { heightCm: 99.9 }, 'heightCm', 'RANGE'],
    ['height above range', { heightCm: 250.1 }, 'heightCm', 'RANGE'],
    ['weight below range', { weightKg: 29.9 }, 'weightKg', 'RANGE'],
    ['weight above range', { weightKg: 350.1 }, 'weightKg', 'RANGE'],
    ['age below range', { ageYears: 17 }, 'ageYears', 'RANGE'],
    ['age above range', { ageYears: 101 }, 'ageYears', 'RANGE'],
    ['fractional age', { ageYears: 30.5 }, 'ageYears', 'TYPE'],
    ['NaN weight', { weightKg: Number.NaN }, 'weightKg', 'TYPE'],
    ['infinite height', { heightCm: Number.POSITIVE_INFINITY }, 'heightCm', 'TYPE'],
    [
      'injection string height',
      { heightCm: '165; DROP TABLE users;' },
      'heightCm',
      'TYPE',
    ],
    ['target below range', { targetWeightKg: 29.9 }, 'targetWeightKg', 'RANGE'],
    ['target above range', { targetWeightKg: 351 }, 'targetWeightKg', 'RANGE'],
  ])(
    'rejects %s',
    (_label, override, expectedField, expectedReason) => {
      expect(() =>
        calculateHealthResult({
          ...baseInput,
          ...override,
        } as HealthInput),
      ).toThrowError(
        expect.objectContaining({
          name: 'InvalidHealthInputError',
          field: expectedField,
          reason: expectedReason,
        }),
      );
    },
  );

  it('rejects missing and invalid complex preferences', () => {
    expect(() =>
      calculateHealthResult({
        ...baseInput,
        healthFlags: [],
      }),
    ).toThrowError(InvalidHealthInputError);
    expect(() =>
      calculateHealthResult({
        ...baseInput,
        focusAreas: ['NONE', 'STRESS'],
      }),
    ).toThrowError(InvalidHealthInputError);
    expect(() =>
      calculateHealthResult({
        ...baseInput,
        focusAreas: ['STRESS', 'STRESS'],
      }),
    ).toThrowError(InvalidHealthInputError);
  });

  it('returns safety warnings instead of a prediction for unreasonable target weight', () => {
    const result = calculateHealthResult({
      ...baseInput,
      goal: 'GAIN_WEIGHT',
      targetWeightKg: 180,
    });

    expect(result.estimatedTargetDate).toBeNull();
    expect(result.forecastCurve).toEqual([]);
    expect(result.warnings.join('')).toContain('BMI 偏高');
    expect(result.warnings.join('')).not.toContain('NaN');
  });
});
