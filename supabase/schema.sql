-- PerformIQ: database schema
-- Run this once in the Supabase SQL editor (Dashboard > SQL editor > New query).
-- Single workspace: every signed-in user can read and write. Nobody else can.

create extension if not exists "pgcrypto";

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  profile text,                              -- what the AI checks should know about this client
  created_at timestamptz not null default now()
);
-- For workspaces created before client notes existed:
alter table public.clients add column if not exists profile text;
-- Which outside data sources this client is allowed to spend calls on. Null means none are on.
alter table public.clients add column if not exists sources jsonb;

-- A person's own Google connection, for reading their Search Console and Analytics.
-- Unlike every other table here, this one is private to the person it belongs to: a refresh token
-- opens their Google account, so a teammate must not be able to read it.
create table if not exists public.google_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  refresh_token text not null,
  email text,
  updated_at timestamptz not null default now()
);
alter table public.google_tokens enable row level security;
drop policy if exists "own google read" on public.google_tokens;
drop policy if exists "own google write" on public.google_tokens;
drop policy if exists "own google update" on public.google_tokens;
drop policy if exists "own google delete" on public.google_tokens;
create policy "own google read" on public.google_tokens for select to authenticated using (user_id = auth.uid());
create policy "own google write" on public.google_tokens for insert to authenticated with check (user_id = auth.uid());
create policy "own google update" on public.google_tokens for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own google delete" on public.google_tokens for delete to authenticated using (user_id = auth.uid());

-- The invoice lifecycle. A client runs one or more engagements; an engagement produces deliverables;
-- a month's approved deliverables become one invoice. An invoice therefore points at many
-- deliverables, which is why their ids are held on the invoice rather than one id per invoice.
alter table public.clients add column if not exists brand jsonb;
alter table public.clients add column if not exists account_manager text;
alter table public.clients add column if not exists finance_email text;
alter table public.clients add column if not exists payment_terms int;
alter table public.clients add column if not exists currency text;
alter table public.clients add column if not exists seeded boolean default false;

create table if not exists public.engagements (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null,
  service_type text,
  billing_cycle text not null default 'retainer',   -- one_time | retainer | milestone
  active boolean not null default true,
  seeded boolean default false,
  created_at timestamptz not null default now()
);

create table if not exists public.deliverables (
  id uuid primary key default gen_random_uuid(),
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  description text not null,
  completed_on date,
  approval_status text not null default 'pending',  -- pending | approved | rejected
  approved_by text,
  approved_on date,
  seeded boolean default false,
  created_at timestamptz not null default now()
);

-- stage holds where the invoice is in the run; side holds a decision someone made about it
-- (disputed, on hold, written off). Overdue is not stored: it is the due date against today, and a
-- stored copy of that would go stale the moment the date passes.
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  engagement_id uuid references public.engagements(id) on delete set null,
  deliverable_ids jsonb not null default '[]'::jsonb,
  number text,
  amount numeric,
  currency text,
  issue_date date,
  due_date date,
  stage text not null default 'DELIVERY_APPROVED',
  side text,
  current_owner text,
  last_action_at timestamptz not null default now(),
  followups_sent int not null default 0,
  note text,
  seeded boolean default false,
  created_at timestamptz not null default now()
);

create table if not exists public.activity (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  actor text not null,
  action text not null,
  note text,
  at timestamptz not null default now(),
  seeded boolean default false
);
create index if not exists activity_invoice on public.activity (invoice_id, at);

-- Billing. One row per client per month, holding the steps that get skipped: the month's work
-- delivered, the invoice raised, the invoice sent. Whether finance was ever told about the client
-- is not a monthly fact, so it sits on the client.
alter table public.clients add column if not exists onboarded_on date;
alter table public.clients add column if not exists finance_told_on date;
alter table public.clients add column if not exists finance_told_by text;

create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  period text not null,
  steps jsonb not null default '{}'::jsonb,
  note text,
  created_at timestamptz not null default now(),
  unique (client_id, period)
);

