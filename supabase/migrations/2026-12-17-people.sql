-- GARUD People: Employee Performance & Contribution Intelligence.
-- Additive only: three new tables and five helper functions. No existing table, column or row is changed.
--
-- Who can see what (enforced here, in the database, not only in the screens):
--   employee    their own record, their manager's name only, and the feedback written for them (never HR notes or AI drafts)
--   manager     the same, plus everyone who reports to them, directly or further down
--   leadership  everyone; can write feedback and reviews for anyone
--   hr          everyone; the only role that can add or change employees and settings
-- Performance records can be added but never edited or deleted, so every review keeps its full history.
-- A correction is a new record that says what changed, who changed it and why. Every change to a person's details
-- (access, manager, leave, dates) is kept in people_log, which only HR can read.
-- A review written by anyone but HR stays hidden from the employee until HR approves it; only HR can make it official.
-- Nobody can rate, correct or exclude work in their own score.
--
-- IMPORTANT: keep "Confirm email" ON in Supabase → Authentication → Providers → Email. A person is matched to their
-- employee record by a confirmed email the first time they sign in, and to that account only from then on.
--
-- After running this once, make yourself the first HR admin (change the name and email):
--   insert into public.people (name, email, access, track) values ('Your Name', 'you@yourcompany.com', 'hr', 'lead');

create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  email text not null unique check (email = lower(trim(email)) and email like '%@%'),
  user_id uuid unique references auth.users (id) on delete set null,   -- the account bound to this person at first sign-in
  aliases text[] not null default '{}',        -- other ways this person's name is written as an owner in GARUD
  department text not null default '',
  designation text not null default '',
  track text not null default 'execution' check (track in ('execution', 'am', 'lead')),
  manager_id uuid references public.people (id) on delete restrict,
  access text not null default 'employee' check (access in ('employee', 'manager', 'leadership', 'hr')),
  joined_on date,
  left_on date,
  leave jsonb not null default '[]'::jsonb,     -- [{"from": "2026-12-01", "to": "2026-12-05", "note": "..."}]
  active boolean not null default true,
  updated_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (manager_id is null or manager_id <> id)
);
alter table public.people add column if not exists user_id uuid unique references auth.users (id) on delete set null;
create index if not exists people_manager on public.people (manager_id);

create table if not exists public.people_log (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people (id) on delete restrict,
  changed_by text not null default '',
  at timestamptz not null default now(),
  before jsonb,
  after jsonb
);

create table if not exists public.perf_entries (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people (id) on delete restrict,
  kind text not null check (kind in ('feedback', 'review', 'self', 'comment', 'hr_note', 'rating', 'initiative',
                                     'exclude', 'adjust', 'pip', 'outcome', 'ai_draft', 'approval')),
  period text not null default '',              -- 2026-12, 2026-Q4 or 2026
  data jsonb not null default '{}'::jsonb,
  employee_can_see boolean not null default true,
  author_id uuid references public.people (id) on delete set null,
  author_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists perf_entries_person on public.perf_entries (person_id, kind, period);

create table if not exists public.perf_settings (
  id text primary key default 'org' check (id = 'org'),
  data jsonb not null default '{}'::jsonb,
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);

-- Helper functions. They run with the owner's rights so a policy on people can look at people without
-- calling itself. Each returns only what the signed-in person is allowed to know about themselves.
create or replace function public.garud_me() returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.people p
  join auth.users u on lower(u.email) = p.email
  where u.id = auth.uid() and u.email_confirmed_at is not null and p.active
    and (p.left_on is null or p.left_on >= current_date)
    and (p.user_id is null or p.user_id = u.id)
  limit 1
$$;
create or replace function public.garud_access() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select access from public.people where id = public.garud_me()), '')
$$;
-- Binds the signed-in account to its employee record the first time, so a later account with the same email gets nothing.
create or replace function public.garud_claim() returns void
language sql volatile security definer set search_path = public as $$
  update public.people set user_id = auth.uid() where id = public.garud_me() and user_id is null
$$;
-- The manager's name, and nothing else about them, for the employee's own page.
create or replace function public.garud_manager_name() returns text
language sql stable security definer set search_path = public as $$
  select m.name from public.people p join public.people m on m.id = p.manager_id where p.id = public.garud_me()
