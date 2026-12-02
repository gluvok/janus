-- Renames factories.api_key and centers.api_key to api_key_hash, for a database that already
-- holds data. Centers already hold the SHA-256 hex digest of their key, so their values stay as
-- they are. Factories held the raw key: each is replaced by its SHA-256 hex digest (the same
-- digest the app computes), and the check now requires 64 hex characters as it does for centers.
-- Run it in the Supabase SQL editor right before the app deploy: the old app looks centers up by
-- api_key and the new one by api_key_hash, so devices are refused between the two.

BEGIN;

ALTER TABLE public.factories RENAME COLUMN api_key TO api_key_hash;
ALTER TABLE public.factories DROP CONSTRAINT chk_factories_api_key;
UPDATE public.factories
  SET api_key_hash = encode(sha256(convert_to(api_key_hash, 'UTF8')), 'hex');
ALTER TABLE public.factories
  ADD CONSTRAINT chk_factories_api_key_hash CHECK (api_key_hash ~ '^[a-f0-9]{64}$');
ALTER TABLE public.factories
  RENAME CONSTRAINT factories_api_key_key TO factories_api_key_hash_key;

ALTER TABLE public.centers RENAME COLUMN api_key TO api_key_hash;
ALTER TABLE public.centers
  RENAME CONSTRAINT chk_centers_api_key TO chk_centers_api_key_hash;
ALTER TABLE public.centers
  RENAME CONSTRAINT centers_api_key_key TO centers_api_key_hash_key;

COMMIT;
