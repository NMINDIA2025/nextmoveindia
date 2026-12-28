-- =====================================================================
-- Phase 23: teacher attendance, availability and pay
--  * Teachers check in / check out, mark leave, and set their weekly available time
--  * Every completed class earns the teacher an amount (rate per teacher, or the default rate)
--  * Pay is released once the unpaid balance reaches the threshold (default Rs 1,500)
--  * Admin records each payment; the teacher sees only their own and taps "Payment received"
--  * Rates and amounts are private: families and counselors cannot read them
-- Safe to run more than once. Run in the Supabase SQL Editor.
-- =====================================================================

-- ---------- settings and per-teacher rate -----------------------------
create table if not exists public.teacher_pay_settings (
  id               int primary key default 1 check (id = 1),
  payout_threshold numeric(10,2) not null default 1500 check (payout_threshold >= 0),
  default_rate     numeric(10,2) not null default 0    check (default_rate >= 0),
  pay_start        date not null default ((now() at time zone 'Asia/Kolkata')::date),
  updated_at       timestamptz not null default now()
);
insert into public.teacher_pay_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.teacher_pay_profile (
  teacher_id      uuid primary key references public.teachers(id) on delete cascade,
  rate_per_class  numeric(10,2) check (rate_per_class >= 0),
  payout_details  text,
  updated_at      timestamptz not null default now()
);

