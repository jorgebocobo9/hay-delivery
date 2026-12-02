# Hay Delivery Request Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A mobile-first Next.js form where a customer requests hay delivery, sees their fee (or why the order doesn't qualify yet), and every request is saved in Supabase behind RLS.

**Architecture:** A pure rules engine (`lib/delivery/`) turns `{zip, baleType, bales}` into a `Quote` discriminated union and a customer message. A shared zod schema validates on the client and again in a Server Action, which quotes on the server and inserts only the raw request (no fee/zone/status columns), so a direct API insert can't fake a price. The database enforces the same rules with CHECK constraints, explicit column GRANTs and RLS.

**Tech Stack:** Next.js (App Router, latest), React 19, TypeScript strict, Tailwind, zod, libphonenumber-js, @supabase/supabase-js, Vitest, tsx.

**Spec:** `.brief/brief.pdf` (gitignored), `CLAUDE.md` business rules, and the decisions below.

## Global Constraints

- Zone 1: 0–250 tenths of a mile inclusive, $40, min 10 three-string / 15 two-string.
- Zone 2: 251–400 tenths inclusive, $55, min 25 three-string / 40 two-string.
- ZIP table (tenths): `32696: 30, 32621: 250, 32669: 251, 34470: 400, 32601: 401`.
- Over 400 tenths: exactly `Call for a custom quote: (352) 528-1255`
- Unknown ZIP: exactly `We don't have delivery pricing for ZIP {zip} yet. Call for a custom quote: (352) 528-1255.`
- Below minimum: `Zone {n} delivery is ${fee}. Add {k} more {baleType} bale{s} to qualify.` (`bale` when k = 1)
- Qualifies: `Your order qualifies for Zone {n} delivery. Delivery fee: ${fee}.`
- Bale types are exactly `2-string` and `3-string`; one type per request.
- Bales: whole number 1–1000. ZIP: trimmed, exactly `^\d{5}$` (ZIP+4 rejected; `00000` valid format).
- Phone: libphonenumber-js, default country US, must be valid with `country === 'US'`, stored as E.164 `+1XXXXXXXXXX`.
- Name: trimmed, 1–100 characters.
- Stored columns: `id, created_at, name, phone, zip, bale_type, bales`. Nothing else.
- Every valid request is saved, qualifying or not. Honeypot field `leave_blank` (renamed from `company` in review: autofill risk): if filled, skip the insert but respond as normal.
- No `.select()` after `.insert()`. No service role key in the app. Supabase env vars are server-only (no `NEXT_PUBLIC_`).
- Never read or print `.env*` other than `.env.example`. `npm test` passes before every commit.
- **Parallel execution:** subagents do not commit and do not touch `package.json`. The controller reviews and commits each task. All dependencies are installed in Task 0.

## Review Focus

1. **Form wiped after a server round trip.** React 19 resets uncontrolled forms after an action, so a customer with one bad field loses everything. The action returns submitted `values`; inputs use `defaultValue`. Test in Task 4.
2. **"Thank you" after a failed insert** (brief scenario 1). An insert error must return `status: 'error'` and no quote. Test in Task 4.
3. **Bale counts that look numeric but aren't whole numbers:** `"10.5"`, `"1e1"`, `"-3"`, `" 12 "`, `"1001"`. Reject all except `" 12 "` (trims to 12). Test in Task 2.
4. **Canadian +1 numbers** like `(416) 555-0199` parse as NANP but aren't US, so reject them. Test in Task 2.
5. **Double submit on a slow phone connection.** Disable the submit button while pending. Checked manually in Task 5.

## Dependency Graph

