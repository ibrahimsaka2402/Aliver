-- Alıver — Aşama 1: temel şema, roller, RLS
-- Supabase panelinde SQL Editor'den tek seferde çalıştırın.
set check_function_bodies = off;

create extension if not exists postgis;

-- ---------- Tipler ----------
do $$ begin
  create type public.user_role as enum ('kullanici', 'esnaf', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.shop_category as enum ('firin', 'lokanta', 'pastane', 'market');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.shop_status as enum ('beklemede', 'onayli', 'reddedildi');
exception when duplicate_object then null; end $$;

-- ---------- Yardımcı fonksiyonlar ----------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.is_esnaf()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'esnaf');
$$;

-- ---------- Tablolar ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.user_role not null default 'kullanici',
  full_name text not null default '',
  phone text,
  notify_enabled boolean not null default true,
  notify_new_product boolean not null default true,
  default_lat double precision,
  default_lng double precision,
  default_radius_km integer not null default 5 check (default_radius_km between 1 and 10),
  created_at timestamptz not null default now()
);

create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  description text,
  category public.shop_category not null,
  address text,
  phone text,
  photo_url text,
  location geography(Point, 4326),
  status public.shop_status not null default 'beklemede',
  created_at timestamptz not null default now()
);
create index if not exists restaurants_location_idx on public.restaurants using gist (location);
create index if not exists restaurants_owner_idx on public.restaurants (owner_id);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null,
  description text,
  photo_url text,
  old_price numeric(10,2) not null check (old_price >= 0),
  new_price numeric(10,2) not null check (new_price >= 0 and new_price <= old_price),
  quantity integer not null check (quantity >= 0),
  expires_at timestamptz not null,
  pickup_start timestamptz not null,
  pickup_end timestamptz not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists products_restaurant_idx on public.products (restaurant_id);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  title text not null,
  description text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity integer not null default 1 check (quantity > 0),
  code text not null,
  status text not null default 'aktif' check (status in ('aktif', 'teslim_edildi', 'iptal')),
  created_at timestamptz not null default now(),
  delivered_at timestamptz
);
create unique index if not exists reservations_code_idx on public.reservations (code);

create table if not exists public.favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, restaurant_id)
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  reservation_id uuid not null unique references public.reservations(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  restaurant_id uuid references public.restaurants(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  reason text not null,
  status text not null default 'acik' check (status in ('acik', 'incelendi', 'kapandi')),
  created_at timestamptz not null default now(),
  check (restaurant_id is not null or product_id is not null)
);

create table if not exists public.pending_meals (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  code text not null,
  status text not null default 'askida' check (status in ('askida', 'alindi')),
  claimed_by uuid references public.profiles(id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists pending_meals_code_idx on public.pending_meals (code);

-- ---------- Yeni kullanıcı → profil ----------
-- Rol yalnızca 'kullanici' veya 'esnaf' olabilir; 'admin' kayıt sırasında asla verilmez.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  requested text := new.raw_user_meta_data ->> 'role';
  final_role public.user_role := 'kullanici';
begin
  if requested = 'esnaf' then
    final_role := 'esnaf';
  end if;
  insert into public.profiles (id, role, full_name)
  values (new.id, final_role, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Rol / durum koruması ----------
-- Kullanıcı kendi rolünü değiştiremez (SQL Editor'den auth.uid() null olduğu için yönetici atayabilirsiniz).
create or replace function public.protect_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null then
    raise exception 'Rol değiştirilemez.';
  end if;
  return new;
end $$;

drop trigger if exists protect_role on public.profiles;
create trigger protect_role before update on public.profiles
  for each row execute function public.protect_profile_role();

-- Esnaf kendi dükkânını onaylayamaz, sahibini değiştiremez.
create or replace function public.protect_restaurant_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.status := 'beklemede';
    else
      if new.status is distinct from old.status or new.owner_id is distinct from old.owner_id then
        raise exception 'Dükkân durumu yalnızca yönetici tarafından değiştirilebilir.';
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists protect_restaurant on public.restaurants;
create trigger protect_restaurant before insert or update on public.restaurants
  for each row execute function public.protect_restaurant_fields();

-- ---------- Hesap silme ----------
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then
    raise exception 'Oturum gerekli.';
  end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------- RLS ----------
alter table public.profiles      enable row level security;
alter table public.restaurants   enable row level security;
alter table public.products      enable row level security;
alter table public.campaigns     enable row level security;
alter table public.reservations  enable row level security;
alter table public.favorites     enable row level security;
alter table public.reviews       enable row level security;
alter table public.reports       enable row level security;
alter table public.pending_meals enable row level security;

-- profiles: INSERT yok (tetikleyici ekler), DELETE yok (delete_my_account kullanılır)
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- restaurants
create policy restaurants_select on public.restaurants for select to authenticated
  using (status = 'onayli' or owner_id = auth.uid() or public.is_admin());
create policy restaurants_insert on public.restaurants for insert to authenticated
  with check (owner_id = auth.uid() and public.is_esnaf());
create policy restaurants_update on public.restaurants for update to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());
create policy restaurants_delete on public.restaurants for delete to authenticated
  using (owner_id = auth.uid() or public.is_admin());

-- products
create policy products_select on public.products for select to authenticated
  using (exists (select 1 from public.restaurants r where r.id = restaurant_id
         and (r.status = 'onayli' or r.owner_id = auth.uid() or public.is_admin())));
create policy products_write on public.products for all to authenticated
  using (exists (select 1 from public.restaurants r where r.id = restaurant_id and r.owner_id = auth.uid()))
  with check (exists (select 1 from public.restaurants r where r.id = restaurant_id and r.owner_id = auth.uid()));

-- campaigns
create policy campaigns_select on public.campaigns for select to authenticated
  using (exists (select 1 from public.restaurants r where r.id = restaurant_id
         and (r.status = 'onayli' or r.owner_id = auth.uid() or public.is_admin())));
create policy campaigns_write on public.campaigns for all to authenticated
  using (exists (select 1 from public.restaurants r where r.id = restaurant_id and r.owner_id = auth.uid()))
  with check (exists (select 1 from public.restaurants r where r.id = restaurant_id and r.owner_id = auth.uid()));

-- reservations: yazma Aşama 4'te güvenli RPC ile yapılacak
create policy reservations_select on public.reservations for select to authenticated
  using (user_id = auth.uid() or public.is_admin()
         or exists (select 1 from public.products p join public.restaurants r on r.id = p.restaurant_id
                    where p.id = product_id and r.owner_id = auth.uid()));

-- favorites
create policy favorites_all on public.favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- reviews: yalnızca teslim alan yazabilir
create policy reviews_select on public.reviews for select to authenticated using (true);
create policy reviews_insert on public.reviews for insert to authenticated
  with check (user_id = auth.uid() and exists (
    select 1 from public.reservations rv
    where rv.id = reservation_id and rv.user_id = auth.uid() and rv.status = 'teslim_edildi'));

-- reports
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_id = auth.uid());
create policy reports_select on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin());
create policy reports_update on public.reports for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- pending_meals: Aşama 6'da RPC ile genişletilecek
create policy pending_select on public.pending_meals for select to authenticated
  using (public.is_admin() or exists (select 1 from public.restaurants r
         where r.id = restaurant_id and r.owner_id = auth.uid()));

-- ---------- Yönetici atama (örnek, SQL Editor'de elle çalıştırın) ----------
-- update public.profiles set role = 'admin' where id = '<kullanıcı-uuid>';
