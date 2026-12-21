import type { Pool, PoolClient } from 'pg';
import { AppError, conflict, notFound } from '../lib/errors.js';
import {
  currentStepFor,
  focusAreasFor,
  healthFlagsFor,
  toAssessmentView,
  type AssessmentRow,
  type AssessmentStep,
  type AssessmentView,
  type AlcoholFrequency,
  type BreakfastFrequency,
  type DailyStepsBand,
  type EnergyLevel,
  type FocusArea,
  type HealthFlag,
  type HealthGoal,
  type ProteinIntakeLevel,
  type PlanExperience,
  type Sex,
  type SleepQuality,
  type SmokingStatus,
  type VegetableFruitLevel,
} from '../domain/assessment.js';
import {
  calculateHealthResult,
  type HealthInput,
  type HealthResult,
} from '../domain/health-calculator.js';
import {
  presentResult,
  type PresentedResult,
  type StoredResult,
} from '../domain/result-presenter.js';

export type StepInput =
  | {
      step: 'PROFILE';
      sex: Sex;
      goal: HealthGoal;
      planExperience: PlanExperience;
      focusAreas: FocusArea[];
    }
  | {
      step: 'BODY';
      ageYears: number;
      heightCm: number;
      weightKg: number;
      targetWeightKg: number;
    }
  | {
      step: 'ACTIVITY';
      exerciseDaysPerWeek: number;
      strengthDaysPerWeek: number;
      dailyStepsBand: DailyStepsBand;
    }
  | {
      step: 'LIFESTYLE';
      sleepHours: number;
      sleepQuality: SleepQuality;
      stressLevel: number;
      energyLevel: EnergyLevel;
      smokingStatus: SmokingStatus;
      alcoholFrequency: AlcoholFrequency;
    }
  | {
      step: 'NUTRITION';
      vegetableFruitLevel: VegetableFruitLevel;
      sugaryDrinksPerWeek: number;
      breakfastFrequency: BreakfastFrequency;
      proteinIntakeLevel: ProteinIntakeLevel;
    }
  | { step: 'HEALTH'; healthFlags: HealthFlag[] };

interface SubscriptionRow {
  status: 'INACTIVE' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED';
  starts_at: Date | null;
  expires_at: Date | null;
}

interface AccountSubscriptionRow extends SubscriptionRow {
  plan_code: string;
}

export class AssessmentService {
  constructor(private readonly pool: Pool) {}

  async getCurrentDraft(userId: string): Promise<AssessmentView | null> {
    const result = await this.pool.query<AssessmentRow>(
      `
        SELECT *
        FROM assessments
        WHERE user_id = $1 AND status = 'DRAFT'
        ORDER BY created_at DESC
        LIMIT 1
      `,
      [userId],
    );

    return result.rows[0] ? toAssessmentView(result.rows[0]) : null;
  }

  async createDraft(userId: string): Promise<AssessmentView> {
    const inserted = await this.pool.query<AssessmentRow>(
      `
        INSERT INTO assessments (user_id)
        VALUES ($1)
        ON CONFLICT DO NOTHING
        RETURNING *
      `,
      [userId],
    );

    if (inserted.rows[0]) {
      return toAssessmentView(inserted.rows[0]);
    }

    const existing = await this.getCurrentDraft(userId);
    if (!existing) {
      throw new AppError(500, 'DRAFT_CREATE_FAILED', '无法创建或取得测评草稿。');
    }
    return existing;
  }

  async getAssessment(
    userId: string,
    assessmentId: string,
  ): Promise<AssessmentView> {
    const row = await this.findOwnedAssessment(this.pool, userId, assessmentId);
    return toAssessmentView(row);
  }

