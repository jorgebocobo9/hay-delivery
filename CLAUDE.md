# CLAUDE.md — Hay Delivery Request

Small Next.js app for Farmers Direct Hay and Feed: a customer requests hay delivery, sees their fee or why the order doesn't qualify yet, and the request is saved in Supabase.

## Stack
- Next.js (App Router) + TypeScript (strict), Tailwind
- Supabase (Postgres + Auth + RLS) via `@supabase/supabase-js`
- zod for validation, Vitest for tests

## Commands
- `npm run dev` — local dev server
- `npm test` — Vitest (must pass before any commit)
- `npm run lint` / `npm run typecheck`
- `npm run check:rls` — live RLS checks against the real Supabase project. Network-only; not part of `npm test`

## Layout
- `lib/delivery/` — pure rules engine (zones, minimums, quote, messages). No I/O, no React.
- `lib/validation.ts` — zod schema shared by client and server
- `lib/request/` — `handle.ts` (validate → quote → insert, insert injected) and `types.ts`
- `lib/supabase/server.ts` — server-only anon Supabase client
- `app/actions.ts` — Server Action wiring the handler to Supabase
- `app/page.tsx` + `components/` — mobile-first form and quote result
- `supabase/migrations/` — schema, constraints, RLS policies
- `scripts/check-rls.ts` — live RLS checks (`npm run check:rls`)
- `tests/` — Vitest specs

## Business rules (source of truth — do not change without asking)
- Zone 1: 0 to 25.0 road miles **inclusive**, $40, min 10 three-string or 15 two-string
- Zone 2: over 25.0 to 40.0 **inclusive**, $55, min 25 three-string or 40 two-string
- Over 40.0: show exactly `Call for a custom quote: (352) 528-1255`
- ZIP not in list: show `We don't have delivery pricing for ZIP {zip} yet. Call for a custom quote: (352) 528-1255.`
- Miles are stored as whole tenths (25.0 → 250) so boundaries compare as integers
- Below minimum: tell the customer how many more bales they need
- One bale type per request; never combine 2-string and 3-string toward a minimum
- ZIP mileage is hardcoded sample data in `lib/delivery/zips.ts`

## Rules for working in this repo
- Never read, print or edit `.env*` files except `.env.example`. Secrets only come from env vars.
- Validate and calculate fees on the server. Never trust a fee or zone sent from the browser.
- Never disable RLS or add a broad `select` policy to "fix" a query. Stop and ask instead.
- Staff role lives in `app_metadata` (not `user_metadata`, which users can edit).
- Public inserts must not use `.select()` after `.insert()` — anon has no read access.
- Every request is saved, qualifying or not. Store only the raw request; never store fee, zone or status — quotes are always derived from the rules engine.
- The Supabase project does not auto-grant API access to new tables: migrations need explicit GRANTs on top of RLS.
- Mobile first: design the phone layout first, then scale up.
- Keep the rules engine pure and fully tested; add a test for every rule change.
- If a hook or permission rule blocks you, stop and tell me why. Don't work around it with another tool or command.