$$;
-- True when target reports to the signed-in person, directly or further down. Never true for oneself.
create or replace function public.garud_manages(target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  with recursive tree as (
    select id from public.people where manager_id = public.garud_me()
    union
    select p.id from public.people p join tree t on p.manager_id = t.id
  )
  select target is not null and target <> coalesce(public.garud_me(), '00000000-0000-0000-0000-000000000000'::uuid)
         and exists (select 1 from tree where id = target)
$$;
-- The author of a performance record is always the signed-in person, whatever the screen sent.
create or replace function public.garud_stamp_entry() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.author_id := public.garud_me();
  new.author_name := coalesce((select name from public.people where id = new.author_id), '');
  new.created_at := now();
  if new.kind in ('hr_note', 'ai_draft') then new.employee_can_see := false; end if;
  -- Only HR makes a review official or approves one. Anyone else's review waits, hidden from the employee.
  if public.garud_access() <> 'hr' then
    new.data := coalesce(new.data, '{}'::jsonb) - 'official_by_hr' - 'approves' - 'review_id';
    if new.kind = 'review' then new.employee_can_see := false; end if;
    if new.kind = 'approval' then raise exception 'Only HR can approve a review.'; end if;
  elsif new.kind <> 'review' then
    new.data := coalesce(new.data, '{}'::jsonb) - 'official_by_hr' - 'approves';
  end if;
  return new;
end $$;
drop trigger if exists garud_stamp_entry on public.perf_entries;
create trigger garud_stamp_entry before insert on public.perf_entries for each row execute function public.garud_stamp_entry();

-- Who changed a person or the settings is stamped here, and every change to a person is logged.
create or replace function public.garud_stamp_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_by := coalesce((select name from public.people where id = public.garud_me()), new.updated_by, '');
  new.updated_at := now();
  return new;
end $$;
create or replace function public.garud_log_person() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.people_log (person_id, changed_by, before, after)
  values (new.id, new.updated_by, case when tg_op = 'UPDATE' then to_jsonb(old) else null end, to_jsonb(new));
  return null;
end $$;
drop trigger if exists garud_log_person on public.people;
create trigger garud_log_person after insert or update on public.people for each row execute function public.garud_log_person();
drop trigger if exists garud_stamp_people on public.people;
create trigger garud_stamp_people before insert or update on public.people for each row execute function public.garud_stamp_change();
drop trigger if exists garud_stamp_settings on public.perf_settings;
create trigger garud_stamp_settings before insert or update on public.perf_settings for each row execute function public.garud_stamp_change();

revoke all on function public.garud_me(), public.garud_access(), public.garud_claim(), public.garud_manager_name(), public.garud_manages(uuid) from public, anon;
grant execute on function public.garud_me(), public.garud_access(), public.garud_claim(), public.garud_manager_name(), public.garud_manages(uuid) to authenticated;

alter table public.people enable row level security;
alter table public.perf_entries enable row level security;
alter table public.perf_settings enable row level security;
alter table public.people_log enable row level security;

drop policy if exists "people read" on public.people;
drop policy if exists "people add" on public.people;
drop policy if exists "people change" on public.people;
create policy "people read" on public.people for select to authenticated using (
  id = public.garud_me() or public.garud_access() in ('hr', 'leadership') or public.garud_manages(id));
create policy "people add" on public.people for insert to authenticated with check (public.garud_access() = 'hr');
create policy "people change" on public.people for update to authenticated using (public.garud_access() = 'hr') with check (public.garud_access() = 'hr');

drop policy if exists "perf read" on public.perf_entries;
drop policy if exists "perf add" on public.perf_entries;
create policy "perf read" on public.perf_entries for select to authenticated using (
  public.garud_access() in ('hr', 'leadership')
  or (public.garud_manages(person_id) and kind <> 'hr_note')
  or (person_id = public.garud_me() and employee_can_see and kind not in ('hr_note', 'ai_draft'))
  or (author_id = public.garud_me() and kind <> 'hr_note'));
-- For oneself: only a self-assessment, a comment or an achievement. Never a rating, a correction or an exclusion.
create policy "perf add" on public.perf_entries for insert to authenticated with check (
  public.garud_me() is not null and (
    (person_id = public.garud_me() and kind in ('self', 'comment', 'initiative'))
    or (person_id <> public.garud_me() and (
      (public.garud_access() = 'hr' and kind not in ('self', 'comment'))
      or (public.garud_access() = 'leadership' and kind in ('feedback', 'review', 'rating', 'initiative', 'exclude', 'adjust', 'pip', 'outcome', 'ai_draft'))
      or (public.garud_manages(person_id) and kind in ('feedback', 'review', 'rating', 'initiative', 'exclude', 'adjust', 'pip', 'outcome', 'ai_draft'))))));
-- No update or delete policy: performance records are permanent.

drop policy if exists "perf settings read" on public.perf_settings;
drop policy if exists "perf settings add" on public.perf_settings;
drop policy if exists "perf settings change" on public.perf_settings;
create policy "perf settings read" on public.perf_settings for select to authenticated using (true);
create policy "perf settings add" on public.perf_settings for insert to authenticated with check (public.garud_access() = 'hr');
create policy "perf settings change" on public.perf_settings for update to authenticated using (public.garud_access() = 'hr') with check (public.garud_access() = 'hr');

drop policy if exists "people log read" on public.people_log;
create policy "people log read" on public.people_log for select to authenticated using (public.garud_access() = 'hr');

revoke all on public.people, public.perf_entries, public.perf_settings, public.people_log from anon;
revoke update, delete, truncate on public.perf_entries from authenticated;
revoke delete, truncate on public.people, public.perf_settings from authenticated;
revoke insert, update, delete, truncate on public.people_log from authenticated;
grant select on public.people_log to authenticated;
grant select, insert, update on public.people to authenticated;
grant select, insert on public.perf_entries to authenticated;
grant select, insert, update on public.perf_settings to authenticated;
notify pgrst, 'reload schema';
