-- Alıver — Aşama 7: puan & yorum, iyilik rozeti, israf sayacı ve esnaf raporu
-- 007'den sonra SQL Editor'de çalıştırın.

-- ---------- İyilik rozeti yardımcısı (RLS güvenli) ----------
-- Askıda Yemek'e en az 1 öğünle destek vermiş dükkân iyilik rozeti ve özel pin alır.
create or replace function public.restaurant_has_kindness_badge(p_restaurant_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.pending_meals pm
    where pm.restaurant_id = p_restaurant_id
  );
$$;

-- ---------- Puan ve yorum ekleme (yalnızca teslim alan) ----------
create or replace function public.submit_review(
  p_reservation_id uuid,
  p_rating integer,
  p_comment text default null
)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r public.reservations;
begin
  if uid is null then raise exception 'Oturum gerekli.'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Puan 1 ile 5 arasında olmalı.';
  end if;

  select * into r from public.reservations where id = p_reservation_id;
  if not found or r.user_id <> uid then
    raise exception 'Rezervasyon bulunamadı.';
  end if;
  if r.status <> 'teslim_edildi' then
    raise exception 'Yalnızca teslim aldığın siparişlere puan verebilirsin.';
  end if;

  begin
    insert into public.reviews (user_id, restaurant_id, reservation_id, rating, comment)
    values (uid, r.restaurant_id, r.id, p_rating, nullif(left(trim(coalesce(p_comment, '')), 400), ''));
  exception when unique_violation then
    raise exception 'Bu teslim için zaten puan verdin.';
  end;
end $$;

-- ---------- Dükkân yorumları ----------
create or replace function public.restaurant_reviews(p_restaurant_id uuid)
returns table (
  id uuid, rating integer, comment text, created_at timestamptz, reviewer_name text
)
language sql stable security definer set search_path = public as $$
  select rv.id, rv.rating, rv.comment, rv.created_at,
         coalesce(nullif(split_part(trim(p.full_name), ' ', 1), ''), 'Kullanıcı') as reviewer_name
  from public.reviews rv
  left join public.profiles p on p.id = rv.user_id
  where rv.restaurant_id = p_restaurant_id
  order by rv.created_at desc
  limit 50;
$$;

-- ---------- Kullanıcı israf sayacı (yalnızca teslim edilen kayıtlar) ----------
create or replace function public.my_impact_stats()
returns table (
  saved_meals integer,
  saved_tl numeric,
  delivered_orders integer
)
language sql stable security definer set search_path = public as $$
  with rez as (
    select
      coalesce(sum(r.quantity), 0)::integer as rez_meals,
      coalesce(sum(greatest(coalesce(r.unit_old_price, 0) - coalesce(r.unit_price, 0), 0) * r.quantity), 0)::numeric(12,2) as rez_saved,
      count(*)::integer as rez_orders
    from public.reservations r
    where r.user_id = auth.uid() and r.status = 'teslim_edildi'
  ),
  ask as (
    select count(*)::integer as ask_meals
    from public.pending_meals pm
    where pm.claimed_by = auth.uid() and pm.status = 'alindi'
  )
  select
    (rez.rez_meals + ask.ask_meals)::integer as saved_meals,
    rez.rez_saved as saved_tl,
    rez.rez_orders as delivered_orders
  from rez, ask;
$$;

-- ---------- Esnaf raporu (yalnızca teslim edilen kayıtlar) ----------
create or replace function public.shop_report()
returns table (
  sold_items integer,
  delivered_pending integer,
  prevented_waste_meals integer,
  total_revenue numeric,
  avg_rating numeric,
  review_count integer,
  has_kindness_badge boolean
)
language sql stable security definer set search_path = public as $$
  with shop as (
    select id from public.restaurants
    where owner_id = auth.uid() and not is_test
    limit 1
  ),
  rez as (
    select
      coalesce(sum(r.quantity), 0)::integer as sold_items,
      coalesce(sum(coalesce(r.unit_price, 0) * r.quantity), 0)::numeric(12,2) as total_revenue
    from public.reservations r
    join shop on shop.id = r.restaurant_id
    where r.status = 'teslim_edildi'
  ),
  ask as (
    select
      count(*) filter (where pm.status = 'alindi')::integer as delivered_pending,
      (count(*) > 0) as has_badge
    from public.pending_meals pm
    join shop on shop.id = pm.restaurant_id
  ),
  rev as (
    select
      round(avg(rv.rating)::numeric, 1) as avg_rating,
      count(*)::integer as review_count
    from public.reviews rv
    join shop on shop.id = rv.restaurant_id
  )
  select
    rez.sold_items,
    ask.delivered_pending,
    (rez.sold_items + ask.delivered_pending)::integer as prevented_waste_meals,
    rez.total_revenue,
    rev.avg_rating,
    rev.review_count,
    ask.has_badge as has_kindness_badge
  from rez, ask, rev;
$$;

