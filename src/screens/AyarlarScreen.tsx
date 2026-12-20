import React, { useCallback, useEffect, useState } from "react";
import { Alert, Image, Modal, Pressable, Switch, Text, View } from "react-native";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { Buton, Ekran, Girdi, Kart, Mesaj, YesilBanner } from "../components/ui";
import { KonumSecici } from "../components/Secici";
import { SifreGucu, sifreKontrol } from "../components/SifreGucu";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { ThemeMode, useTheme } from "../theme/theme";
import { EsnafRapor, IsrafSayaci, fiyatYazi } from "../types";

const LOGO = require("../../assets/aliver-logo-fit.png");
const ROL_ADI = { kullanici: "Kullanıcı", esnaf: "Esnaf", admin: "Yönetici" } as const;

function BolumBaslik({ icon, baslik, renk, arka }: { icon: keyof typeof Ionicons.glyphMap; baslik: string; renk: string; arka: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 14 }}>
      <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: arka, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={icon} size={18} color={renk} />
      </View>
      <Text style={{ color: colors.text, fontWeight: "900", fontSize: 16, marginLeft: 10, flex: 1 }}>{baslik}</Text>
    </View>
  );
}

function AnahtarSatir({
  icon,
  baslik,
  alt,
  deger,
  onDeger,
  pasif,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  baslik: string;
  alt?: string;
  deger: boolean;
  onDeger: (v: boolean) => void;
  pasif?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingVertical: 10, opacity: pasif ? 0.45 : 1 }}>
      <Ionicons name={icon} size={20} color={colors.primary} style={{ marginRight: 12 }} />
      <View style={{ flex: 1, marginRight: 10 }}>
        <Text style={{ color: colors.text, fontWeight: "700", fontSize: 14.5 }}>{baslik}</Text>
        {alt ? <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2, lineHeight: 17 }}>{alt}</Text> : null}
      </View>
      <Switch
        value={deger}
        disabled={pasif}
        onValueChange={onDeger}
        trackColor={{ true: colors.primary, false: colors.border }}
        thumbColor={colors.surface}
      />
    </View>
  );
}

function MenuSatir({
  icon,
  baslik,
  alt,
  onPress,
  tehlike,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  baslik: string;
  alt?: string;
  onPress: () => void;
  tehlike?: boolean;
}) {
  const { colors } = useTheme();
  const fg = tehlike ? colors.danger : colors.text;
  const ic = tehlike ? colors.danger : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 12,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 12,
          backgroundColor: tehlike ? colors.dangerSoft : colors.surfaceAlt,
          alignItems: "center",
          justifyContent: "center",
          marginRight: 12,
        }}
      >
        <Ionicons name={icon} size={18} color={ic} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: fg, fontWeight: "700", fontSize: 14.5 }}>{baslik}</Text>
        {alt ? <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 1 }}>{alt}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

