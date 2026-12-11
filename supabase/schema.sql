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
    'approvals','pack','submissions','correspondence','documents','checkers','partywall','providers','utilities','forms','visits','portal','requests','time'],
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

-- Client portal ------------------------------------------------------------------------------
-- Clients open a link with a long random token. These functions return only a whitelist of what
-- the client may see, and let them decide on approvals addressed to the client. Nothing else.
create index if not exists projects_portal_token on public.projects ((doc->'portal'->>'token'));

create or replace function public.portal_project(p_token text) returns public.projects
language sql stable security definer set search_path = public as $$
  select * from projects
  where length(coalesce(p_token, '')) >= 32 and doc->'portal'->>'token' = p_token and coalesce((doc->'portal'->>'enabled')::boolean, false)
  limit 1;
$$;

create or replace function public.portal_get(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pr projects; s jsonb;
begin
  pr := public.portal_project(p_token);
  if pr.id is null then return null; end if;
  select doc into s from app_settings where id = 1;
  return jsonb_build_object(
    'project', jsonb_build_object('id', pr.id, 'number', pr.number, 'name', pr.doc->>'name', 'siteAddress', pr.doc->>'siteAddress',
      'status', pr.doc->>'status', 'clientName', pr.doc->'client'->>'name',
      'checklist', (select coalesce(jsonb_agg(jsonb_build_object('stage', c->>'stage', 'label', c->>'label', 'done', coalesce((c->>'done')::boolean, false))), '[]'::jsonb)
                    from jsonb_array_elements(coalesce(pr.doc->'checklist', '[]'::jsonb)) c where not coalesce((c->>'managerOnly')::boolean, false)),
      'timeline', (select coalesce(jsonb_agg(jsonb_build_object('name', t->>'name', 'start', t->>'start', 'end', t->>'end')), '[]'::jsonb)
                    from jsonb_array_elements(coalesce(pr.doc->'timeline', '[]'::jsonb)) t)),
    'settings', jsonb_build_object('practice', s->>'practice', 'email', s->>'email', 'phone', s->>'phone', 'address', s->>'address'),
    'entries', (select coalesce(jsonb_agg(case r.doc->>'section'
        when 'approvals' then jsonb_build_object('id', r.id, 'section', 'approvals', 'item', r.doc->>'item', 'note', r.doc->>'note', 'status', r.doc->>'status',
                                                 'requestedAt', r.doc->>'requestedAt', 'decidedAt', r.doc->>'decidedAt', 'approverName', r.doc->>'approverName', 'comments', r.doc->>'comments')
        when 'drawing' then jsonb_build_object('id', r.id, 'section', 'drawing', 'number', r.doc->>'number', 'title', r.doc->>'title', 'revs', r.doc->'revs')
        when 'clientRequest' then jsonb_build_object('id', r.id, 'section', 'clientRequest', 'text', r.doc->>'text', 'name', r.doc->>'name', 'status', r.doc->>'status',
                                                 'createdAt', r.created_at, 'fee', r.doc->'fee', 'vatRate', r.doc->'vatRate', 'feeDescription', r.doc->>'feeDescription', 'quotedAt', r.doc->>'quotedAt',
                                                 'clientDecision', case when r.doc ? 'clientDecision' then jsonb_build_object('name', r.doc->'clientDecision'->>'name', 'at', r.doc->'clientDecision'->>'at') end,
                                                 'instructedAt', r.doc->>'instructedAt', 'doneAt', r.doc->>'doneAt',
                                                 'messages', (select coalesce(jsonb_agg(jsonb_build_object('from', m->>'from', 'name', m->>'name', 'text', m->>'text', 'at', m->>'at')), '[]'::jsonb) from jsonb_array_elements(coalesce(r.doc->'messages', '[]'::jsonb)) m))
        else jsonb_build_object('id', r.id, 'section', 'form', 'title', r.doc->>'sharedTitle', 'sharedHtml', r.doc->>'sharedHtml', 'issuedAt', r.doc->>'issuedAt') end), '[]'::jsonb)
      from records r where r.project_id = pr.id and r.col = 'entries' and not r.restricted
        and ((r.doc->>'section' = 'approvals' and r.doc->>'approverType' = 'client') or r.doc->>'section' = 'drawing'
             or r.doc->>'section' = 'clientRequest'
        or (r.doc->>'section' = 'form' and coalesce((r.doc->>'shared')::boolean, false)))),
    'files', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.doc->>'name', 'folder', r.doc->>'folder', 'size', r.doc->'size', 'createdAt', r.created_at)), '[]'::jsonb)
      from records r where r.project_id = pr.id and r.col = 'files' and not r.restricted and coalesce((r.doc->>'shared')::boolean, false))
  );
end $$;