  async saveStep(
    userId: string,
    assessmentId: string,
    input: StepInput,
    expectedRevision: number,
  ): Promise<AssessmentView> {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');
      const row = await this.lockOwnedAssessment(client, userId, assessmentId);

      if (row.status !== 'DRAFT') {
        throw conflict('ASSESSMENT_ALREADY_COMPLETED', '测评已经提交，不能继续修改。');
      }
      if (row.revision !== expectedRevision) {
        throw conflict(
          'REVISION_CONFLICT',
          '测评数据已在其他页面更新，请刷新后重试。',
          { currentRevision: row.revision },
        );
      }

      let updated: AssessmentRow;
      if (input.step === 'PROFILE') {
        const result = await client.query<AssessmentRow>(
          `
            UPDATE assessments
            SET sex = $1,
                goal = $2,
                plan_experience = $3,
                focus_areas = $4::focus_area[],
                revision = revision + 1
            WHERE id = $5
            RETURNING *
          `,
          [
            input.sex,
            input.goal,
            input.planExperience,
            input.focusAreas,
            assessmentId,
          ],
        );
        updated = result.rows[0]!;
      } else if (input.step === 'BODY') {
        const result = await client.query<AssessmentRow>(
          `
            UPDATE assessments
            SET age_years = $1, height_cm = $2, weight_kg = $3,
                target_weight_kg = $4, revision = revision + 1
            WHERE id = $5
            RETURNING *
          `,
          [
            input.ageYears,
            input.heightCm,
            input.weightKg,
            input.targetWeightKg,
            assessmentId,
          ],
        );
        updated = result.rows[0]!;
      } else if (input.step === 'ACTIVITY') {
        const result = await client.query<AssessmentRow>(
          `
            UPDATE assessments
            SET exercise_days_per_week = $1,
                strength_days_per_week = $2,
                daily_steps_band = $3,
                revision = revision + 1
            WHERE id = $4
            RETURNING *
          `,
          [
            input.exerciseDaysPerWeek,
            input.strengthDaysPerWeek,
            input.dailyStepsBand,
            assessmentId,
          ],
        );
        updated = result.rows[0]!;
      } else if (input.step === 'LIFESTYLE') {
        const result = await client.query<AssessmentRow>(
          `
            UPDATE assessments
            SET sleep_hours = $1,
                sleep_quality = $2,
                stress_level = $3,
                energy_level = $4,
                smoking_status = $5,
                alcohol_frequency = $6,
                revision = revision + 1
            WHERE id = $7
            RETURNING *
          `,
          [
            input.sleepHours,
            input.sleepQuality,
            input.stressLevel,
            input.energyLevel,
            input.smokingStatus,
            input.alcoholFrequency,
            assessmentId,
          ],
        );
        updated = result.rows[0]!;
      } else if (input.step === 'NUTRITION') {
        const result = await client.query<AssessmentRow>(
          `
            UPDATE assessments
            SET vegetable_fruit_level = $1,
                sugary_drinks_per_week = $2,
                breakfast_frequency = $3,
                protein_intake_level = $4,
                revision = revision + 1
            WHERE id = $5
            RETURNING *
          `,
          [
            input.vegetableFruitLevel,
            input.sugaryDrinksPerWeek,
            input.breakfastFrequency,
            input.proteinIntakeLevel,
            assessmentId,
          ],
        );
        updated = result.rows[0]!;
      } else {
        const result = await client.query<AssessmentRow>(
          `
            UPDATE assessments
            SET health_flags = $1::health_flag[],
                revision = revision + 1
            WHERE id = $2
            RETURNING *
          `,
          [input.healthFlags, assessmentId],
        );
        updated = result.rows[0]!;
      }

      const nextStep = currentStepFor(updated);
      const saved = await client.query<AssessmentRow>(
        `
          UPDATE assessments
          SET current_step = $1
          WHERE id = $2
          RETURNING *
        `,
        [nextStep, assessmentId],
      );
      await client.query('COMMIT');
      return toAssessmentView(saved.rows[0]!);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async submit(
    userId: string,
    assessmentId: string,
    expectedRevision: number,
  ): Promise<{ assessment: AssessmentView; presented: PresentedResult }> {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');
      const row = await this.lockOwnedAssessment(client, userId, assessmentId);

      if (row.status === 'COMPLETED') {
        await client.query('COMMIT');
        return {
          assessment: toAssessmentView(row),
          presented: await this.getResult(userId, assessmentId),
        };
      }

      if (row.revision !== expectedRevision) {
        throw conflict(
          'REVISION_CONFLICT',
          '测评数据已更新，请刷新后重试。',
          { currentRevision: row.revision },
        );
      }

      const healthInput = this.requireCompleteInput(row);
      const healthResult = calculateHealthResult(healthInput);
      await this.insertResult(client, assessmentId, healthInput, healthResult);

      const completed = await client.query<AssessmentRow>(
        `
          UPDATE assessments
          SET status = 'COMPLETED', current_step = 'DONE',
              submitted_at = now(), revision = revision + 1
          WHERE id = $1
          RETURNING *
        `,
        [assessmentId],
      );
      await client.query('COMMIT');

      return {
        assessment: toAssessmentView(completed.rows[0]!),
        presented: await this.getResult(userId, assessmentId),
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getResult(
    userId: string,
    assessmentId: string,
  ): Promise<PresentedResult> {
    const row = await this.findOwnedAssessment(this.pool, userId, assessmentId);
    if (row.status !== 'COMPLETED') {
      throw conflict('ASSESSMENT_NOT_COMPLETED', '请先提交测评再查看结果。');
    }

    const [resultQuery, subscriptionQuery] = await Promise.all([
      this.pool.query<StoredResult>(
        `
          SELECT algorithm_version, bmi, bmi_category, bmr_kcal, tdee_kcal,
                 recommended_intake_min_kcal, recommended_intake_max_kcal,
                 estimated_weekly_change_kg, estimated_target_date,
                 forecast_curve, warnings, dimension_scores, recommendations,
                 computed_at
          FROM assessment_results
          WHERE assessment_id = $1
        `,
        [assessmentId],
      ),
      this.pool.query<SubscriptionRow>(
        `
          SELECT status, starts_at, expires_at
          FROM subscriptions
          WHERE user_id = $1
        `,
        [userId],
      ),
    ]);

    const stored = resultQuery.rows[0];
    if (!stored) {
      throw notFound('测评结果');
    }

    return presentResult(
      stored,
      row.goal!,
      this.hasActiveSubscription(subscriptionQuery.rows[0]),
    );
  }

  async getCurrentAccount(
    userId: string,
    userType: 'GUEST' | 'REGISTERED',
  ) {
    const result = await this.pool.query<AccountSubscriptionRow>(
      `
        SELECT status, plan_code, starts_at, expires_at
        FROM subscriptions
        WHERE user_id = $1
      `,
      [userId],
    );
    const subscription = result.rows[0];
    const isActive = this.hasActiveSubscription(subscription);
    const status =
      subscription?.status === 'ACTIVE' && !isActive
        ? 'EXPIRED'
        : subscription?.status ?? 'INACTIVE';

    return {
      userId,
      userType,
      subscription: {
        isActive,
        status,
        planCode: subscription?.plan_code ?? null,
        startsAt: subscription?.starts_at?.toISOString() ?? null,
        expiresAt: subscription?.expires_at?.toISOString() ?? null,
      },
    };
  }

  private hasActiveSubscription(row: SubscriptionRow | undefined): boolean {
    if (!row || row.status !== 'ACTIVE' || !row.starts_at || !row.expires_at) {
      return false;
    }

    const now = Date.now();
    return row.starts_at.getTime() <= now && row.expires_at.getTime() > now;
  }

  private requireCompleteInput(row: AssessmentRow): HealthInput {
    if (
      !row.sex ||
      !row.goal ||
      row.age_years === null ||
      row.height_cm === null ||
      row.weight_kg === null ||
      row.target_weight_kg === null ||
      row.plan_experience === null ||
      focusAreasFor(row).length === 0 ||
      row.exercise_days_per_week === null ||
      row.strength_days_per_week === null ||
      row.daily_steps_band === null ||
      row.sleep_hours === null ||
      row.sleep_quality === null ||
      row.stress_level === null ||
      row.energy_level === null ||
      row.smoking_status === null ||
      row.alcohol_frequency === null ||
      row.vegetable_fruit_level === null ||
      row.sugary_drinks_per_week === null ||
      row.breakfast_frequency === null ||
      row.protein_intake_level === null ||
      healthFlagsFor(row).length === 0
    ) {
      throw conflict('ASSESSMENT_INCOMPLETE', '请完成所有测评步骤后再提交。');
    }

    return {
      sex: row.sex,
      goal: row.goal,
      ageYears: row.age_years,
      heightCm: Number(row.height_cm),
      weightKg: Number(row.weight_kg),
      targetWeightKg: Number(row.target_weight_kg),
      planExperience: row.plan_experience,
      focusAreas: focusAreasFor(row),
      exerciseDaysPerWeek: row.exercise_days_per_week,
      strengthDaysPerWeek: row.strength_days_per_week,
      dailyStepsBand: row.daily_steps_band,
      sleepHours: Number(row.sleep_hours),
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
    };
  }

  private async insertResult(
    client: PoolClient,
    assessmentId: string,
    input: HealthInput,
    result: HealthResult,
  ) {
    await client.query(
      `
        INSERT INTO assessment_results (
          assessment_id, algorithm_version, input_snapshot, bmi, bmi_category,
          bmr_kcal, tdee_kcal, recommended_intake_min_kcal,
          recommended_intake_max_kcal, estimated_weekly_change_kg,
          estimated_target_date, forecast_curve, warnings,
          dimension_scores, recommendations
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15
        )
        ON CONFLICT (assessment_id) DO NOTHING
      `,
      [
        assessmentId,
        result.algorithmVersion,
        JSON.stringify(input),
        result.bmi,
        result.bmiCategory,
        result.bmrKcal,
        result.tdeeKcal,
        result.recommendedIntakeMinKcal,
        result.recommendedIntakeMaxKcal,
        result.estimatedWeeklyChangeKg,
        result.estimatedTargetDate,
        JSON.stringify(result.forecastCurve),
        JSON.stringify(result.warnings),
        JSON.stringify(result.dimensionScores),
        JSON.stringify(result.recommendations),
      ],
    );
  }

  private async findOwnedAssessment(
    queryable: Pick<Pool, 'query'>,
    userId: string,
    assessmentId: string,
  ): Promise<AssessmentRow> {
    const result = await queryable.query<AssessmentRow>(
      `
        SELECT *
        FROM assessments
        WHERE id = $1 AND user_id = $2
      `,
      [assessmentId, userId],
    );
    const row = result.rows[0];
    if (!row) throw notFound('测评');
    return row;
  }

  private async lockOwnedAssessment(
    client: PoolClient,
    userId: string,
    assessmentId: string,
  ): Promise<AssessmentRow> {
    const result = await client.query<AssessmentRow>(
      `
        SELECT *
        FROM assessments
        WHERE id = $1 AND user_id = $2
        FOR UPDATE
      `,
      [assessmentId, userId],
    );
    const row = result.rows[0];
    if (!row) throw notFound('测评');
    return row;
  }
}

export type { AssessmentStep };
