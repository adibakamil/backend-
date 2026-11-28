-- Central API: frontend-facing tables and columns added on top of the existing DRYFTQ schema.
-- Safe to run multiple times.

CREATE TABLE IF NOT EXISTS areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name varchar(150) NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, name)
);

CREATE TABLE IF NOT EXISTS shifts (
  code varchar(40) PRIMARY KEY,
  name varchar(120) NOT NULL,
  short_name varchar(60) NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS observation_categories (
  code varchar(60) PRIMARY KEY,
  name varchar(120) NOT NULL,
  description text,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS severity_levels (
  code varchar(20) PRIMARY KEY,
  label varchar(40) NOT NULL,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  active_role_code varchar(40) NOT NULL DEFAULT 'OPERATOR',
  offline_sync boolean NOT NULL DEFAULT true,
  push_notifications boolean NOT NULL DEFAULT true,
  haptic_feedback boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS observation_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  observation_id uuid NOT NULL REFERENCES operator_observations(id) ON DELETE CASCADE,
  status varchar(40) NOT NULL,
  previous_status varchar(40),
  title varchar(150),
  subtitle text,
  note text,
  actor_id uuid REFERENCES users(id),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS observation_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  observation_id uuid NOT NULL REFERENCES operator_observations(id) ON DELETE CASCADE,
  evidence_type varchar(20) NOT NULL,
  file_name varchar(255),
  file_url text,
  mime_type varchar(120),
  size_bytes bigint,
  duration varchar(20),
  description text,
  captured_at timestamptz,
  uploaded_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  title varchar(150) NOT NULL,
  message text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Users: identity fields used by LoginScreen / ProfileScreen.
ALTER TABLE users ADD COLUMN IF NOT EXISTS employee_id varchar(50) UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS job_title varchar(150);
ALTER TABLE users ADD COLUMN IF NOT EXISTS primary_machine_id uuid REFERENCES machines(id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS shift_code varchar(40) REFERENCES shifts(code);

-- Operator observations: all fields used by the observation wizard and detail screen.
ALTER TABLE operator_observations ADD COLUMN IF NOT EXISTS display_id varchar(40) UNIQUE;
ALTER TABLE operator_observations ADD COLUMN IF NOT EXISTS area_id uuid REFERENCES areas(id);
ALTER TABLE operator_observations ADD COLUMN IF NOT EXISTS shift_code varchar(40) REFERENCES shifts(code);
ALTER TABLE operator_observations ADD COLUMN IF NOT EXISTS shift_display varchar(120);
ALTER TABLE operator_observations ADD COLUMN IF NOT EXISTS category_code varchar(60) REFERENCES observation_categories(code);
ALTER TABLE operator_observations ADD COLUMN IF NOT EXISTS machine_display varchar(150);
ALTER TABLE operator_observations ADD COLUMN IF NOT EXISTS status varchar(40) NOT NULL DEFAULT 'SUBMITTED';
ALTER TABLE operator_observations ADD COLUMN IF NOT EXISTS has_photo boolean NOT NULL DEFAULT false;
ALTER TABLE operator_observations ADD COLUMN IF NOT EXISTS has_video boolean NOT NULL DEFAULT false;
ALTER TABLE operator_observations ADD COLUMN IF NOT EXISTS has_audio boolean NOT NULL DEFAULT false;
ALTER TABLE operator_observations ADD COLUMN IF NOT EXISTS audio_duration varchar(20) NOT NULL DEFAULT '';
ALTER TABLE operator_observations ADD COLUMN IF NOT EXISTS agreed_to_submit boolean NOT NULL DEFAULT false;

-- Quality records: fields used by the Quality Inspector screens.
ALTER TABLE quality_records ADD COLUMN IF NOT EXISTS display_id varchar(40) UNIQUE;
ALTER TABLE quality_records ADD COLUMN IF NOT EXISTS shift_code varchar(40) REFERENCES shifts(code);
ALTER TABLE quality_records ADD COLUMN IF NOT EXISTS shift_display varchar(120);
ALTER TABLE quality_records ADD COLUMN IF NOT EXISTS machine_display varchar(150);
ALTER TABLE quality_records ADD COLUMN IF NOT EXISTS batch_number varchar(80);
ALTER TABLE quality_records ADD COLUMN IF NOT EXISTS defect_type varchar(150);
ALTER TABLE quality_records ADD COLUMN IF NOT EXISTS parameter varchar(150);
ALTER TABLE quality_records ADD COLUMN IF NOT EXISTS measured_value varchar(150);
ALTER TABLE quality_records ADD COLUMN IF NOT EXISTS remarks text;
ALTER TABLE quality_records ADD COLUMN IF NOT EXISTS status varchar(40) NOT NULL DEFAULT 'Approved';

-- Link the correlated drift alert shown in ObservationDetailsScreen.
ALTER TABLE drift_alerts ADD COLUMN IF NOT EXISTS observation_id uuid REFERENCES operator_observations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_observations_status ON operator_observations(status);
CREATE INDEX IF NOT EXISTS idx_observations_user ON operator_observations(user_id);
CREATE INDEX IF NOT EXISTS idx_observations_machine ON operator_observations(machine_id);
CREATE INDEX IF NOT EXISTS idx_quality_batch ON quality_records(batch_number);
CREATE INDEX IF NOT EXISTS idx_observations_history ON observation_status_history(observation_id, occurred_at);
CREATE INDEX IF NOT EXISTS idx_observations_evidence ON observation_evidence(observation_id);
CREATE INDEX IF NOT EXISTS idx_drift_observation ON drift_alerts(observation_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);

CREATE SEQUENCE IF NOT EXISTS observation_display_seq START WITH 1188;
CREATE SEQUENCE IF NOT EXISTS quality_display_seq START WITH 544;
