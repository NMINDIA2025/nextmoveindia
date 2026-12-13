-- =====================================================================
-- Phase 20: follow-up calls on time
--  * follow-up now has a DATE and a TIME (leads, call log, tasks)
--  * every open lead with a follow-up date gets ONE live task ("Follow-up call")
--    that moves when the follow-up moves and closes when the lead is closed
--  * booked demo  -> "Confirm demo" call is set automatically (evening before)
--  * demo done    -> "Post-demo follow-up" call is set automatically (next day 11 AM)
-- Safe to run more than once. Run in the Supabase SQL Editor.
-- =====================================================================

alter table public.leads           add column if not exists next_follow_up_time time;
alter table public.lead_activities add column if not exists next_follow_up_time time;
alter table public.tasks           add column if not exists due_time time;
alter table public.tasks           add column if not exists auto_kind text;
create unique index if not exists tasks_one_open_auto_followup
  on public.tasks (lead_id) where auto_kind = 'followup' and status <> 'done';

create or replace function public.ist_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- a logged call also stores the time of the next call
create or replace function public.lead_activity_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.leads
     set last_contact_at = new.created_at,
         next_follow_up  = coalesce(new.next_follow_up, next_follow_up),
         next_follow_up_time = case when new.next_follow_up is not null then new.next_follow_up_time else next_follow_up_time end,
         status = case when status = 'new' and new.kind in ('call','whatsapp') then 'contacted' else status end
   where id = new.lead_id;
  return null;
end $$;

-- sensible default call for booked / conducted demos (never overrides a later date you chose)
create or replace function public.lead_followup_defaults() returns trigger
language plpgsql set search_path = '' as $$
declare d date; t time; today date := public.ist_today(); changed boolean;
begin
  changed := tg_op = 'INSERT' or new.status is distinct from old.status;
  if new.status in ('demo_scheduled','demo_rescheduled') then
    d := public.parse_demo_date(new.demo_date); t := public.parse_clock(new.demo_time);
    changed := changed or (tg_op = 'UPDATE' and (new.demo_date is distinct from old.demo_date or new.demo_time is distinct from old.demo_time));
    if changed and d is not null and (new.next_follow_up is null or new.next_follow_up < today or new.next_follow_up > d
                                      or (tg_op = 'UPDATE' and new.next_follow_up is not distinct from old.next_follow_up and new.demo_date is distinct from old.demo_date)) then
      if d - 1 >= today then
        new.next_follow_up := d - 1; new.next_follow_up_time := time '17:00';
      else
        new.next_follow_up := d;
        new.next_follow_up_time := case when t is null or t < time '11:00' then time '09:00' else t - interval '2 hours' end;
      end if;
    end if;
  elsif new.status = 'demo_completed' and changed then
    if new.next_follow_up is null or new.next_follow_up < today
       or (tg_op = 'UPDATE' and old.status in ('demo_scheduled','demo_rescheduled') and new.next_follow_up is not distinct from old.next_follow_up) then
      new.next_follow_up := today + 1; new.next_follow_up_time := time '11:00';   -- the "confirm demo" call is over: next is the post-demo call
    elsif tg_op = 'UPDATE' and new.next_follow_up is distinct from old.next_follow_up
          and new.next_follow_up_time is not distinct from old.next_follow_up_time then
      new.next_follow_up_time := time '11:00';   -- a new date was chosen: do not keep the old call's time
    end if;
  end if;
  return new;
end $$;
drop trigger if exists leads_followup_defaults on public.leads;
create trigger leads_followup_defaults before insert or update of status, demo_date, demo_time on public.leads
  for each row execute function public.lead_followup_defaults();

-- keep exactly one live follow-up task per open lead
create or replace function public.sync_followup_task(p_lead uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.leads; lab text; ttl text; n int;
begin
  select * into l from public.leads where id = p_lead;
  if not found then return; end if;
  if l.status in ('enrolled','not_interested','not_reachable') or l.next_follow_up is null then
    update public.tasks set status = 'done' where lead_id = p_lead and auto_kind = 'followup' and status <> 'done';
    return;
  end if;
  lab := case when l.status in ('demo_scheduled','demo_rescheduled') then 'Confirm booked demo'
              when l.status = 'demo_completed' then 'Post-demo follow-up call'
              when l.status = 'follow_up' then 'Fee follow-up call'
              else 'Follow-up call' end;
  ttl := lab || ': ' || coalesce(nullif(l.parent_name,''), nullif(l.phone,''), 'lead') || coalesce(' (' || nullif(l.child_name,'') || ')', '');
  update public.tasks set title = ttl, due_date = l.next_follow_up, due_time = l.next_follow_up_time,
         assignee_id = coalesce(l.assigned_to, assignee_id), priority = 'high'
   where lead_id = p_lead and auto_kind = 'followup' and status <> 'done';
  get diagnostics n = row_count;
  if n = 0 then
    insert into public.tasks (title, due_date, due_time, priority, lead_id, assignee_id, auto_kind)
    values (ttl, l.next_follow_up, l.next_follow_up_time, 'high', p_lead, l.assigned_to, 'followup');
  end if;
end $$;
revoke all on function public.sync_followup_task(uuid) from public, anon, authenticated;

create or replace function public.lead_followup_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.sync_followup_task(new.id);
  return null;
end $$;
revoke all on function public.lead_followup_after() from public, anon, authenticated;
drop trigger if exists leads_followup_after on public.leads;
create trigger leads_followup_after after insert or update of status, next_follow_up, next_follow_up_time, assigned_to, parent_name, child_name on public.leads
  for each row execute function public.lead_followup_after();

-- start: one live task for every open lead that already has a follow-up date
do $$ declare r record; begin
  for r in select id from public.leads where next_follow_up is not null and status not in ('enrolled','not_interested','not_reachable')
  loop perform public.sync_followup_task(r.id); end loop;
end $$;

select 'live_followup_tasks' k, count(*)::text v from public.tasks where auto_kind='followup' and status<>'done';
