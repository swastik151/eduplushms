-- EduPulse database setup for the existing Supabase project.
-- Run this entire file in Supabase Dashboard > SQL Editor > New query.
-- This schema uses Supabase Auth user IDs and row-level security.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'student' check (role in ('student','teacher','parent','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  class_id uuid not null references public.classes(id) on delete cascade,
  email text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  attendance_date date not null default current_date,
  status text not null check (status in ('present','absent')),
  marked_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(student_id, attendance_date)
);

create table if not exists public.marks (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject text not null,
  score numeric(5,2) not null check (score >= 0 and score <= 100),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  title text,
  body text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Create a profile automatically after a new signup.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'role', 'student')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.attendance enable row level security;
alter table public.marks enable row level security;
alter table public.notices enable row level security;

-- Initial simple school workspace policy: signed-in members share these records.
-- For a public school deployment, replace these with school_id-based membership rules.
drop policy if exists "Signed-in users can read profiles" on public.profiles;
create policy "Signed-in users can read profiles" on public.profiles for select to authenticated using (true);
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile" on public.profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

do $$
declare t text;
begin
  foreach t in array array['classes','students','attendance','marks','notices'] loop
    execute format('drop policy if exists "Signed-in users can read %I" on public.%I', t, t);
    execute format('create policy "Signed-in users can read %I" on public.%I for select to authenticated using (true)', t, t);
    execute format('drop policy if exists "Signed-in users can add %I" on public.%I', t, t);
    execute format('create policy "Signed-in users can add %I" on public.%I for insert to authenticated with check (true)', t, t);
    execute format('drop policy if exists "Signed-in users can update %I" on public.%I', t, t);
    execute format('create policy "Signed-in users can update %I" on public.%I for update to authenticated using (true) with check (true)', t, t);
    execute format('drop policy if exists "Signed-in users can delete %I" on public.%I', t, t);
    execute format('create policy "Signed-in users can delete %I" on public.%I for delete to authenticated using (true)', t, t);
  end loop;
end $$;

-- Helpful indexes
create index if not exists students_class_id_idx on public.students(class_id);
create index if not exists attendance_date_idx on public.attendance(attendance_date);
create index if not exists marks_student_id_idx on public.marks(student_id);
create index if not exists notices_created_at_idx on public.notices(created_at desc);
