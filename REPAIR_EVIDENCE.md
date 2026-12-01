
## Follow-up repair: canonical callback origin and material path resolution

- Live production probe on 2026-12-01: `GET https://medhaven.onrender.com/api/auth/callback` returned `Location: https://localhost:10000/login?...`, confirming the deployed callback still trusted a stale localhost origin.
- The repair centralizes origin selection in `lib/auth/origin.ts`: configured localhost/loopback origins are rejected, the request origin is used server-side, and browser OAuth/reset links use the canonical configured public origin or the current browser origin.
- The repair preserves safe internal `next` paths for Google sign-in and rejects external, protocol-relative, and API destinations.
- `lib/materials/resource.ts` is now the shared Backblaze/external/unavailable resolver. API routes no longer call `decodeURIComponent` after `URLSearchParams.get`, preventing filenames containing spaces, punctuation, or literal percent sequences from being changed before delivery.
- Verification for this repair: `npm run test:regressions` passed (5 tests), `npm run typecheck` passed, `npm run test:quiz` passed (10 tests), focused ESLint passed with 0 errors and 7 pre-existing warnings, and the production build passed. Repository-wide ESLint remains blocked by pre-existing errors in unrelated legacy files and existing material-card effect/cache rules.
- No Supabase data or migrations were changed. The deployed Render service still requires deployment of the PR before the live callback probe can change; real Google provider and authenticated material-opening tests require controlled credentials/browser sessions.
