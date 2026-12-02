begin;

create table public.delivery_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  phone text not null,
  zip text not null,
  bale_type text not null,
  bales integer not null,
  constraint delivery_requests_name_check
    check (char_length(name) between 1 and 100 and name !~ '^\s|\s$'),
  constraint delivery_requests_phone_check
    check (phone ~ '^\+1[2-9][0-9]{2}[2-9][0-9]{6}$'),
  constraint delivery_requests_zip_check
    check (zip ~ '^[0-9]{5}$'),
  constraint delivery_requests_bale_type_check
    check (bale_type in ('2-string', '3-string')),
  constraint delivery_requests_bales_check
    check (bales between 1 and 1000)
);

alter table public.delivery_requests enable row level security;

-- API access to new tables is off on this project, so grants are explicit.
revoke all on public.delivery_requests from anon, authenticated;

-- Column-level grant: clients cannot set id or created_at.
grant insert (name, phone, zip, bale_type, bales)
  on public.delivery_requests to anon, authenticated;

grant select on public.delivery_requests to authenticated;

-- The CHECK constraints do the validating.
create policy "public can submit requests"
  on public.delivery_requests
  for insert
  to anon, authenticated
  with check (true);

-- Staff role lives in app_metadata (not user_metadata, which users can edit).
create policy "staff can read requests"
  on public.delivery_requests
  for select
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'staff');

commit;
