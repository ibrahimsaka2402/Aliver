import React, { useCallback, useState } from "react";
import { ActivityIndicator, Image, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Buton, Ekran, Kart, Mesaj, YesilBanner } from "../components/ui";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { useTheme } from "../theme/theme";
import { Dukkan, KullaniciStackParams, fiyatYazi, kategoriBilgi, mesafeYazi, tarihSaatYazi } from "../types";

export default function FavoriBildirimScreen() {
  const { colors } = useTheme();
  const { profil } = useAuth();
  const nav = useNavigation<NativeStackNavigationProp<KullaniciStackParams>>();
  const { bildirimler, okunmamis, yukle: bildirimleriYukle, tumunuOkunduIsaretle, okunduIsaretle } = useNotifications();

  const [sekme, setSekme] = useState<"favoriler" | "bildirimler">("favoriler");
  const [favoriler, setFavoriler] = useState<Dukkan[] | null>(null);
  const [hata, setHata] = useState<string | null>(null);

  const favorileriYukle = useCallback(async () => {
    const { data, error } = await supabase.rpc("my_favorites", {
      p_lat: profil?.default_lat ?? null,
      p_lng: profil?.default_lng ?? null,
    });
    if (error) {
      setHata("Favoriler yüklenemedi. 006_favori_bildirim.sql çalıştırıldı mı?");
      setFavoriler([]);
    } else {
      setHata(null);
      setFavoriler((data ?? []) as Dukkan[]);
    }
  }, [profil?.default_lat, profil?.default_lng]);

  useFocusEffect(
    useCallback(() => {
      favorileriYukle();
      bildirimleriYukle();
    }, [favorileriYukle, bildirimleriYukle])
  );

  const favoridenCikar = async (restaurantId: string) => {
    if (!profil) return;
    await supabase.from("favorites").delete().eq("user_id", profil.id).eq("restaurant_id", restaurantId);
    setFavoriler((o) => (o ? o.filter((d) => d.id !== restaurantId) : o));
  };

  const bildirimTikla = async (id: string, restaurantId: string | null) => {
    await okunduIsaretle(id);
    if (!restaurantId) return;
    const mevcut = favoriler?.find((d) => d.id === restaurantId);
    if (mevcut) {
      nav.navigate("Dukkan", { dukkan: mevcut });
      return;
    }
    const { data } = await supabase.rpc("get_restaurant", {
      p_id: restaurantId,
      p_lat: profil?.default_lat ?? null,
      p_lng: profil?.default_lng ?? null,
    });
    const bulunan = ((data as Dukkan[] | null) ?? [])[0];
    if (bulunan) {
      nav.navigate("Dukkan", { dukkan: bulunan });
    }
  };

  const sekmeBtn = (id: "favoriler" | "bildirimler", yazi: string, sayi?: number) => {
    const secili = sekme === id;
    return (
      <Pressable
        onPress={() => setSekme(id)}
        style={{
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          paddingVertical: 10,
          borderRadius: 999,
          backgroundColor: secili ? colors.surface : "rgba(255,255,255,0.16)",
          marginRight: id === "favoriler" ? 8 : 0,
        }}
      >
        <Text style={{ color: secili ? colors.primary : "#FFFFFF", fontWeight: "800", fontSize: 13.5 }}>{yazi}</Text>
        {sayi && sayi > 0 ? (
          <View
            style={{
              marginLeft: 6,
              paddingHorizontal: 7,
              paddingVertical: 2,
              borderRadius: 999,
              backgroundColor: colors.accent,
            }}
          >
            <Text style={{ color: colors.onAccent, fontWeight: "800", fontSize: 11 }}>{sayi}</Text>
          </View>
        ) : null}
      </Pressable>
    );
  };

  return (
    <Ekran
      onYenile={async () => {
        await Promise.all([favorileriYukle(), bildirimleriYukle()]);
      }}
      ustBanner={
        <YesilBanner
          baslik="Favoriler & Bildirimler"
          alt="Takip ettiğin dükkânlar yeni ürün eklediğinde anında haberin olsun."
        >
          <View style={{ flexDirection: "row" }}>
            {sekmeBtn("favoriler", "Favorilerim", favoriler?.length)}
            {sekmeBtn("bildirimler", "Bildirimler", okunmamis)}
          </View>
        </YesilBanner>
      }
    >
      <Mesaj tur="hata" metin={hata} />

      {sekme === "favoriler" ? (
        <>
          {favoriler === null ? <ActivityIndicator color={colors.primary} style={{ marginTop: 30 }} /> : null}
          {favoriler?.length === 0 ? (
            <Kart>
              <Text style={{ color: colors.textMuted, textAlign: "center", lineHeight: 20 }}>
                Henüz favori dükkânın yok. Keşfet'ten bir dükkân açıp kalp simgesine dokunarak takip edebilirsin.
              </Text>
            </Kart>
          ) : null}
          {favoriler?.map((d) => {
            const kat = kategoriBilgi(d.category);
            return (
              <Pressable key={d.id} onPress={() => nav.navigate("Dukkan", { dukkan: d })}>
                <Kart>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    {d.photo_url ? (
                      <Image
                        source={{ uri: d.photo_url }}
                        style={{ width: 52, height: 52, borderRadius: 14, marginRight: 12, backgroundColor: colors.surfaceAlt }}
                      />
                    ) : (
                      <View
                        style={{
                          width: 54,
                          height: 54,
                          borderRadius: 16,
                          marginRight: 12,
                          backgroundColor: kat.yumusak,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Text style={{ fontSize: 26 }}>{kat.emoji}</Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16 }} numberOfLines={1}>
                        {d.name}
                      </Text>
                      <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
                        {kat.ad}
                        {d.distance_m > 0 ? ` · ${mesafeYazi(d.distance_m)}` : ""}
                      </Text>
                      {d.min_price != null ? (
                        <Text style={{ color: colors.accent, fontWeight: "800", fontSize: 13, marginTop: 4 }}>
                          {fiyatYazi(d.min_price)}'den başlayan {d.offer_count} ürün
                        </Text>
                      ) : (
                        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>Şu an aktif ürün yok</Text>
                      )}
                    </View>
                    <Pressable onPress={() => favoridenCikar(d.id)} hitSlop={10}>
                      <Ionicons name="heart" size={24} color={colors.accent} />
                    </Pressable>
                  </View>
                </Kart>
              </Pressable>
            );
          })}
        </>
      ) : (
        <>
          {!profil?.notify_enabled || !profil?.notify_new_product ? (
            <Mesaj
              tur="bilgi"
              metin="Yeni ürün bildirimlerin kapalı. Bildirim almak için Ayarlar sekmesinden bildirim tercihlerini açabilirsin."
            />
          ) : null}
          {okunmamis > 0 ? (
            <Buton title="Tümünü okundu işaretle" icon="checkmark-done-outline" tur="ikincil" onPress={tumunuOkunduIsaretle} />
          ) : null}
          {bildirimler.length === 0 ? (
            <Kart>
              <Text style={{ color: colors.textMuted, textAlign: "center", lineHeight: 20 }}>
                Henüz bildirimin yok. Favori dükkânların yeni ürün eklediğinde burada görünür.
              </Text>
            </Kart>
          ) : null}
          {bildirimler.map((b) => (
            <Pressable key={b.id} onPress={() => bildirimTikla(b.id, b.restaurant_id)}>
              <Kart
                style={
                  !b.is_read
                    ? { borderColor: colors.primary, borderWidth: 1.5, backgroundColor: colors.primarySoft }
                    : undefined
                }
              >
                <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
                  <Ionicons
                    name={b.is_read ? "notifications-outline" : "notifications"}
                    size={20}
                    color={b.is_read ? colors.textMuted : colors.primary}
                    style={{ marginTop: 2 }}
                  />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={{ color: colors.text, fontWeight: "800" }}>{b.title}</Text>
                    <Text style={{ color: colors.text, marginTop: 3 }}>{b.body}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 6 }}>{tarihSaatYazi(b.created_at)}</Text>
                  </View>
                </View>
              </Kart>
            </Pressable>
          ))}
        </>
      )}
    </Ekran>
  );
}
