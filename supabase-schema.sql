create extension if not exists "pgcrypto";

do $$ begin
  create type public.mrclean_role as enum ('customer', 'admin');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.mrclean_order_status as enum (
    'waiting_admin',
    'waiting_customer',
    'washing',
    'ready',
    'picked_up'
  );
exception when duplicate_object then null;
end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  phone text,
  google_sub text unique,
  role public.mrclean_role not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.profiles(id) on delete cascade,
  phone text,
  service text not null,
  customer_note text,
  status public.mrclean_order_status not null default 'waiting_admin',
  price numeric(12,2),
  price_accepted boolean not null default false,
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_images (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null,
  kind text not null default 'customer',
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  sender_role public.mrclean_role not null,
  body text,
  image_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  amount numeric(12,2) not null,
  status text not null default 'pending' check (status in ('pending','paid','cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.prices (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  price text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.orders alter column customer_id drop not null;

create index if not exists orders_customer_id_idx on public.orders(customer_id);
create index if not exists orders_status_idx on public.orders(status);
create index if not exists messages_order_id_created_idx on public.messages(order_id, created_at);
create index if not exists order_images_order_id_idx on public.order_images(order_id);
create index if not exists payments_order_id_idx on public.payments(order_id);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, google_sub)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.raw_user_meta_data->>'avatar_url',
    new.raw_user_meta_data->>'sub'
  )
  on conflict (id) do update
  set email = excluded.email,
      full_name = coalesce(excluded.full_name, public.profiles.full_name),
      avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
      google_sub = coalesce(excluded.google_sub, public.profiles.google_sub),
      updated_at = now();
  return new;
end;
$$;

create or replace function public.prevent_customer_role_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.role is distinct from new.role and not public.is_admin() then
    raise exception 'Only an admin can change a profile role';
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role
before update of role on public.profiles
for each row execute procedure public.prevent_customer_role_change();

alter table public.profiles enable row level security;
alter table public.orders enable row level security;
alter table public.order_images enable row level security;
alter table public.messages enable row level security;
alter table public.payments enable row level security;
alter table public.services enable row level security;
alter table public.prices enable row level security;
alter table public.settings enable row level security;

drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
for select using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin" on public.profiles
for update using (id = auth.uid() or public.is_admin())
with check (id = auth.uid() or public.is_admin());

drop policy if exists "orders_customer_own" on public.orders;
create policy "orders_customer_own" on public.orders
for select using (customer_id = auth.uid() or public.is_admin());

drop policy if exists "orders_customer_insert" on public.orders;
create policy "orders_customer_insert" on public.orders
for insert with check (customer_id = auth.uid());

drop policy if exists "orders_admin_update" on public.orders;
create policy "orders_admin_update" on public.orders
for update using (public.is_admin())
with check (public.is_admin());

drop policy if exists "images_customer_own" on public.order_images;
create policy "images_customer_own" on public.order_images
for select using (customer_id = auth.uid() or public.is_admin());

drop policy if exists "images_customer_insert" on public.order_images;
create policy "images_customer_insert" on public.order_images
for insert with check (customer_id = auth.uid());

drop policy if exists "images_admin_all" on public.order_images;
create policy "images_admin_all" on public.order_images
for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "messages_order_participant" on public.messages;
create policy "messages_order_participant" on public.messages
for select using (
  public.is_admin()
  or exists (
    select 1 from public.orders
    where orders.id = messages.order_id
      and orders.customer_id = auth.uid()
  )
);

drop policy if exists "messages_customer_insert" on public.messages;
create policy "messages_customer_insert" on public.messages
for insert with check (
  sender_id = auth.uid()
  and sender_role = 'customer'
  and exists (
    select 1 from public.orders
    where orders.id = messages.order_id
      and orders.customer_id = auth.uid()
  )
);

drop policy if exists "messages_admin_insert" on public.messages;
create policy "messages_admin_insert" on public.messages
for insert with check (
  public.is_admin()
  and sender_id = auth.uid()
  and sender_role = 'admin'
);

drop policy if exists "payments_customer_select" on public.payments;
create policy "payments_customer_select" on public.payments
for select using (
  public.is_admin()
  or exists (
    select 1 from public.orders
    where orders.id = payments.order_id
      and orders.customer_id = auth.uid()
  )
);

drop policy if exists "payments_admin_all" on public.payments;
create policy "payments_admin_all" on public.payments
for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "services_public_select" on public.services;
create policy "services_public_select" on public.services for select using (true);

drop policy if exists "services_admin_all" on public.services;
create policy "services_admin_all" on public.services for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "prices_public_select" on public.prices;
create policy "prices_public_select" on public.prices for select using (true);

drop policy if exists "prices_admin_all" on public.prices;
create policy "prices_admin_all" on public.prices for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "settings_public_select" on public.settings;
create policy "settings_public_select" on public.settings for select using (true);

drop policy if exists "settings_admin_all" on public.settings;
create policy "settings_admin_all" on public.settings for all using (public.is_admin()) with check (public.is_admin());

create or replace view public.revenue_summary as
select
  date_trunc('day', created_at)::date as day,
  count(*) filter (where status = 'paid') as paid_count,
  coalesce(sum(amount) filter (where status = 'paid'), 0)::numeric(12,2) as paid_amount
from public.payments
group by 1;

insert into storage.buckets (id, name, public)
values ('mrclean-images', 'mrclean-images', false)
on conflict (id) do update set public = false;

drop policy if exists "mrclean_images_read" on storage.objects;
create policy "mrclean_images_read" on storage.objects
for select using (
  bucket_id = 'mrclean-images'
  and (
    public.is_admin()
    or (storage.foldername(name))[1] = auth.uid()::text
  )
);

drop policy if exists "mrclean_images_insert" on storage.objects;
create policy "mrclean_images_insert" on storage.objects
for insert with check (
  bucket_id = 'mrclean-images'
  and (
    public.is_admin()
    or (storage.foldername(name))[1] = auth.uid()::text
  )
);

drop policy if exists "mrclean_images_delete" on storage.objects;
create policy "mrclean_images_delete" on storage.objects
for delete using (
  bucket_id = 'mrclean-images'
  and (
    public.is_admin()
    or (storage.foldername(name))[1] = auth.uid()::text
  )
);