```
Task 0 Scaffold (controller, serial)
  ├─► Task 1 Rules engine     ┐
  ├─► Task 2 Validation       ├─ wave A: fully parallel
  └─► Task 3 Migration + RLS  ┘      (Task 3 needs no TS from 1/2)
         Task 1 + Task 2 ─► Task 4 Request handler + Server Action
         Task 2 + Task 4 contract ─► Task 5 Form UI   (wave B: 4 and 5 parallel against the pinned SubmitState contract; 5 merges after 4)
  all ─► Task 6 README, CLAUDE.md layout, whole-branch review, PR
User gate: apply Task 3's migration to your hosted project and run `npm run check:rls` (needs your credentials).
```

---

### Task 0: Scaffold (controller does this; blocks everything)

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `vitest.config.ts`, `app/layout.tsx`, `app/globals.css`, `.env.example`
- Modify: `.gitignore` (keep existing lines; add anything create-next-app adds, like `next-env.d.ts`, `*.tsbuildinfo`)
- Keep untouched: `README.md`, `CLAUDE.md`, `.claude/`, `.brief/`

- [ ] **Step 1:** `create-next-app` refuses non-empty directories, so run it in the scratchpad (`--ts --tailwind --eslint --app --no-src-dir --import-alias "@/*" --use-npm`). Then copy everything except `README.md`, `.gitignore` and `node_modules` into the repo, and run `npm install`.
- [ ] **Step 2:** `npm i zod libphonenumber-js @supabase/supabase-js server-only` and `npm i -D vitest tsx @vitejs/plugin-react vite-tsconfig-paths`.
- [ ] **Step 3:** Scripts: `"test": "vitest run"`, `"typecheck": "tsc --noEmit"`, `"check:rls": "tsx --env-file=.env.local scripts/check-rls.ts"`. `vitest.config.ts` uses the tsconfig paths plugin, `environment: 'node'`, `include: ['tests/**/*.test.ts']`, `passWithNoTests: true`.
- [ ] **Step 4:** `.env.example`:
  ```
  SUPABASE_URL=https://your-project-ref.supabase.co
  SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key
  # Only for npm run check:rls (pre-created test users, see README)
  RLS_STAFF_EMAIL=staff@example.com
  RLS_STAFF_PASSWORD=change-me
  RLS_USER_EMAIL=customer@example.com
  RLS_USER_PASSWORD=change-me
  ```
  **Your `.env.local` must use these names.** I can't see which names it uses now.
- [ ] **Step 5:** Verify `npm test && npm run lint && npm run typecheck && npm run build`, all green.
- [ ] **Step 6:** Commit `chore: scaffold Next.js app with Vitest, zod, Supabase deps` (includes `.gitignore`, `CLAUDE.md` rule updates and this plan).

---

### Task 1: Rules engine and customer messages (wave A)

**Files:**
- Create: `lib/delivery/zips.ts`, `lib/delivery/zones.ts`, `lib/delivery/quote.ts`, `lib/delivery/messages.ts`
- Test: `tests/delivery/quote.test.ts`, `tests/delivery/messages.test.ts`

**Interfaces (produces):**
```ts
// zips.ts
export const ZIP_MILES_TENTHS: Readonly<Record<string, number>>;
export function lookupMilesTenths(zip: string): number | undefined; // own-property lookup only (no "toString", "__proto__")

// zones.ts
export type BaleType = '2-string' | '3-string';
export const BALE_TYPES: readonly ['2-string', '3-string'];
export type Zone = { id: 1 | 2; maxTenths: 250 | 400; feeDollars: 40 | 55; minimum: Record<BaleType, number> };
export function zoneForTenths(tenths: number): Zone | null; // null = over 40.0 miles

// quote.ts
export type Quote =
  | { kind: 'qualified'; zone: 1 | 2; feeDollars: 40 | 55; minimum: number }
  | { kind: 'below_minimum'; zone: 1 | 2; feeDollars: 40 | 55; minimum: number; shortfall: number; baleType: BaleType }
  | { kind: 'custom_quote' }
  | { kind: 'unknown_zip'; zip: string };
export function quoteDelivery(input: { zip: string; baleType: BaleType; bales: number }): Quote;

// messages.ts
export const CUSTOM_QUOTE_MESSAGE = 'Call for a custom quote: (352) 528-1255';
export function quoteMessage(q: Quote): string;
```

