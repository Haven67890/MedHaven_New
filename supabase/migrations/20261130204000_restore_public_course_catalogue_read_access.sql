-- Restore the public MedHaven course catalogue read path.
--
-- The public /courses page uses the anon Supabase key and selects only
-- non-sensitive course catalogue fields. Keep authenticated course access
-- governed by the existing department-members policy; do not broaden it here.

GRANT SELECT ON TABLE public.courses TO anon;

DROP POLICY IF EXISTS "Public visitors can view course catalogue" ON public.courses;

CREATE POLICY "Public visitors can view course catalogue"
  ON public.courses
  FOR SELECT
  TO anon
  USING (true);
