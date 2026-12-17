-- GARUD Leadership: quarterly plans, monthly progress, AI evaluation and quarterly scores.
-- Additive only: one new table, two helper functions and their rules. Needs 2026-12-17-people.sql first.
--
-- Everything is a permanent record in lead_entries: a plan, a goal (a later version of a goal is a new record with
-- the same goal key), a submission, an approval, a change request and its approval, a monthly report, an employee's
-- progress update, an AI question, an answer, an evaluation, and the final approved score. Nothing is edited or
-- deleted, so the approved plan, every change and its reason stay available for comparison, quarter after quarter.
--
-- Who can see a record: HR and leadership see everything; a leader sees their own plan and everything in it; a
-- leader's managers see that plan; a person sees what is about them (their goals, questions, evaluation, score).
-- Who can write it: a leader writes their plan, goals for themselves and their team, submissions, change requests
-- and reports; someone above the leader (or HR or leadership) approves; a person writes their own progress and
-- answers; nobody writes their own evaluation or final score; only HR makes a final score official.

create table if not exists public.lead_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('plan', 'goal', 'submit', 'approve', 'change', 'change_ok', 'report', 'progress',
                                     'question', 'answer', 'evaluation', 'final')),
  quarter text not null check (quarter ~ '^[0-9]{4}-Q[1-4]$'),
  plan_id uuid,                                     -- the plan record this belongs to (a plan points to itself)
  leader_id uuid not null references public.people (id) on delete restrict,   -- set from the plan, never from the screen
  person_id uuid not null references public.people (id) on delete restrict,   -- who the record is about
  data jsonb not null default '{}'::jsonb,
  author_id uuid references public.people (id) on delete set null,
  author_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists lead_entries_plan on public.lead_entries (plan_id, kind);
create index if not exists lead_entries_person on public.lead_entries (person_id, quarter);

-- Everyone below the signed-in person, as a set (fast to test against many rows).
create or replace function public.garud_team() returns setof uuid
language sql stable security definer set search_path = public as $$
  with recursive tree as (
    select id from public.people where manager_id = public.garud_me()
    union
    select p.id from public.people p join tree t on p.manager_id = t.id
  )
  select id from tree where id <> coalesce(public.garud_me(), '00000000-0000-0000-0000-000000000000'::uuid)
$$;
-- True when the signed-in person reports to `boss`, directly or further down.
create or replace function public.garud_is_under(boss uuid) returns boolean
language sql stable security definer set search_path = public as $$
  with recursive up as (
    select manager_id as id, 1 as depth from public.people where id = public.garud_me()
    union
    select p.manager_id, u.depth + 1 from public.people p join up u on p.id = u.id where u.depth < 50
  )
  select boss is not null and exists (select 1 from up where id = boss)
$$;
revoke all on function public.garud_team(), public.garud_is_under(uuid) from public, anon;
grant execute on function public.garud_team(), public.garud_is_under(uuid) to authenticated;

-- The author, the time and the plan's leader are stamped here; a record cannot claim another plan's leader.
create or replace function public.garud_stamp_lead() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_leader uuid; v_quarter text;
begin
  new.author_id := public.garud_me();
  new.author_name := coalesce((select name from public.people where id = new.author_id), '');
  new.created_at := now();
  if jsonb_typeof(coalesce(new.data, '{}'::jsonb)) <> 'object' then raise exception 'Bad data.'; end if;
  -- Keys the screens read as facts about the record are never taken from the record's own data.
  new.data := coalesce(new.data, '{}'::jsonb) - 'official' - 'id' - 'person_id' - 'leader_id' - 'at' - 'by' - 'okAt' - 'okBy';
  if new.kind not in ('change_ok', 'approve') then new.data := new.data - 'rejected'; end if;
  if new.kind = 'plan' then
    new.plan_id := new.id;
    new.person_id := new.leader_id;
  else
    select leader_id, quarter into v_leader, v_quarter from public.lead_entries where id = new.plan_id and kind = 'plan';
    if v_leader is null then raise exception 'Unknown plan.'; end if;
    new.leader_id := v_leader;
    new.quarter := v_quarter;
  end if;
  if new.kind in ('submit', 'report', 'change', 'approve', 'change_ok') then new.person_id := new.leader_id; end if;
  -- Organisation-level goals come from HR or leadership only.
  if new.kind = 'goal' and new.data->>'level' = 'org' and public.garud_access() not in ('hr', 'leadership') then raise exception 'Only leadership sets organisation goals.'; end if;
  -- An approval names the submission it approves, which must be the latest, with no goal written after it.
  if new.kind = 'approve' then
    if new.data->>'submit_id' is null or new.data->>'submit_id' <> coalesce((select id::text from public.lead_entries where plan_id = new.plan_id and kind = 'submit' order by created_at desc, id desc limit 1), '')
       or exists (select 1 from public.lead_entries g where g.plan_id = new.plan_id and g.kind = 'goal'
                  and g.created_at > (select created_at from public.lead_entries where id::text = new.data->>'submit_id'))
    then raise exception 'This plan changed after it was submitted. Reload and review it again.'; end if;
  end if;
  if new.kind in ('final', 'evaluation') and new.data ? 'score' and new.data->>'score' is not null
     and not (jsonb_typeof(new.data->'score') = 'number' and (new.data->>'score')::numeric between 0 and 100) then raise exception 'A score is a number from 0 to 100.'; end if;
  if new.kind = 'final' then
    if not (jsonb_typeof(new.data->'score') = 'number') then raise exception 'A final score is a number from 0 to 100.'; end if;
    new.data := new.data || jsonb_build_object('official', public.garud_access() = 'hr');
  end if;
  return new;
