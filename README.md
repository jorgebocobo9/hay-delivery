# Hay Delivery Request

A small web app for Farmers Direct Hay and Feed. A customer enters their name, phone, ZIP, bale type and number of bales. The app shows the delivery fee, or says why the order doesn't qualify yet, and saves the request in Supabase.

## Stack

Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind v4, zod, libphonenumber-js, `@supabase/supabase-js`, Vitest. It was built on Node 24 (`@types/node` is `^24`); `package.json` sets no `engines` field.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your env file and fill in the values:

   ```bash
   cp .env.example .env.local
   ```

   | Variable | Used for |
   | --- | --- |
   | `SUPABASE_URL` | Your Supabase project URL. |
   | `SUPABASE_PUBLISHABLE_KEY` | Your project's publishable key. |
   | `RLS_STAFF_EMAIL`, `RLS_STAFF_PASSWORD` | Staff test user. Only for `npm run check:rls`. |
   | `RLS_USER_EMAIL`, `RLS_USER_PASSWORD` | Non-staff test user. Only for `npm run check:rls`. |

   None of these have a `NEXT_PUBLIC_` prefix, so none reach the browser. All database access goes through the Server Action.

3. Apply the migration. Paste `supabase/migrations/20261202000000_create_delivery_requests.sql` into the Supabase SQL editor and run it. It runs in one transaction.

   The project has "grant API access to new tables" turned off, so the migration grants access explicitly. It sets up:

   - anon and authenticated users may INSERT only the five data columns (`name`, `phone`, `zip`, `bale_type`, `bales`)
   - only staff can SELECT, through `app_metadata.role = 'staff'`
   - nobody can UPDATE or DELETE
   - CHECK constraints that mirror the zod rules

4. Create a staff user (only needed to read requests, and for `check:rls`). In the Supabase dashboard go to Authentication → Users, add a user and tick Auto Confirm. Then run this in the SQL editor:

   ```sql
   update auth.users
   set raw_app_meta_data = raw_app_meta_data || '{"role":"staff"}'
   where email = '…';
   ```

   The role goes in `app_metadata` because users can edit their own `user_metadata`, so a role stored there could be faked.

5. For `npm run check:rls`, also create one non-staff user the same way (Auto Confirm, no SQL update). Put both users' credentials in `.env.local`.

6. Start the app:

   ```bash
   npm run dev
   ```

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Local dev server. |
| `npm test` | Vitest. No network needed. |
| `npm run lint` | ESLint. |
| `npm run typecheck` | Runs `next typegen`, then `tsc --noEmit`. |
| `npm run check:rls` | Runs 7 live checks against your real Supabase project. Needs network and the `RLS_*` variables. Not part of `npm test`. |

`check:rls` leaves one `RLS check <uuid>` row behind on every run, because nobody has delete access. This is expected.

### Testing on a phone

Use the production server. Next 16's dev server blocks dev requests from other devices by default.

```bash
npm run build && npm run start -- -H 0.0.0.0
```

Then open `http://<your-computer's-LAN-IP>:3000` on the phone.

## Delivery rules

| Case | Result |
| --- | --- |
| Zone 1: 0 to 25.0 road miles, inclusive | $40. Minimum 10 three-string or 15 two-string bales. |
| Zone 2: over 25.0 to 40.0 road miles, inclusive | $55. Minimum 25 three-string or 40 two-string bales. |
| Over 40.0 miles | `Call for a custom quote: (352) 528-1255` |
| ZIP not in the list | `We don't have delivery pricing for ZIP {zip} yet. Call for a custom quote: (352) 528-1255.` |
| Below the minimum | The zone and fee, plus how many more bales are needed. |

- One bale type per request. Two-string and three-string are never combined toward a minimum.
- ZIP distances are sample data hardcoded in `lib/delivery/zips.ts`. Miles are stored as whole tenths, so boundaries compare as integers.

## Design notes

- Fee, zone and status are never stored. Quotes are always derived from the rules engine, so a direct API insert can't fake a price.
- The server validates again even though the browser does too.
- There is no `.select()` after the insert, because anon has no read access.
- The `leave_blank` honeypot: if it is filled, the insert is skipped but the response looks normal. It was renamed from `company` because browsers autofill that.
- Column-level grants stop clients from setting `id` or `created_at`.
- Every request is saved, including ones that don't qualify.
- The form keeps what the customer typed unless the order qualifies.
- Light theme only.

## Known limits

- No rate limiting or CAPTCHA, only the honeypot.
- Resubmitting after "add N more bales" saves another row.
- `check:rls` leaves test rows behind.
- Not deployed. It runs locally.
