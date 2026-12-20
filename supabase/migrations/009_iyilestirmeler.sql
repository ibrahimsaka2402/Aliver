-- Alıver — Sistem İyileştirmeleri ve Güvenlik Sıkılaştırması
-- 008'den sonra SQL Editor'de çalıştırın.

-- ---------- 1) Güvenlik sıkılaştırmaları ----------
-- Doğrudan reviews eklemesi kapatılır; yalnızca submit_review RPC'si kullanılır.
drop policy if exists reviews_insert on public.reviews;

-- 003'teki fonksiyonlarda anon erişimini açıkça kapat
revoke all on function public.my_restaurant() from public, anon;
grant execute on function public.my_restaurant() to authenticated;

revoke all on function public.save_my_restaurant(text, public.shop_category, text, text, text, text, double precision, double precision) from public, anon;
grant execute on function public.save_my_restaurant(text, public.shop_category, text, text, text, text, double precision, double precision) to authenticated;

revoke all on function public.admin_restaurants(text) from public, anon;
grant execute on function public.admin_restaurants(text) to authenticated;

-- ---------- 2) Alınmayan Askıda Yemekleri otomatik askıya döndürme ----------
-- 6 saatten uzun süredir 'ayirtildi' bekleyen öğünler otomatik 'askida'ya döner.
create or replace function public.release_expired_pending_meals()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.pending_meals
     set status = 'askida', claimed_by = null, claimed_at = null
   where status = 'ayirtildi'
     and claimed_at < now() - interval '6 hours';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.release_expired_pending_meals() from public, anon, authenticated;

-- pg_cron varsa her saat başı çalıştır (yoksa claim_pending_meal içinde zaten çağrılır)
do $$
begin
  perform cron.schedule('aliver-release-pending', '0 * * * *', 'select public.release_expired_pending_meals()');
exception when others then
  raise notice 'pg_cron zamanlaması atlandı: %', sqlerrm;
end $$;

-- claim_pending_meal artık önce süresi dolanları askıya döndürür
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

  -- Süresi geçmiş alınmayan öğünleri serbest bırak
  perform public.release_expired_pending_meals();

  select * into shop from public.restaurants where id = p_restaurant_id;
  if not found or shop.status <> 'onayli' then
    raise exception 'Bu dükkân şu an yayında değil.';
  end if;

  select count(*) into bugun_sayi
  from public.pending_meals
  where claimed_by = uid
    and status in ('ayirtildi', 'alindi')
    and claimed_at >= (date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul');
  if bugun_sayi >= 1 then
    raise exception 'Askıda Yemek günlük 1 adet ile sınırlıdır. Yarın tekrar alabilirsin.';
  end if;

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

-- ---------- 3) Bildirimden tek dükkânı açma ----------
create or replace function public.get_restaurant(
  p_id uuid,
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
  from public.restaurants r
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
  where r.id = p_id
    and r.status = 'onayli'
    and r.location is not null
  limit 1;
$$;

-- ---------- 4) Esnaf Teslim listesi: hem normal rezervasyon hem askıda bekleyenler ----------
-- Askıda Yemek kayıtları normal rezervasyonlarla aynı görünümde listelenir.
drop function if exists public.shop_reservations();
create or replace function public.shop_reservations()
returns table (
  id uuid, status text, quantity integer, created_at timestamptz, delivered_at timestamptz,
  product_name text, customer_name text, pickup_end timestamptz, is_pending boolean
)
language sql stable security definer set search_path = public as $$
  select * from (
    select
      r.id, r.status, r.quantity, r.created_at, r.delivered_at,
      coalesce(r.product_name, p.name) as product_name,
      coalesce(u.full_name, '') as customer_name,
      p.pickup_end,
      false as is_pending
    from public.reservations r
    join public.products p on p.id = r.product_id
    join public.restaurants s on s.id = r.restaurant_id
    join public.profiles u on u.id = r.user_id
    where s.owner_id = auth.uid()

    union all

    select
      pm.id,
      case when pm.status = 'ayirtildi' then 'aktif' else 'teslim_edildi' end as status,
      1 as quantity,
      pm.claimed_at as created_at,
      pm.delivered_at,
      pm.description as product_name,
      coalesce(u.full_name, '') as customer_name,
      pm.claimed_at + interval '6 hours' as pickup_end,
      true as is_pending
    from public.pending_meals pm
    join public.restaurants s on s.id = pm.restaurant_id
    left join public.profiles u on u.id = pm.claimed_by
    where s.owner_id = auth.uid()
      and pm.status in ('ayirtildi', 'alindi')
  ) t
  order by (t.status = 'aktif') desc, t.created_at desc
  limit 100;
$$;

-- cancel_pending_meal artık hem kullanıcı hem dükkân sahibi tarafından çağrılabilir
create or replace function public.cancel_pending_meal(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  m public.pending_meals;
begin
  if uid is null then raise exception 'Oturum gerekli.'; end if;
  select * into m from public.pending_meals where id = p_id for update;
  if not found then raise exception 'Kayıt bulunamadı.'; end if;
  if not (m.claimed_by = uid
          or exists (select 1 from public.restaurants s where s.id = m.restaurant_id and s.owner_id = uid)) then
    raise exception 'Bu işlemi yapma yetkin yok.';
  end if;
  if m.status = 'alindi' then raise exception 'Teslim alınmış öğün iptal edilemez.'; end if;
  if m.status <> 'ayirtildi' then raise exception 'Bu kayıt zaten iptal edilmiş.'; end if;

  update public.pending_meals
     set status = 'askida', claimed_by = null, claimed_at = null
   where id = p_id;
end $$;

-- ---------- 5) Admin şikâyetten dükkânı askıya alma ----------
create or replace function public.admin_suspend_restaurant(p_id uuid, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Yetkisiz işlem.'; end if;
  update public.restaurants
     set status = 'reddedildi',
         review_note = coalesce(nullif(trim(p_note), ''), 'Şikâyet incelemesi sonucu yayından kaldırıldı.')
   where id = p_id;
end $$;

-- ---------- Yetkiler ----------
do $$
declare f text;
begin
  foreach f in array array[
    'claim_pending_meal(uuid)', 'cancel_pending_meal(uuid)',
    'get_restaurant(uuid,double precision,double precision)',
    'shop_reservations()', 'admin_suspend_restaurant(uuid,text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