-- ---------- my_reservations: has_review + my_rating ekle ----------
drop function if exists public.my_reservations();
create or replace function public.my_reservations()
returns table (
  id uuid, code text, status text, quantity integer, created_at timestamptz, delivered_at timestamptz,
  product_id uuid, product_name text, photo_url text, unit_price numeric, unit_old_price numeric,
  restaurant_id uuid, restaurant_name text, address text, lat double precision, lng double precision,
  pickup_start timestamptz, pickup_end timestamptz, expires_at timestamptz,
  has_review boolean, my_rating integer
)
language sql stable security definer set search_path = public as $$
  select r.id, r.code, r.status, r.quantity, r.created_at, r.delivered_at,
         r.product_id, coalesce(r.product_name, p.name), p.photo_url, r.unit_price, r.unit_old_price,
         r.restaurant_id, s.name, s.address, st_y(s.location::geometry), st_x(s.location::geometry),
         p.pickup_start, p.pickup_end, p.expires_at,
         (rv.id is not null) as has_review,
         rv.rating as my_rating
  from public.reservations r
  join public.products p on p.id = r.product_id
  join public.restaurants s on s.id = r.restaurant_id
  left join public.reviews rv on rv.reservation_id = r.id
  where r.user_id = auth.uid() and r.restaurant_id is not null
  order by r.created_at desc
  limit 100;
$$;

-- ---------- Harita & Favoriler: iyilik rozeti + ortalama puan + yorum sayısı ----------
drop function if exists public.nearby_restaurants(double precision, double precision, integer, text[], text);
create or replace function public.nearby_restaurants(
  p_lat double precision,
  p_lng double precision,
  p_radius_km integer,
  p_categories text[] default null,
  p_sort text default 'mesafe'
)
returns table (
  id uuid, name text, description text, category public.shop_category, address text, phone text,
  photo_url text, lat double precision, lng double precision, distance_m double precision,
  min_price numeric, offer_count integer, pending_count integer,
  has_kindness_badge boolean, avg_rating numeric, review_count integer
)
language sql stable security invoker set search_path = public as $$
  with pt as (select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography as g)
  select
    r.id, r.name, r.description, r.category, r.address, r.phone, r.photo_url,
    st_y(r.location::geometry), st_x(r.location::geometry),
    st_distance(r.location, pt.g),
    o.min_price, coalesce(o.cnt, 0)::integer,
    public.restaurant_pending_count(r.id) as pending_count,
    public.restaurant_has_kindness_badge(r.id) as has_kindness_badge,
    rev.avg_rating,
    coalesce(rev.cnt, 0)::integer as review_count
  from public.restaurants r
  cross join pt
  left join lateral (
    select min(p.new_price) as min_price, count(*) as cnt
    from public.products p
    where p.restaurant_id = r.id and public.is_sellable(p)
  ) o on true
  left join lateral (
    select round(avg(rv.rating)::numeric, 1) as avg_rating, count(*) as cnt
    from public.reviews rv
    where rv.restaurant_id = r.id
  ) rev on true
  where r.status = 'onayli'
    and r.location is not null
    and st_dwithin(r.location, pt.g, least(greatest(p_radius_km, 1), 10) * 1000)
    and (p_categories is null or cardinality(p_categories) = 0 or r.category::text = any (p_categories))
  order by
    case when p_sort = 'fiyat' then o.min_price end asc nulls last,
    st_distance(r.location, pt.g) asc;
$$;

drop function if exists public.my_favorites(double precision, double precision);
create or replace function public.my_favorites(
  p_lat double precision default null,
  p_lng double precision default null
)
returns table (
  id uuid, name text, description text, category public.shop_category, address text, phone text,
  photo_url text, lat double precision, lng double precision, distance_m double precision,
  min_price numeric, offer_count integer, pending_count integer,
  has_kindness_badge boolean, avg_rating numeric, review_count integer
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
    coalesce(o.cnt, 0)::integer as offer_count,
    public.restaurant_pending_count(r.id) as pending_count,
    public.restaurant_has_kindness_badge(r.id) as has_kindness_badge,
    rev.avg_rating,
    coalesce(rev.cnt, 0)::integer as review_count
  from public.favorites f
  join public.restaurants r on r.id = f.restaurant_id
  left join lateral (
    select min(p.new_price) as min_price, count(*) as cnt
    from public.products p
    where p.restaurant_id = r.id and public.is_sellable(p)
  ) o on true
  left join lateral (
    select round(avg(rv.rating)::numeric, 1) as avg_rating, count(*) as cnt
    from public.reviews rv
    where rv.restaurant_id = r.id
  ) rev on true
  where f.user_id = auth.uid()
    and r.status = 'onayli'
    and r.location is not null
  order by f.created_at desc;
$$;

-- ---------- Yetkiler ----------
do $$
declare f text;
begin
  foreach f in array array[
    'restaurant_has_kindness_badge(uuid)', 'submit_review(uuid,integer,text)',
    'restaurant_reviews(uuid)', 'my_impact_stats()', 'shop_report()', 'my_reservations()',
    'nearby_restaurants(double precision,double precision,integer,text[],text)',
    'my_favorites(double precision,double precision)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
