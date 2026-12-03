-- AppGalaxy schema. Run once in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'user' check (role in ('admin','user'))
);
create table if not exists public.apps (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  developer text not null,
  kind text not null check (kind in ('Apps','Games')),
  category text not null,
  short_description text,
  description text,
  version text,
  apk_size text,
  android_requirement text,
  release_notes text,
  apk_path text not null,
  icon_url text,
  rating numeric(2,1) not null default 0,
  downloads bigint not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.wishlists (
  user_id uuid not null references auth.users(id) on delete cascade,
  app_id uuid not null references public.apps(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,app_id)
);
create table if not exists public.download_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  app_id uuid not null references public.apps(id) on delete cascade,
  downloaded_at timestamptz not null default now()
);
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  app_id uuid not null references public.apps(id) on delete cascade,
  rating int not null check(rating between 1 and 5),
  body text,
  created_at timestamptz not null default now(),
  unique(user_id,app_id)
);
create table if not exists public.app_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  app_id uuid not null references public.apps(id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.user_roles where user_id=auth.uid() and role='admin'); $$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create or replace function public.increment_app_downloads(app_id uuid)
returns void language sql security definer set search_path=public
as $$ update public.apps set downloads=downloads+1 where id=app_id and published=true; $$;
revoke all on function public.increment_app_downloads(uuid) from public;
grant execute on function public.increment_app_downloads(uuid) to anon,authenticated;

alter table public.user_roles enable row level security;
alter table public.apps enable row level security;
alter table public.wishlists enable row level security;
alter table public.download_history enable row level security;
alter table public.reviews enable row level security;
alter table public.app_reports enable row level security;

create policy "role self or admin read" on public.user_roles for select to authenticated using(user_id=auth.uid() or public.is_admin());
create policy "admin manages roles" on public.user_roles for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "published apps visible" on public.apps for select to anon,authenticated using(published or public.is_admin());
create policy "admin manages apps" on public.apps for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "own wishlist" on public.wishlists for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy "own download history read" on public.download_history for select to authenticated using(user_id=auth.uid());
create policy "own download history insert" on public.download_history for insert to authenticated with check(user_id=auth.uid());
create policy "reviews readable" on public.reviews for select to anon,authenticated using(true);
create policy "users manage own reviews" on public.reviews for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy "users submit reports" on public.app_reports for insert to authenticated with check(user_id=auth.uid());
create policy "admins read reports" on public.app_reports for select to authenticated using(public.is_admin());

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('apks','apks',false,104857600,array['application/vnd.android.package-archive','application/octet-stream'])
on conflict(id) do nothing;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('app-assets','app-assets',true,10485760,array['image/png','image/jpeg','image/webp'])
on conflict(id) do nothing;

create policy "admin upload apk" on storage.objects for insert to authenticated with check(bucket_id='apks' and public.is_admin());
create policy "admin select published apk for signed url" on storage.objects for select to anon,authenticated using(bucket_id='apks' and exists(select 1 from public.apps a where a.apk_path=name and a.published=true));
create policy "admin delete apk" on storage.objects for delete to authenticated using(bucket_id='apks' and public.is_admin());
create policy "admin upload assets" on storage.objects for insert to authenticated with check(bucket_id='app-assets' and public.is_admin());
create policy "public read assets" on storage.objects for select to anon,authenticated using(bucket_id='app-assets');
create policy "admin delete assets" on storage.objects for delete to authenticated using(bucket_id='app-assets' and public.is_admin());

-- After signing up on the website, copy your Auth user UUID from Authentication → Users.
-- Then run (replace the placeholder):
-- insert into public.user_roles(user_id,role) values('YOUR-UUID','admin')
-- on conflict(user_id) do update set role='admin';