-- amount earned by each completed class (kept apart from classes, which families can read)
create table if not exists public.class_pay (
  class_id   uuid primary key references public.classes(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  class_date date,
  amount     numeric(10,2) not null default 0 check (amount >= 0)
);
create index if not exists class_pay_teacher on public.class_pay (teacher_id);

create table if not exists public.teacher_payouts (
  id                   uuid primary key default gen_random_uuid(),
  teacher_id           uuid not null references public.teachers(id) on delete cascade,
  amount               numeric(10,2) not null check (amount > 0),
  paid_on              date not null default ((now() at time zone 'Asia/Kolkata')::date),
  mode                 text not null default 'upi' check (mode in ('upi','bank','cash','other')),
  reference            text,
  note                 text,
  recorded_by          uuid default auth.uid(),
  teacher_confirmed_at timestamptz,
  created_at           timestamptz not null default now()
);
create index if not exists teacher_payouts_teacher on public.teacher_payouts (teacher_id, paid_on desc);

-- ---------- attendance and availability -------------------------------
create table if not exists public.teacher_attendance (
  id         uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  day        date not null,
  status     text not null default 'present' check (status in ('present','half_day','leave','absent')),
  check_in   timestamptz,
  check_out  timestamptz,
  note       text,
  source     text not null default 'self' check (source in ('self','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (teacher_id, day),
  check (check_out is null or check_in is null or check_out >= check_in)
);
create index if not exists teacher_attendance_day on public.teacher_attendance (day);

create table if not exists public.teacher_availability (
  id         uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  weekday    int  not null check (weekday between 1 and 7),   -- 1 = Monday ... 7 = Sunday
  start_time time not null,
  end_time   time not null,
  note       text,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
create index if not exists teacher_availability_teacher on public.teacher_availability (teacher_id, weekday);

drop trigger if exists teacher_attendance_updated on public.teacher_attendance;
create trigger teacher_attendance_updated before update on public.teacher_attendance for each row execute function public.set_updated_at();

-- ---------- row security ----------------------------------------------
alter table public.teacher_pay_settings enable row level security;
alter table public.teacher_pay_profile  enable row level security;
alter table public.class_pay            enable row level security;
alter table public.teacher_payouts      enable row level security;
alter table public.teacher_attendance   enable row level security;
alter table public.teacher_availability enable row level security;

create or replace function public.my_teacher_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select t.id from public.teachers t where t.profile_id = (select auth.uid()) limit 1
$$;
revoke all on function public.my_teacher_id() from public, anon;
grant execute on function public.my_teacher_id() to authenticated;

drop policy if exists tps_admin on public.teacher_pay_settings;
create policy tps_admin on public.teacher_pay_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists tps_teacher_read on public.teacher_pay_settings;
create policy tps_teacher_read on public.teacher_pay_settings for select to authenticated using (public.my_role() = 'teacher');

drop policy if exists tpp_admin on public.teacher_pay_profile;
create policy tpp_admin on public.teacher_pay_profile for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists tpp_self on public.teacher_pay_profile;
create policy tpp_self on public.teacher_pay_profile for select to authenticated using (teacher_id = public.my_teacher_id());

drop policy if exists cp_admin on public.class_pay;
create policy cp_admin on public.class_pay for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists cp_self on public.class_pay;
create policy cp_self on public.class_pay for select to authenticated using (teacher_id = public.my_teacher_id());

drop policy if exists tpo_admin on public.teacher_payouts;
create policy tpo_admin on public.teacher_payouts for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists tpo_self on public.teacher_payouts;
create policy tpo_self on public.teacher_payouts for select to authenticated using (teacher_id = public.my_teacher_id());

drop policy if exists ta_admin on public.teacher_attendance;
create policy ta_admin on public.teacher_attendance for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists ta_self on public.teacher_attendance;
create policy ta_self on public.teacher_attendance for select to authenticated using (teacher_id = public.my_teacher_id());

drop policy if exists tav_admin on public.teacher_availability;
create policy tav_admin on public.teacher_availability for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists tav_self on public.teacher_availability;
create policy tav_self on public.teacher_availability for all to authenticated
  using (teacher_id = public.my_teacher_id()) with check (teacher_id = public.my_teacher_id());
drop policy if exists tav_counselor_read on public.teacher_availability;
create policy tav_counselor_read on public.teacher_availability for select to authenticated using (public.my_role() = 'counselor');

-- ---------- a completed class earns its amount -------------------------
create or replace function private.sync_class_pay() returns trigger
language plpgsql security definer set search_path = '' as $$
declare st public.teacher_pay_settings; rate numeric(10,2);
begin
  select * into st from public.teacher_pay_settings where id = 1;
  if new.status = 'completed' and new.teacher_id is not null and new.class_date is not null and new.class_date >= st.pay_start then
    select coalesce((select p.rate_per_class from public.teacher_pay_profile p where p.teacher_id = new.teacher_id), st.default_rate) into rate;
    insert into public.class_pay (class_id, teacher_id, class_date, amount)
      values (new.id, new.teacher_id, new.class_date, coalesce(rate, 0))
    on conflict (class_id) do update
      set class_date = excluded.class_date,
          amount     = case when public.class_pay.teacher_id = excluded.teacher_id then public.class_pay.amount else excluded.amount end,
          teacher_id = excluded.teacher_id;
  else
    delete from public.class_pay where class_id = new.id;
  end if;
  return null;
end $$;
revoke all on function private.sync_class_pay() from public, anon, authenticated;

drop trigger if exists classes_sync_pay_trg on public.classes;
create trigger classes_sync_pay_trg after insert or update of status, teacher_id, class_date on public.classes
  for each row execute function private.sync_class_pay();

-- ---------- teacher actions (the only way a teacher writes attendance) --
create or replace function public.teacher_check_in() returns public.teacher_attendance
language plpgsql security definer set search_path = '' as $$
declare tid uuid := public.my_teacher_id(); d date := (now() at time zone 'Asia/Kolkata')::date; r public.teacher_attendance;
begin
  if tid is null then raise exception 'Your login is not linked to a teacher profile'; end if;
  insert into public.teacher_attendance (teacher_id, day, status, check_in, source)
    values (tid, d, 'present', now(), 'self')
  on conflict (teacher_id, day) do update
    set check_in = coalesce(public.teacher_attendance.check_in, now()),
        check_out = case when public.teacher_attendance.check_in is null then null else public.teacher_attendance.check_out end,
        status = case when public.teacher_attendance.status in ('leave','absent') then 'present' else public.teacher_attendance.status end
  returning * into r;
  return r;
end $$;

create or replace function public.teacher_check_out() returns public.teacher_attendance
language plpgsql security definer set search_path = '' as $$
declare tid uuid := public.my_teacher_id(); d date := (now() at time zone 'Asia/Kolkata')::date; r public.teacher_attendance;
begin
  if tid is null then raise exception 'Your login is not linked to a teacher profile'; end if;
  update public.teacher_attendance set check_out = now() where teacher_id = tid and day = d and check_in is not null returning * into r;
  if r.id is null then raise exception 'Check in first'; end if;
  return r;
end $$;

create or replace function public.teacher_mark_leave(p_day date, p_note text default null) returns public.teacher_attendance
language plpgsql security definer set search_path = '' as $$
declare tid uuid := public.my_teacher_id(); d date := (now() at time zone 'Asia/Kolkata')::date; r public.teacher_attendance;
begin
  if tid is null then raise exception 'Your login is not linked to a teacher profile'; end if;
  if p_day is null or p_day < d or p_day > d + 60 then raise exception 'Leave can be marked from today up to 60 days ahead. Ask the admin to correct past days.'; end if;
  if exists (select 1 from public.teacher_attendance where teacher_id = tid and day = p_day and check_in is not null) then
    raise exception 'You have already checked in on that day'; end if;
  insert into public.teacher_attendance (teacher_id, day, status, note, source)
    values (tid, p_day, 'leave', left(p_note, 300), 'self')
  on conflict (teacher_id, day) do update set status = 'leave', note = left(p_note, 300)
  returning * into r;
  return r;
end $$;

create or replace function public.teacher_cancel_leave(p_day date) returns void
language plpgsql security definer set search_path = '' as $$
declare tid uuid := public.my_teacher_id(); d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if tid is null then raise exception 'Your login is not linked to a teacher profile'; end if;
  if p_day < d then raise exception 'Past days can only be changed by the admin'; end if;
  delete from public.teacher_attendance where teacher_id = tid and day = p_day and status = 'leave' and check_in is null;
end $$;

create or replace function public.confirm_payout(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.teacher_payouts set teacher_confirmed_at = coalesce(teacher_confirmed_at, now())
   where id = p_id and teacher_id = public.my_teacher_id();
  if not found then raise exception 'Payment not found'; end if;
end $$;

-- ---------- balances (admin sees everyone, a teacher sees only themselves) --
create or replace function public.teacher_pay_summary(p_teacher uuid default null)
returns table (teacher_id uuid, teacher_name text, rate numeric, classes bigint, earned numeric, paid numeric,
               balance numeric, threshold numeric, payable boolean, last_paid_on date, pay_start date)
language plpgsql stable security definer set search_path = '' as $$
declare st public.teacher_pay_settings; me uuid := public.my_teacher_id();
begin
  select * into st from public.teacher_pay_settings where id = 1;
  if not public.is_admin() then
    if me is null then raise exception 'Not allowed'; end if;
    p_teacher := me;
  end if;
  return query
  select t.id, t.full_name,
         coalesce(pp.rate_per_class, st.default_rate),
         coalesce(e.n, 0), coalesce(e.s, 0), coalesce(p.s, 0),
         coalesce(e.s, 0) - coalesce(p.s, 0), st.payout_threshold,
         (coalesce(e.s, 0) - coalesce(p.s, 0)) >= st.payout_threshold and (coalesce(e.s, 0) - coalesce(p.s, 0)) > 0,
         p.last, st.pay_start
  from public.teachers t
  left join public.teacher_pay_profile pp on pp.teacher_id = t.id
  left join lateral (select count(*) n, sum(c.amount) s from public.class_pay c where c.teacher_id = t.id) e on true
  left join lateral (select sum(x.amount) s, max(x.paid_on) last from public.teacher_payouts x where x.teacher_id = t.id) p on true
  where (p_teacher is null or t.id = p_teacher) and (t.status is distinct from 'inactive' or coalesce(e.s,0) - coalesce(p.s,0) <> 0)
  order by t.full_name;
end $$;

-- admin: start counting from a date (back-fills completed classes since then at today's rates)
create or replace function public.teacher_pay_apply_start(p_date date) returns int
language plpgsql security definer set search_path = '' as $$
declare st public.teacher_pay_settings; n int;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.teacher_pay_settings set pay_start = p_date, updated_at = now() where id = 1 returning * into st;
  delete from public.class_pay where class_date < p_date;
  insert into public.class_pay (class_id, teacher_id, class_date, amount)
  select c.id, c.teacher_id, c.class_date, coalesce(pp.rate_per_class, st.default_rate)
  from public.classes c left join public.teacher_pay_profile pp on pp.teacher_id = c.teacher_id
  where c.status = 'completed' and c.teacher_id is not null and c.class_date >= p_date
  on conflict (class_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- an admin changing a rate: classes not yet paid for keep their amount (history is not rewritten)

do $$ declare f text; begin
  foreach f in array array['teacher_check_in()','teacher_check_out()','teacher_mark_leave(date,text)','teacher_cancel_leave(date)',
                           'confirm_payout(uuid)','teacher_pay_summary(uuid)','teacher_pay_apply_start(date)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

select 'tables' k, count(*)::text v from information_schema.tables where table_schema='public' and table_name in
  ('teacher_pay_settings','teacher_pay_profile','class_pay','teacher_payouts','teacher_attendance','teacher_availability')
union all select 'threshold', payout_threshold::text from public.teacher_pay_settings;