- [ ] **Step 1: Write failing tests** in `quote.test.ts`, table-driven with `it.each`:
  - Zones by ZIP (3-string, 100 bales): `32696`→zone 1/$40, `32621`→zone 1/$40, `32669`→zone 2/$55, `34470`→zone 2/$55, `32601`→`{kind:'custom_quote'}`.
  - `zoneForTenths(0)?.id === 1`, `(250)`→1, `(251)`→2, `(400)`→2, `(401)`→`null`.
  - Minimums at, below and above:
    - Zone 1 (`32696`): 3-string 9→shortfall 1, 10→qualified, 11→qualified. 2-string 14→1, 15→qualified, 16→qualified.
    - Zone 2 (`32669`): 3-string 24→1, 25→qualified, 26→qualified. 2-string 39→1, 40→qualified, 41→qualified.
  - Biggest shortfall: zone 2, 2-string, 1 bale → `shortfall: 39`.
  - Same order changes with the ZIP: 15 three-string is qualified at `32696` and `below_minimum` with shortfall 10 at `32669`.
  - Types never combine: there is no input that takes two types (compile-time). 14 two-string at zone 1 is below the minimum even though 14 ≥ 10.
  - `custom_quote` and `unknown_zip` ignore quantity: `32601` with 1 bale → `custom_quote`.
  - Unknown ZIPs: `00000` → `{kind:'unknown_zip', zip:'00000'}`, `99999` → unknown. `lookupMilesTenths('toString')` → `undefined`.
- [ ] **Step 2: Write failing tests** in `messages.test.ts`, one exact string per variant:
  - `'Zone 1 delivery is $40. Add 1 more 3-string bale to qualify.'`
  - `'Zone 2 delivery is $55. Add 39 more 2-string bales to qualify.'`
  - `'Your order qualifies for Zone 1 delivery. Delivery fee: $40.'`
  - `'Call for a custom quote: (352) 528-1255'` (exact equality)
  - `"We don't have delivery pricing for ZIP 00000 yet. Call for a custom quote: (352) 528-1255."`
- [ ] **Step 3:** Run `npx vitest run tests/delivery`. Expect FAIL (modules missing).
- [ ] **Step 4:** Implement. `zoneForTenths`: first zone where `tenths <= maxTenths`, otherwise `null`. Pure: no I/O, no React, no `Date`. `quoteMessage` uses an exhaustive `switch` with a `never` check.
- [ ] **Step 5:** Run `npx vitest run tests/delivery`. Expect PASS.
- [ ] **Step 6:** Hand back to the controller. Commit `feat: add pure delivery rules engine with zone/minimum tests`.

---

### Task 2: Shared validation schema (wave A)

**Files:**
- Create: `lib/validation.ts`
- Test: `tests/validation.test.ts`

**Interfaces:**
- Consumes: `BALE_TYPES`, `BaleType` from `@/lib/delivery/zones`. Until Task 1 lands, define the same tuple locally, and the controller swaps in the import at merge.
- Produces:
```ts
export const deliveryRequestSchema: z.ZodType<DeliveryRequest, unknown>; // object of strings in, normalized values out; unknown keys stripped
export type DeliveryRequest = { name: string; phone: string /* E.164 */; zip: string; baleType: BaleType; bales: number };
export type FieldName = 'name' | 'phone' | 'zip' | 'baleType' | 'bales';
export type FieldErrors = Partial<Record<FieldName, string>>;
export function toFieldErrors(error: z.ZodError): FieldErrors; // first message per field
```
Field error copy: `Enter your name` · `Enter a valid US phone number` · `Enter a 5-digit ZIP code` · `Choose a bale type` · `Enter a whole number of bales from 1 to 1,000`.

