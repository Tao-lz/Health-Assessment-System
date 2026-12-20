CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_type AS ENUM ('GUEST', 'REGISTERED');
CREATE TYPE assessment_status AS ENUM ('DRAFT', 'COMPLETED', 'ABANDONED');
CREATE TYPE assessment_step AS ENUM ('PROFILE', 'BODY', 'ACTIVITY', 'REVIEW', 'DONE');
CREATE TYPE sex_type AS ENUM ('MALE', 'FEMALE', 'UNSPECIFIED');
CREATE TYPE health_goal AS ENUM ('LOSE_WEIGHT', 'MAINTAIN', 'GAIN_WEIGHT');
CREATE TYPE subscription_status AS ENUM ('INACTIVE', 'ACTIVE', 'EXPIRED', 'CANCELLED');
CREATE TYPE payment_status AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED');

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_type user_type NOT NULL DEFAULT 'GUEST',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX user_sessions_user_id_idx ON user_sessions(user_id);
CREATE INDEX user_sessions_expires_at_idx ON user_sessions(expires_at);

CREATE TABLE assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status assessment_status NOT NULL DEFAULT 'DRAFT',
  current_step assessment_step NOT NULL DEFAULT 'PROFILE',
  sex sex_type,
  goal health_goal,
  age_years smallint,
  height_cm numeric(5,2),
  weight_kg numeric(6,2),
  target_weight_kg numeric(6,2),
  exercise_days_per_week smallint,
  revision integer NOT NULL DEFAULT 0,
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT assessments_age_check CHECK (age_years IS NULL OR age_years BETWEEN 18 AND 100),
  CONSTRAINT assessments_height_check CHECK (height_cm IS NULL OR height_cm BETWEEN 100 AND 250),
  CONSTRAINT assessments_weight_check CHECK (weight_kg IS NULL OR weight_kg BETWEEN 30 AND 350),
  CONSTRAINT assessments_target_weight_check CHECK (target_weight_kg IS NULL OR target_weight_kg BETWEEN 30 AND 350),
  CONSTRAINT assessments_exercise_check CHECK (
    exercise_days_per_week IS NULL OR exercise_days_per_week BETWEEN 0 AND 7
  )
);

CREATE UNIQUE INDEX assessments_one_active_draft_idx
  ON assessments(user_id)
  WHERE status = 'DRAFT';
CREATE INDEX assessments_user_created_idx ON assessments(user_id, created_at DESC);

CREATE TABLE assessment_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id uuid NOT NULL UNIQUE REFERENCES assessments(id) ON DELETE CASCADE,
  algorithm_version text NOT NULL,
  input_snapshot jsonb NOT NULL,
  bmi numeric(5,2) NOT NULL,
  bmi_category text NOT NULL,
  bmr_kcal numeric(8,2) NOT NULL,
  tdee_kcal numeric(8,2) NOT NULL,
  recommended_intake_min_kcal numeric(8,2) NOT NULL,
  recommended_intake_max_kcal numeric(8,2) NOT NULL,
  estimated_weekly_change_kg numeric(5,2) NOT NULL,
  estimated_target_date date,
  forecast_curve jsonb NOT NULL DEFAULT '[]'::jsonb,
  warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
  computed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  status subscription_status NOT NULL DEFAULT 'INACTIVE',
  plan_code text NOT NULL DEFAULT 'FULL_REPORT',
  starts_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assessment_id uuid NOT NULL REFERENCES assessments(id) ON DELETE RESTRICT,
  plan_code text NOT NULL,
  amount_minor integer NOT NULL CHECK (amount_minor >= 0),
  currency char(3) NOT NULL DEFAULT 'CNY',
  status payment_status NOT NULL,
  provider text NOT NULL,
  provider_transaction_id text NOT NULL UNIQUE,
  idempotency_key text NOT NULL,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);

CREATE INDEX payments_user_created_idx ON payments(user_id, created_at DESC);

CREATE OR REPLACE FUNCTION touch_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_touch_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER assessments_touch_updated_at
BEFORE UPDATE ON assessments
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER subscriptions_touch_updated_at
BEFORE UPDATE ON subscriptions
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
