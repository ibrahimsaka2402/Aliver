-- Alıver — Aşama 4: rezervasyon, teslim kodu, iptal, şikâyet + ürün fotoğrafı ve dükkân başvurusu silme
-- 004'ten sonra SQL Editor'de çalıştırın.
-- Ödeme uygulama içinde YAPILMAZ; ödeme dükkânda teslim sırasında yapılır.

-- ---------- Rezervasyon tablosu ----------
alter table public.reservations add column if not exists restaurant_id uuid references public.restaurants(id) on delete cascade;
alter table public.reservations add column if not exists unit_price numeric(10,2);
alter table public.reservations add column if not exists unit_old_price numeric(10,2);
alter table public.reservations add column if not exists product_name text;

create index if not exists reservations_restaurant_idx on public.reservations (restaurant_id);
create index if not exists reservations_user_idx on public.reservations (user_id, created_at desc);
-- Aynı kullanıcı aynı üründe aynı anda yalnızca 1 aktif rezervasyon tutabilir.
create unique index if not exists reservations_one_active
  on public.reservations (user_id, product_id) where status = 'aktif';

-- Okuma: kullanıcı kendi, esnaf kendi dükkânının, yönetici hepsi. Yazma yalnızca aşağıdaki RPC'lerle.
drop policy if exists reservations_select on public.reservations;
create policy reservations_select on public.reservations for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.restaurants s where s.id = restaurant_id and s.owner_id = auth.uid())
  );

-- ---------- Ürün politikaları: esnaf ürün SİLEMEZ (kayıtlar korunur) ----------
drop policy if exists products_write on public.products;
drop policy if exists products_owner_select on public.products;
drop policy if exists products_insert on public.products;
drop policy if exists products_update on public.products;

create policy products_owner_select on public.products for select to authenticated
  using (exists (select 1 from public.restaurants r where r.id = restaurant_id and r.owner_id = auth.uid()));
create policy products_insert on public.products for insert to authenticated
  with check (exists (select 1 from public.restaurants r where r.id = restaurant_id and r.owner_id = auth.uid()));
create policy products_update on public.products for update to authenticated
  using (exists (select 1 from public.restaurants r where r.id = restaurant_id and r.owner_id = auth.uid()))
  with check (exists (select 1 from public.restaurants r where r.id = restaurant_id and r.owner_id = auth.uid()));

-- ---------- Dükkân başvurusunu silme ----------
-- Esnaf, yalnızca henüz yayında OLMAYAN (beklemede / reddedildi) ve rezervasyonu bulunmayan dükkânını silebilir.
drop policy if exists restaurants_delete on public.restaurants;
create policy restaurants_delete on public.restaurants for delete to authenticated
  using (
    public.is_admin()
    or (owner_id = auth.uid()
        and status in ('beklemede', 'reddedildi')
        and not exists (select 1 from public.reservations rv where rv.restaurant_id = restaurants.id))
  );

-- ---------- Günlük limit ----------
create or replace function public.daily_reservation_limit()
returns integer language sql immutable as $$ select 3 $$;

