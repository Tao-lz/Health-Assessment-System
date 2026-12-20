ALTER TYPE assessment_step ADD VALUE IF NOT EXISTS 'LIFESTYLE' BEFORE 'REVIEW';
ALTER TYPE assessment_step ADD VALUE IF NOT EXISTS 'NUTRITION' BEFORE 'REVIEW';
ALTER TYPE assessment_step ADD VALUE IF NOT EXISTS 'HEALTH' BEFORE 'REVIEW';

CREATE TYPE daily_steps_band AS ENUM ('LOW', 'MEDIUM', 'HIGH');
CREATE TYPE sleep_quality AS ENUM ('POOR', 'FAIR', 'GOOD');
CREATE TYPE energy_level AS ENUM ('LOW', 'MEDIUM', 'HIGH');
CREATE TYPE smoking_status AS ENUM ('NEVER', 'OCCASIONAL', 'DAILY');
CREATE TYPE alcohol_frequency AS ENUM ('NEVER', 'OCCASIONAL', 'WEEKLY', 'DAILY');
CREATE TYPE vegetable_fruit_level AS ENUM ('LOW', 'MEDIUM', 'HIGH');
CREATE TYPE breakfast_frequency AS ENUM ('NEVER', 'SOMETIMES', 'USUALLY', 'DAILY');
CREATE TYPE protein_intake_level AS ENUM ('LOW', 'ADEQUATE', 'HIGH', 'UNSURE');
CREATE TYPE health_flag AS ENUM (
  'NONE',
  'PREGNANCY_OR_BREASTFEEDING',
  'CHRONIC_DISEASE',
  'EATING_DISORDER_HISTORY',
  'ON_MEDICATION',
  'RECENT_SURGERY'
);

ALTER TABLE assessments
  ADD COLUMN strength_days_per_week smallint,
  ADD COLUMN daily_steps_band daily_steps_band,
  ADD COLUMN sleep_hours numeric(3,1),
  ADD COLUMN sleep_quality sleep_quality,
  ADD COLUMN stress_level smallint,
  ADD COLUMN energy_level energy_level,
  ADD COLUMN smoking_status smoking_status,
  ADD COLUMN alcohol_frequency alcohol_frequency,
  ADD COLUMN vegetable_fruit_level vegetable_fruit_level,
  ADD COLUMN sugary_drinks_per_week smallint,
  ADD COLUMN breakfast_frequency breakfast_frequency,
  ADD COLUMN protein_intake_level protein_intake_level,
  ADD COLUMN health_flags health_flag[] NOT NULL DEFAULT '{}';

ALTER TABLE assessments
  ADD CONSTRAINT assessments_strength_check
    CHECK (strength_days_per_week IS NULL OR strength_days_per_week BETWEEN 0 AND 7),
  ADD CONSTRAINT assessments_sleep_hours_check
    CHECK (sleep_hours IS NULL OR sleep_hours BETWEEN 3 AND 14),
  ADD CONSTRAINT assessments_stress_check
    CHECK (stress_level IS NULL OR stress_level BETWEEN 1 AND 5),
  ADD CONSTRAINT assessments_sugary_drinks_check
    CHECK (sugary_drinks_per_week IS NULL OR sugary_drinks_per_week BETWEEN 0 AND 21);

ALTER TABLE assessment_results
  ADD COLUMN dimension_scores jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN recommendations jsonb NOT NULL DEFAULT '[]'::jsonb;
