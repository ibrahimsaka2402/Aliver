import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import MapView, { Circle, Marker, Region } from "react-native-maps";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { AdresAra, ZoomDugmeleri } from "../components/HaritaAraclari";
import { Buton, Kart, YesilBanner } from "../components/ui";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../theme/theme";
import {
  Dukkan,
  KATEGORILER,
  Kampanya,
  Kategori,
  KullaniciStackParams,
  Urun,
  fiyatYazi,
  indirimYuzdesi,
  kategoriBilgi,
  mesafeYazi,
} from "../types";

const VARSAYILAN = { latitude: 41.0082, longitude: 28.9784 };
type Konum = { latitude: number; longitude: number };
type Durum = "yukleniyor" | "gps" | "kayitli" | "elle" | "izinYok";

// Referans 3. ekrandaki gibi kategori logolu, beyaz dairesel harita pini
function DukkanPin({
  dukkan,
  secili,
  renk,
  vurgu,
  onPress,
}: {
  dukkan: Dukkan;
  secili: boolean;
  renk: string;
  vurgu: string;
  onPress: () => void;
}) {
  const [izle, setIzle] = useState(true);
  useEffect(() => {
    setIzle(true);
    const t = setTimeout(() => setIzle(false), 550);
    return () => clearTimeout(t);
  }, [dukkan.has_kindness_badge, dukkan.category, secili, dukkan.min_price]);

  const kat = kategoriBilgi(dukkan.category);
  const iyilik = dukkan.has_kindness_badge;
  const cap = secili ? 50 : 44;

  return (
    <Marker
      coordinate={{ latitude: dukkan.lat, longitude: dukkan.lng }}
      onPress={(e) => {
        e.stopPropagation();
        onPress();
      }}
      tracksViewChanges={izle}
      zIndex={secili ? 20 : iyilik ? 10 : 5}
    >
      <View style={{ alignItems: "center", padding: 4 }}>
        <View
          style={{
            width: cap,
            height: cap,
            borderRadius: cap / 2,
            backgroundColor: "#FFFFFF",
            borderWidth: secili ? 3 : iyilik ? 2.5 : 1.5,
            borderColor: secili ? renk : iyilik ? vurgu : "#E2ECE7",
            alignItems: "center",
            justifyContent: "center",
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: 0.22,
            shadowRadius: 5,
            elevation: 5,
          }}
        >
          <Text style={{ fontSize: secili ? 24 : 21 }}>{kat.emoji}</Text>
        </View>
        {/* Köşe rozeti: İyilik Rozeti varsa turuncu kalp, yoksa kategori renk noktası */}
        <View
          style={{
            position: "absolute",
            right: 2,
            top: 2,
            width: iyilik ? 18 : 13,
            height: iyilik ? 18 : 13,
            borderRadius: 9,
            backgroundColor: iyilik ? vurgu : kat.renk,
            borderWidth: 2,
            borderColor: "#FFFFFF",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {iyilik ? <Ionicons name="heart" size={9} color="#FFFFFF" /> : null}
        </View>
        {/* Aktif indirimli ürün varsa minik fiyat etiketi */}
        {dukkan.min_price != null ? (
          <View
            style={{
              marginTop: -6,
              paddingHorizontal: 6,
              paddingVertical: 1.5,
              borderRadius: 999,
              backgroundColor: secili ? renk : "#182822",
              borderWidth: 1.5,
              borderColor: "#FFFFFF",
            }}
          >
            <Text style={{ color: "#FFFFFF", fontSize: 10, fontWeight: "900" }}>
              ₺{Math.round(Number(dukkan.min_price))}
            </Text>
          </View>
        ) : null}
      </View>
    </Marker>
  );
}

function Chip({
  yazi,
  secili,
  onPress,
  icon,
  emoji,
  vurgu,
}: {
  yazi: string;
  secili: boolean;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  emoji?: string;
  vurgu?: boolean;
}) {
  const { colors } = useTheme();
  const aktifBg = vurgu ? colors.accent : colors.primary;
  const aktifFg = vurgu ? colors.onAccent : colors.onPrimary;
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 999,
        marginRight: 8,
        backgroundColor: secili ? aktifBg : colors.surface,
        borderWidth: 1,
        borderColor: secili ? aktifBg : colors.border,
        shadowColor: colors.shadow,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: colors.isDark ? 0.2 : 0.06,
        shadowRadius: 4,
        elevation: 2,
      }}
    >
      {emoji ? <Text style={{ marginRight: 5, fontSize: 13 }}>{emoji}</Text> : null}
      {icon ? <Ionicons name={icon} size={14} color={secili ? aktifFg : colors.primary} style={{ marginRight: 5 }} /> : null}
      <Text style={{ color: secili ? aktifFg : colors.text, fontWeight: "700", fontSize: 12.5 }}>{yazi}</Text>
    </Pressable>
  );
}

