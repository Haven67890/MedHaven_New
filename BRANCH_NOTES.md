# MedHaven CI baseline fix branch

This branch makes CI green and cleans up legacy state.

## What this branch does

1. **Fixes the material-card React-compiler/lint errors** (`components/dashboard/material-card.tsx`)
   that have blocked repository-wide ESLint since October.
2. **Removes the dead legacy `medhaven_juth_hub.tsx`** at the repo root (unreferenced, 43KB).
3. **Adds the RLS init-plan optimization migration** (Supabase advisory warning fix) for the 9
   affected policies.
4. Documents the CI workflow fix that must be applied with `workflow` scope access.

## CI workflow fix (must be applied by a connection with `workflow` scope)

The CI lint step uses `npx eslint . --ext .ts,.tsx`, but ESLint 9 flat config removed the `--ext`
flag — the command fails immediately, which is why every CI run has failed since October 2.
Change the ESLint step in `.github/workflows/ci.yml` to:

```yaml
      - name: ESLint
        run: npx eslint .
```

and add `pull_request` triggers so PRs are gated:

```yaml
on:
  push:
    branches: [ main ]
  pull_request:
    branches: [ main ]
  workflow_dispatch: {}
```

## Verification checklist (run before merge)

- `npm run typecheck`
- `npm run lint`
- `npm run test:regressions`
- `npm run test:quiz`
- `npm run build`

## Supabase note

The 9 RLS init-plan warnings (`auth.uid()` → `(select auth.uid())`) are fixed by the migration
file in this branch, but applying it to the live database requires the Supabase/Postgres
connector to be connected. Enable leaked-password protection in Supabase Auth settings
(dashboard toggle, not SQL).
