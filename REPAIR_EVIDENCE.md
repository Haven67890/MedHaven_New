# MedHaven recovery evidence

- Production: https://medhaven.onrender.com
- Repository: https://github.com/Haven67890/MedHaven_New
- Supabase project: fexsfbdvewlmvzfnwqul
- Current production commit at task start: 7f76d4938a694cf0e5c29b788cceb7ea5830ebb4
- Live authoritative department: Medicine & Surgery, department id ff9f3c3d-8302-45e0-a755-532552ef7cb5; faculty Clinical Sciences id b2c3d4e5-0000-0000-0000-000000000002; University of Jos id a1b2c3d4-0000-0000-0000-000000000001.
- Live public course counts: 100L 42, 200L 5, 300L 5, 400L 8, 500L 8, 600L 9; PHS200 has 7 materials and 2 quizzes; PHS300 has 21 materials and 0 quizzes.
- Live RLS course policy is department-scoped through current_user_department_id(); public anon catalogue policy is separate.
- Live onboarding RPC already exists: complete_profile_onboarding(text, uuid, uuid, uuid, academic_level), validates institution hierarchy and preserves an existing non-null institutional assignment.
- Historical evidence: database academic_level enum is 100L through 600L; repository UI uses “FINAL YEAR” as a legacy clinical alias alongside 600L. No authoritative Foundation Year/FY record was found.
- Supabase logs on 2026-11-30 show successful Google OAuth authorization/callback and login events for the production origin, plus successful email password login. The live app’s missing-token callback response redirected to https://localhost:10000/login, proving a stale localhost site URL was being trusted by the callback.
- Initial Playwright run was blocked only because Chromium was not installed; Chromium was installed with `npx playwright install chromium`.
- No production database write has been made in this repair; no backup was needed because the implementation uses the existing RPC and preserves data rather than repairing rows speculatively.

Validation completed on the recovery branch: TypeScript check passed, focused ESLint passed, existing unit/engine tests passed (13 tests), production Playwright public/security suite passed (4 tests), and `next build` passed when supplied the live public Supabase URL plus a build-only placeholder anon key. Playwright produced public page screenshots under `test-results/`; these generated artifacts are not part of the source change.

Follow-up live database inspection confirmed that `complete_profile_onboarding(text, uuid, uuid, uuid, academic_level)` is an invoker-security function (`security_definer = false`) owned by `postgres`. It requires `auth.uid()`, validates the university/faculty/active-department relationship, preserves an existing non-null institutional assignment, and sets the temporary `app.allow_profile_onboarding` flag only around its profile upsert. Profiles have authenticated owner-scoped SELECT/INSERT/UPDATE policies. The `protect_profile_privilege_changes` trigger permits the onboarding RPC to update institutional fields but rejects role, account status, and admin-permission changes; direct client updates cannot change protected institutional or privilege fields. Course, material, quiz, quiz-question, and timetable SELECT policies remain department-scoped through `current_user_department_id()`.

The RPC has not been invoked against a production account during this follow-up because no dedicated controlled account credentials or authenticated browser sessions are available in the sandbox. No production rows were changed. Six-level authenticated RLS and complete email/Google OAuth journeys remain manual blockers pending controlled test accounts.