- [ ] **Step 1: Write failing tests.** Each asserts `success` and, on failure, the `toFieldErrors` key.
  - Valid baseline: `{name:' Ann ', phone:'(352) 528-1255', zip:' 32696 ', baleType:'3-string', bales:'12'}` → `{name:'Ann', phone:'+13525281255', zip:'32696', baleType:'3-string', bales:12}`.
  - Phone accepted: `352.528.1255`, `3525281255`, `+1 352 528 1255`, `1-352-528-1255` → all `+13525281255`.
  - Phone rejected: `''`, `123`, `052-528-1255`, `(416) 555-0199` (Canada), `+44 20 7946 0958`.
  - ZIP rejected: `3269`, `32696-1234`, `3269a`, `''`. `00000` accepted.
  - Bales rejected: `0`, `-3`, `10.5`, `1e1`, `''`, `abc`, `1001`. Accepted: `1`, `1000`, `' 12 '`.
  - baleType rejected: `'2 string'`, `'two-string'`, missing.
  - Name rejected: `'   '`, 101 characters. Accepted: `"O'Brien"`, `'José'`.
  - Extra keys stripped: input with `fee: 0, zone: 1` → output has no `fee`/`zone`.
- [ ] **Step 2:** Run `npx vitest run tests/validation.test.ts`. Expect FAIL.
- [ ] **Step 3:** Implement with `z.object`.
  - Strings are trimmed.
  - Bales: trimmed string must match `^\d{1,4}$`, then convert to a number in 1–1000. Don't use `z.coerce`, which accepts `1e1`.
  - Phone: `.transform` with `parsePhoneNumberFromString(v, 'US')`. Require `isValid() && country === 'US'`, output `.number`.
  - The module must import cleanly in the browser (no `server-only`).
- [ ] **Step 4:** Run the tests. Expect PASS.
- [ ] **Step 5:** Hand back. Commit `feat: add shared zod schema for delivery requests`.

---

### Task 3: Migration and RLS check script (wave A)

**Files:**
- Create: `supabase/migrations/20261202000000_create_delivery_requests.sql`, `scripts/check-rls.ts`

**Interfaces (produces):** table `public.delivery_requests` with columns `id uuid pk default gen_random_uuid()`, `created_at timestamptz not null default now()`, `name text`, `phone text`, `zip text`, `bale_type text`, `bales integer` (all not null). Task 4 inserts `{ name, phone, zip, bale_type, bales }`.

- [ ] **Step 1: Write the migration** (one transaction):
  - CHECKs:
    - `char_length(name) between 1 and 100 and name = btrim(name)`
    - `phone ~ '^\+1[2-9][0-9]{2}[2-9][0-9]{6}$'`
    - `zip ~ '^[0-9]{5}$'`
    - `bale_type in ('2-string','3-string')`
    - `bales between 1 and 1000`
  - `alter table ... enable row level security;`
  - `revoke all on public.delivery_requests from anon, authenticated;`
  - `grant insert (name, phone, zip, bale_type, bales) on public.delivery_requests to anon, authenticated;` These are column-level grants, so clients can't set `id` or `created_at`.
  - `grant select on public.delivery_requests to authenticated;`
  - Policy `public can submit requests`: `for insert to anon, authenticated with check (true)`. The CHECK constraints do the validating.
  - Policy `staff can read requests`: `for select to authenticated using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff')`.
  - No update or delete grants or policies.
- [ ] **Step 2: Write `scripts/check-rls.ts`.** It uses `createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })`, with a fresh client per role. It runs these checks in order, prints PASS/FAIL for each, and exits 1 on any FAIL:
  1. Anon inserts a valid row with `name = 'RLS check <uuid>'` and no `.select()` → no error.
  2. Anon `select` → error or `data.length === 0`.
  3. Anon insert with `bales: 0` → error (CHECK).
  4. Anon insert with an extra `created_at` → error (column grant).
  5. Anon `delete().eq('name', marker)` → error, or nothing deleted (staff confirms in check 7).
  6. Non-staff user signs in with `RLS_USER_*`, then `select` → `data.length === 0`.
  7. Staff user signs in with `RLS_STAFF_*`, then `select().eq('name', marker)` → exactly 1 row.
  - Test rows remain, because nobody has delete access (accepted). The README says so.
