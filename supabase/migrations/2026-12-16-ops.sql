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
notify pgrst, 'reload schema';