export default function AyarlarScreen() {
  const { profil, session, profilGuncelle, yeniSifreBelirle, cikisYap, hesapSil } = useAuth();
  const { izinIste } = useNotifications();
  const { colors, mode, setMode } = useTheme();

  const [ad, setAd] = useState("");
  const [tel, setTel] = useState("");
  const [yaricap, setYaricap] = useState(5);
  const [mesaj, setMesaj] = useState<{ t: "hata" | "bilgi"; m: string } | null>(null);
  const [kaydediyor, setKaydediyor] = useState(false);

  // Rolüne göre özet verileri
  const [sayac, setSayac] = useState<IsrafSayaci | null>(null);
  const [rapor, setRapor] = useState<EsnafRapor | null>(null);

  // Şifre değiştirme ve Rehber modalları
  const [sifreModal, setSifreModal] = useState(false);
  const [yeniSifre, setYeniSifre] = useState("");
  const [yeniSifre2, setYeniSifre2] = useState("");
  const [sifreHata, setSifreHata] = useState<string | null>(null);
  const [sifreKaydediyor, setSifreKaydediyor] = useState(false);
  const [rehberModal, setRehberModal] = useState(false);

  useEffect(() => {
    if (!profil) return;
    setAd(profil.full_name);
    setTel(profil.phone ?? "");
    setYaricap(profil.default_radius_km);
  }, [profil]);

  const ozetYukle = useCallback(async () => {
    if (!profil) return;
    if (profil.role === "kullanici") {
      const { data } = await supabase.rpc("my_impact_stats");
      const s = ((data as IsrafSayaci[] | null) ?? [])[0];
      if (s) setSayac(s);
    } else if (profil.role === "esnaf") {
      const { data } = await supabase.rpc("shop_report");
      const r = ((data as EsnafRapor[] | null) ?? [])[0];
      if (r) setRapor(r);
    }
  }, [profil]);

  useFocusEffect(
    useCallback(() => {
      ozetYukle();
    }, [ozetYukle])
  );

  if (!profil) return null;

  const esnaf = profil.role === "esnaf";
  const sonuc = (h: string | null, ok = "Kaydedildi.") => setMesaj(h ? { t: "hata", m: h } : { t: "bilgi", m: ok });

  const profilKaydet = async () => {
    if (!ad.trim()) return setMesaj({ t: "hata", m: "Ad soyad boş bırakılamaz." });
    setKaydediyor(true);
    sonuc(await profilGuncelle({ full_name: ad.trim(), phone: tel.trim() || null }));
    setKaydediyor(false);
  };

  const yaricapSec = async (km: number) => {
    setYaricap(km);
    sonuc(await profilGuncelle({ default_radius_km: km }), `Varsayılan yarıçap ${km} km olarak kaydedildi.`);
  };

  const konumKullan = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      return setMesaj({ t: "hata", m: "Konum izni verilmedi. Aşağıdan haritadan veya adres yazarak seçebilirsin." });
    }
    try {
      const k = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      sonuc(await profilGuncelle({ default_lat: k.coords.latitude, default_lng: k.coords.longitude }), "Varsayılan konum güncellendi.");
    } catch {
      setMesaj({ t: "hata", m: "Konum alınamadı. GPS'in açık olduğundan emin ol veya haritadan seç." });
    }
  };

  const sifreGuncelle = async () => {
    setSifreHata(null);
    const sk = sifreKontrol(yeniSifre);
    if (!sk.gecerli) return setSifreHata(sk.hata);
    if (yeniSifre !== yeniSifre2) return setSifreHata("Şifreler aynı değil.");
    setSifreKaydediyor(true);
    const h = await yeniSifreBelirle(yeniSifre);
    setSifreKaydediyor(false);
    if (h) return setSifreHata(h);
    setSifreModal(false);
    setYeniSifre("");
    setYeniSifre2("");
    setMesaj({ t: "bilgi", m: "Şifren başarıyla güncellendi." });
  };

  const cikis = () =>
    Alert.alert("Çıkış yap", "Hesabından çıkmak istiyor musun?", [
      { text: "Vazgeç", style: "cancel" },
      { text: "Çıkış yap", onPress: cikisYap },
    ]);

  const sil = () =>
    Alert.alert(
      "Hesabı kalıcı olarak sil",
      "Hesabın, profilin ve tüm kayıtların geri alınamaz şekilde silinecek. Emin misin?",
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Kalıcı olarak sil",
          style: "destructive",
          onPress: async () => {
            const h = await hesapSil();
            if (h) setMesaj({ t: "hata", m: h });
          },
        },
      ]
    );

  const basHarf = (profil.full_name.trim().charAt(0) || session?.user.email?.charAt(0) || "A").toUpperCase();
  const mevcutKonum =
    profil.default_lat != null && profil.default_lng != null ? { lat: profil.default_lat, lng: profil.default_lng } : null;

  return (
    <Ekran
      onYenile={ozetYukle}
      ustBanner={
        <YesilBanner
          renk={esnaf ? "accent" : "primary"}
          baslik={profil.full_name || "Hesabım"}
          alt={session?.user.email}
          sag={
            <View style={{ alignItems: "flex-end" }}>
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 24,
                  backgroundColor: "rgba(255,255,255,0.24)",
                  borderWidth: 2,
                  borderColor: "rgba(255,255,255,0.5)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "900" }}>{basHarf}</Text>
              </View>
              <View style={{ marginTop: 6, backgroundColor: "rgba(255,255,255,0.22)", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 }}>
                <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 11 }}>{ROL_ADI[profil.role]}</Text>
              </View>
            </View>
          }
        >
          {/* Kullanıcı özeti */}
          {profil.role === "kullanici" && sayac ? (
            <View
              style={{
                flexDirection: "row",
                backgroundColor: "rgba(255,255,255,0.16)",
                borderRadius: 20,
                paddingVertical: 12,
                paddingHorizontal: 10,
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.22)",
              }}
            >
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "900" }}>{sayac.saved_meals}</Text>
                <Text style={{ color: colors.headerMuted, fontSize: 11, marginTop: 2 }}>Kurtarılan öğün</Text>
              </View>
              <View style={{ width: 1, backgroundColor: "rgba(255,255,255,0.24)" }} />
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text style={{ color: "#FFE0B2", fontSize: 20, fontWeight: "900" }}>{fiyatYazi(sayac.saved_tl)}</Text>
                <Text style={{ color: colors.headerMuted, fontSize: 11, marginTop: 2 }}>Tasarruf</Text>
              </View>
              <View style={{ width: 1, backgroundColor: "rgba(255,255,255,0.24)" }} />
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "900" }}>{yaricap} km</Text>
                <Text style={{ color: colors.headerMuted, fontSize: 11, marginTop: 2 }}>Arama yarıçapı</Text>
              </View>
            </View>
          ) : null}

          {/* Esnaf özeti */}
          {esnaf && rapor ? (
            <View
              style={{
                flexDirection: "row",
                backgroundColor: "rgba(255,255,255,0.18)",
                borderRadius: 20,
                paddingVertical: 12,
                paddingHorizontal: 10,
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.24)",
              }}
            >
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "900" }}>{rapor.sold_items}</Text>
                <Text style={{ color: "#FFF3E0", fontSize: 11, marginTop: 2 }}>Satılan ürün</Text>
              </View>
              <View style={{ width: 1, backgroundColor: "rgba(255,255,255,0.25)" }} />
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "900" }}>{rapor.prevented_waste_meals}</Text>
                <Text style={{ color: "#FFF3E0", fontSize: 11, marginTop: 2 }}>Önlenen israf</Text>
              </View>
              <View style={{ width: 1, backgroundColor: "rgba(255,255,255,0.25)" }} />
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "900" }}>
                  {rapor.avg_rating != null ? `★ ${rapor.avg_rating}` : "—"}
                </Text>
                <Text style={{ color: "#FFF3E0", fontSize: 11, marginTop: 2 }}>Dükkân puanı</Text>
              </View>
            </View>
          ) : null}
        </YesilBanner>
      }
    >
      <Mesaj tur={mesaj?.t ?? "bilgi"} metin={mesaj?.m ?? null} />

      {/* 1) Hesap ve Profil */}
      <Kart>
        <BolumBaslik
          icon="person-outline"
          baslik="Hesap ve Profil"
          renk={esnaf ? colors.accent : colors.primary}
          arka={esnaf ? colors.accentSoft : colors.primarySoft}
        />
        <Girdi label={esnaf ? "Yetkili adı soyadı" : "Ad soyad"} icon="person-outline" value={ad} onChangeText={setAd} />
        <Girdi label="Telefon" icon="call-outline" placeholder="05xx xxx xx xx" value={tel} onChangeText={setTel} keyboardType="phone-pad" />
        <Buton
          title="Profili kaydet"
          icon="checkmark-outline"
          tur={esnaf ? "vurgu" : "birincil"}
          onPress={profilKaydet}
          yukleniyor={kaydediyor}
        />
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, marginTop: 6, paddingTop: 4 }}>
          <MenuSatir
            icon="key-outline"
            baslik="Şifre değiştir"
            alt="Hesabın için yeni bir şifre belirle"
            onPress={() => {
              setSifreHata(null);
              setSifreModal(true);
            }}
          />
        </View>
      </Kart>

      {/* 2) Varsayılan Konum ve Yarıçap (Kullanıcı için öne çıkar) */}
      {profil.role === "kullanici" ? (
        <Kart>
          <BolumBaslik icon="location-outline" baslik="Varsayılan Konum ve Yarıçap" renk={colors.accent} arka={colors.accentSoft} />
          <Text style={{ color: colors.textMuted, fontSize: 12.5, marginBottom: 12, lineHeight: 18 }}>
            Keşfet haritası açıldığında bu konum ve yarıçap kullanılır. İstersen GPS ile ya da haritadan elle seçebilirsin.
          </Text>
          <Buton title="Mevcut konumumu kullan (GPS)" icon="locate-outline" tur="ikincil" kucuk onPress={konumKullan} />
          <KonumSecici
            label="Haritadan veya adres yazarak seç"
            baslik="Varsayılan konumunu seç"
            deger={mevcutKonum}
            onDeger={async (n) => {
              sonuc(await profilGuncelle({ default_lat: n.lat, default_lng: n.lng }), "Varsayılan konum haritadan kaydedildi.");
            }}
          />
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <Text style={{ color: colors.text, fontWeight: "700", fontSize: 13 }}>Arama yarıçapı</Text>
            <View style={{ backgroundColor: colors.primarySoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
              <Text style={{ color: colors.primaryDark, fontWeight: "900", fontSize: 12 }}>{yaricap} km</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((km) => {
              const secili = yaricap === km;
              return (
                <Pressable
                  key={km}
                  onPress={() => yaricapSec(km)}
                  style={{
                    width: "18%",
                    margin: "1%",
                    paddingVertical: 10,
                    borderRadius: 12,
                    alignItems: "center",
                    backgroundColor: secili ? colors.primary : colors.surfaceAlt,
                  }}
                >
                  <Text style={{ color: secili ? colors.onPrimary : colors.text, fontWeight: "800", fontSize: 12.5 }}>{km} km</Text>
                </Pressable>
              );
            })}
          </View>
        </Kart>
      ) : null}

      {/* 3) Görünüm (Tema) */}
      <Kart>
        <BolumBaslik icon="color-palette-outline" baslik="Görünüm" renk={colors.primary} arka={colors.primarySoft} />
        <View style={{ flexDirection: "row" }}>
          {(
            [
              { id: "sistem", ad: "Sistem", icon: "phone-portrait-outline" },
              { id: "acik", ad: "Açık", icon: "sunny-outline" },
              { id: "koyu", ad: "Koyu", icon: "moon-outline" },
            ] as { id: ThemeMode; ad: string; icon: keyof typeof Ionicons.glyphMap }[]
          ).map((t) => {
            const secili = mode === t.id;
            const aktifRenk = esnaf ? colors.accent : colors.primary;
            return (
              <Pressable
                key={t.id}
                onPress={() => setMode(t.id)}
                style={{
                  flex: 1,
                  marginHorizontal: 4,
                  paddingVertical: 14,
                  borderRadius: 18,
                  alignItems: "center",
                  backgroundColor: secili ? aktifRenk : colors.surfaceAlt,
                  borderWidth: 1.5,
                  borderColor: secili ? aktifRenk : "transparent",
                }}
              >
                <Ionicons name={t.icon} size={22} color={secili ? "#FFFFFF" : colors.textMuted} />
                <Text style={{ color: secili ? "#FFFFFF" : colors.text, fontWeight: "800", fontSize: 13, marginTop: 6 }}>
                  {t.ad}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Kart>

      {/* 4) Bildirim Tercihleri */}
      <Kart>
        <BolumBaslik icon="notifications-outline" baslik="Bildirim Tercihleri" renk={colors.accent} arka={colors.accentSoft} />
        <AnahtarSatir
          icon="notifications-circle-outline"
          baslik="Bildirimlere izin ver"
          alt="Uygulama bildirimlerini aç veya kapat."
          deger={profil.notify_enabled}
          onDeger={async (v) => {
            if (v) await izinIste();
            sonuc(await profilGuncelle({ notify_enabled: v }));
          }}
        />
        {profil.role === "kullanici" ? (
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border, marginTop: 4 }}>
            <AnahtarSatir
              icon="heart-outline"
              baslik="Yeni ürün bildirimi"
              alt="Favori dükkânların yeni ürün eklediğinde haber ver."
              deger={profil.notify_enabled && profil.notify_new_product}
              pasif={!profil.notify_enabled}
              onDeger={async (v) => sonuc(await profilGuncelle({ notify_new_product: v }))}
            />
          </View>
        ) : null}
      </Kart>

      {/* 5) Alıver Hakkında ve Yardım */}
      <Kart>
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 10 }}>
          <View style={{ width: 42, height: 42, borderRadius: 21, overflow: "hidden", backgroundColor: "#418E7A", marginRight: 12 }}>
            <Image source={LOGO} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: "900", fontSize: 16 }}>Alıver</Text>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>Günün Fazlası · Sürüm 1.0.0</Text>
          </View>
        </View>
        <MenuSatir
          icon="help-circle-outline"
          baslik="Nasıl çalışır?"
          alt={esnaf ? "Esnaf kullanım rehberi" : "Kullanıcı ve Askıda Yemek rehberi"}
          onPress={() => setRehberModal(true)}
        />
      </Kart>

      {/* 6) Oturum ve Hesap İşlemleri */}
      <Kart>
        <MenuSatir icon="log-out-outline" baslik="Çıkış yap" alt="Farklı bir hesapla giriş yapabilirsin" onPress={cikis} />
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, marginTop: 4 }}>
          <MenuSatir
            icon="trash-outline"
            baslik="Hesabımı sil"
            alt="Tüm verilerin kalıcı olarak silinir"
            tehlike
            onPress={sil}
          />
        </View>
      </Kart>

      {/* Şifre Değiştir Modal */}
      <Modal visible={sifreModal} transparent animationType="fade" onRequestClose={() => setSifreModal(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20 }}>
          <Kart>
            <Text style={{ color: colors.text, fontWeight: "900", fontSize: 18, marginBottom: 4 }}>Şifre Değiştir</Text>
            <Text style={{ color: colors.textMuted, fontSize: 12.5, marginBottom: 14 }}>
              En az 8 karakter, büyük harf, küçük harf ve rakam içeren güçlü bir şifre belirle.
            </Text>
            <Mesaj tur="hata" metin={sifreHata} />
            <Girdi label="Yeni şifre" icon="lock-closed-outline" value={yeniSifre} onChangeText={setYeniSifre} sifre autoCapitalize="none" />
            <SifreGucu sifre={yeniSifre} />
            <Girdi label="Yeni şifre (tekrar)" icon="shield-checkmark-outline" value={yeniSifre2} onChangeText={setYeniSifre2} sifre autoCapitalize="none" />
            <Buton title="Şifreyi güncelle" onPress={sifreGuncelle} yukleniyor={sifreKaydediyor} />
            <Buton title="Vazgeç" tur="ikincil" onPress={() => setSifreModal(false)} />
          </Kart>
        </View>
      </Modal>

      {/* Nasıl Çalışır Rehber Modal */}
      <Modal visible={rehberModal} transparent animationType="fade" onRequestClose={() => setRehberModal(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20 }}>
          <Kart>
            <Text style={{ color: colors.text, fontWeight: "900", fontSize: 19, marginBottom: 12 }}>
              Alıver Nasıl Çalışır?
            </Text>
            {(esnaf
              ? [
                  { n: "1", t: "Dükkânını ekle", a: "Fotoğraf, kategori ve konumunu gir. Yönetici onayından sonra haritada görünürsün." },
                  { n: "2", t: "Ürün ve Askıda Yemek ekle", a: "Günün fazlasını indirimli yayınla; süresi geçen ilanlar otomatik kapanır. Destekçi dükkânda ödedikçe askıya öğün ekle." },
                  { n: "3", t: "6 haneli kodla teslim et", a: "Müşteri geldiğinde Teslim sekmesine kodu gir. Ödemeyi dükkânda al; her kod yalnızca bir kez çalışır." },
                ]
              : [
                  { n: "1", t: "Yakınını keşfet", a: "Haritada 1–10 km yarıçapındaki fırın, lokanta, pastane ve marketleri gör; favorilerine ekle." },
                  { n: "2", t: "Ayırt veya Askıdan al", a: "İndirimli ürünleri günde 3 adete kadar ayırt. Askıda Yemek'ten ihtiyacı olan herkes belge göstermeden günde 1 adet ücretsiz alabilir." },
                  { n: "3", t: "Dükkânda öde ve teslim al", a: "Uygulama içi ödeme yoktur. 6 haneli kodunu dükkânda göster, teslim al ve israf sayacını büyüt." },
                ]
            ).map((m) => (
              <View key={m.n} style={{ flexDirection: "row", marginBottom: 12 }}>
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: esnaf ? colors.accent : colors.primary,
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: 10,
                    marginTop: 2,
                  }}
                >
                  <Text style={{ color: "#FFFFFF", fontWeight: "900", fontSize: 13 }}>{m.n}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: "800", fontSize: 14 }}>{m.t}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 12.5, marginTop: 2, lineHeight: 18 }}>{m.a}</Text>
                </View>
              </View>
            ))}
            <View style={{ marginTop: 6 }}>
              <Buton title="Anladım" tur={esnaf ? "vurgu" : "birincil"} onPress={() => setRehberModal(false)} />
            </View>
          </Kart>
        </View>
      </Modal>
    </Ekran>
  );
}