- [ ] **Step 3:** Check locally: `npx tsc --noEmit` and `npm test` pass. The live run waits for the user gate below.
- [ ] **Step 4:** Hand back. Commit `feat: add delivery_requests migration with grants, RLS, constraints`.

**User gate (after Task 3):**
1. You apply the migration yourself in the Supabase SQL editor. Do not use the Supabase connector.
2. You create the two test users and make one of them staff:
   ```sql
   update auth.users
   set raw_app_meta_data = raw_app_meta_data || '{"role":"staff"}'
   where email = '…';
   ```
3. You run `npm run check:rls`. All 7 checks should PASS.

---

### Task 4: Request handler and Server Action (wave B)

**Files:**
- Create: `lib/request/handle.ts`, `lib/supabase/server.ts`, `app/actions.ts`
- Test: `tests/request/handle.test.ts`

**Interfaces:**
- Consumes: `deliveryRequestSchema`, `toFieldErrors`, `FieldErrors` (Task 2); `quoteDelivery`, `quoteMessage`, `Quote` (Task 1); the column names from Task 3.
- Produces (the contract Task 5 builds against):
```ts
export type FormValues = Record<'name' | 'phone' | 'zip' | 'baleType' | 'bales', string>;
export type SubmitState =
  | { status: 'idle' }
  | { status: 'invalid'; fieldErrors: FieldErrors; values: FormValues }
  | { status: 'saved'; quote: Quote; message: string }
  | { status: 'error'; message: string; values: FormValues };
export const SAVE_FAILED_MESSAGE = "Sorry, we couldn't save your request. Please try again or call (352) 528-1255.";
export type InsertRow = { name: string; phone: string; zip: string; bale_type: BaleType; bales: number };
export type InsertFn = (row: InsertRow) => Promise<{ error: unknown | null }>;
export async function handleDeliveryRequest(formData: FormData, insert: InsertFn): Promise<SubmitState>;
// app/actions.ts ('use server')
export async function submitDeliveryRequest(prev: SubmitState, formData: FormData): Promise<SubmitState>;
```
`FormValues`, `SubmitState` and `SAVE_FAILED_MESSAGE` live in `lib/request/types.ts`, so Task 5 can import them before the handler exists.

