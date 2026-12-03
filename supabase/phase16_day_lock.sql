-- =====================================================================
-- Phase 16: families only receive the days their child has reached.
-- The lock is enforced in the database, not just hidden on screen.
-- Day reached = students.current_day (if staff set it) else sessions_completed + 1.
-- Safe to run more than once. Run in the Supabase SQL Editor.
-- =====================================================================

-- the day a child has reached
create or replace function public.kid_day(p_current int, p_done int) returns int
language sql immutable set search_path = '' as $$
  select coalesce(p_current, greatest(coalesce(p_done,0),0) + 1)
$$;

-- is this day open to at least one of MY children in this course?
create or replace function public.day_open_for_me(p_course text, p_day int) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_day is null or p_course is null or exists (
    select 1 from public.students s
    where (s.parent_id = (select auth.uid()) or s.profile_id = (select auth.uid()))
      and s.course_name = p_course
      and p_day <= public.kid_day(s.current_day, s.sessions_completed))
$$;

-- may THIS child submit for this assignment (its day must be open)?
create or replace function public.kid_can_submit(p_student uuid, p_assignment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assignments a, public.students s
    where a.id = p_assignment and s.id = p_student
      and (a.day_no is null or a.course_name is null
           or (a.course_name = s.course_name and a.day_no <= public.kid_day(s.current_day, s.sessions_completed))))
$$;
grant execute on function public.kid_day(int,int), public.day_open_for_me(text,int), public.kid_can_submit(uuid,uuid) to authenticated;

-- materials: families only get course material up to the day reached
drop policy if exists materials_read on public.materials;
create policy materials_read on public.materials for select to authenticated
using (
  published and (
    public.my_role() in ('counselor','teacher')
    or (purpose = 'course' and (
          course_name is null
          or (course_name in (select s.course_name from public.students s
                              where s.parent_id = (select auth.uid()) or s.profile_id = (select auth.uid()))
              and public.day_open_for_me(course_name, day_no)))))
);

-- the files behind the materials
drop policy if exists "materials read" on storage.objects;
create policy "materials read" on storage.objects for select to authenticated
using (
  bucket_id = 'materials' and (
    public.my_role() in ('admin','counselor','teacher')
    or exists (select 1 from public.materials m
               where m.file_path = storage.objects.name and m.published and m.purpose = 'course'
                 and (m.course_name is null or public.day_open_for_me(m.course_name, m.day_no))))
);

-- day titles / goals: only days reached
drop policy if exists course_days_family_read on public.course_days;
create policy course_days_family_read on public.course_days for select to authenticated
  using (public.day_open_for_me(course_name, day_no));

-- challenges: only days reached
drop policy if exists assignments_family on public.assignments;
create policy assignments_family on public.assignments for select to authenticated
  using (published and (course_name is null or (
    course_name in (select s.course_name from public.students s
                    where s.parent_id = (select auth.uid()) or s.profile_id = (select auth.uid()))
    and public.day_open_for_me(course_name, day_no))));

-- video / answer submissions: cannot be sent for a day that is not open yet
drop policy if exists submissions_family_write on public.submissions;
create policy submissions_family_write on public.submissions for insert to authenticated
  with check (public.my_role() in ('parent','student')
    and student_id in (select s.id from public.students s
         where s.parent_id = (select auth.uid()) or s.profile_id = (select auth.uid()))
    and public.kid_can_submit(student_id, assignment_id));

-- verification
select 'kid_day(null,-3)=1' k, public.kid_day(null,-3)::text v
union all select 'kid_day(5,0)=5', public.kid_day(5,0)::text
union all select 'policies', (select count(*) from pg_policies where policyname in
  ('materials_read','course_days_family_read','assignments_family','submissions_family_write'))::text;
