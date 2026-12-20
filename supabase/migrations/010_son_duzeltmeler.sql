-- Alıver — Son Düzeltmeler: teslim tutarı/askıda ayrımı + süresi dolan askıda kontrolü
-- 009'dan sonra SQL Editor'de çalıştırın.

drop function if exists public.deliver_reservation(text);

create or replace function public.deliver_reservation(p_code text)
returns table (
  product_name text,
  quantity integer,
  customer_name text,
  is_pending boolean,
  due_amount numeric
)
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r public.reservations;
  prod public.products;
  pm public.pending_meals;
  musteri text;
begin
  if uid is null or not public.is_esnaf() then
    raise exception 'Yalnızca esnaf hesapları teslim edebilir.';
  end if;

  -- Süresi dolmuş alınmayan askıda öğünleri teslimden önce temizle
  perform public.release_expired_pending_meals();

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
    return query select
      coalesce(r.product_name, prod.name),
      r.quantity,
      coalesce(musteri, ''),
      false,
      (coalesce(r.unit_price, prod.new_price) * r.quantity)::numeric;
    return;
  end if;

  -- 2) Askıda Yemek kodlarında ara (ödemesi önceden yapıldı; due_amount = 0)
  select m.* into pm
  from public.pending_meals m
  join public.restaurants s on s.id = m.restaurant_id
  where m.code = trim(p_code) and s.owner_id = uid
  for update of m;

  if not found then
    raise exception 'Kod bulunamadı. Bu dükkâna ait olmayabilir.';
  end if;
  if pm.status = 'alindi' then raise exception 'Bu kod daha önce kullanıldı.'; end if;
  if pm.status <> 'ayirtildi' then raise exception 'Bu kodun süresi dolmuş veya henüz ayırtılmamış.'; end if;

  update public.pending_meals set status = 'alindi', delivered_at = now() where id = pm.id;
  select full_name into musteri from public.profiles where id = pm.claimed_by;
  return query select pm.description, 1, coalesce(musteri, ''), true, 0::numeric;
end $$;

revoke all on function public.deliver_reservation(text) from public, anon;
grant execute on function public.deliver_reservation(text) to authenticated;
