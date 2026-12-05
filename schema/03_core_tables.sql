-- ----------------------------------------------------------------------------
-- 3. Core Tables: Factories, Centers, Users, Sessions
-- ----------------------------------------------------------------------------

-- Factories table
CREATE TABLE factories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  receipt_images_per_row INT NOT NULL DEFAULT 2 CHECK (receipt_images_per_row BETWEEN 1 AND 2),
  api_key_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_factories_name CHECK (length(trim(name)) BETWEEN 3 AND 50),
  CONSTRAINT chk_factories_api_key_hash CHECK (api_key_hash ~ '^[a-f0-9]{64}$')
);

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


-- Migration ledger: each file in migrations/ inserts its own name first, so applying one twice
-- fails on the primary key and rolls back. A database built from schema.sql already holds every
-- migration, so they are all recorded here; add each new migration's name to this list too.
CREATE TABLE schema_migrations (
  name TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO schema_migrations (name) VALUES
  ('2026-12-01_changelog_views'),
  ('2026-12-01_drop_unused_constraints'),
  ('2026-12-01_entry_weighment_column'),
  ('2026-12-02_changelog_vehicle_number'),
  ('2026-12-02_entry_weights_and_write_guards'),
  ('2026-12-03_api_key_hash'),
  ('2026-12-03_changelog_entry_details'),
  ('2026-12-03_dashboard_net_weight'),
  ('2026-12-03_users_hard_delete'),
  ('2026-12-06_01_migration_ledger'),
  ('2026-12-06_02_default_privileges'),
  ('2026-12-06_03_plate_correction_locks'),
  ('2026-12-06_04_create_factory_rpc'),
  ('2026-12-06_05_session_cleanup');
