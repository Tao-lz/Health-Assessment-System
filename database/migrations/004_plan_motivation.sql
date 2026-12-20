CREATE TYPE plan_experience AS ENUM (
  'NONE',
  'TRIED_NOT_SUSTAINED',
  'CURRENTLY_CONSISTENT'
);

CREATE TYPE focus_area AS ENUM (
  'NONE',
  'STRENGTH',
  'POSTURE',
  'STRESS',
  'FLEXIBILITY',
  'ENERGY'
);

ALTER TABLE assessments
  ADD COLUMN plan_experience plan_experience,
  ADD COLUMN focus_areas focus_area[] NOT NULL DEFAULT '{}';
