-- Alıver — Aşama 6: Askıda Yemek
-- 006'dan sonra SQL Editor'de çalıştırın.
-- Destekçi parayı dükkânda öder, esnaf askıya öğün ekler. Uygulama içi ödeme yoktur.
-- İhtiyacı olan belge göstermeden 6 haneli kodla alır (günlük 1 adet).

-- ---------- Tablo güncellemesi ----------
alter table public.pending_meals add column if not exists description text not null default 'Günün menüsü';
alter table public.pending_meals add column if not exists delivered_at timestamptz;

-- Status değerleri: askida -> ayirtildi -> alindi (iptal edilirse tekrar askida olur)
alter table public.pending_meals drop constraint if exists pending_meals_status_check;
alter table public.pending_meals add constraint pending_meals_status_check
  check (status in ('askida', 'ayirtildi', 'alindi'));

create index if not exists pending_meals_rest_status_idx
  on public.pending_meals (restaurant_id, status, created_at);
create index if not exists pending_meals_claimed_idx
  on public.pending_meals (claimed_by, claimed_at desc);

-- RLS: kullanıcı kendi ayırttığı/aldığı öğünü, esnaf kendi dükkânını, admin hepsini görür.
-- Yazma yalnızca aşağıdaki güvenli RPC'lerle yapılır.
drop policy if exists pending_select on public.pending_meals;
create policy pending_select on public.pending_meals for select to authenticated
  using (
    claimed_by = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.restaurants r where r.id = restaurant_id and r.owner_id = auth.uid())
  );

-- ---------- Esnaf: askıya öğün ekle ----------
create or replace function public.add_pending_meals(p_count integer, p_description text default null)
returns integer language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  shop public.restaurants;
  aciklama text := coalesce(nullif(trim(p_description), ''), 'Günün menüsü');
  i integer;
  kod text;
  deneme integer;
begin
  if uid is null or not public.is_esnaf() then
    raise exception 'Yalnızca esnaf hesapları askıya öğün ekleyebilir.';
  end if;
  if p_count is null or p_count < 1 or p_count > 20 then
    raise exception 'Tek seferde 1 ile 20 arasında öğün ekleyebilirsin.';
  end if;

  select * into shop from public.restaurants
  where owner_id = uid and not is_test
  limit 1;
  if not found then raise exception 'Önce dükkânını oluşturmalısın.'; end if;
  if shop.status <> 'onayli' then raise exception 'Dükkânın onaylandıktan sonra askıya öğün ekleyebilirsin.'; end if;

  for i in 1..p_count loop
    deneme := 0;
    loop
      kod := lpad((floor(random() * 1000000))::integer::text, 6, '0');
      exit when not exists (select 1 from public.reservations where code = kod)
            and not exists (select 1 from public.pending_meals where code = kod);
      deneme := deneme + 1;
      if deneme > 30 then raise exception 'Kod üretilemedi, tekrar dene.'; end if;
    end loop;

    insert into public.pending_meals (restaurant_id, code, status, description)
    values (shop.id, kod, 'askida', left(aciklama, 120));
  end loop;

  return p_count;
end $$;

-- ---------- Esnaf: askıdaki özeti ----------
create or replace function public.shop_pending_summary()
returns table (available_count integer, reserved_count integer, delivered_count integer)
language sql stable security definer set search_path = public as $$
  select
    count(*) filter (where pm.status = 'askida')::integer as available_count,
    count(*) filter (where pm.status = 'ayirtildi')::integer as reserved_count,
    count(*) filter (where pm.status = 'alindi')::integer as delivered_count
  from public.pending_meals pm
  join public.restaurants r on r.id = pm.restaurant_id
  where r.owner_id = auth.uid() and not r.is_test;
$$;

-- ---------- Dükkânın anlık askıda sayısı ----------
create or replace function public.restaurant_pending_count(p_restaurant_id uuid)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::integer
  from public.pending_meals pm
  join public.restaurants r on r.id = pm.restaurant_id
  where pm.restaurant_id = p_restaurant_id
    and pm.status = 'askida'
    and r.status = 'onayli';
$$;

