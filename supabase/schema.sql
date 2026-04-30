create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'Student',
  email text,
  course text,
  year_level text,
  goals text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists created_at timestamptz not null default now();

create table if not exists public.topics (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null,
  title text not null,
  description text,
  difficulty_level integer not null default 3,
  priority text not null default 'Medium',
  status text not null default 'Learning',
  confidence_level integer not null default 2,
  tags text[] not null default '{}',
  attachments jsonb not null default '[]'::jsonb,
  next_review_date timestamptz,
  review_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.confusion_highlights (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  excerpt text not null,
  file_name text,
  subject text not null default 'Scanned Notes',
  explanation jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.study_sessions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  duration_minutes integer,
  confusion_count integer not null default 0,
  focus_breaks integer not null default 0,
  highlights text[] not null default '{}',
  last_confusion_at timestamptz
);

alter table public.profiles enable row level security;
alter table public.topics enable row level security;
alter table public.confusion_highlights enable row level security;
alter table public.study_sessions enable row level security;

drop policy if exists "Users can manage their profile" on public.profiles;
drop policy if exists "Users can manage their topics" on public.topics;
drop policy if exists "Users can manage their confusion highlights" on public.confusion_highlights;
drop policy if exists "Users can manage their study sessions" on public.study_sessions;

create policy "Users can manage their profile"
  on public.profiles for all
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Users can manage their topics"
  on public.topics for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can manage their confusion highlights"
  on public.confusion_highlights for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can manage their study sessions"
  on public.study_sessions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email, course, year_level, goals)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', 'Student'),
    new.email,
    new.raw_user_meta_data->>'course',
    coalesce(new.raw_user_meta_data->>'yearLevel', new.raw_user_meta_data->>'year_level'),
    new.raw_user_meta_data->>'goals'
  )
  on conflict (id) do update set
    email = excluded.email,
    updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_create_profile on auth.users;

create trigger on_auth_user_created_create_profile
  after insert on auth.users
  for each row execute function public.handle_new_user_profile();

insert into public.profiles (id, name, email, created_at, updated_at)
select
  users.id,
  coalesce(users.raw_user_meta_data->>'name', 'Student'),
  users.email,
  coalesce(users.created_at, now()),
  now()
from auth.users as users
on conflict (id) do update set
  email = excluded.email,
  updated_at = now();
