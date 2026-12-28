-- ----------------------------------------------------------------------------
-- 3. Core Tables: Factories, Centers, Users, Sessions
-- ----------------------------------------------------------------------------

-- Factories table
CREATE TABLE factories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  receipt_images_per_row INT NOT NULL DEFAULT 2 CHECK (receipt_images_per_row BETWEEN 1 AND 2),
  api_key_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_factories_name CHECK (length(trim(name)) BETWEEN 3 AND 50),
  CONSTRAINT chk_factories_email CHECK (
    email IS NULL OR (
      email = lower(btrim(email))
      AND length(email) <= 254
      AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    )
  ),
  CONSTRAINT chk_factories_api_key_hash CHECK (api_key_hash ~ '^[a-f0-9]{64}$')
);
CREATE UNIQUE INDEX idx_factories_email_unique
  ON factories (lower(email))
  WHERE email IS NOT NULL;

-- Centers table
CREATE TABLE centers (
  id SERIAL PRIMARY KEY,
  factory_id INT NOT NULL REFERENCES factories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  api_key_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_centers_factory_name UNIQUE (factory_id, name),
  CONSTRAINT chk_centers_name CHECK (length(trim(name)) BETWEEN 3 AND 50),
  CONSTRAINT chk_centers_api_key_hash CHECK (api_key_hash ~ '^[a-f0-9]{64}$')
);
CREATE INDEX idx_centers_name_trgm ON centers USING gin (name gin_trgm_ops);

-- Users table
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  factory_id INT NOT NULL REFERENCES factories(id) ON DELETE RESTRICT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role role_enum NOT NULL DEFAULT 'operator',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_users_username CHECK (length(trim(username)) BETWEEN 3 AND 50),
  CONSTRAINT chk_users_name CHECK (length(trim(name)) BETWEEN 3 AND 50)
);
CREATE INDEX idx_users_factory_id ON users (factory_id);
CREATE INDEX idx_users_search_trgm ON users USING gin (name gin_trgm_ops, username gin_trgm_ops);

-- Sessions table
CREATE TABLE sessions (
  id SERIAL PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_sessions_user_id ON sessions (user_id);
CREATE INDEX idx_sessions_expires_at ON sessions (expires_at);

-- Support requests (free-text messages from staff, reviewed in a future admin dashboard)
CREATE TABLE support_requests (
  id SERIAL PRIMARY KEY,
  created_by INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_support_requests_message CHECK (length(trim(message)) BETWEEN 1 AND 2000)
);
CREATE INDEX idx_support_requests_created_by ON support_requests (created_by);
CREATE INDEX idx_support_requests_created_at ON support_requests (created_at DESC);
