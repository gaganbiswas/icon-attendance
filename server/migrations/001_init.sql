CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  timezone text NOT NULL,
  grace_minutes int NOT NULL DEFAULT 15 CHECK (grace_minutes BETWEEN 0 AND 240),
  half_day_minutes int NOT NULL DEFAULT 240 CHECK (half_day_minutes BETWEEN 30 AND 720),
  -- Defaults that pre-fill the "add employee" form; each employee has their own schedule.
  default_shift_start time NOT NULL DEFAULT '09:30',
  default_shift_end time NOT NULL DEFAULT '18:30',
  default_min_minutes int NOT NULL DEFAULT 480,
  default_week_off smallint[] NOT NULL DEFAULT '{0}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('superadmin', 'employee')),
  name text NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  must_change_password boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  employee_code text,
  phone text,
  designation text,
  department text,
  joined_on date,
  left_on date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_key ON users (lower(email));
CREATE UNIQUE INDEX users_code_key ON users (org_id, lower(employee_code));

-- Schedules are effective-dated so that changing a shift never rewrites past attendance.
CREATE TABLE employee_schedules (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  effective_from date NOT NULL,
  shift_start time NOT NULL,
  shift_end time NOT NULL,
  min_minutes int NOT NULL CHECK (min_minutes BETWEEN 30 AND 960),
  week_off smallint[] NOT NULL,
  PRIMARY KEY (user_id, effective_from)
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE password_resets (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts int NOT NULL DEFAULT 0
);

CREATE TABLE holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  date date NOT NULL,
  name text NOT NULL,
  UNIQUE (org_id, date)
);

CREATE TABLE attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date date NOT NULL,
  clock_in timestamptz NOT NULL,
  clock_out timestamptz,
  -- Organisation rules in force that day.
  grace_minutes int NOT NULL,
  half_day_minutes int NOT NULL,
  in_photo text, in_lat double precision, in_lng double precision, in_accuracy real, in_address text, in_mocked boolean,
  out_photo text, out_lat double precision, out_lng double precision, out_accuracy real, out_address text, out_mocked boolean,
  edited_at timestamptz,
  edit_note text,
  UNIQUE (user_id, date),
  CHECK (clock_out IS NULL OR clock_out > clock_in)
);
CREATE INDEX attendance_org_date_idx ON attendance (org_id, date);

-- Every manual change is kept, including the original times.
CREATE TABLE attendance_edits (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date date NOT NULL,
  edited_by uuid NOT NULL REFERENCES users(id),
  old_clock_in timestamptz, old_clock_out timestamptz,
  new_clock_in timestamptz, new_clock_out timestamptz,
  note text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('leave', 'correction')),
  from_date date NOT NULL,
  to_date date NOT NULL,
  leave_type text CHECK (leave_type IN ('casual', 'sick', 'earned', 'unpaid')),
  clock_in time,
  clock_out time,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_note text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (to_date >= from_date)
);
CREATE INDEX requests_org_idx ON requests (org_id, status);
CREATE INDEX requests_user_idx ON requests (user_id, from_date);