-- ---------- Kullanıcı: askıdan öğün al (günlük 1 adet, belge yok) ----------
create or replace function public.claim_pending_meal(p_restaurant_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  shop public.restaurants;
  bugun_sayi integer;
  secilen public.pending_meals;
begin
  if uid is null then raise exception 'Oturum gerekli.'; end if;
  if not exists (select 1 from public.profiles where id = uid and role = 'kullanici') then
    raise exception 'Yalnızca kullanıcı hesapları askıdan öğün alabilir.';
  end if;

  select * into shop from public.restaurants where id = p_restaurant_id;
  if not found or shop.status <> 'onayli' then
    raise exception 'Bu dükkân şu an yayında değil.';
  end if;

  -- Günlük 1 adet kuralı (Türkiye saati)
  select count(*) into bugun_sayi
  from public.pending_meals
  where claimed_by = uid
    and status in ('ayirtildi', 'alindi')
    and claimed_at >= (date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul');
  if bugun_sayi >= 1 then
    raise exception 'Askıda Yemek günlük 1 adet ile sınırlıdır. Yarın tekrar alabilirsin.';
  end if;

  -- Eşzamanlı alım koruması: FOR UPDATE SKIP LOCKED
  select * into secilen
  from public.pending_meals
  where restaurant_id = p_restaurant_id and status = 'askida'
  order by created_at asc
  limit 1
  for update skip locked;

  if not found then
    raise exception 'Bu dükkânda şu an askıda öğün kalmadı.';
  end if;

  update public.pending_meals
     set status = 'ayirtildi', claimed_by = uid, claimed_at = now()
   where id = secilen.id;

  return secilen.id;
end $$;

-- ---------- Kullanıcı: askıdaki ayırttığını iptal et (askıya geri döner) ----------
create or replace function public.cancel_pending_meal(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  m public.pending_meals;
begin
  if uid is null then raise exception 'Oturum gerekli.'; end if;
  select * into m from public.pending_meals where id = p_id for update;
  if not found then raise exception 'Kayıt bulunamadı.'; end if;
  if m.claimed_by <> uid then raise exception 'Bu işlemi yapma yetkin yok.'; end if;
  if m.status = 'alindi' then raise exception 'Teslim alınmış öğün iptal edilemez.'; end if;
  if m.status <> 'ayirtildi' then raise exception 'Bu kayıt zaten iptal edilmiş.'; end if;

  update public.pending_meals
     set status = 'askida', claimed_by = null, claimed_at = null
   where id = p_id;
end $$;

-- ---------- Kullanıcı: kendi askıda öğünleri ----------
create or replace function public.my_pending_meals()
returns table (
  id uuid, code text, status text, description text, claimed_at timestamptz, delivered_at timestamptz,
  restaurant_id uuid, restaurant_name text, address text, lat double precision, lng double precision
)
language sql stable security definer set search_path = public as $$
  select pm.id, pm.code, pm.status, pm.description, pm.claimed_at, pm.delivered_at,
         pm.restaurant_id, s.name, s.address, st_y(s.location::geometry), st_x(s.location::geometry)
  from public.pending_meals pm
  join public.restaurants s on s.id = pm.restaurant_id
  where pm.claimed_by = auth.uid()
  order by pm.claimed_at desc
  limit 50;
$$;

-- ---------- Esnaf: tek kod kutusundan hem normal rezervasyon hem askıda yemek teslimi ----------
-- Normal rezervasyon ile Askıda Yemek kodu aynı şekilde çalışır; esnaf ekranında ayırt edilmez.
create or replace function public.deliver_reservation(p_code text)
returns table (product_name text, quantity integer, customer_name text)
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r public.reservations;
  prod public.products;
  pm public.pending_meals;
  musteri text;
begin
  if uid is null or not public.is_esnaf() then raise exception 'Yalnızca esnaf hesapları teslim edebilir.'; end if;

  -- 1) Önce normal rezervasyonlarda ara
  select rv.* into r
  from public.reservations rv
  join public.restaurants s on s.id = rv.restaurant_id
  where rv.code = trim(p_code) and s.owner_id = uid
  for update of rv;

  if found then
    if r.status = 'teslim_edildi' then raise exception 'Bu kod daha önce kullanıldı.'; end if;
    if r.status = 'iptal' then raise exception 'Bu rezervasyon iptal edilmiş.'; end if;

    select * into prod from public.products where id = r.product_id;
    if prod.spoiled or prod.expires_at <= now() then
      raise exception 'Ürün bozulmuş ya da son tüketim tarihi geçmiş; teslim edilemez.';
    end if;
    if now() > prod.pickup_end + interval '30 minutes' then
      raise exception 'Teslim süresi geçmiş.';
    end if;

    update public.reservations set status = 'teslim_edildi', delivered_at = now() where id = r.id;
    select full_name into musteri from public.profiles where id = r.user_id;
    return query select coalesce(r.product_name, prod.name), r.quantity, coalesce(musteri, '');
    return;
  end if;

  -- 2) Askıda Yemek kodlarında ara (normal teslimle aynı akış)
  select m.* into pm
  from public.pending_meals m
  join public.restaurants s on s.id = m.restaurant_id
  where m.code = trim(p_code) and s.owner_id = uid
  for update of m;

  if not found then
    raise exception 'Kod bulunamadı. Bu dükkâna ait olmayabilir.';
  end if;
  if pm.status = 'alindi' then raise exception 'Bu kod daha önce kullanıldı.'; end if;
  if pm.status <> 'ayirtildi' then raise exception 'Bu kod henüz ayırtılmamış.'; end if;

  update public.pending_meals set status = 'alindi', delivered_at = now() where id = pm.id;
  select full_name into musteri from public.profiles where id = pm.claimed_by;
  return query select pm.description, 1, coalesce(musteri, '');
end $$;

-- ---------- Harita ve Favoriler fonksiyonlarına pending_count ekle ----------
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
  min_price numeric, offer_count integer, pending_count integer
)
language sql stable security invoker set search_path = public as $$
  with pt as (select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography as g)
  select
    r.id, r.name, r.description, r.category, r.address, r.phone, r.photo_url,
    st_y(r.location::geometry), st_x(r.location::geometry),
    st_distance(r.location, pt.g),
    o.min_price, coalesce(o.cnt, 0)::integer,
    public.restaurant_pending_count(r.id) as pending_count
  from public.restaurants r
  cross join pt
  left join lateral (
    select min(p.new_price) as min_price, count(*) as cnt
    from public.products p
    where p.restaurant_id = r.id and public.is_sellable(p)
  ) o on true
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
  min_price numeric, offer_count integer, pending_count integer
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
    public.restaurant_pending_count(r.id) as pending_count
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

-- ---------- Yetkiler ----------
do $$
declare f text;
begin
  foreach f in array array[
    'add_pending_meals(integer,text)', 'shop_pending_summary()', 'restaurant_pending_count(uuid)',
    'claim_pending_meal(uuid)', 'cancel_pending_meal(uuid)', 'my_pending_meals()',
    'nearby_restaurants(double precision,double precision,integer,text[],text)',
    'my_favorites(double precision,double precision)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
