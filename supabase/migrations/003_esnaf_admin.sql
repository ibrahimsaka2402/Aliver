-- Alıver — Aşama 3: esnaf paneli, admin onayı, ürün kuralları, fotoğraf depolama
-- 002'den sonra SQL Editor'de çalıştırın.

-- ---------- Kolonlar ----------
alter table public.restaurants add column if not exists is_test boolean not null default false;
alter table public.restaurants add column if not exists review_note text;
alter table public.products   add column if not exists spoiled boolean not null default false;

update public.restaurants set is_test = true where name like '[TEST]%';

-- Esnaf başına tek (gerçek) dükkân
create unique index if not exists restaurants_one_per_owner
  on public.restaurants (owner_id) where not is_test;

-- ---------- Dükkân alanı koruması ----------
-- * Durum, sahip ve inceleme notunu yalnızca yönetici değiştirebilir.
-- * Onaylı/reddedilmiş dükkânın içeriği (ad, kategori, açıklama, adres, fotoğraf, konum)
--   değişirse dükkân otomatik olarak tekrar "beklemede" olur (yeniden onay gerekir).
create or replace function public.protect_restaurant_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.status := 'beklemede';
      new.review_note := null;
      new.is_test := false;
    else
      if new.status is distinct from old.status
         or new.owner_id is distinct from old.owner_id
         or new.review_note is distinct from old.review_note
         or new.is_test is distinct from old.is_test then
        raise exception 'Dükkân durumu yalnızca yönetici tarafından değiştirilebilir.';
      end if;
      if old.status in ('onayli', 'reddedildi') and (
           new.name is distinct from old.name
        or new.category is distinct from old.category
        or new.description is distinct from old.description
        or new.address is distinct from old.address
        or new.photo_url is distinct from old.photo_url
        or new.location::text is distinct from old.location::text) then
        new.status := 'beklemede';
      end if;
    end if;
  end if;
  return new;
end $$;

-- ---------- Ürün kuralları ----------
create or replace function public.validate_product()
returns trigger language plpgsql as $$
begin
  if new.pickup_start >= new.pickup_end then
    raise exception 'Teslim başlangıcı bitişten önce olmalı.';
  end if;
  if new.pickup_end > new.expires_at then
    raise exception 'Teslim saati son tüketim tarihinden sonra olamaz.';
  end if;

  if tg_op = 'INSERT' then
    if new.expires_at <= now() or new.pickup_end <= now() then
      raise exception 'Süresi geçmiş ürün eklenemez.';
    end if;
  else
    if old.spoiled and not new.spoiled then
      raise exception 'Bozulmuş olarak işaretlenen ürün tekrar satışa açılamaz.';
    end if;
    if (new.expires_at is distinct from old.expires_at or new.pickup_end is distinct from old.pickup_end)
       and (new.expires_at <= now() or new.pickup_end <= now()) then
      raise exception 'Süresi geçmiş tarih girilemez.';
    end if;
    if new.is_active and not old.is_active
       and (new.spoiled or new.expires_at <= now() or new.pickup_end <= now()) then
      raise exception 'Süresi geçmiş veya bozulmuş ürün satışa açılamaz.';
    end if;
  end if;

  if new.spoiled then
    new.is_active := false;
  end if;
  return new;
end $$;

drop trigger if exists validate_product_trg on public.products;
create trigger validate_product_trg before insert or update on public.products
  for each row execute function public.validate_product();

-- Satılabilir mi? (tek doğruluk kaynağı)
create or replace function public.is_sellable(p public.products)
returns boolean language sql stable as $$
  select p.is_active and not p.spoiled and p.quantity > 0
     and p.expires_at > now() and p.pickup_end > now();
$$;

-- Kullanıcılar yalnızca satılabilir ürünleri görür; süre dolunca ilan kendiliğinden kalkar.
-- Esnaf kendi tüm ürünlerini (products_write politikası), yönetici hepsini görür.
drop policy if exists products_select on public.products;
create policy products_select on public.products for select to authenticated
  using (
    public.is_admin()
    or (public.is_sellable(products)
        and exists (select 1 from public.restaurants r where r.id = restaurant_id and r.status = 'onayli'))
  );