create table if not exists public.checks (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,                 -- C1, C2 ...
  name text not null,
  how text not null,                         -- "Fail if ..."
  type text not null check (type in ('rule','ai')),
  origin text not null default 'Core',
  active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.runs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null,
  run_date date not null default current_date,
  row_count int not null,
  pass_count int not null,
  fails jsonb not null default '{}'::jsonb,  -- {"C1": 3, "C2": 1}
  cleared boolean not null default false,
  mode text not null default 'ai',           -- 'ai' or 'rules'
  results jsonb,                             -- rows and per-row results, for audit
  by_name text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists runs_client_date on public.runs (client_id, run_date);

create table if not exists public.process_status (
  client_id uuid not null references public.clients (id) on delete cascade,
  check_code text not null,
  status text not null default 'Open' check (status in ('Open','Fix agreed','Fixed')),
  updated_at timestamptz not null default now(),
  primary key (client_id, check_code)
);

-- Row-level security: signed-in users only.
alter table public.clients enable row level security;
alter table public.checks enable row level security;
alter table public.runs enable row level security;
alter table public.process_status enable row level security;

do $$
declare t text;
begin
  foreach t in array array['clients','checks','runs','process_status'] loop
    execute format('drop policy if exists "team read" on public.%I', t);
    execute format('drop policy if exists "team insert" on public.%I', t);
    execute format('drop policy if exists "team update" on public.%I', t);
    execute format('create policy "team read" on public.%I for select to authenticated using (true)', t);
    execute format('create policy "team insert" on public.%I for insert to authenticated with check (true)', t);
    execute format('create policy "team update" on public.%I for update to authenticated using (true) with check (true)', t);
  end loop;
end $$;
-- No delete policies: history cannot be deleted from the app.

-- The whole team shares these, the same way it shares clients and runs.
do $$ declare t text; begin
  foreach t in array array['engagements','deliverables','invoices','activity'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "team reads %s" on public.%I', t, t);
    execute format('drop policy if exists "team writes %s" on public.%I', t, t);
    execute format('drop policy if exists "team updates %s" on public.%I', t, t);
    execute format('drop policy if exists "team deletes %s" on public.%I', t, t);
    execute format('create policy "team reads %s" on public.%I for select to authenticated using (true)', t, t);
    execute format('create policy "team writes %s" on public.%I for insert to authenticated with check (true)', t, t);
    execute format('create policy "team updates %s" on public.%I for update to authenticated using (true) with check (true)', t, t);
    execute format('create policy "team deletes %s" on public.%I for delete to authenticated using (true)', t, t);
  end loop; end $$;

alter table public.bills enable row level security;
drop policy if exists "team reads bills" on public.bills;
drop policy if exists "team writes bills" on public.bills;
drop policy if exists "team updates bills" on public.bills;
create policy "team reads bills" on public.bills for select to authenticated using (true);
create policy "team writes bills" on public.bills for insert to authenticated with check (true);
create policy "team updates bills" on public.bills for update to authenticated using (true) with check (true);

-- Table privileges. Row-level security decides which rows; these grants let the
-- signed-in role reach the tables at all. Newer Supabase projects do not add them
-- automatically. Nothing is granted to visitors who are not signed in.
grant usage on schema public to authenticated;
grant select, insert, update on public.clients, public.checks, public.runs, public.process_status to authenticated;
grant select, insert, update, delete on public.google_tokens to authenticated;
grant select, insert, update on public.bills to authenticated;
grant select, insert, update, delete on public.engagements, public.deliverables, public.invoices, public.activity to authenticated;

-- PerformIQ 2.0: one table for scope versions, month plans, billing lines, KPI targets, Search Console
-- snapshots and the event log. Additive only: no existing table or row is changed.
create table if not exists public.ops (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  kind text not null check (kind in ('scope','plan','invoice','kpi','snap','event')),
  period text,                               -- YYYY-MM for plan, invoice and snap rows
  data jsonb not null default '{}'::jsonb,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ops_client_kind on public.ops (client_id, kind, period);
alter table public.ops enable row level security;
drop policy if exists "team reads ops" on public.ops;
drop policy if exists "team writes ops" on public.ops;
drop policy if exists "team updates ops" on public.ops;
drop policy if exists "team deletes ops" on public.ops;
create policy "team reads ops" on public.ops for select to authenticated using (true);
create policy "team writes ops" on public.ops for insert to authenticated with check (true);
create policy "team updates ops" on public.ops for update to authenticated using (true) with check (true);
create policy "team deletes ops" on public.ops for delete to authenticated using (true);
grant select, insert, update, delete on public.ops to authenticated;

-- Core checks.
insert into public.checks (code, name, how, type, origin) values
  ('C1','Flag matches the live page','Fail if the live page or the sheet evidence contradicts the flag.','ai','Core'),
  ('C2','No live URL with traffic is taken down','Fail if the recommendation drafts, noindexes, deletes or unpublishes a URL that has sessions.','rule','Core'),
  ('C3','Recommendation is in proportion to the issue','Fail if a smaller fix would solve the flagged issue.','ai','Core'),
  ('C4','Evidence is available','Fail if the live page could not be read and the row has no evidence of its own.','rule','Core'),
  ('C5','Recommendation is stated','Fail if the row has no recommendation.','rule','Core'),
  ('C6','Stronger URL is kept when two pages overlap','When a row flags duplicate or cannibalising pages, fail if the recommendation removes or noindexes the page that ranks higher.','ai','Core'),
  ('C7','URL in the deliverable is live','Fail if the URL does not return a 200 page.','rule','Core'),
  ('C8','Recommendation is not already done','Fail if the live page or the evidence shows that what the recommendation asks for is already in place.','ai','Core'),
  ('C9','Recommendation is specific to this page','Fail if the recommendation is generic and could be pasted onto any page without change.','ai','Core'),
  ('C10','No duplicate rows','Fail if another row has the same URL and the same flag.','rule','Core'),
  ('C11','URL is the final address','Fail if the URL redirects to a different address.','rule','Core')
on conflict (code) do nothing;

-- OPTIONAL: only allow sign-ups from your company domain.
-- Replace yourcompany.com, then remove the comment markers and run.
--
-- create or replace function public.enforce_signup_domain() returns trigger
-- language plpgsql security definer as $$
-- begin
--   if new.email not ilike '%@yourcompany.com' then
--     raise exception 'Sign-up is limited to yourcompany.com email addresses';
--   end if;
--   return new;
-- end $$;
-- drop trigger if exists enforce_signup_domain on auth.users;
-- create trigger enforce_signup_domain before insert on auth.users
--   for each row execute function public.enforce_signup_domain();
