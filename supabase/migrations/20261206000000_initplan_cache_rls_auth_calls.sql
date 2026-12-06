-- Initplan-cache auth function calls in RLS policies
--
-- Fixes the Supabase advisor `auth_rls_initplan` warnings (0003) on:
--   public.admin_audit_log, public.marketplace_listings (3 policies),
--   public.material_activity (2), public.migration_progress,
--   public.user_question_history (2)
--
-- Safe by construction: each policy is rebuilt from its own stored
-- definition (pg_policies). Expressions are unchanged except that
-- auth.uid() / auth.jwt() calls are wrapped as (select auth.uid()) /
-- (select auth.jwt()), which the planner evaluates once per statement
-- (initplan) instead of once per row. Policy names, commands, roles,
-- and permissions are preserved.
--
-- Apply with: supabase db push  (or run against the project database)

BEGIN;

DO $$
DECLARE
  r record;
  new_qual text;
  new_check text;
BEGIN
  FOR r IN
    SELECT
      schemaname,
      tablename,
      policyname,
      cmd,
      roles,
      qual,
      with_check
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'admin_audit_log',
        'marketplace_listings',
        'material_activity',
        'migration_progress',
        'user_question_history'
      )
      AND (
        position('auth.uid()' in coalesce(qual, '')) > 0
        OR position('auth.uid()' in coalesce(with_check, '')) > 0
        OR position('auth.jwt()' in coalesce(qual, '')) > 0
        OR position('auth.jwt()' in coalesce(with_check, '')) > 0
      )
  LOOP
    new_qual := replace(coalesce(r.qual, ''), 'auth.uid()', '(select auth.uid())');
    new_qual := replace(new_qual, 'auth.jwt()', '(select auth.jwt())');

    new_check := replace(coalesce(r.with_check, ''), 'auth.uid()', '(select auth.uid())');
    new_check := replace(new_check, 'auth.jwt()', '(select auth.jwt())');

    EXECUTE format('DROP POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);

    IF r.cmd = 'SELECT' THEN
      EXECUTE format(
        'CREATE POLICY %I ON %I.%I AS PERMISSIVE FOR SELECT TO %s USING (%s)',
        r.policyname, r.schemaname, r.tablename,
        array_to_string(ARRAY(SELECT quote_ident(role) FROM unnest(r.roles) AS role), ','),
        coalesce(new_qual, 'true')
      );
    ELSIF r.cmd = 'INSERT' THEN
      IF new_check IS NULL OR new_check = '' THEN
        EXECUTE format(
          'CREATE POLICY %I ON %I.%I AS PERMISSIVE FOR INSERT TO %s WITH CHECK (true)',
          r.policyname, r.schemaname, r.tablename,
          array_to_string(ARRAY(SELECT quote_ident(role) FROM unnest(r.roles) AS role), ',')
        );
      ELSE
        EXECUTE format(
          'CREATE POLICY %I ON %I.%I AS PERMISSIVE FOR INSERT TO %s WITH CHECK (%s)',
          r.policyname, r.schemaname, r.tablename,
          array_to_string(ARRAY(SELECT quote_ident(role) FROM unnest(r.roles) AS role), ','),
          new_check
        );
      END IF;
    ELSIF r.cmd = 'UPDATE' THEN
      EXECUTE format(
        'CREATE POLICY %I ON %I.%I AS PERMISSIVE FOR UPDATE TO %s USING (%s) WITH CHECK (%s)',
        r.policyname, r.schemaname, r.tablename,
        array_to_string(ARRAY(SELECT quote_ident(role) FROM unnest(r.roles) AS role), ','),
        coalesce(new_qual, 'true'),
        coalesce(new_check, 'true')
      );
    ELSIF r.cmd = 'DELETE' THEN
      EXECUTE format(
        'CREATE POLICY %I ON %I.%I AS PERMISSIVE FOR DELETE TO %s USING (%s)',
        r.policyname, r.schemaname, r.tablename,
        array_to_string(ARRAY(SELECT quote_ident(role) FROM unnest(r.roles) AS role), ','),
        coalesce(new_qual, 'true')
      );
    ELSE
      -- ALL: recreate with both clauses when present
      IF new_check IS NULL OR new_check = '' THEN
        EXECUTE format(
          'CREATE POLICY %I ON %I.%I AS PERMISSIVE FOR ALL TO %s USING (%s)',
          r.policyname, r.schemaname, r.tablename,
          array_to_string(ARRAY(SELECT quote_ident(role) FROM unnest(r.roles) AS role), ','),
          coalesce(new_qual, 'true')
        );
      ELSE
        EXECUTE format(
          'CREATE POLICY %I ON %I.%I AS PERMISSIVE FOR ALL TO %s USING (%s) WITH CHECK (%s)',
          r.policyname, r.schemaname, r.tablename,
          array_to_string(ARRAY(SELECT quote_ident(role) FROM unnest(r.roles) AS role), ','),
          coalesce(new_qual, 'true'),
          new_check
        );
      END IF;
    END IF;
  END LOOP;
END $$;

COMMIT;
