-- =====================================================================
-- Phase 19: demo status stays in step everywhere
--  * a lead marked "Demo done" always has a completed demo class (Demo Desk "Done" tab)
--  * completing / missing a demo never pulls an enrolled or later-stage lead backwards
--  * a completed demo moves a lead from ANY early stage to "Demo done"
--  * back-fills the demo classes of leads that were marked done without one
-- Safe to run more than once. Run in the Supabase SQL Editor.
-- =====================================================================

create or replace function public.lead_demo_class() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cid uuid; d date; ttl text; nts text;
begin
  d := public.parse_demo_date(new.demo_date);
  ttl := 'Free demo – ' || coalesce(nullif(split_part(coalesce(new.child_name,''),' ',1),''), 'new student')
         || coalesce(' (' || nullif(new.interested_course,'') || ')', '');
  nts := 'Child: ' || coalesce(nullif(split_part(coalesce(new.child_name,''),' ',1),''), 'new student')
         || coalesce(', age ' || nullif(new.child_age,''), '')
         || coalesce('. Interested in: ' || nullif(new.interested_course,''), '') || '.';
  if new.status in ('demo_scheduled','demo_rescheduled') then
    select id into cid from public.classes where lead_id = new.id and kind = 'demo' and status = 'scheduled' limit 1;
    if cid is null then
      insert into public.classes (title, course_name, kind, class_date, class_time, duration_min, status, lead_id, notes)
      values (ttl, new.interested_course, 'demo', d, nullif(trim(coalesce(new.demo_time,'')),''), 30, 'scheduled', new.id, nts);
    else
      update public.classes set title = ttl, course_name = new.interested_course,
             class_date = coalesce(d, class_date), class_time = coalesce(nullif(trim(coalesce(new.demo_time,'')),''), class_time)
       where id = cid;
    end if;
  elsif new.status = 'demo_completed' then
    update public.classes set status = 'completed' where lead_id = new.id and kind = 'demo' and status = 'scheduled';
    if not exists (select 1 from public.classes where lead_id = new.id and kind = 'demo' and status = 'completed') then
      insert into public.classes (title, course_name, kind, class_date, class_time, duration_min, status, lead_id, notes)
      values (ttl, new.interested_course, 'demo', coalesce(d, current_date), nullif(trim(coalesce(new.demo_time,'')),''), 30, 'completed', new.id, nts);
    end if;
  elsif new.status in ('not_interested','not_reachable') then
    update public.classes set status = 'cancelled' where lead_id = new.id and kind = 'demo' and status = 'scheduled';
  end if;
  return null;
end $$;

-- class -> lead
create or replace function public.classes_sync_lead() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ls text;
begin
  if new.kind <> 'demo' or new.lead_id is null or new.status is not distinct from old.status then return null; end if;
  select status into ls from public.leads where id = new.lead_id;
  if new.status = 'completed' and ls in ('new','contacted','interested','call_back_later','demo_scheduled','demo_rescheduled') then
    perform set_config('nmi.bypass', '1', true);
    update public.leads set status = 'demo_completed', next_follow_up = coalesce(next_follow_up, current_date + 1) where id = new.lead_id;
  elsif new.status = 'cancelled' and ls in ('demo_scheduled','demo_rescheduled') and not exists (
        select 1 from public.classes o where o.lead_id = new.lead_id and o.kind = 'demo' and o.status = 'scheduled' and o.id <> new.id) then
    perform set_config('nmi.bypass', '1', true);
    update public.leads set status = 'call_back_later', next_follow_up = coalesce(next_follow_up, current_date + 1) where id = new.lead_id;
  end if;
  return null;
end $$;

