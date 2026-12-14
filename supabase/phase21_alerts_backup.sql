-- =====================================================================
-- Phase 21: more email alerts + task backup
--  * parents with an email get a "your free demo is booked" email as soon as it is booked
--  * counselors / teachers / admin get an email 25 minutes before a timed follow-up call,
--    and a morning list (after 8:30 AM) of today's and overdue calls
--  * task time is synced to the Google Sheet
-- Needs phase 15 and phase 20. Safe to run more than once. Run in the Supabase SQL Editor.
-- =====================================================================

alter table public.reminder_settings add column if not exists email_confirm boolean not null default true;
alter table public.reminder_settings add column if not exists staff_soon    boolean not null default true;
alter table public.reminder_settings add column if not exists staff_digest  boolean not null default true;

alter table public.reminders drop constraint if exists reminders_kind_check;
alter table public.reminders add  constraint reminders_kind_check check (kind in ('day_before','hour_before','manual','confirm'));

-- demos booked more than 26 hours ahead: confirmation email now
-- (a demo inside 26 hours gets the normal day-before / hour-before email instead)
create or replace function private.confirm_candidates()
returns table (class_id uuid, cat text, rkind text, to_email text, to_name text, children text,
               title text, course_name text, teacher_name text, meet_link text,
               class_date date, class_time text, duration_min int, start_ts timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, 'demo'::text, 'confirm'::text, lower(btrim(l.email)),
         nullif(split_part(coalesce(l.parent_name,''),' ',1),''), nullif(split_part(coalesce(l.child_name,''),' ',1),''),
         c.title, c.course_name, c.teacher_name, c.meet_link, c.class_date, c.class_time, c.duration_min,
         ((c.class_date + public.parse_clock(c.class_time)) at time zone 'Asia/Kolkata')
  from public.classes c join public.leads l on l.id = c.lead_id
  where c.kind = 'demo' and c.status = 'scheduled' and c.class_date is not null and public.parse_clock(c.class_time) is not null
    and ((c.class_date + public.parse_clock(c.class_time)) at time zone 'Asia/Kolkata') > now() + interval '26 hours'
    and l.email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
$$;
revoke all on function private.confirm_candidates() from public, anon, authenticated;

create or replace function public.sheet_claim_reminders(p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare st public.reminder_settings; out jsonb;
begin
  perform private.check_sync_secret(p_secret);
  update public.reminder_settings set last_run_at = now() where id = 1 returning * into st;
  if st.id is null or not st.enabled then return '[]'::jsonb; end if;
  delete from public.reminders where status = 'pending' and channel = 'email' and claimed_at < now() - interval '30 minutes';
  with cand as (
    select * from private.reminder_candidates() c
    where ((c.cat = 'demo' and st.include_demos) or (c.cat = 'class' and st.include_classes))
      and ((c.rkind = 'day_before' and st.email_day_before) or (c.rkind = 'hour_before' and st.email_hour_before))
    union all
    select * from private.confirm_candidates() c where st.include_demos and st.email_confirm
  ), ins as (
    insert into public.reminders (class_id, kind, channel, to_email, to_name)
    select c.class_id, c.rkind, 'email', c.to_email, c.to_name from cand c
    on conflict (class_id, kind, channel, to_email) where kind <> 'manual' do nothing
    returning id, class_id, kind, to_email
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', i.id, 'kind', i.kind, 'cat', c.cat, 'to_email', c.to_email, 'parent', c.to_name, 'children', c.children,
      'title', c.title, 'course', c.course_name, 'teacher', c.teacher_name, 'meet_link', c.meet_link,
      'class_date', c.class_date, 'class_time', c.class_time, 'duration_min', c.duration_min)), '[]'::jsonb)
    into out
  from ins i join cand c on c.class_id = i.class_id and c.rkind = i.kind and c.to_email = i.to_email;
  return out;
end $$;
revoke all on function public.sheet_claim_reminders(text) from public;
grant execute on function public.sheet_claim_reminders(text) to anon, authenticated;

-- ---------- team alerts -------------------------------------------------
create table if not exists public.staff_alerts (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('soon','digest')),
  profile_id uuid,
  to_email   text not null,
  to_name    text,
  lead_id    uuid references public.leads(id) on delete cascade,
  due_on     date not null,
  due_time   time,
  status     text not null default 'pending' check (status in ('pending','sent','failed')),
  error      text,
  claimed_at timestamptz not null default now(),
  sent_at    timestamptz
);
create unique index if not exists staff_alert_soon_once   on public.staff_alerts (lead_id, due_on, due_time, to_email) where kind = 'soon';
create unique index if not exists staff_alert_digest_once on public.staff_alerts (to_email, due_on) where kind = 'digest';
alter table public.staff_alerts enable row level security;
drop policy if exists staff_alerts_admin on public.staff_alerts;
create policy staff_alerts_admin on public.staff_alerts for select to authenticated using (public.is_admin());