end $$;
drop trigger if exists garud_stamp_lead on public.lead_entries;
create trigger garud_stamp_lead before insert on public.lead_entries for each row execute function public.garud_stamp_lead();

-- A person with a goal in a plan may see that the plan exists and was approved, and the changes to their own goals,
-- but not other people's goals or the leader's reports.
create or replace function public.garud_lead_shared(p_plan uuid, p_kind text, p_data jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when p_kind in ('plan', 'submit', 'approve') then exists (select 1 from public.lead_entries g
      where g.plan_id = p_plan and g.kind = 'goal' and g.person_id = public.garud_me())
    when p_kind = 'change' then exists (select 1 from public.lead_entries g
      where g.plan_id = p_plan and g.kind = 'goal' and g.person_id = public.garud_me() and g.data->>'key' = p_data->>'key')
    when p_kind = 'change_ok' then exists (select 1 from public.lead_entries c join public.lead_entries g
      on g.plan_id = c.plan_id and g.kind = 'goal' and g.data->>'key' = c.data->>'key'
      where c.kind = 'change' and c.id::text = p_data->>'change_id' and c.plan_id = p_plan and g.person_id = public.garud_me())
    else false end
$$;
revoke all on function public.garud_lead_shared(uuid, text, jsonb) from public, anon;
grant execute on function public.garud_lead_shared(uuid, text, jsonb) to authenticated;

alter table public.lead_entries enable row level security;

drop policy if exists "lead read" on public.lead_entries;
drop policy if exists "lead add" on public.lead_entries;
create policy "lead read" on public.lead_entries for select to authenticated using (
  (select public.garud_access()) in ('hr', 'leadership')
  or person_id = (select public.garud_me())
  or leader_id = (select public.garud_me())
  or leader_id in (select public.garud_team())
  or person_id in (select public.garud_team())
  or (kind in ('plan', 'submit', 'approve', 'change', 'change_ok') and public.garud_lead_shared(plan_id, kind, data)));
create policy "lead add" on public.lead_entries for insert to authenticated with check (
  public.garud_me() is not null and (
    -- the leader's own plan and what is in it
    (kind = 'plan' and leader_id = public.garud_me())
    or (kind in ('submit', 'change', 'report') and leader_id = public.garud_me())
    or (kind = 'goal' and leader_id = public.garud_me() and (person_id = public.garud_me() or public.garud_manages(person_id)))
    -- approvals come from above the leader
    or (kind in ('approve', 'change_ok') and leader_id <> public.garud_me() and not public.garud_is_under(leader_id)
        and (public.garud_access() in ('hr', 'leadership') or public.garud_manages(leader_id)))
    -- a person's own progress and answers
    or (kind in ('progress', 'answer') and person_id = public.garud_me())
    -- questions: the leader for anyone in the plan, or anyone above the person
    or (kind = 'question' and ((leader_id = public.garud_me() and person_id = public.garud_me())
        or public.garud_manages(person_id) or public.garud_access() in ('hr', 'leadership')))
    -- evaluations and final scores: never about oneself
    or (kind = 'evaluation' and person_id <> public.garud_me() and not public.garud_is_under(person_id)
        and (public.garud_manages(person_id) or public.garud_access() in ('hr', 'leadership')))
    or (kind = 'final' and person_id <> public.garud_me() and not public.garud_is_under(person_id)
        and (public.garud_manages(person_id) or public.garud_access() in ('hr', 'leadership')))));
-- No update or delete policy: every record is permanent.

revoke all on public.lead_entries from anon;
revoke update, delete, truncate on public.lead_entries from authenticated;
grant select, insert on public.lead_entries to authenticated;
notify pgrst, 'reload schema';
