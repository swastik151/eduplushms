-- EduPulse timetable + realtime notices add-on.
-- Non-destructive: creates one new table; does not drop or modify existing school records.
-- Run only after confirming public.current_user_role() exists and returns the role from the secured profiles table.

create table if not exists public.timetable (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  subject text not null,
  starts_at time not null,
  ends_at time not null,
  room text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint timetable_valid_time check (ends_at > starts_at)
);
create index if not exists timetable_class_day_time_idx
  on public.timetable(class_id, weekday, starts_at);

alter table public.timetable enable row level security;
drop policy if exists "Authenticated users can view timetable" on public.timetable;
create policy "Authenticated users can view timetable"
  on public.timetable for select to authenticated using (true);
drop policy if exists "Teachers can add timetable entries" on public.timetable;
create policy "Teachers can add timetable entries"
  on public.timetable for insert to authenticated with check (public.current_user_role() = 'teacher' and created_by = auth.uid());
drop policy if exists "Teachers can update timetable entries" on public.timetable;
create policy "Teachers can update timetable entries"
  on public.timetable for update to authenticated using (public.current_user_role() = 'teacher') with check (public.current_user_role() = 'teacher');
drop policy if exists "Teachers can delete timetable entries" on public.timetable;
create policy "Teachers can delete timetable entries"
  on public.timetable for delete to authenticated using (public.current_user_role() = 'teacher');

-- Enable live notice updates if the Supabase project uses the supabase_realtime publication.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public' and tablename = 'notices'
     ) then
    alter publication supabase_realtime add table public.notices;
  end if;
end $$;
