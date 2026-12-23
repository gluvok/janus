-- ----------------------------------------------------------------------------
-- 9. Storage Bucket & Policies Setup
-- Target Bucket: 'mesto'
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('mesto', 'mesto', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Allow read access for mesto bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow insert access for mesto bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow update access for mesto bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow delete access for mesto bucket" ON storage.objects;

-- No policies: the bucket is public, so photos load by URL, and only the server's secret key,
-- which bypasses RLS, can list or write objects.

-- Notify PostgREST to reload schema
NOTIFY pgrst, 'reload schema';