export default function HaritaScreen() {
  const { colors } = useTheme();
  const { profil } = useAuth();
  const insets = useSafeAreaInsets();
  const nav = useNavigation<NativeStackNavigationProp<KullaniciStackParams>>();
  const harita = useRef<MapView>(null);
  const pinTiklandiRef = useRef(0);

  const [gorunum, setGorunum] = useState<"harita" | "liste">("harita");
  const [merkez, setMerkez] = useState<Konum>(VARSAYILAN);
  const [durum, setDurum] = useState<Durum>("yukleniyor");
  const [yaricap, setYaricap] = useState(profil?.default_radius_km ?? 5);
  const [yaricapAcik, setYaricapAcik] = useState(false);
  const [kategoriler, setKategoriler] = useState<Kategori[]>([]);
  const [sadeceUrunlu, setSadeceUrunlu] = useState(false);
  const [sadeceAskida, setSadeceAskida] = useState(false);
  const [siralama, setSiralama] = useState<"mesafe" | "fiyat">("mesafe");
  const [dukkanlar, setDukkanlar] = useState<Dukkan[]>([]);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [yenileTetik, setYenileTetik] = useState(0);

  // Referans 4. ekran: haritada seçilen dükkânın canlı önizlemesi (ürünler + kampanyalar)
  const [seciliDukkan, setSeciliDukkan] = useState<Dukkan | null>(null);
  const [onizlemeUrunler, setOnizlemeUrunler] = useState<Urun[]>([]);
  const [onizlemeKampanya, setOnizlemeKampanya] = useState<Kampanya | null>(null);
  const [onizlemeYukleniyor, setOnizlemeYukleniyor] = useState(false);

  const gitKonum = useCallback((k: Konum, km: number) => {
    const delta = (km * 2.5) / 111;
    const r: Region = { ...k, latitudeDelta: delta, longitudeDelta: delta };
    harita.current?.animateToRegion(r, 400);
  }, []);

  const konumumuBul = useCallback(async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      setDurum("izinYok");
      return;
    }
    try {
      const k = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const yeni = { latitude: k.coords.latitude, longitude: k.coords.longitude };
      setMerkez(yeni);
      setDurum("gps");
    } catch {
      setDurum("izinYok");
      setHata("Konum alınamadı. Haritaya dokunarak yerini seçebilirsin.");
    }
  }, []);

  useEffect(() => {
    if (profil?.default_lat != null && profil?.default_lng != null) {
      setMerkez({ latitude: profil.default_lat, longitude: profil.default_lng });
      setDurum("kayitli");
    } else {
      konumumuBul();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (profil?.default_radius_km) setYaricap(profil.default_radius_km);
  }, [profil?.default_radius_km]);

  useEffect(() => {
    if (profil?.default_lat != null && profil?.default_lng != null) {
      setMerkez({ latitude: profil.default_lat, longitude: profil.default_lng });
      setDurum("kayitli");
    }
  }, [profil?.default_lat, profil?.default_lng]);

  useEffect(() => {
    if (durum !== "yukleniyor" && gorunum === "harita") gitKonum(merkez, yaricap);
  }, [merkez, yaricap, durum, gorunum, gitKonum]);

  useFocusEffect(
    useCallback(() => {
      setYenileTetik((n) => n + 1);
    }, [])
  );

  useEffect(() => {
    if (durum === "yukleniyor") return;
    let iptal = false;
    setYukleniyor(true);
    supabase
      .rpc("nearby_restaurants", {
        p_lat: merkez.latitude,
        p_lng: merkez.longitude,
        p_radius_km: yaricap,
        p_categories: kategoriler.length ? kategoriler : null,
        p_sort: siralama,
      })
      .then(({ data, error }) => {
        if (iptal) return;
        setYukleniyor(false);
        if (error) {
          setHata("Dükkânlar yüklenemedi. Veritabanı güncellemelerini kontrol et.");
          setDukkanlar([]);
        } else {
          setHata(null);
          const liste = (data ?? []) as Dukkan[];
          setDukkanlar(liste);
          setSeciliDukkan((onceki) => (onceki ? liste.find((x) => x.id === onceki.id) ?? null : null));
        }
      });
    return () => {
      iptal = true;
    };
  }, [merkez, yaricap, kategoriler, siralama, durum, yenileTetik]);

  // Haritada pine tıklanınca o dükkânın ürün ve kampanyalarını çek
  const pinSec = useCallback((d: Dukkan) => {
    pinTiklandiRef.current = Date.now();
    setSeciliDukkan(d);
    setOnizlemeYukleniyor(true);
    setOnizlemeUrunler([]);
    setOnizlemeKampanya(null);
    harita.current?.animateToRegion(
      { latitude: d.lat - 0.003, longitude: d.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 },
      320
    );
    const simdi = new Date().toISOString();
    Promise.all([
      supabase
        .from("products")
        .select("id,name,description,photo_url,old_price,new_price,quantity,expires_at,pickup_start,pickup_end")
        .eq("restaurant_id", d.id)
        .eq("is_active", true)
        .eq("spoiled", false)
        .gt("quantity", 0)
        .gt("expires_at", simdi)
        .gt("pickup_end", simdi)
        .order("new_price")
        .limit(2),
      supabase
        .from("campaigns")
        .select("id,title,description,starts_at,ends_at,is_active")
        .eq("restaurant_id", d.id)
        .eq("is_active", true)
        .lte("starts_at", simdi)
        .gt("ends_at", simdi)
        .limit(1),
    ]).then(([uRes, kRes]) => {
      setOnizlemeUrunler((uRes.data ?? []) as Urun[]);
      setOnizlemeKampanya(((kRes.data ?? []) as Kampanya[])[0] ?? null);
      setOnizlemeYukleniyor(false);
    });
  }, []);

  const yolTarifi = (d: Dukkan) => {
    const web = `https://www.google.com/maps/dir/?api=1&destination=${d.lat},${d.lng}`;
    const yerel = Platform.select({
      android: `google.navigation:q=${d.lat},${d.lng}`,
      default: `http://maps.apple.com/?daddr=${d.lat},${d.lng}`,
    })!;
    Linking.openURL(yerel).catch(() => Linking.openURL(web));
  };

  const gosterilenler = dukkanlar.filter((d) => {
    if (sadeceUrunlu && d.offer_count <= 0) return false;
    if (sadeceAskida && !(d.pending_count && d.pending_count > 0)) return false;
    return true;
  });

  const kategoriSec = (id: Kategori) =>
    setKategoriler((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));

  const durumYazisi =
    durum === "izinYok"
      ? "Konum izni yok. Adres yazabilir veya haritaya dokunarak yerini seçebilirsin."
      : durum === "elle"
      ? "Seçtiğin konum çevresinde aranıyor."
      : null;

  // ===================== LİSTE MODU (Referans 5. ekran) =====================
  if (gorunum === "liste") {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <YesilBanner
          baslik={`Merhaba${profil?.full_name ? ", " + profil.full_name.split(" ")[0] : ""}`}
          alt={`${yaricap} km içinde ${gosterilenler.length} onaylı dükkân`}
          sag={
            <Pressable
              onPress={() => setGorunum("harita")}
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: colors.surface,
                paddingHorizontal: 14,
                paddingVertical: 9,
                borderRadius: 999,
              }}
            >
              <Ionicons name="map" size={16} color={colors.primary} />
              <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 13, marginLeft: 6 }}>Harita</Text>
            </Pressable>
          }
        >
          <AdresAra
            onBulundu={(b) => {
              setMerkez({ latitude: b.lat, longitude: b.lng });
              setDurum("elle");
            }}
          />
          {/* Referans 5. ekrandaki 4 kategori kartı */}
          <View style={{ flexDirection: "row", marginTop: 14, justifyContent: "space-between" }}>
            {KATEGORILER.map((k) => {
              const secili = kategoriler.includes(k.id);
              return (
                <Pressable
                  key={k.id}
                  onPress={() => kategoriSec(k.id)}
                  style={{
                    flex: 1,
                    marginHorizontal: 4,
                    paddingVertical: 10,
                    borderRadius: 18,
                    backgroundColor: secili ? colors.accent : colors.surface,
                    alignItems: "center",
                  }}
                >
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: secili ? "rgba(255,255,255,0.25)" : k.yumusak,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text style={{ fontSize: 20 }}>{k.emoji}</Text>
                  </View>
                  <Text style={{ color: secili ? colors.onAccent : colors.text, fontWeight: "800", fontSize: 11.5, marginTop: 6 }}>
                    {k.ad}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </YesilBanner>

        <View style={{ paddingTop: 12 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8 }}>
            <Chip yazi="Mesafe" icon="navigate" secili={siralama === "mesafe"} onPress={() => setSiralama("mesafe")} />
            <Chip yazi="En ucuz" icon="pricetag" secili={siralama === "fiyat"} onPress={() => setSiralama("fiyat")} />
            <Chip yazi="Ürünü olanlar" icon="bag-check" secili={sadeceUrunlu} onPress={() => setSadeceUrunlu((v) => !v)} />
            <Chip yazi="Askıda yemek" icon="heart" vurgu secili={sadeceAskida} onPress={() => setSadeceAskida((v) => !v)} />
            <Chip yazi={`Yarıçap: ${yaricap} km`} icon="radio-button-on" secili={yaricapAcik} onPress={() => setYaricapAcik((v) => !v)} />
          </ScrollView>
          {yaricapAcik ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8 }}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((km) => (
                <Chip key={km} yazi={`${km} km`} secili={yaricap === km} onPress={() => setYaricap(km)} />
              ))}
            </ScrollView>
          ) : null}
        </View>

        <FlatList
          data={gosterilenler}
          keyExtractor={(d) => d.id}
          refreshing={yukleniyor}
          onRefresh={() => setYenileTetik((n) => n + 1)}
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          ListEmptyComponent={
            !yukleniyor ? (
              <Kart>
                <Text style={{ color: colors.textMuted, textAlign: "center", lineHeight: 20 }}>
                  Bu filtrelerde dükkân bulunamadı. Yarıçapı artırmayı veya filtreleri temizlemeyi dene.
                </Text>
              </Kart>
            ) : undefined
          }
          renderItem={({ item: d }) => {
            const kat = kategoriBilgi(d.category);
            return (
              <Pressable onPress={() => nav.navigate("Dukkan", { dukkan: d })}>
                <Kart style={{ padding: 0, overflow: "hidden" }}>
                  <View style={{ height: 146, backgroundColor: kat.yumusak, alignItems: "center", justifyContent: "center" }}>
                    {d.photo_url ? (
                      <Image source={{ uri: d.photo_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
                    ) : (
                      <Text style={{ fontSize: 54 }}>{kat.emoji}</Text>
                    )}
                    <View
                      style={{
                        position: "absolute",
                        top: 12,
                        left: 12,
                        flexDirection: "row",
                        alignItems: "center",
                      }}
                    >
                      <View style={{ backgroundColor: "rgba(24,40,34,0.82)", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                        <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 11 }}>
                          {kat.emoji} {kat.ad}
                        </Text>
                      </View>
                      {d.has_kindness_badge ? (
                        <View
                          style={{
                            marginLeft: 6,
                            flexDirection: "row",
                            alignItems: "center",
                            backgroundColor: colors.accent,
                            paddingHorizontal: 9,
                            paddingVertical: 4,
                            borderRadius: 999,
                          }}
                        >
                          <Ionicons name="heart" size={11} color="#FFFFFF" />
                          <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 11, marginLeft: 4 }}>İyilik Rozeti</Text>
                        </View>
                      ) : null}
                    </View>
                    {d.min_price != null ? (
                      <View
                        style={{
                          position: "absolute",
                          bottom: 12,
                          right: 12,
                          backgroundColor: colors.primary,
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 999,
                        }}
                      >
                        <Text style={{ color: colors.onPrimary, fontWeight: "900", fontSize: 14 }}>
                          {fiyatYazi(d.min_price)}'den
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={{ padding: 14 }}>
                    <View style={{ flexDirection: "row", alignItems: "center" }}>
                      <Text style={{ color: colors.text, fontWeight: "900", fontSize: 17, flex: 1 }} numberOfLines={1}>
                        {d.name}
                      </Text>
                      {d.avg_rating != null && d.review_count ? (
                        <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: colors.accentSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
                          <Ionicons name="star" size={12} color={colors.accent} />
                          <Text style={{ color: colors.accent, fontWeight: "800", fontSize: 12, marginLeft: 3 }}>
                            {d.avg_rating} ({d.review_count})
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", marginTop: 6, flexWrap: "wrap" }}>
                      <Ionicons name="location-outline" size={14} color={colors.textMuted} />
                      <Text style={{ color: colors.textMuted, fontSize: 12.5, marginLeft: 4 }}>{mesafeYazi(d.distance_m)}</Text>
                      <Text style={{ color: colors.textMuted, marginHorizontal: 6 }}>·</Text>
                      <Text style={{ color: d.offer_count > 0 ? colors.primary : colors.textMuted, fontWeight: "700", fontSize: 12.5 }}>
                        {d.offer_count > 0 ? `${d.offer_count} indirimli ürün` : "Şu an ürün yok"}
                      </Text>
                      {d.pending_count && d.pending_count > 0 ? (
                        <Text style={{ color: colors.accent, fontWeight: "800", fontSize: 12.5, marginLeft: 8 }}>
                          · Askıda {d.pending_count}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </Kart>
              </Pressable>
            );
          }}
        />
      </View>
    );
  }

  // ===================== TAM EKRAN HARİTA MODU (Referans 3 ve 4. ekranlar) =====================
  const seciliKat = seciliDukkan ? kategoriBilgi(seciliDukkan.category) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <MapView
        ref={harita}
        style={{ flex: 1 }}
        initialRegion={{ ...merkez, latitudeDelta: 0.09, longitudeDelta: 0.09 }}
        onPress={(e) => {
          // Android Google Maps'te Marker.onPress sonrası MapView.onPress de tetiklenebilir; yoksay.
          if (Date.now() - pinTiklandiRef.current < 450) return;
          if (seciliDukkan) {
            setSeciliDukkan(null);
            return;
          }
          setMerkez(e.nativeEvent.coordinate);
          setDurum("elle");
        }}
        showsUserLocation={durum === "gps"}
        showsMyLocationButton={false}
        toolbarEnabled={false}
      >
        {/* Referans 3. ekrandaki sıcak turuncu-amber yarıçap çemberi */}
        <Circle
          center={merkez}
          radius={yaricap * 1000}
          strokeColor="rgba(242,140,40,0.8)"
          fillColor={colors.isDark ? "rgba(242,140,40,0.14)" : "rgba(242,140,40,0.12)"}
          strokeWidth={2}
        />
        <Marker
          coordinate={merkez}
          draggable
          title="Arama merkezi"
          onDragEnd={(e) => {
            setMerkez(e.nativeEvent.coordinate);
            setDurum("elle");
          }}
        >
          <View
            style={{
              width: 22,
              height: 22,
              borderRadius: 11,
              backgroundColor: colors.accent,
              borderWidth: 3.5,
              borderColor: "#FFFFFF",
              shadowColor: "#000",
              shadowOpacity: 0.3,
              shadowRadius: 4,
              elevation: 4,
            }}
          />
        </Marker>
        {gosterilenler.map((d) => (
          <DukkanPin
            key={`${d.id}-${d.has_kindness_badge ? 1 : 0}-${seciliDukkan?.id === d.id ? 1 : 0}`}
            dukkan={d}
            secili={seciliDukkan?.id === d.id}
            renk={colors.primary}
            vurgu={colors.accent}
            onPress={() => pinSec(d)}
          />
        ))}
      </MapView>

      {/* Üst yüzen arama ve filtre alanı */}
      <View style={{ position: "absolute", top: insets.top + 8, left: 0, right: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 14, marginBottom: 8 }}>
          <AdresAra
            style={{ flex: 1 }}
            onBulundu={(b) => {
              setMerkez({ latitude: b.lat, longitude: b.lng });
              setDurum("elle");
              setSeciliDukkan(null);
            }}
          />
          <Pressable
            onPress={() => setGorunum("liste")}
            style={{
              marginLeft: 8,
              height: 50,
              paddingHorizontal: 14,
              borderRadius: 999,
              backgroundColor: colors.primary,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              shadowColor: colors.primary,
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.25,
              shadowRadius: 8,
              elevation: 5,
            }}
          >
            <Ionicons name="list" size={18} color={colors.onPrimary} />
            <Text style={{ color: colors.onPrimary, fontWeight: "800", fontSize: 13, marginLeft: 5 }}>Liste</Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14 }}>
          <Chip
            yazi="Tümü"
            secili={kategoriler.length === 0 && !sadeceUrunlu && !sadeceAskida}
            onPress={() => {
              setKategoriler([]);
              setSadeceUrunlu(false);
              setSadeceAskida(false);
            }}
          />
          {KATEGORILER.map((k) => (
            <Chip key={k.id} yazi={k.ad} emoji={k.emoji} secili={kategoriler.includes(k.id)} onPress={() => kategoriSec(k.id)} />
          ))}
          <Chip yazi="Ürünü olanlar" icon="bag-check" secili={sadeceUrunlu} onPress={() => setSadeceUrunlu((v) => !v)} />
          <Chip yazi="Askıda" icon="heart" vurgu secili={sadeceAskida} onPress={() => setSadeceAskida((v) => !v)} />
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, marginTop: 8 }}>
          <Chip
            yazi={`${yaricap} km`}
            icon="radio-button-on"
            vurgu
            secili={yaricapAcik}
            onPress={() => setYaricapAcik((v) => !v)}
          />
          <Chip yazi="En yakın" icon="navigate" secili={siralama === "mesafe"} onPress={() => setSiralama("mesafe")} />
          <Chip yazi="En ucuz" icon="pricetag" secili={siralama === "fiyat"} onPress={() => setSiralama("fiyat")} />
          {yaricapAcik
            ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((km) => (
                <Chip
                  key={km}
                  yazi={`${km} km`}
                  secili={yaricap === km}
                  onPress={() => {
                    setYaricap(km);
                    setYaricapAcik(false);
                  }}
                />
              ))
            : null}
        </ScrollView>

        {durumYazisi ? (
          <View
            style={{
              marginHorizontal: 14,
              marginTop: 8,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 14,
              backgroundColor: durum === "izinYok" ? colors.accentSoft : colors.surface,
              borderWidth: 1,
              borderColor: durum === "izinYok" ? colors.accent : colors.border,
            }}
          >
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: "600" }}>{durumYazisi}</Text>
          </View>
        ) : null}
        {hata ? (
          <View style={{ marginHorizontal: 14, marginTop: 6, padding: 8, borderRadius: 12, backgroundColor: colors.dangerSoft }}>
            <Text style={{ color: colors.danger, fontSize: 12, fontWeight: "600" }}>{hata}</Text>
          </View>
        ) : null}
      </View>

      {/* Sağ kenar: + / - ve Konumuma git */}
      <View style={{ position: "absolute", right: 14, bottom: seciliDukkan ? 300 : 96 }}>
        <ZoomDugmeleri harita={harita} />
        <Pressable
          onPress={konumumuBul}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: colors.surface,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: colors.border,
            shadowColor: colors.shadow,
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: colors.isDark ? 0.35 : 0.14,
            shadowRadius: 6,
            elevation: 4,
          }}
        >
          <Ionicons name="locate" size={21} color={colors.primary} />
        </Pressable>
      </View>

      {/* Referans 4. ekran: Pine tıklanınca açılan yüzen Dükkân + Ürün & Kampanya Önizleme Kartı */}
      {seciliDukkan && seciliKat ? (
        <View
          style={{
            position: "absolute",
            left: 14,
            right: 14,
            bottom: 14,
            backgroundColor: colors.surface,
            borderRadius: 26,
            borderWidth: 1,
            borderColor: colors.border,
            padding: 16,
            shadowColor: colors.shadow,
            shadowOffset: { width: 0, height: 8 },
            shadowOpacity: colors.isDark ? 0.45 : 0.18,
            shadowRadius: 18,
            elevation: 10,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 16,
                backgroundColor: seciliKat.yumusak,
                overflow: "hidden",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {seciliDukkan.photo_url ? (
                <Image source={{ uri: seciliDukkan.photo_url }} style={{ width: 52, height: 52 }} resizeMode="cover" />
              ) : (
                <Text style={{ fontSize: 28 }}>{seciliKat.emoji}</Text>
              )}
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={{ color: colors.text, fontWeight: "900", fontSize: 17 }} numberOfLines={1}>
                {seciliDukkan.name}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
                {seciliKat.ad} · {mesafeYazi(seciliDukkan.distance_m)}
                {seciliDukkan.avg_rating != null && seciliDukkan.review_count
                  ? ` · ★ ${seciliDukkan.avg_rating} (${seciliDukkan.review_count})`
                  : ""}
              </Text>
            </View>
            <Pressable
              onPress={() => setSeciliDukkan(null)}
              hitSlop={10}
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: colors.surfaceAlt,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </Pressable>
          </View>

          {/* Rozet satırı */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 10 }}>
            {seciliDukkan.has_kindness_badge ? (
              <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: colors.accentSoft, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, marginRight: 6, marginBottom: 4 }}>
                <Ionicons name="heart" size={11} color={colors.accent} />
                <Text style={{ color: colors.accent, fontWeight: "800", fontSize: 11, marginLeft: 4 }}>İyilik Rozeti</Text>
              </View>
            ) : null}
            {seciliDukkan.pending_count && seciliDukkan.pending_count > 0 ? (
              <View style={{ backgroundColor: colors.primarySoft, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, marginRight: 6, marginBottom: 4 }}>
                <Text style={{ color: colors.primaryDark, fontWeight: "800", fontSize: 11 }}>
                  Askıda {seciliDukkan.pending_count} öğün
                </Text>
              </View>
            ) : null}
            {onizlemeKampanya ? (
              <View style={{ backgroundColor: colors.accentSoft, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, marginBottom: 4 }}>
                <Text style={{ color: colors.accent, fontWeight: "800", fontSize: 11 }} numberOfLines={1}>
                  🎉 {onizlemeKampanya.title}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Canlı ürün önizlemesi */}
          {onizlemeYukleniyor ? (
            <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 10 }} />
          ) : onizlemeUrunler.length > 0 ? (
            <View style={{ marginTop: 8, marginBottom: 12 }}>
              {onizlemeUrunler.map((u) => {
                const yuzde = indirimYuzdesi(u.old_price, u.new_price);
                return (
                  <View
                    key={u.id}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      backgroundColor: colors.surfaceAlt,
                      borderRadius: 14,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      marginBottom: 6,
                    }}
                  >
                    <Text style={{ color: colors.text, fontWeight: "700", fontSize: 13, flex: 1 }} numberOfLines={1}>
                      {u.name} ({u.quantity} adet)
                    </Text>
                    {yuzde > 0 ? (
                      <View style={{ backgroundColor: colors.accent, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, marginRight: 6 }}>
                        <Text style={{ color: "#FFFFFF", fontWeight: "900", fontSize: 10 }}>-%{yuzde}</Text>
                      </View>
                    ) : null}
                    <Text style={{ color: colors.textMuted, textDecorationLine: "line-through", fontSize: 11, marginRight: 5 }}>
                      {fiyatYazi(u.old_price)}
                    </Text>
                    <Text style={{ color: colors.primary, fontWeight: "900", fontSize: 14 }}>{fiyatYazi(u.new_price)}</Text>
                  </View>
                );
              })}
            </View>
          ) : (
            <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 6, marginBottom: 12 }}>
              Şu an aktif tüketim fazlası ürünü yok.
            </Text>
          )}

          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Buton
                title="Dükkânı & Ürünleri Gör"
                kucuk
                onPress={() => nav.navigate("Dukkan", { dukkan: seciliDukkan })}
              />
            </View>
            <Pressable
              onPress={() => yolTarifi(seciliDukkan)}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: colors.accent,
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 10,
              }}
            >
              <Ionicons name="navigate" size={20} color={colors.onAccent} />
            </Pressable>
          </View>
        </View>
      ) : (
        /* Pine tıklanmamışken altta ferah özet şeridi */
        <Pressable
          onPress={() => setGorunum("liste")}
          style={{
            position: "absolute",
            left: 16,
            right: 16,
            bottom: 16,
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: colors.surface,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: 18,
            paddingVertical: 14,
            shadowColor: colors.shadow,
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: colors.isDark ? 0.4 : 0.14,
            shadowRadius: 12,
            elevation: 6,
          }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: colors.primarySoft,
              alignItems: "center",
              justifyContent: "center",
              marginRight: 12,
            }}
          >
            {yukleniyor ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Ionicons name="storefront" size={17} color={colors.primary} />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: "800", fontSize: 14 }}>
              {yukleniyor ? "Yakındaki dükkânlar aranıyor…" : `${gosterilenler.length} dükkân bulundu (${yaricap} km)`}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 11.5 }}>
              Bir pine dokun veya listeyi açmak için tıkla
            </Text>
          </View>
          <Ionicons name="chevron-up" size={20} color={colors.primary} />
        </Pressable>
      )}
    </View>
  );
}
