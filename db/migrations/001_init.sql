-- Single-user app: `account` can hold exactly one row.
CREATE TABLE account (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  email text NOT NULL,
  password_hash text NOT NULL,
  preferences jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- One-time codes that allow the account to be created. Only hashes are stored.
CREATE TABLE setup_code (
  code_hash text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);

CREATE TABLE session (
  token_hash text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE TABLE login_failure (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_failure_at ON login_failure (at);

CREATE TABLE chart_database (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  builtin boolean NOT NULL DEFAULT false,
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX chart_database_name ON chart_database (lower(name));
INSERT INTO chart_database (name, builtin) VALUES ('User', true), ('Clients', true), ('Public', true), ('Tutorial', true);

CREATE TABLE chart (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  database_id uuid NOT NULL REFERENCES chart_database(id) ON DELETE CASCADE,
  name text NOT NULL,
  -- Birth data exactly as entered (see birthSchema in lib/astro/types.ts)
  birth jsonb NOT NULL,
  notes text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chart_database_id ON chart (database_id, lower(name));
