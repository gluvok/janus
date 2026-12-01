-- ----------------------------------------------------------------------------
-- 2. Custom Enumerated Types
-- ----------------------------------------------------------------------------
CREATE TYPE role_enum      AS ENUM ('admin', 'manager', 'operator');
CREATE TYPE weighment_type AS ENUM ('inbound', 'outbound', 'void');
CREATE TYPE entry_type AS ENUM ('in', 'out', 'void');
CREATE TYPE changelog_action AS ENUM ('void', 'plate_correction');