-- "Demo conducted": never pull a later-stage lead backwards
create or replace function public.complete_demo(p_class uuid, p_rating int, p_level text, p_interest text, p_course text, p_notes text, p_next date)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.classes; l public.leads; ok boolean; summary text; me uuid := (select auth.uid());
begin
  select * into c from public.classes where id = p_class and kind = 'demo';
  if not found then raise exception 'Demo not found'; end if;
  if c.status = 'completed' then raise exception 'This demo is already marked as done'; end if;
  if c.status = 'cancelled' then raise exception 'This demo was cancelled'; end if;
  if c.lead_id is not null then select * into l from public.leads where id = c.lead_id; end if;
  ok := public.is_admin()
     or (c.lead_id is not null and (l.assigned_to = me or public._lead_in_my_demo(c.lead_id)))
     or exists (select 1 from public.teachers t where t.id = c.teacher_id and t.profile_id = me);
  if not ok then raise exception 'Not allowed'; end if;
  summary := 'Demo conducted. Rating ' || coalesce(p_rating::text,'-') || '/5'
    || coalesce(' · level: ' || nullif(p_level,''), '')
    || coalesce(' · parent: ' || nullif(p_interest,''), '')
    || coalesce(' · suggested: ' || nullif(p_course,''), '')
    || coalesce(E'\n' || nullif(trim(p_notes),''), '');
  perform set_config('nmi.bypass', '1', true);
  update public.classes set status = 'completed',
         notes = case when c.lead_id is null then coalesce(c.notes || E'\n', '') || summary else c.notes end
   where id = p_class;
  if c.lead_id is not null then
    update public.leads set
           status = case when status in ('new','contacted','interested','call_back_later','demo_scheduled','demo_rescheduled','demo_completed')
                         then 'demo_completed' else status end,
           next_follow_up = coalesce(p_next, next_follow_up),
           interested_course = coalesce(nullif(p_course,''), interested_course)
     where id = c.lead_id;
    insert into public.lead_activities (lead_id, actor_id, kind, outcome, note, next_follow_up)
    values (c.lead_id, me, 'note', 'note', summary, p_next);
    if l.assigned_to is not null and l.assigned_to is distinct from me then
      insert into public.tasks (title, due_date, priority, lead_id, assignee_id)
      values ('Demo done — share fee & follow up: ' || coalesce(nullif(l.parent_name,''), nullif(l.phone,''), 'lead')
              || coalesce(' (' || nullif(l.child_name,'') || ')', ''), coalesce(p_next, current_date + 1), 'high', c.lead_id, l.assigned_to);
    end if;
  end if;
end $$;
revoke all on function public.complete_demo(uuid,int,text,text,text,text,date) from public, anon;
grant execute on function public.complete_demo(uuid,int,text,text,text,text,date) to authenticated;

-- "Did not attend": same protection
create or replace function public.demo_no_show(p_class uuid, p_next date, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.classes; l public.leads; ok boolean; me uuid := (select auth.uid()); msg text;
begin
  select * into c from public.classes where id = p_class and kind = 'demo';
  if not found then raise exception 'Demo not found'; end if;
  if c.status <> 'scheduled' then raise exception 'This demo is already closed'; end if;
  if c.lead_id is not null then select * into l from public.leads where id = c.lead_id; end if;
  ok := public.is_admin()
     or (c.lead_id is not null and (l.assigned_to = me or public._lead_in_my_demo(c.lead_id)))
     or exists (select 1 from public.teachers t where t.id = c.teacher_id and t.profile_id = me);
  if not ok then raise exception 'Not allowed'; end if;
  msg := 'Demo not attended by the parent' || coalesce(E'\n' || nullif(trim(p_note),''), '');
  perform set_config('nmi.bypass', '1', true);
  update public.classes set status = 'cancelled', notes = coalesce(c.notes || E'\n', '') || msg where id = p_class;
  if c.lead_id is not null then
    update public.leads set
           status = case when status in ('new','contacted','interested','demo_scheduled','demo_rescheduled','call_back_later')
                         then 'call_back_later' else status end,
           next_follow_up = coalesce(p_next, current_date + 1)
     where id = c.lead_id;
    insert into public.lead_activities (lead_id, actor_id, kind, outcome, note, next_follow_up)
    values (c.lead_id, me, 'note', 'note', msg, coalesce(p_next, current_date + 1));
    if l.assigned_to is not null and l.assigned_to is distinct from me then
      insert into public.tasks (title, due_date, priority, lead_id, assignee_id)
      values ('Demo missed — rebook: ' || coalesce(nullif(l.parent_name,''), nullif(l.phone,''), 'lead')
              || coalesce(' (' || nullif(l.child_name,'') || ')', ''), coalesce(p_next, current_date + 1), 'high', c.lead_id, l.assigned_to);
    end if;
  end if;
end $$;
revoke all on function public.demo_no_show(uuid,date,text) from public, anon;
grant execute on function public.demo_no_show(uuid,date,text) to authenticated;

-- back-fill: leads already marked "Demo done" that have no completed demo class
insert into public.classes (title, course_name, kind, class_date, class_time, duration_min, status, lead_id, notes)
select 'Free demo – ' || coalesce(nullif(split_part(coalesce(l.child_name,''),' ',1),''), 'new student')
         || coalesce(' (' || nullif(l.interested_course,'') || ')', ''),
       l.interested_course, 'demo',
       coalesce(public.parse_demo_date(l.demo_date),
                (select max(e.created_at)::date from public.lead_events e where e.lead_id = l.id and e.to_status = 'demo_completed'),
                l.updated_at::date),
       nullif(trim(coalesce(l.demo_time,'')),''), 30, 'completed', l.id, 'Added automatically: lead was marked Demo done.'
from public.leads l
where l.status = 'demo_completed'
  and not exists (select 1 from public.classes c where c.lead_id = l.id and c.kind = 'demo' and c.status = 'completed');

select 'completed_leads_without_class' k,
  (select count(*) from public.leads l where l.status='demo_completed'
     and not exists (select 1 from public.classes c where c.lead_id=l.id and c.kind='demo' and c.status='completed'))::text v;
