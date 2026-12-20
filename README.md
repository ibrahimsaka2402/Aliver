# Alıver

Günün fazlasını yakınındaki dükkânlardan uygun fiyata kurtar. React Native (Expo) + Supabase.

Lisans: MIT. Başlangıç noktası `code-sherpas/food-to-go-client` (MIT) projesidir; eski kod `_legacy/` klasöründe referans olarak durur.

## Kurulum
1. `npm install`
2. `.env.example` dosyasını `.env` olarak kopyala, Supabase URL ve **anon** anahtarını yaz. `service_role` anahtarını asla ekleme.
3. Supabase → SQL Editor'de `supabase/migrations/001_temel_sema.sql` dosyasını çalıştır.
4. `npx expo start --android`

## Yönetici atama
SQL Editor: `update public.profiles set role = 'admin' where id = '<kullanıcı-uuid>';`
