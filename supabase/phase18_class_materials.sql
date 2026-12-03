-- =====================================================================
-- Phase 18: teachers can attach slides / links to their own classes.
-- Safe to run more than once. Run in the Supabase SQL Editor.
-- =====================================================================
drop policy if exists class_materials_teacher on public.class_materials;
create policy class_materials_teacher on public.class_materials for all to authenticated
  using (public.my_role() = 'teacher' and class_id in (select c.id from public.classes c
         where c.teacher_id in (select t.id from public.teachers t where t.profile_id = (select auth.uid()))))
  with check (public.my_role() = 'teacher' and class_id in (select c.id from public.classes c
         where c.teacher_id in (select t.id from public.teachers t where t.profile_id = (select auth.uid()))));

select 'policy' k, count(*)::text v from pg_policies where tablename='class_materials' and policyname='class_materials_teacher';