create or replace function public.portal_approve(p_token text, p_id uuid, p_status text, p_name text, p_comments text, p_signature text) returns boolean
language plpgsql security definer set search_path = public as $$
declare pr projects; r records;
begin
  if p_status not in ('approved', 'changes', 'rejected') then raise exception 'Invalid decision'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Please give your name'; end if;
  pr := public.portal_project(p_token);
  if pr.id is null then raise exception 'This link is not valid'; end if;
  select * into r from records where id = p_id and project_id = pr.id and col = 'entries' and not restricted
    and doc->>'section' = 'approvals' and doc->>'approverType' = 'client' and doc->>'status' = 'pending';
  if r.id is null then raise exception 'Nothing to approve'; end if;
  update records set doc = doc || jsonb_build_object('status', p_status, 'approverName', left(p_name, 120), 'comments', left(coalesce(p_comments, ''), 4000),
    'signature', left(coalesce(p_signature, ''), 300000), 'decidedAt', to_char(now() at time zone 'Europe/London', 'YYYY-MM-DD'), 'method', 'Client portal'), updated_at = now()
  where id = p_id;
  insert into records (col, project_id, user_id, doc) values ('activity', pr.id, coalesce((pr.doc->>'createdBy')::uuid, pr.members[1]),
    jsonb_build_object('action', 'Client decision via portal', 'byClient', true, 'detail', (r.doc->>'item') || ': ' || p_status || ' (' || left(p_name, 120) || ')'));
  return true;
end $$;

revoke all on function public.portal_project(text) from public;
grant execute on function public.portal_get(text) to anon, authenticated;
grant execute on function public.portal_approve(text, uuid, text, text, text, text) to anon, authenticated;

-- Client comments, change requests and additional-fee approvals through the portal ---------------
create or replace function public.portal_comment(p_token text, p_id uuid, p_text text, p_name text) returns boolean
language plpgsql security definer set search_path = public as $$
declare pr projects; r records; owner uuid; msg text := left(trim(coalesce(p_text, '')), 4000); nm text := left(trim(coalesce(p_name, '')), 120);
begin
  pr := public.portal_project(p_token);
  if pr.id is null then raise exception 'This link is not valid'; end if;
  if msg = '' or length(nm) < 2 then raise exception 'Please add your name and a message'; end if;
  owner := coalesce((pr.doc->>'createdBy')::uuid, pr.members[1]);
  if p_id is null then
    insert into records (col, project_id, user_id, doc) values ('entries', pr.id, owner,
      jsonb_build_object('section', 'clientRequest', 'byClient', true, 'text', msg, 'name', nm, 'status', 'new', 'unread', true, 'messages', '[]'::jsonb));
  else
    select * into r from records where id = p_id and project_id = pr.id and col = 'entries' and doc->>'section' = 'clientRequest';
    if r.id is null then raise exception 'Not found'; end if;
    update records set doc = jsonb_set(doc, '{messages}', coalesce(doc->'messages', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('from', 'client', 'name', nm, 'text', msg, 'at', now())))
      || jsonb_build_object('unread', true), updated_at = now() where id = p_id;
  end if;
  insert into records (col, project_id, user_id, doc) values ('activity', pr.id, owner,
    jsonb_build_object('action', case when p_id is null then 'Client request via portal' else 'Client replied via portal' end, 'byClient', true, 'detail', left(msg, 120)));
  return true;
end $$;

create or replace function public.portal_variation(p_token text, p_id uuid, p_decision text, p_name text, p_signature text, p_comments text) returns boolean
language plpgsql security definer set search_path = public as $$
declare pr projects; r records;
begin
  if p_decision not in ('approved', 'declined') then raise exception 'Invalid decision'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Please give your name'; end if;
  pr := public.portal_project(p_token);
  if pr.id is null then raise exception 'This link is not valid'; end if;
  select * into r from records where id = p_id and project_id = pr.id and col = 'entries' and doc->>'section' = 'clientRequest' and doc->>'status' = 'quoted';
  if r.id is null then raise exception 'Nothing to approve'; end if;
  update records set doc = doc || jsonb_build_object('status', p_decision, 'unread', true, 'clientDecision', jsonb_build_object('name', left(p_name, 120),
    'signature', left(coalesce(p_signature, ''), 300000), 'comments', left(coalesce(p_comments, ''), 4000), 'at', to_char(now() at time zone 'Europe/London', 'YYYY-MM-DD'))), updated_at = now()
  where id = p_id;
  insert into records (col, project_id, user_id, doc) values ('activity', pr.id, coalesce((pr.doc->>'createdBy')::uuid, pr.members[1]),
    jsonb_build_object('action', 'Client ' || p_decision || ' additional fee via portal', 'byClient', true, 'detail', '£' || coalesce(r.doc->>'fee', '') || ': ' || left(coalesce(r.doc->>'feeDescription', r.doc->>'text'), 120)));
  return true;
end $$;

grant execute on function public.portal_comment(text, uuid, text, text) to anon, authenticated;
grant execute on function public.portal_variation(text, uuid, text, text, text, text) to anon, authenticated;

-- Direct messages between team members ---------------------------------------------------------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null default auth.uid() references public.profiles,
  to_user uuid not null references public.profiles,
  project_id uuid references public.projects on delete set null,
  kind text not null default 'message',
  ref uuid,
  body text not null check (length(body) between 1 and 8000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists messages_to on public.messages (to_user, created_at desc);
alter table public.messages enable row level security;
drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages for select to authenticated using (to_user = auth.uid() or from_user = auth.uid());
drop policy if exists messages_send on public.messages;
create policy messages_send on public.messages for insert to authenticated
  with check (from_user = auth.uid() and exists (select 1 from profiles where id = auth.uid() and active));
revoke update on public.messages from authenticated;
grant update (read_at) on public.messages to authenticated;
drop policy if exists messages_mark_read on public.messages;
create policy messages_mark_read on public.messages for update to authenticated using (to_user = auth.uid()) with check (to_user = auth.uid());
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; end $$;
