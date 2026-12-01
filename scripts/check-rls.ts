import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const REQUIRED = [
  'SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY',
  'RLS_STAFF_EMAIL',
  'RLS_STAFF_PASSWORD',
  'RLS_USER_EMAIL',
  'RLS_USER_PASSWORD',
] as const

const missing = REQUIRED.filter((k) => !process.env[k])
if (missing.length > 0) {
  console.error(`Missing environment variables: ${missing.join(', ')}`)
  console.error('Copy .env.example to .env.local and fill them in.')
  process.exit(1)
}

const env = (k: (typeof REQUIRED)[number]): string => process.env[k] as string

const TABLE = 'delivery_requests'
const marker = `RLS check ${randomUUID()}`

const validRow = {
  name: marker,
  phone: '+13525550100',
  zip: '32696',
  bale_type: '3-string',
  bales: 12,
}

function freshClient(): SupabaseClient {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_PUBLISHABLE_KEY'), {
    auth: { persistSession: false },
  })
}

let failures = 0

function report(n: number, label: string, pass: boolean, detail: string): void {
  if (!pass) failures++
  console.log(`${pass ? 'PASS' : 'FAIL'} ${n}. ${label} (${detail})`)
}

async function signIn(
  email: string,
  password: string,
): Promise<{ client: SupabaseClient; error: string | null }> {
  const client = freshClient()
  const { error } = await client.auth.signInWithPassword({ email, password })
  return { client, error: error ? error.message : null }
}

function describe(error: { code?: string; message: string } | null | undefined): string {
  return error ? `code=${error.code ?? 'none'}: ${error.message}` : 'no error'
}

async function main(): Promise<void> {
  // 1. Anon valid insert, no .select()
  const anon = freshClient()
  {
    const { error } = await anon.from(TABLE).insert(validRow)
    report(1, 'anon can insert a valid row', !error, error ? error.message : 'no error')
  }

  // 2. Anon cannot read: permission denied (42501) or an empty result
  {
    const { data, error } = await anon.from(TABLE).select('*')
    if (error) {
      report(2, 'anon cannot select', error.code === '42501', describe(error))
    } else {
      const rows = (data ?? []).length
      report(2, 'anon cannot select', rows === 0, `no error, empty result, rows=${rows}`)
    }
  }

  // 3. CHECK constraint rejects bales = 0 (23514 check_violation)
  {
    const { error } = await anon.from(TABLE).insert({ ...validRow, bales: 0 })
    report(3, 'anon insert with bales=0 is rejected', error?.code === '23514', describe(error))
  }

  // 4. Column grant blocks created_at (42501)
  {
    const { error } = await anon
      .from(TABLE)
      .insert({ ...validRow, created_at: '2000-01-01T00:00:00Z' })
    report(4, 'anon insert with created_at is rejected', error?.code === '42501', describe(error))
  }

  // 5. Anon cannot delete: 42501, or no error with check 7 confirming survival
  {
    const { error } = await anon.from(TABLE).delete().eq('name', marker)
    report(
      5,
      'anon delete is denied',
      !error || error.code === '42501',
      error ? describe(error) : 'no error; check 7 confirms the row survives',
    )
  }

  // 6. Non-staff authenticated user sees nothing
  {
    const { client, error: signInError } = await signIn(
      env('RLS_USER_EMAIL'),
      env('RLS_USER_PASSWORD'),
    )
    if (signInError) {
      report(6, 'non-staff user sees no rows', false, `sign-in failed: ${signInError}`)
    } else {
      const { data, error } = await client.from(TABLE).select('*')
      const rows = data?.length ?? 0
      report(
        6,
        'non-staff user sees no rows',
        !error && rows === 0,
        error ? error.message : `rows=${rows}`,
      )
    }
  }

  // 7. Staff sees exactly the marker row
  {
    const { client, error: signInError } = await signIn(
      env('RLS_STAFF_EMAIL'),
      env('RLS_STAFF_PASSWORD'),
    )
    if (signInError) {
      report(7, 'staff user sees the test row', false, `sign-in failed: ${signInError}`)
    } else {
      const { data, error } = await client.from(TABLE).select('*').eq('name', marker)
      const rows = data?.length ?? 0
      report(
        7,
        'staff user sees the test row',
        !error && rows === 1,
        error ? error.message : `rows=${rows}`,
      )
    }
  }

  console.log(
    failures === 0
      ? '\nAll 7 checks passed. Test rows remain (no delete access, accepted).'
      : `\n${failures} check(s) FAILED.`,
  )
  process.exit(failures === 0 ? 0 : 1)
}

main().catch((e: unknown) => {
  console.error('Unexpected error:', e instanceof Error ? e.message : 'unknown')
  process.exit(1)
})
