-- REVIEW-ONLY PLAN — DO NOT APPLY AUTOMATICALLY
-- MedHaven restoration cleanup, prepared after live foreign-key inspection.
-- This file intentionally lives outside supabase/migrations until the owner approves
-- the exact deletion set. It must be converted into a new forward migration only
-- after the preflight queries below return the expected counts.

begin;
create schema if not exists medhaven_rollback_backup_20261130;

-- Preserve the already-created Jositex backups; create additional backups for any
-- rows selected for deletion in a future reviewed migration.
create table if not exists medhaven_rollback_backup_20261130.medical_cleanup_plan_metadata (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  note text not null
);
insert into medhaven_rollback_backup_20261130.medical_cleanup_plan_metadata (note)
values ('Review-only MedHaven cleanup plan; no production rows are deleted by this file.');

-- Preflight only: inspect dependencies before changing shared tables.
-- Required checks:
-- 1. courses grouped by department and legacy level, preserving all medical rows.
-- 2. profiles with university_id/faculty_id/department_id/undergraduate_programme_id.
-- 3. references from courses, profiles, staff, guides, and content tables into departments.
-- 4. academic_levels, semesters, and academic_sessions referenced by courses.
-- 5. remaining ecosystem_apps/app_features rows (MedHaven only).
-- 6. storage paths referenced by medical materials and quiz images.

-- Proposed reviewed sequence, not executable until the preflight is approved:
-- A. CREATE TABLE ... AS SELECT ... in this backup schema for every row to be removed.
-- B. Preserve all rows whose course is Medicine & Surgery or whose legacy course.level
--    is one of 100L–600L; preserve quiz questions, attempts, history, profiles, and assets.
-- C. Neutralize obsolete institutional links on profiles without deleting auth.users or profiles.
-- D. Remove only confirmed Political Science/Jositex content and orphaned catalogue rows.
-- E. Preserve courses.level, then remove normalized level/session/semester columns only if
--    a repository-wide code audit and preflight prove MedHaven no longer reads them.
-- F. Drop only tables proven unused by the restored MedHaven routes and APIs.
-- G. Run postflight counts and foreign-key checks; abort on any medical count decrease.

rollback;