create or replace function public.sheet_claim_staff_alerts(p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare st public.reminder_settings; nowk timestamp := now() at time zone 'Asia/Kolkata'; today date := (now() at time zone 'Asia/Kolkata')::date;
        r record; out jsonb := '[]'::jsonb; items jsonb;
begin
  perform private.check_sync_secret(p_secret);
  select * into st from public.reminder_settings where id = 1;
  if st.id is null or not st.enabled then return out; end if;
  delete from public.staff_alerts where status = 'pending' and claimed_at < now() - interval '30 minutes';

  if st.staff_soon then
    for r in
      with ins as (
        insert into public.staff_alerts (kind, profile_id, to_email, to_name, lead_id, due_on, due_time)
        select 'soon', p.id, lower(btrim(p.email)), p.full_name, l.id, l.next_follow_up, l.next_follow_up_time
        from public.leads l join public.profiles p on p.id = l.assigned_to
        where l.next_follow_up = today and l.next_follow_up_time is not null
          and l.next_follow_up_time >= nowk::time and l.next_follow_up_time <= nowk::time + interval '25 minutes'
          and l.status not in ('enrolled','not_interested','not_reachable')
          and p.email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
        on conflict (lead_id, due_on, due_time, to_email) where kind = 'soon' do nothing
        returning id, to_email, to_name, lead_id, due_time)
      select i.*, l.parent_name, l.child_name, l.phone, l.status, l.interested_course from ins i join public.leads l on l.id = i.lead_id
    loop
      out := out || jsonb_build_object('id', r.id, 'kind', 'soon', 'to_email', r.to_email, 'to_name', r.to_name,
        'items', jsonb_build_array(jsonb_build_object('parent', r.parent_name, 'child', r.child_name, 'phone', r.phone,
          'status', r.status, 'course', r.interested_course, 'time', to_char(r.due_time, 'HH24:MI'), 'date', today, 'overdue', false)));
    end loop;
  end if;

  if st.staff_digest and nowk::time >= time '08:30' and nowk::time < time '13:00' then
    for r in
      insert into public.staff_alerts (kind, profile_id, to_email, to_name, due_on)
      select 'digest', p.id, lower(btrim(p.email)), p.full_name, today
      from public.profiles p
      where p.role in ('admin','counselor','teacher') and p.email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
        and exists (select 1 from public.leads l where l.assigned_to = p.id and l.next_follow_up <= today
                    and l.status not in ('enrolled','not_interested','not_reachable'))
      on conflict (to_email, due_on) where kind = 'digest' do nothing
      returning id, profile_id, to_email, to_name
    loop
      select coalesce(jsonb_agg(jsonb_build_object('parent', x.parent_name, 'child', x.child_name, 'phone', x.phone, 'status', x.status,
               'course', x.interested_course, 'time', to_char(x.next_follow_up_time, 'HH24:MI'), 'date', x.next_follow_up,
               'overdue', (x.next_follow_up < today or (x.next_follow_up = today and x.next_follow_up_time is not null and x.next_follow_up_time < nowk::time)))
               order by x.next_follow_up, x.next_follow_up_time nulls last), '[]'::jsonb)
        into items
      from (select * from public.leads l where l.assigned_to = r.profile_id and l.next_follow_up <= today
              and l.status not in ('enrolled','not_interested','not_reachable')
            order by l.next_follow_up, l.next_follow_up_time nulls last limit 40) x;
      out := out || jsonb_build_object('id', r.id, 'kind', 'digest', 'to_email', r.to_email, 'to_name', r.to_name, 'items', items);
    end loop;
  end if;
  return out;
end $$;
revoke all on function public.sheet_claim_staff_alerts(text) from public;
grant execute on function public.sheet_claim_staff_alerts(text) to anon, authenticated;

create or replace function public.sheet_finish_staff_alert(p_secret text, p_id uuid, p_ok boolean, p_error text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_sync_secret(p_secret);
  update public.staff_alerts set status = case when p_ok then 'sent' else 'failed' end,
         sent_at = case when p_ok then now() end, error = left(p_error, 300)
   where id = p_id and status = 'pending';
end $$;
revoke all on function public.sheet_finish_staff_alert(text,uuid,boolean,text) from public;
grant execute on function public.sheet_finish_staff_alert(text,uuid,boolean,text) to anon, authenticated;

-- ---------- Google Sheet: task time is synced too ------------------------
create or replace function private.sync_spec(p_table text, out cols text[], out can_insert boolean)
language plpgsql immutable set search_path = '' as $$
begin
  case p_table
    when 'students'    then cols := array['full_name','age','course_name','batch_timings','sessions_completed','total_sessions','progress_notes','status','joined_at','parent_email']; can_insert := true;
    when 'teachers'    then cols := array['full_name','email','phone','subject','status']; can_insert := true;
    when 'tasks'       then cols := array['title','description','priority','status','due_date','due_time','assignee_name']; can_insert := true;
    when 'materials'   then cols := array['title','course_name','kind','url','age_group','language','description','published','sort_order']; can_insert := true;
    when 'classes'     then cols := array['title','course_name','teacher_name','kind','class_date','class_time','duration_min','meet_link','recording_url','status','notes','calendar_event_id']; can_insert := true;
    when 'payments'    then cols := array['course_name','package','amount','due_date','paid_date','status']; can_insert := false;
    when 'attendance'  then cols := array['status','note']; can_insert := false;
    when 'assignments' then cols := array['title','instructions','course_name','due_date','answer_type','published']; can_insert := true;
    when 'submissions' then cols := array['feedback','grade']; can_insert := false;
    else cols := null; can_insert := false;
  end case;
end $$;

select 'settings' k, (select count(*) from public.reminder_settings where staff_soon and staff_digest and email_confirm)::text v
union all select 'tasks_sync_has_time', (private.sync_spec('tasks')).cols::text;
