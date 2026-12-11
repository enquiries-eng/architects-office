-- Architects Office: Supabase database.
-- Paste the whole file into Supabase → SQL Editor → New query, and press Run. Safe to run again.
-- The FIRST account to sign up becomes a manager. Everyone after that starts as a worker.

create extension if not exists pgcrypto;

-- People --------------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null,
  name text not null default '',
  role text not null default 'worker' check (role in ('manager', 'worker')),
  perms text[] not null default array['checklist','timeline','brief','research','concept','design','review','revisions',
    'approvals','pack','submissions','correspondence','documents','checkers','partywall','providers','utilities','forms','time'],
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Hourly cost rates are only visible to managers.
create table if not exists public.staff_rates (
  user_id uuid primary key references public.profiles on delete cascade,
  rate numeric not null default 0
);

create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1),
  doc jsonb not null default '{}'
);

-- Projects and everything recorded against them -------------------------------------------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  number text unique not null,
  members uuid[] not null default '{}',
  doc jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- entries (brief, research, approvals, submissions, accounts …), files, timelogs, activity
create table if not exists public.records (
  id uuid primary key default gen_random_uuid(),
  col text not null check (col in ('entries', 'files', 'timelogs', 'activity')),
  project_id uuid not null references public.projects on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles,
  restricted boolean not null default false,
  doc jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists records_project_col on public.records (project_id, col);

-- Helper checks ---------------------------------------------------------------------------
create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'manager' and active);
$$;

create or replace function public.has_perm(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and active and (role = 'manager' or p = any(perms)));
$$;

create or replace function public.can_see_project(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_manager() or exists (select 1 from projects where id = pid and auth.uid() = any(members));
$$;

-- New sign-ups get a profile. The very first one is the manager.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, username, name, role)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
          coalesce(new.raw_user_meta_data->>'name', ''),
          case when exists (select 1 from profiles) then 'worker' else 'manager' end);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Project numbers: YY-NNN, the next free number this year.
create or replace function public.preview_project_number() returns text
language sql stable security definer set search_path = public as $$
  select to_char(now(), 'YY') || '-' || lpad((coalesce(max(split_part(number, '-', 2)::int), 0) + 1)::text, 3, '0')
  from projects where number like to_char(now(), 'YY') || '-%';
$$;

create or replace function public.create_project(p_doc jsonb, p_members uuid[]) returns public.projects
language plpgsql security definer set search_path = public as $$
declare r projects;
begin
  if not public.has_perm('newproject') then raise exception 'You do not have permission to create projects'; end if;
  perform pg_advisory_xact_lock(4242);  -- two people creating at once still get different numbers
  insert into projects (number, members, doc)
  values (public.preview_project_number(),
          (select array_agg(distinct m) from unnest(coalesce(p_members, '{}') || auth.uid()) m),
          p_doc || jsonb_build_object('createdBy', auth.uid()))
  returning * into r;
  return r;
end $$;

-- Merges top-level keys so people editing different parts of a project don't overwrite each other.
create or replace function public.patch_project(p_id uuid, p_patch jsonb) returns public.projects
language plpgsql security definer set search_path = public as $$
declare r projects;
begin
  if not public.can_see_project(p_id) then raise exception 'No access to this project'; end if;
  if p_patch ? 'members' then
    if not public.is_manager() then raise exception 'Only managers can change the project team'; end if;
    update projects set members = array(select jsonb_array_elements_text(p_patch->'members'))::uuid[] where id = p_id;
  end if;
  update projects set doc = doc || (p_patch - 'members' - 'number' - 'id'), updated_at = now()
  where id = p_id returning * into r;
  return r;
end $$;

-- Row-level security ------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.staff_rates enable row level security;
alter table public.app_settings enable row level security;
alter table public.projects enable row level security;
alter table public.records enable row level security;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (true);
drop policy if exists profiles_manage on public.profiles;
create policy profiles_manage on public.profiles for update to authenticated using (public.is_manager());

drop policy if exists rates_manage on public.staff_rates;
create policy rates_manage on public.staff_rates for all to authenticated using (public.is_manager()) with check (public.is_manager());

drop policy if exists settings_read on public.app_settings;
create policy settings_read on public.app_settings for select to authenticated using (true);
drop policy if exists settings_write on public.app_settings;
create policy settings_write on public.app_settings for all to authenticated using (public.is_manager()) with check (public.is_manager());

drop policy if exists projects_read on public.projects;
create policy projects_read on public.projects for select to authenticated using (public.can_see_project(id));
drop policy if exists projects_delete on public.projects;
create policy projects_delete on public.projects for delete to authenticated using (public.is_manager());

drop policy if exists records_read on public.records;
create policy records_read on public.records for select to authenticated
  using (public.can_see_project(project_id) and (not restricted or public.is_manager()));
drop policy if exists records_insert on public.records;
create policy records_insert on public.records for insert to authenticated
  with check (public.can_see_project(project_id) and (not restricted or public.is_manager())
              and (user_id = auth.uid() or public.is_manager()));
drop policy if exists records_update on public.records;
create policy records_update on public.records for update to authenticated
  using (public.can_see_project(project_id) and (not restricted or public.is_manager())
         and (col <> 'timelogs' or user_id = auth.uid() or public.is_manager()) and col <> 'activity');
drop policy if exists records_delete on public.records;
create policy records_delete on public.records for delete to authenticated
  using (public.is_manager() or (user_id = auth.uid() and col <> 'activity'));

-- File storage: private bucket, folders per project, a restricted/ sub-folder for managers only.
insert into storage.buckets (id, name, public) values ('project-files', 'project-files', false) on conflict (id) do nothing;
drop policy if exists files_read on storage.objects;
create policy files_read on storage.objects for select to authenticated using (
  bucket_id = 'project-files' and public.can_see_project(((storage.foldername(name))[1])::uuid)
  and ((storage.foldername(name))[2] <> 'restricted' or public.is_manager()));
drop policy if exists files_write on storage.objects;
create policy files_write on storage.objects for insert to authenticated with check (
  bucket_id = 'project-files' and public.can_see_project(((storage.foldername(name))[1])::uuid)
  and ((storage.foldername(name))[2] <> 'restricted' or public.is_manager()));
drop policy if exists files_delete on storage.objects;
create policy files_delete on storage.objects for delete to authenticated using (
  bucket_id = 'project-files' and public.can_see_project(((storage.foldername(name))[1])::uuid)
  and ((storage.foldername(name))[2] <> 'restricted' or public.is_manager()));

-- Live updates to everyone on a project.
do $$ begin
  alter publication supabase_realtime add table public.projects;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.records;
exception when duplicate_object then null; end $$;
