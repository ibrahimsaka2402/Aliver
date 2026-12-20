import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, Linking, Platform, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Buton, Ekran, Kart, Mesaj } from "../components/ui";
import { SikayetHedef, SikayetModal } from "../components/Sikayet";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../theme/theme";
import {
  Kampanya,
  Urun,
  Yorum,
  KullaniciStackParams,
  fiyatYazi,
  indirimYuzdesi,
  kategoriBilgi,
  mesafeYazi,
  saatYazi,
  tarihSaatYazi,
} from "../types";

export default function DukkanScreen({ route, navigation }: NativeStackScreenProps<KullaniciStackParams, "Dukkan">) {
  const { dukkan: d } = route.params;
  const { colors } = useTheme();
  const { profil } = useAuth();
  const kat = kategoriBilgi(d.category);
  const [urunler, setUrunler] = useState<Urun[] | null>(null);
  const [kampanyalar, setKampanyalar] = useState<Kampanya[]>([]);
  const [favori, setFavori] = useState(false);
  const [favIslem, setFavIslem] = useState(false);
  const [askidaSayi, setAskidaSayi] = useState<number>(d.pending_count ?? 0);
  const [askidaAliniyor, setAskidaAliniyor] = useState(false);
  const [yorumlar, setYorumlar] = useState<Yorum[]>([]);
  const [sikayet, setSikayet] = useState<SikayetHedef | null>(null);
  const [islemId, setIslemId] = useState<string | null>(null);
  const [mesaj, setMesaj] = useState<{ t: "hata" | "bilgi"; m: string } | null>(null);

  const hepsiniYukle = useCallback(async () => {
    const simdi = new Date().toISOString();
    const [uRes, aRes, kRes, yRes] = await Promise.all([
      supabase
        .from("products")
        .select("id,name,description,photo_url,old_price,new_price,quantity,expires_at,pickup_start,pickup_end")
        .eq("restaurant_id", d.id)
        .eq("is_active", true)
        .eq("spoiled", false)
        .gt("quantity", 0)
        .gt("expires_at", simdi)
        .gt("pickup_end", simdi)
        .order("new_price"),
      supabase.rpc("restaurant_pending_count", { p_restaurant_id: d.id }),
      supabase
        .from("campaigns")
        .select("id,title,description,starts_at,ends_at,is_active")
        .eq("restaurant_id", d.id)
        .eq("is_active", true)
        .lte("starts_at", simdi)
        .gt("ends_at", simdi)
        .order("ends_at"),
      supabase.rpc("restaurant_reviews", { p_restaurant_id: d.id }),
    ]);
    setUrunler((uRes.data ?? []) as Urun[]);
    if (typeof aRes.data === "number") setAskidaSayi(aRes.data);
    setKampanyalar((kRes.data ?? []) as Kampanya[]);
    setYorumlar((yRes.data ?? []) as Yorum[]);
  }, [d.id]);

  useEffect(() => {
    navigation.setOptions({ title: d.name });
    hepsiniYukle();
    if (profil) {
      supabase
        .from("favorites")
        .select("restaurant_id")
        .eq("user_id", profil.id)
        .eq("restaurant_id", d.id)
        .maybeSingle()
        .then(({ data }) => setFavori(!!data));
    }
  }, [d.id, d.name, navigation, hepsiniYukle, profil]);

  const favoriDegistir = async () => {
    if (!profil || favIslem) return;
    setFavIslem(true);
    if (favori) {
      const { error } = await supabase.from("favorites").delete().eq("user_id", profil.id).eq("restaurant_id", d.id);
      if (!error) setFavori(false);
    } else {
      const { error } = await supabase.from("favorites").insert({ user_id: profil.id, restaurant_id: d.id });
      if (!error) {
        setFavori(true);
        setMesaj({
          t: "bilgi",
          m:
            profil.notify_enabled && profil.notify_new_product
              ? "Favorilere eklendi. Yeni ürün eklendiğinde bildirim alacaksın."
              : "Favorilere eklendi. Bildirim almak için Ayarlar'dan bildirimleri açabilirsin.",
        });
      }
    }
    setFavIslem(false);
  };

  const askidanAl = () =>
    Alert.alert(
      "Askıdan öğün al",
      `${d.name} dükkânından 1 adet askıda öğün alacaksın.\n\nBelge gerekmez, günlük 1 adet hakkın vardır. Kodun Rezervasyonlar sekmesinde normal teslim kodu gibi görünür.`,
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Kod al",
          onPress: async () => {
            setAskidaAliniyor(true);
            setMesaj(null);
            const { error } = await supabase.rpc("claim_pending_meal", { p_restaurant_id: d.id });
            setAskidaAliniyor(false);
            await hepsiniYukle();
            if (error) {
              setMesaj({ t: "hata", m: error.message.length < 160 ? error.message : "Askıdan öğün alınamadı." });
              return;
            }
            Alert.alert("Teslim kodun hazır", "Kodunu dükkânda gösterip öğününü alabilirsin.", [
              { text: "Tamam", style: "cancel" },
              {
                text: "Kodumu gör",
                onPress: () => (navigation as any).navigate("Sekmeler", { screen: "Rezervasyonlar" }),
              },
            ]);
          },
        },
      ]
    );

  const yolTarifi = () => {
    const web = `https://www.google.com/maps/dir/?api=1&destination=${d.lat},${d.lng}`;
    const yerel = Platform.select({
      android: `google.navigation:q=${d.lat},${d.lng}`,
      default: `http://maps.apple.com/?daddr=${d.lat},${d.lng}`,
    })!;
    Linking.openURL(yerel).catch(() => Linking.openURL(web));
  };

  const ayirt = (u: Urun) =>
    Alert.alert(
      "Ürünü ayırt",
      `${u.name} · ${fiyatYazi(u.new_price)}\n\nÖdemeyi dükkânda, ürünü teslim alırken yapacaksın. Teslim kodun Rezervasyonlarım sekmesinde olacak.`,
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Ayırt",
          onPress: async () => {
            setIslemId(u.id);
            setMesaj(null);
            const { error } = await supabase.rpc("reserve_product", { p_product_id: u.id });
            setIslemId(null);
            await hepsiniYukle();
            if (error) {
              setMesaj({ t: "hata", m: error.message.length < 160 ? error.message : "Ayırtma yapılamadı." });
              return;
            }
            Alert.alert("Ayırtıldı 🎉", "Teslim kodun hazır.", [
              { text: "Sonra bak", style: "cancel" },
              {
                text: "Kodumu gör",
                onPress: () => (navigation as any).navigate("Sekmeler", { screen: "Rezervasyonlar" }),
              },
            ]);
          },
        },
      ]
    );

  return (
    <Ekran baslikli onYenile={hepsiniYukle}>
      {/* Hero dükkân kartı */}
      <Kart style={{ padding: 0, overflow: "hidden" }}>
        <View style={{ height: 185, backgroundColor: kat.yumusak, alignItems: "center", justifyContent: "center" }}>
          {d.photo_url ? (
            <Image source={{ uri: d.photo_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
          ) : (
            <Text style={{ fontSize: 66 }}>{kat.emoji}</Text>
          )}
          <View style={{ position: "absolute", top: 14, left: 14, flexDirection: "row" }}>
            <View style={{ backgroundColor: "rgba(24,40,34,0.82)", paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999 }}>
              <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 12 }}>
                {kat.emoji} {kat.ad}
              </Text>
            </View>
            {d.has_kindness_badge ? (
              <View style={{ marginLeft: 6, flexDirection: "row", alignItems: "center", backgroundColor: colors.accent, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
                <Ionicons name="heart" size={12} color="#FFFFFF" />
                <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 11.5, marginLeft: 4 }}>İyilik Rozeti</Text>
              </View>
            ) : null}
          </View>
          <Pressable
            onPress={favoriDegistir}
            disabled={favIslem}
            hitSlop={10}
            style={{
              position: "absolute",
              top: 12,
              right: 12,
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: colors.surface,
              alignItems: "center",
              justifyContent: "center",
              shadowColor: "#000",
              shadowOpacity: 0.2,
              shadowRadius: 6,
              elevation: 4,
            }}
          >
            <Ionicons name={favori ? "heart" : "heart-outline"} size={23} color={favori ? colors.accent : colors.textMuted} />
          </Pressable>
        </View>

        <View style={{ padding: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={{ color: colors.text, fontSize: 21, fontWeight: "900", flex: 1 }}>{d.name}</Text>
            {d.avg_rating != null && d.review_count ? (
              <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: colors.accentSoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                <Ionicons name="star" size={13} color={colors.accent} />
                <Text style={{ color: colors.accent, fontWeight: "800", fontSize: 12.5, marginLeft: 4 }}>
                  {d.avg_rating} ({d.review_count})
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={{ color: colors.textMuted, marginTop: 4, fontSize: 13 }}>{mesafeYazi(d.distance_m)} uzakta</Text>
          {d.description ? <Text style={{ color: colors.text, marginTop: 10, lineHeight: 20 }}>{d.description}</Text> : null}
          {d.address ? (
            <View style={{ flexDirection: "row", marginTop: 10 }}>
              <Ionicons name="location-outline" size={17} color={colors.primary} />
              <Text style={{ color: colors.textMuted, marginLeft: 8, flex: 1, fontSize: 13 }}>{d.address}</Text>
            </View>
          ) : null}
          {d.phone ? (
            <View style={{ flexDirection: "row", marginTop: 6 }}>
              <Ionicons name="call-outline" size={17} color={colors.primary} />
              <Text style={{ color: colors.textMuted, marginLeft: 8, fontSize: 13 }}>{d.phone}</Text>
            </View>
          ) : null}
          <View style={{ marginTop: 14 }}>
            <Buton title="Yol tarifi al" icon="navigate" tur="vurgu" onPress={yolTarifi} />
          </View>
        </View>
      </Kart>

      {askidaSayi > 0 ? (
        <Kart style={{ backgroundColor: colors.primarySoft, borderColor: colors.primary, borderWidth: 1.5 }}>
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 10 }}>
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="heart" size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={{ color: colors.text, fontWeight: "900", fontSize: 16 }}>Askıda Yemek · {askidaSayi} adet</Text>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
                Belge gerekmez · Günlük 1 adet ücretsiz
              </Text>
            </View>
          </View>
          <Buton title="Askıdan al (ücretsiz)" icon="gift-outline" yukleniyor={askidaAliniyor} onPress={askidanAl} />
        </Kart>
      ) : null}

      {kampanyalar.length > 0 ? (
        <>
          <Text style={{ color: colors.text, fontWeight: "900", fontSize: 18, marginTop: 6, marginBottom: 10 }}>Aktif Kampanyalar</Text>
          {kampanyalar.map((k) => (
            <Kart key={k.id} style={{ backgroundColor: colors.accentSoft, borderColor: colors.accent }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Ionicons name="megaphone" size={20} color={colors.accent} />
                <Text style={{ color: colors.text, fontWeight: "800", marginLeft: 8, flex: 1, fontSize: 15 }}>{k.title}</Text>
              </View>
              {k.description ? <Text style={{ color: colors.text, marginTop: 6, lineHeight: 19 }}>{k.description}</Text> : null}
              <Text style={{ color: colors.textMuted, fontSize: 11.5, marginTop: 6 }}>Bitiş: {tarihSaatYazi(k.ends_at)}</Text>
            </Kart>
          ))}
        </>
      ) : null}

      <Text style={{ color: colors.text, fontWeight: "900", fontSize: 18, marginTop: 6, marginBottom: 10 }}>Günün Fazlaları</Text>
      <Mesaj tur={mesaj?.t ?? "bilgi"} metin={mesaj?.m ?? null} />
      {urunler === null ? <ActivityIndicator color={colors.primary} /> : null}
      {urunler?.length === 0 ? (
        <Kart>
          <Text style={{ color: colors.textMuted, textAlign: "center" }}>Şu an satışta ürün yok. Daha sonra tekrar bak.</Text>
        </Kart>
      ) : null}
      {urunler?.map((u) => {
        const yuzde = indirimYuzdesi(u.old_price, u.new_price);
        return (
          <Kart key={u.id} style={{ padding: 0, overflow: "hidden" }}>
            {u.photo_url ? (
              <View style={{ height: 150, backgroundColor: colors.surfaceAlt }}>
                <Image source={{ uri: u.photo_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
                {yuzde > 0 ? (
                  <View style={{ position: "absolute", top: 10, left: 10, backgroundColor: colors.accent, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                    <Text style={{ color: "#FFFFFF", fontWeight: "900", fontSize: 12 }}>-%{yuzde} İNDİRİM</Text>
                  </View>
                ) : null}
                <View style={{ position: "absolute", bottom: 10, right: 10, backgroundColor: "rgba(24,40,34,0.82)", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                  <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 11.5 }}>{u.quantity} adet kaldı</Text>
                </View>
              </View>
            ) : null}
            <View style={{ padding: 16 }}>
              <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap" }}>
                    <Text style={{ color: colors.text, fontWeight: "900", fontSize: 17, marginRight: 8 }}>{u.name}</Text>
                    {!u.photo_url && yuzde > 0 ? (
                      <View style={{ backgroundColor: colors.accent, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 }}>
                        <Text style={{ color: "#FFFFFF", fontWeight: "900", fontSize: 11 }}>-%{yuzde}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={{ color: colors.textMuted, fontSize: 12.5, marginTop: 4 }}>
                    🕒 Teslim: {saatYazi(u.pickup_start)} – {saatYazi(u.pickup_end)}
                  </Text>
                  <Text style={{ color: colors.textMuted, fontSize: 12 }}>📅 Son tüketim: {tarihSaatYazi(u.expires_at)}</Text>
                  {!u.photo_url ? (
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: "800", marginTop: 4 }}>{u.quantity} adet kaldı</Text>
                  ) : null}
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={{ color: colors.textMuted, textDecorationLine: "line-through", fontSize: 13 }}>{fiyatYazi(u.old_price)}</Text>
                  <Text style={{ color: colors.primary, fontSize: 23, fontWeight: "900" }}>{fiyatYazi(u.new_price)}</Text>
                </View>
              </View>
              {u.description ? <Text style={{ color: colors.textMuted, marginTop: 8, lineHeight: 19 }}>{u.description}</Text> : null}
              <View style={{ marginTop: 14 }}>
                <Buton title="Ayırt (ödeme dükkânda)" icon="bag-check-outline" yukleniyor={islemId === u.id} onPress={() => ayirt(u)} />
              </View>
              <Pressable onPress={() => setSikayet({ productId: u.id, baslik: `Ürün: ${u.name}` })} style={{ alignSelf: "flex-end" }} hitSlop={8}>
                <Text style={{ color: colors.textMuted, fontSize: 12, textDecorationLine: "underline" }}>Şikâyet et</Text>
              </Pressable>
            </View>
          </Kart>
        );
      })}

      <Text style={{ color: colors.text, fontWeight: "900", fontSize: 18, marginTop: 6, marginBottom: 10 }}>
        Değerlendirmeler ({yorumlar.length})
      </Text>
      {yorumlar.length === 0 ? (
        <Kart>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>
            Henüz değerlendirme yok. Yalnızca ürünü teslim alan kullanıcılar puan ve yorum bırakabilir.
          </Text>
        </Kart>
      ) : (
        yorumlar.map((y) => (
          <Kart key={y.id}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Text style={{ color: colors.text, fontWeight: "800", flex: 1 }}>{y.reviewer_name}</Text>
              <Text style={{ color: colors.accent, fontWeight: "800" }}>{"★".repeat(y.rating)}{"☆".repeat(5 - y.rating)}</Text>
            </View>
            {y.comment ? <Text style={{ color: colors.text, marginTop: 6, lineHeight: 20 }}>{y.comment}</Text> : null}
            <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 6 }}>{tarihSaatYazi(y.created_at)}</Text>
          </Kart>
        ))
      )}

      <Buton
        title="Dükkânı şikâyet et"
        icon="flag-outline"
        tur="ikincil"
        onPress={() => setSikayet({ restaurantId: d.id, baslik: `Dükkân: ${d.name}` })}
      />
      <SikayetModal hedef={sikayet} onKapat={() => setSikayet(null)} />
    </Ekran>
  );
}
