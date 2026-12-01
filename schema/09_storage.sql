-- ----------------------------------------------------------------------------
-- 8. Storage Bucket & Policies Setup
-- Target Bucket: 'mesto'
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('mesto', 'mesto', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Allow read access for mesto bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow insert access for mesto bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow update access for mesto bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow delete access for mesto bucket" ON storage.objects;

-- The bucket is public, so photos load by URL without any policy. Reading object rows
-- (listing the bucket) is limited to the server, so anon clients can't enumerate photos.
CREATE POLICY "Allow read access for mesto bucket"
ON storage.objects FOR SELECT TO service_role
USING (bucket_id = 'mesto');

CREATE POLICY "Allow insert access for mesto bucket"
ON storage.objects FOR INSERT TO service_role
WITH CHECK (
  bucket_id = 'mesto' AND
  name ~ '^[0-9]+/[^/]+$'
);

CREATE POLICY "Allow update access for mesto bucket"
ON storage.objects FOR UPDATE TO service_role
USING (bucket_id = 'mesto')
WITH CHECK (bucket_id = 'mesto');

CREATE POLICY "Allow delete access for mesto bucket"
ON storage.objects FOR DELETE TO service_role
USING (bucket_id = 'mesto');

-- Notify PostgREST to reload schema
NOTIFY pgrst, 'reload schema';
