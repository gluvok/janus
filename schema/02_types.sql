-- ----------------------------------------------------------------------------
-- 2. Custom Enumerated Types
-- ----------------------------------------------------------------------------
CREATE TYPE role_enum      AS ENUM ('admin', 'manager', 'operator');
-- 'split': an automatic weighment broken up by a plate correction. It is
-- kept (records are never deleted) but no longer pairs its entries; see correct_automatic_entry_plate.
CREATE TYPE weighment_type AS ENUM ('inbound', 'outbound', 'void', 'split');
CREATE TYPE entry_type AS ENUM ('in', 'out', 'void');
-- 'split': an entry whose weighment was split by a plate correction on another reading.
CREATE TYPE change_action AS ENUM ('void', 'plate_correction', 'split');
