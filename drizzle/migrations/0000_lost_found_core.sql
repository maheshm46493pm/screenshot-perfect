create type public.app_role as enum ('admin', 'faculty', 'student');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  campus text not null default '',
  department text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);

grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "Read own profile or admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Insert own profile" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "Update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Read own roles or admin" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested text := lower(coalesce(new.raw_user_meta_data ->> 'role', 'student'));
begin
  insert into public.profiles (id, full_name, campus, department)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'campus', ''),
    coalesce(new.raw_user_meta_data ->> 'department', '')
  )
  on conflict (id) do nothing;

  -- Admin can never be self-assigned at sign-up.
  insert into public.user_roles (user_id, role)
  values (new.id, case when requested = 'faculty' then 'faculty'::public.app_role else 'student'::public.app_role end)
  on conflict do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('lost', 'found')),
  name text not null default '',
  category text not null,
  description text not null default '',
  features text not null default '',
  location text not null default '',
  occurred_at timestamptz not null,
  contact_info text not null default '',
  holding_status text,
  image_path text,
  status text not null default 'open' check (status in ('open', 'matched', 'recovered')),
  ai_profile jsonb,
  has_sensitive_info boolean not null default false,
  created_at timestamptz not null default now()
);
create index items_user_created_idx on public.items (user_id, created_at desc);
create index items_kind_status_idx on public.items (kind, status, category);

grant select, insert, update, delete on public.items to authenticated;
grant all on public.items to service_role;
alter table public.items enable row level security;

create policy "Read own items or admin" on public.items for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Insert own items" on public.items for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Update own items or admin" on public.items for update to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')))
  with check (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Delete own items" on public.items for delete to authenticated
  using (user_id = (select auth.uid()));

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  lost_item_id uuid not null references public.items(id) on delete cascade,
  found_item_id uuid not null references public.items(id) on delete cascade,
  lost_user_id uuid not null,
  found_user_id uuid not null,
  score integer not null check (score between 0 and 100),
  reasons jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'claimed', 'confirmed', 'rejected', 'recovered')),
  claim_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lost_item_id, found_item_id)
);
create index matches_found_item_idx on public.matches (found_item_id);
create index matches_lost_user_idx on public.matches (lost_user_id, created_at desc);
create index matches_found_user_idx on public.matches (found_user_id, created_at desc);

grant select on public.matches to authenticated;
grant all on public.matches to service_role;
alter table public.matches enable row level security;

create policy "Read matches you are part of or admin" on public.matches for select to authenticated
  using (
    lost_user_id = (select auth.uid())
    or found_user_id = (select auth.uid())
    or (select public.has_role((select auth.uid()), 'admin'))
  );

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null default '',
  match_id uuid references public.matches(id) on delete cascade,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_match_idx on public.notifications (match_id);

grant select, update on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;

create policy "Read own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Update own notifications" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.platform_stats()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'items_reported', (select count(*) from public.items),
    'successful_matches', (select count(*) from public.matches where status in ('confirmed', 'recovered')),
    'items_recovered', (select count(*) from public.items where kind = 'lost' and status = 'recovered'),
    'active_users', (select count(*) from public.profiles)
  )
$$;
grant execute on function public.platform_stats() to anon, authenticated, service_role;

create policy "Upload own item images" on storage.objects for insert to authenticated
  with check (bucket_id = 'item-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Read own item images" on storage.objects for select to authenticated
  using (bucket_id = 'item-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Delete own item images" on storage.objects for delete to authenticated
  using (bucket_id = 'item-images' and (storage.foldername(name))[1] = (select auth.uid())::text);