-- Alıver — Aşama 5: favori dükkânlar ve yeni ürün bildirimleri
-- 005'ten sonra SQL Editor'de çalıştırın.

-- ---------- Bildirim tablosu ----------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  restaurant_id uuid references public.restaurants(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  title text not null,
  body text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx
  on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

-- Kullanıcı yalnızca kendi bildirimlerini görebilir ve okundu işaretleyebilir.
-- Bildirim ekleme yalnızca sunucu tetikleyicisiyle yapılır.
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid());

drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ---------- Yeni ürün eklenince takipçilere bildirim ----------
-- Yalnızca:
--   1) Dükkân onaylıysa,
--   2) Ürün satılabilir durumdaysa,
--   3) Kullanıcı bu dükkânı favorilediyse,
--   4) Kullanıcının notify_enabled VE notify_new_product ayarları açıksa
-- bildirim kaydı oluşturulur.
create or replace function public.notify_followers_on_new_product()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  shop public.restaurants;
begin
  select * into shop from public.restaurants where id = new.restaurant_id;
  if not found or shop.status <> 'onayli' then
    return new;
  end if;
  if not public.is_sellable(new) then
    return new;
  end if;

  insert into public.notifications (user_id, restaurant_id, product_id, title, body)
  select
    f.user_id,
    shop.id,
    new.id,
    shop.name || ' yeni ürün ekledi!',
    new.name || ' — ₺' || replace(to_char(new.new_price, 'FM999999990.00'), '.', ',') || ' (' || new.quantity || ' adet)'
  from public.favorites f
  join public.profiles p on p.id = f.user_id
  where f.restaurant_id = shop.id
    and f.user_id <> shop.owner_id
    and p.notify_enabled = true
    and p.notify_new_product = true;

  return new;
end $$;

drop trigger if exists trg_notify_followers_new_product on public.products;
create trigger trg_notify_followers_new_product
  after insert on public.products
  for each row execute function public.notify_followers_on_new_product();

-- ---------- Favori dükkânlar listesi ----------
create or replace function public.my_favorites(
  p_lat double precision default null,
  p_lng double precision default null
)
returns table (
  id uuid,
  name text,
  description text,
  category public.shop_category,
  address text,
  phone text,
  photo_url text,
  lat double precision,
  lng double precision,
  distance_m double precision,
  min_price numeric,
  offer_count integer
)
language sql stable security invoker set search_path = public as $$
  select
    r.id, r.name, r.description, r.category, r.address, r.phone, r.photo_url,
    st_y(r.location::geometry) as lat,
    st_x(r.location::geometry) as lng,
    case
      when p_lat is not null and p_lng is not null and r.location is not null
        then st_distance(r.location, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography)
      else 0
    end as distance_m,
    o.min_price,
    coalesce(o.cnt, 0)::integer as offer_count
  from public.favorites f
  join public.restaurants r on r.id = f.restaurant_id
  left join lateral (
    select min(p.new_price) as min_price, count(*) as cnt
    from public.products p
    where p.restaurant_id = r.id and public.is_sellable(p)
  ) o on true
  where f.user_id = auth.uid()
    and r.status = 'onayli'
    and r.location is not null
  order by f.created_at desc;
$$;

-- ---------- Tüm bildirimleri okundu işaretle ----------
create or replace function public.mark_notifications_read()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Oturum gerekli.'; end if;
  update public.notifications set is_read = true where user_id = auth.uid() and not is_read;
end $$;

-- ---------- Yetkiler ----------
revoke all on function public.my_favorites(double precision, double precision) from public, anon;
grant execute on function public.my_favorites(double precision, double precision) to authenticated;

revoke all on function public.mark_notifications_read() from public, anon;
grant execute on function public.mark_notifications_read() to authenticated;

-- ---------- Realtime (uygulama açıkken anlık bildirim) ----------
do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception when others then
  raise notice 'supabase_realtime zaten ekli veya yapılandırılmamış: %', sqlerrm;
end $$;