create or replace function public.reservation_quota()
returns table (used integer, max integer)
language sql stable security definer set search_path = public as $$
  select coalesce(sum(r.quantity), 0)::integer, public.daily_reservation_limit()
  from public.reservations r
  where r.user_id = auth.uid()
    and r.status <> 'iptal'
    and r.created_at >= (date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul');
$$;

-- ---------- Ayırt ----------
-- Ürün satırı kilitlenir (FOR UPDATE): son ürünü iki kişi aynı anda ayırtamaz.
create or replace function public.reserve_product(p_product_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  prod public.products;
  shop public.restaurants;
  kullanilan integer;
  kod text;
  yeni_id uuid;
  deneme integer := 0;
begin
  if uid is null then raise exception 'Oturum gerekli.'; end if;
  if not exists (select 1 from public.profiles where id = uid and role = 'kullanici') then
    raise exception 'Yalnızca kullanıcı hesapları ürün ayırtabilir.';
  end if;

  select * into prod from public.products where id = p_product_id for update;
  if not found then raise exception 'Ürün bulunamadı.'; end if;

  select * into shop from public.restaurants where id = prod.restaurant_id;
  if shop.status <> 'onayli' then raise exception 'Bu dükkân şu an yayında değil.'; end if;

  if not public.is_sellable(prod) then
    raise exception 'Bu ürün artık satışta değil (süresi dolmuş, tükenmiş ya da kaldırılmış).';
  end if;

  if exists (select 1 from public.reservations where user_id = uid and product_id = prod.id and status = 'aktif') then
    raise exception 'Bu ürünü zaten ayırttın.';
  end if;

  select coalesce(sum(quantity), 0) into kullanilan
  from public.reservations
  where user_id = uid and status <> 'iptal'
    and created_at >= (date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul');
  if kullanilan >= public.daily_reservation_limit() then
    raise exception 'Günlük ayırtma limitine (%) ulaştın. Yarın tekrar dene.', public.daily_reservation_limit();
  end if;

  update public.products set quantity = quantity - 1 where id = prod.id;

  loop
    kod := lpad((floor(random() * 1000000))::integer::text, 6, '0');
    exit when not exists (select 1 from public.reservations where code = kod)
          and not exists (select 1 from public.pending_meals where code = kod);
    deneme := deneme + 1;
    if deneme > 30 then raise exception 'Kod üretilemedi, tekrar dene.'; end if;
  end loop;

  insert into public.reservations (user_id, product_id, restaurant_id, quantity, code, unit_price, unit_old_price, product_name)
  values (uid, prod.id, prod.restaurant_id, 1, kod, prod.new_price, prod.old_price, prod.name)
  returning id into yeni_id;

  return yeni_id;
end $$;

-- ---------- İptal (kullanıcı veya dükkân sahibi) ----------
create or replace function public.cancel_reservation(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r public.reservations;
begin
  if uid is null then raise exception 'Oturum gerekli.'; end if;
  select * into r from public.reservations where id = p_id for update;
  if not found then raise exception 'Rezervasyon bulunamadı.'; end if;

  if not (r.user_id = uid
          or exists (select 1 from public.restaurants s where s.id = r.restaurant_id and s.owner_id = uid)) then
    raise exception 'Bu rezervasyonu iptal etme yetkin yok.';
  end if;
  if r.status = 'teslim_edildi' then raise exception 'Teslim edilmiş rezervasyon iptal edilemez.'; end if;
  if r.status = 'iptal' then raise exception 'Rezervasyon zaten iptal edilmiş.'; end if;

  update public.reservations set status = 'iptal' where id = p_id;
  update public.products set quantity = quantity + r.quantity where id = r.product_id;
end $$;

-- ---------- Teslim (esnaf kodu girer; kod yalnızca bir kez kullanılabilir) ----------
create or replace function public.deliver_reservation(p_code text)
returns table (product_name text, quantity integer, customer_name text)
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r public.reservations;
  prod public.products;
  musteri text;
begin
  if uid is null or not public.is_esnaf() then raise exception 'Yalnızca esnaf hesapları teslim edebilir.'; end if;

  select rv.* into r
  from public.reservations rv
  join public.restaurants s on s.id = rv.restaurant_id
  where rv.code = trim(p_code) and s.owner_id = uid
  for update of rv;
  if not found then raise exception 'Kod bulunamadı. Bu dükkâna ait olmayabilir.'; end if;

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
end $$;

-- ---------- Listeler ----------
create or replace function public.my_reservations()
returns table (
  id uuid, code text, status text, quantity integer, created_at timestamptz, delivered_at timestamptz,
  product_id uuid, product_name text, photo_url text, unit_price numeric, unit_old_price numeric,
  restaurant_id uuid, restaurant_name text, address text, lat double precision, lng double precision,
  pickup_start timestamptz, pickup_end timestamptz, expires_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select r.id, r.code, r.status, r.quantity, r.created_at, r.delivered_at,
         r.product_id, coalesce(r.product_name, p.name), p.photo_url, r.unit_price, r.unit_old_price,
         r.restaurant_id, s.name, s.address, st_y(s.location::geometry), st_x(s.location::geometry),
         p.pickup_start, p.pickup_end, p.expires_at
  from public.reservations r
  join public.products p on p.id = r.product_id
  join public.restaurants s on s.id = r.restaurant_id
  where r.user_id = auth.uid() and r.restaurant_id is not null
  order by r.created_at desc
  limit 100;
$$;

create or replace function public.shop_reservations()
returns table (
  id uuid, status text, quantity integer, created_at timestamptz, delivered_at timestamptz,
  product_name text, customer_name text, pickup_end timestamptz
)
language sql stable security definer set search_path = public as $$
  select r.id, r.status, r.quantity, r.created_at, r.delivered_at,
         coalesce(r.product_name, p.name), coalesce(u.full_name, ''), p.pickup_end
  from public.reservations r
  join public.products p on p.id = r.product_id
  join public.restaurants s on s.id = r.restaurant_id
  join public.profiles u on u.id = r.user_id
  where s.owner_id = auth.uid()
  order by (r.status = 'aktif') desc, r.created_at desc
  limit 100;
$$;

-- ---------- Şikâyet ----------
alter table public.reports drop constraint if exists reports_reason_len;
alter table public.reports add constraint reports_reason_len check (char_length(reason) between 3 and 500) not valid;

create unique index if not exists reports_one_open_per_target
  on public.reports (reporter_id, coalesce(product_id, restaurant_id)) where status = 'acik';

create or replace function public.submit_report(p_restaurant_id uuid, p_product_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  rid uuid := p_restaurant_id;
begin
  if uid is null then raise exception 'Oturum gerekli.'; end if;
  if char_length(coalesce(trim(p_reason), '')) < 3 then raise exception 'Lütfen şikâyet nedenini yaz.'; end if;
  if p_product_id is not null then
    select restaurant_id into rid from public.products where id = p_product_id;
  end if;
  if rid is null then raise exception 'Şikâyet edilecek kayıt bulunamadı.'; end if;
  begin
    insert into public.reports (reporter_id, restaurant_id, product_id, reason)
    values (uid, rid, p_product_id, left(trim(p_reason), 500));
  exception when unique_violation then
    raise exception 'Bu kayıt için zaten açık bir şikâyetin var.';
  end;
end $$;

-- Doğrudan insert kapatılır; yalnızca submit_report kullanılır.
drop policy if exists reports_insert on public.reports;

create or replace function public.admin_reports(p_status text default null)
returns table (
  id uuid, reason text, status text, created_at timestamptz, reporter_name text,
  restaurant_id uuid, restaurant_name text, product_id uuid, product_name text, product_active boolean
)
language sql stable security definer set search_path = public as $$
  select rp.id, rp.reason, rp.status, rp.created_at, coalesce(u.full_name, ''),
         rp.restaurant_id, s.name, rp.product_id, p.name, p.is_active
  from public.reports rp
  left join public.profiles u on u.id = rp.reporter_id
  left join public.restaurants s on s.id = rp.restaurant_id
  left join public.products p on p.id = rp.product_id
  where public.is_admin() and (p_status is null or rp.status = p_status)
  order by (rp.status = 'acik') desc, rp.created_at desc
  limit 200;
$$;

create or replace function public.admin_remove_product(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Yetkisiz işlem.'; end if;
  update public.products set is_active = false where id = p_id;
end $$;

-- ---------- Yetkiler: yalnızca oturum açmış kullanıcılar çağırabilir ----------
do $$
declare f text;
begin
  foreach f in array array[
    'reservation_quota()', 'reserve_product(uuid)', 'cancel_reservation(uuid)', 'deliver_reservation(text)',
    'my_reservations()', 'shop_reservations()', 'submit_report(uuid,uuid,text)',
    'admin_reports(text)', 'admin_remove_product(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