- [ ] **Step 1: Write failing tests** using a `vi.fn()` insert:
  - Valid qualifying form → insert called once with exactly `{name, phone:'+1…', zip, bale_type, bales}`. Returns `saved` with `quote.kind === 'qualified'` and the Task 1 message.
  - Below minimum, `custom_quote` and `unknown_zip` forms → still inserted (every request is saved), and `saved` has the matching quote kind.
  - Invalid form → insert not called. Returns `invalid` with the right `fieldErrors` and `values` echoing the raw input.
  - Insert resolves `{error: {...}}` → `status: 'error'`, `message === SAVE_FAILED_MESSAGE`, no `quote` key. Insert that throws → same result.
  - Honeypot `company=spam` with a valid form → insert not called, returns `saved` (the bot can't tell).
  - Forged `fee=0&zone=1` fields → row passed to insert has no `fee`/`zone`, and the quote is the server's.
- [ ] **Step 2:** Run `npx vitest run tests/request`. Expect FAIL.
- [ ] **Step 3: Implement.** Order: read raw values → `safeParse` → `quoteDelivery` → insert unless honeypot → build state.
  - Log insert errors server-side with `console.error('delivery_requests insert failed', error.code)` only, with no personal data.
  - `lib/supabase/server.ts`: `import 'server-only'`, `createAnonClient()` reads `SUPABASE_URL`/`SUPABASE_PUBLISHABLE_KEY`, throws a clear error if either is missing, sets `persistSession: false`.
  - `app/actions.ts` wires `insert = row => createAnonClient().from('delivery_requests').insert(row)` with **no `.select()`**.
- [ ] **Step 4:** Run the tests, then `npm run typecheck`. Expect PASS.
- [ ] **Step 5:** Hand back. Commit `feat: add server action that validates, quotes and saves requests`.

---

### Task 5: Mobile-first form UI (wave B)

**Files:**
- Create: `components/delivery-form.tsx` (`'use client'`), `components/quote-result.tsx`
- Modify: `app/page.tsx`, `app/layout.tsx` (title "Request Hay Delivery — Farmers Direct Hay and Feed", `viewport` export)

**Interfaces:** Consumes `submitDeliveryRequest`, `SubmitState`, `FormValues` (Task 4 contract), `deliveryRequestSchema` and `toFieldErrors` (Task 2).

- [ ] **Step 1: Build the phone layout first (375px).**
  - Single column, `max-w-md mx-auto` at larger widths, 16px+ input text (stops iOS zoom), tap targets ≥ 44px.
  - Fields:
    - Name: `autocomplete="name"`
    - Phone: `type="tel" autocomplete="tel"`
    - ZIP: `inputMode="numeric" autocomplete="postal-code" maxLength={5}`
    - Bale type: radio group with large labels
    - Bales: `type="text" inputMode="numeric"`, deliberately not `type="number"`
  - Honeypot `company`: in an off-screen wrapper with `aria-hidden`, `tabIndex={-1}`, `autoComplete="off"`.
- [ ] **Step 2: Behavior.**
  - `useActionState(submitDeliveryRequest, {status:'idle'})`.
  - On submit, run `deliveryRequestSchema.safeParse` on the client. If it fails, `preventDefault` and show the errors. The server validates again regardless.
  - Fill inputs with `defaultValue` from `state.values`, and key the form on the state, so values survive the React 19 reset (Review Focus 1).
  - Disable the submit button and show "Sending…" while pending (Review Focus 5).
  - Errors: shown under each field and linked with `aria-describedby`/`aria-invalid`.
  - Results go in a `role="status" aria-live="polite"` region. `QuoteResult` styles by `quote.kind`: qualified, below-minimum, and the two call variants. The call variants make the phone number a `tel:+13525281255` link.
  - Clear the form after `saved`.
- [ ] **Step 3: Verify.** `npm run lint && npm run typecheck && npm test && npm run build` pass. Then `npm run dev` and a Playwright check at 375×812 and 1280×800:
  - Every ZIP in the table gives the right message.
  - Below-minimum copy is right.
  - Values survive an invalid phone number.
  - Double-tapping submit sends one request.
  - Screenshots go in the scratchpad.
- [ ] **Step 4:** Hand back. Commit `feat: add mobile-first delivery request form`.

---

### Task 6: Docs, review, PR (controller, serial)

**Files:** Modify `README.md`, `CLAUDE.md` (Layout section: add `lib/request/`, `lib/supabase/`, `scripts/check-rls.ts`, `npm run check:rls`).

- [ ] **Step 1: README.**
  - Prerequisites
  - `cp .env.example .env.local` and what each variable means
  - Applying the migration
  - Creating a staff user with the SQL above
  - `npm run dev`, `npm test`, `npm run check:rls` (needs network; leaves `RLS check …` rows behind)
  - The rules table
  - Design notes: why fee/zone aren't stored, the honeypot, column grants
- [ ] **Step 2:** Run `npm test && npm run lint && npm run typecheck && npm run build`. Use `/code-review` for a whole-branch review and fix what's confirmed.
- [ ] **Step 3:** Commit `docs: README setup and CLAUDE.md layout`.
- [ ] **Step 4:** Draft the PR description for you to edit. It covers what you asked Claude, what you checked, and what's unsure: no rate limiting, test rows left by `check:rls`, the `qualified` wording. You write and add Part 2. Push and open the PR only after you approve.
