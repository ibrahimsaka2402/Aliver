-- Alıver — Aşama 2: haritada yarıçap araması
-- 001'den sonra SQL Editor'de çalıştırın.

-- Yalnızca ONAYLI dükkânları, yarıçap (1-10 km) içinde döndürür.
-- Fiyat sıralaması için dükkânın şu an satılabilir en ucuz ürününü hesaplar
-- (aktif, stokta, son tüketimi ve teslim saati geçmemiş ürünler).
create or replace function public.nearby_restaurants(
  p_lat double precision,
  p_lng double precision,
  p_radius_km integer,
  p_categories text[] default null,
  p_sort text default 'mesafe'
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
  with pt as (
    select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography as g
  )
  select
    r.id, r.name, r.description, r.category, r.address, r.phone, r.photo_url,
    st_y(r.location::geometry) as lat,
    st_x(r.location::geometry) as lng,
    st_distance(r.location, pt.g) as distance_m,
    o.min_price,
    coalesce(o.cnt, 0)::integer as offer_count
  from public.restaurants r
  cross join pt
  left join lateral (
    select min(p.new_price) as min_price, count(*) as cnt
    from public.products p
    where p.restaurant_id = r.id
      and p.is_active
      and p.quantity > 0
      and p.expires_at > now()
      and p.pickup_end > now()
  ) o on true
  where r.status = 'onayli'
    and r.location is not null
    and st_dwithin(r.location, pt.g, least(greatest(p_radius_km, 1), 10) * 1000)
    and (p_categories is null or cardinality(p_categories) = 0 or r.category::text = any (p_categories))
  order by
    case when p_sort = 'fiyat' then o.min_price end asc nulls last,
    st_distance(r.location, pt.g) asc;
$$;

grant execute on function public.nearby_restaurants(double precision, double precision, integer, text[], text) to authenticated;