-- Süresi geçen ilanları kalıcı olarak kapat (temizlik; görünürlük zaten zamana bağlı).
create or replace function public.close_expired_products()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.products set is_active = false
  where is_active and (expires_at <= now() or pickup_end <= now());
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.close_expired_products() from public, anon, authenticated;

-- pg_cron varsa her 5 dakikada çalıştır (yoksa sorun değil; görünürlük zaten zamana bağlı).
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('aliver-close-expired', '*/5 * * * *', 'select public.close_expired_products()');
exception when others then
  raise notice 'pg_cron etkinleştirilemedi, atlandı: %', sqlerrm;
end $$;

-- ---------- Harita fonksiyonunu güncelle (bozulmuş ürün hariç) ----------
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
  min_price numeric, offer_count integer
)
language sql stable security invoker set search_path = public as $$
  with pt as (select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography as g)
  select
    r.id, r.name, r.description, r.category, r.address, r.phone, r.photo_url,
    st_y(r.location::geometry), st_x(r.location::geometry),
    st_distance(r.location, pt.g),
    o.min_price, coalesce(o.cnt, 0)::integer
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

-- ---------- Esnaf: kendi dükkânı ----------
create or replace function public.my_restaurant()
returns table (
  id uuid, name text, description text, category public.shop_category, address text, phone text,
  photo_url text, lat double precision, lng double precision, status public.shop_status, review_note text
)
language sql stable security invoker set search_path = public as $$
  select r.id, r.name, r.description, r.category, r.address, r.phone, r.photo_url,
         st_y(r.location::geometry), st_x(r.location::geometry), r.status, r.review_note
  from public.restaurants r
  where r.owner_id = auth.uid() and not r.is_test
  limit 1;
$$;

-- Oluştur veya güncelle (tek dükkân). Konum haritadan gelen enlem/boylamdır.
create or replace function public.save_my_restaurant(
  p_name text, p_category public.shop_category, p_description text, p_address text,
  p_phone text, p_photo_url text, p_lat double precision, p_lng double precision
) returns void
language plpgsql security invoker set search_path = public as $$
declare loc geography := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
begin
  if coalesce(trim(p_name), '') = '' then raise exception 'Dükkân adı gerekli.'; end if;
  if p_lat is null or p_lng is null then raise exception 'Haritadan konum seçmelisin.'; end if;
  if exists (select 1 from public.restaurants where owner_id = auth.uid() and not is_test) then
    update public.restaurants
       set name = trim(p_name), category = p_category, description = p_description, address = p_address,
           phone = p_phone, photo_url = p_photo_url, location = loc
     where owner_id = auth.uid() and not is_test;
  else
    insert into public.restaurants (owner_id, name, category, description, address, phone, photo_url, location)
    values (auth.uid(), trim(p_name), p_category, p_description, p_address, p_phone, p_photo_url, loc);
  end if;
end $$;

-- ---------- Yönetici: dükkân listesi ----------
create or replace function public.admin_restaurants(p_status text default null)
returns table (
  id uuid, name text, description text, category public.shop_category, address text, phone text,
  photo_url text, lat double precision, lng double precision, status public.shop_status,
  review_note text, owner_name text, created_at timestamptz
)
language sql stable security invoker set search_path = public as $$
  select r.id, r.name, r.description, r.category, r.address, r.phone, r.photo_url,
         st_y(r.location::geometry), st_x(r.location::geometry), r.status, r.review_note,
         p.full_name, r.created_at
  from public.restaurants r
  join public.profiles p on p.id = r.owner_id
  where public.is_admin() and not r.is_test
    and (p_status is null or r.status::text = p_status)
  order by r.created_at desc;
$$;

-- ---------- Fotoğraf depolama (Storage) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shop-photos', 'shop-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists shop_photos_insert on storage.objects;
create policy shop_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'shop-photos' and public.is_esnaf()
              and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists shop_photos_delete on storage.objects;
create policy shop_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'shop-photos' and (storage.foldername(name))[1] = auth.uid()::text);
