import React, { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Image, Linking, Modal, Platform, Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { Buton, Ekran, Girdi, Kart, Mesaj, YesilBanner } from "../components/ui";
import { supabase } from "../lib/supabase";
import { useTheme } from "../theme/theme";
import { AskidaOgun, DukkanRezervasyon, IsrafSayaci, Rezervasyon, fiyatYazi, saatYazi, tarihSaatYazi } from "../types";

const hata = (m?: string) => (m && m.length < 160 ? m : "İşlem yapılamadı. Lütfen tekrar dene.");

function Durum({ yazi, renk, arka }: { yazi: string; renk: string; arka: string }) {
  return (
    <View style={{ backgroundColor: arka, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
      <Text style={{ color: renk, fontWeight: "800", fontSize: 11 }}>{yazi}</Text>
    </View>
  );
}

// ===================== KULLANICI: REZERVASYONLARIM =====================
export function RezervasyonlarimScreen() {
  const { colors } = useTheme();
  const [liste, setListe] = useState<Rezervasyon[] | null>(null);
  const [askidalar, setAskidalar] = useState<AskidaOgun[]>([]);
  const [sayac, setSayac] = useState<IsrafSayaci>({ saved_meals: 0, saved_tl: 0, delivered_orders: 0 });
  const [kota, setKota] = useState<{ used: number; max: number } | null>(null);
  const [sonuc, setSonuc] = useState<{ t: "hata" | "bilgi"; m: string } | null>(null);
  const [islemId, setIslemId] = useState<string | null>(null);
  const [puanHedef, setPuanHedef] = useState<Rezervasyon | null>(null);
  const [puan, setPuan] = useState(5);
  const [yorum, setYorum] = useState("");
  const [puanGonderiyor, setPuanGonderiyor] = useState(false);

  const yukle = useCallback(async () => {
    const [r, k, a, s] = await Promise.all([
      supabase.rpc("my_reservations"),
      supabase.rpc("reservation_quota"),
      supabase.rpc("my_pending_meals"),
      supabase.rpc("my_impact_stats"),
    ]);
    if (r.error) setSonuc({ t: "hata", m: "Rezervasyonlar yüklenemedi. 008_puan_rozet_rapor.sql çalıştırıldı mı?" });
    setListe((r.data ?? []) as Rezervasyon[]);
    setAskidalar((a.data ?? []) as AskidaOgun[]);
    const kk = ((k.data as { used: number; max: number }[] | null) ?? [])[0];
    setKota(kk ?? null);
    const ss = ((s.data as IsrafSayaci[] | null) ?? [])[0];
    if (ss) setSayac(ss);
  }, []);

  const puanGonder = async () => {
    if (!puanHedef) return;
    setPuanGonderiyor(true);
    const { error } = await supabase.rpc("submit_review", {
      p_reservation_id: puanHedef.id,
      p_rating: puan,
      p_comment: yorum.trim() || null,
    });
    setPuanGonderiyor(false);
    if (error) {
      setSonuc({ t: "hata", m: hata(error.message) });
    } else {
      setSonuc({ t: "bilgi", m: "Değerlendirmen kaydedildi. Teşekkürler!" });
      setPuanHedef(null);
      setPuan(5);
      setYorum("");
      yukle();
    }
  };

  const askidaIptal = (m: AskidaOgun) =>
    Alert.alert("İptal et", `${m.restaurant_name} teslim kodu iptal edilsin mi? Öğün tekrar askıya döner.`, [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "İptal et",
        style: "destructive",
        onPress: async () => {
          setIslemId(m.id);
          const { error } = await supabase.rpc("cancel_pending_meal", { p_id: m.id });
          setIslemId(null);
          setSonuc(error ? { t: "hata", m: hata(error.message) } : { t: "bilgi", m: "İptal edildi." });
          yukle();
        },
      },
    ]);

  useFocusEffect(
    useCallback(() => {
      yukle();
    }, [yukle])
  );

  const iptal = (r: Rezervasyon) =>
    Alert.alert("Rezervasyonu iptal et", `${r.product_name} rezervasyonu iptal edilsin mi?`, [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "İptal et",
        style: "destructive",
        onPress: async () => {
          setIslemId(r.id);
          const { error } = await supabase.rpc("cancel_reservation", { p_id: r.id });
          setIslemId(null);
          setSonuc(error ? { t: "hata", m: hata(error.message) } : { t: "bilgi", m: "Rezervasyon iptal edildi." });
          yukle();
        },
      },
    ]);

  const yolTarifi = (r: Rezervasyon) => {
    const web = `https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}`;
    const yerel = Platform.select({ android: `google.navigation:q=${r.lat},${r.lng}`, default: `http://maps.apple.com/?daddr=${r.lat},${r.lng}` })!;
    Linking.openURL(yerel).catch(() => Linking.openURL(web));
  };

  const aktifler = liste?.filter((r) => r.status === "aktif") ?? [];
  const gecmis = liste?.filter((r) => r.status !== "aktif") ?? [];
  const aktifAskida = askidalar.filter((m) => m.status === "ayirtildi");
  const gecmisAskida = askidalar.filter((m) => m.status === "alindi");

  // Askıda Yemek kartı normal rezervasyon kartıyla aynı TESLİM KODU görünümüne sahiptir.
  const askidaKart = (m: AskidaOgun) => {
    const aktif = m.status === "ayirtildi";
    return (
      <Kart key={m.id} style={aktif ? { borderColor: colors.primary, borderWidth: 1.5 } : undefined}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}>{m.description}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>{m.restaurant_name}</Text>
          </View>
          {aktif ? (
            <Durum yazi="Aktif" renk={colors.primaryDark} arka={colors.primarySoft} />
          ) : (
            <Durum yazi="Teslim alındı" renk={colors.primaryDark} arka={colors.primarySoft} />
          )}
        </View>

        {aktif ? (
          <View style={{ alignItems: "center", marginVertical: 14, padding: 12, borderRadius: 16, backgroundColor: colors.accentSoft }}>
            <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: "600" }}>TESLİM KODU</Text>
            <Text style={{ color: colors.accent, fontSize: 38, fontWeight: "900", letterSpacing: 8 }}>{m.code}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>Bu kodu dükkânda göster. Kod yalnızca bir kez kullanılır.</Text>
          </View>
        ) : null}

        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 6 }}>{tarihSaatYazi(m.claimed_at)}</Text>
        {m.address ? <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>{m.address}</Text> : null}

        {aktif ? (
          <View style={{ flexDirection: "row", marginTop: 12 }}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Buton
                title="Yol tarifi"
                icon="navigate"
                tur="ikincil"
                onPress={() => yolTarifi({ lat: m.lat, lng: m.lng } as Rezervasyon)}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Buton title="İptal et" tur="tehlike" yukleniyor={islemId === m.id} onPress={() => askidaIptal(m)} />
            </View>
          </View>
        ) : null}
      </Kart>
    );
  };

  const kart = (r: Rezervasyon) => {
    const aktif = r.status === "aktif";
    const suresiGecti = aktif && new Date(r.pickup_end).getTime() + 30 * 60000 < Date.now();
    return (
      <Kart key={r.id} style={aktif && !suresiGecti ? { borderColor: colors.primary, borderWidth: 1.5 } : undefined}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          {r.photo_url ? (
            <Image source={{ uri: r.photo_url }} style={{ width: 56, height: 56, borderRadius: 12, marginRight: 12, backgroundColor: colors.surfaceAlt }} />
          ) : null}
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}>{r.product_name}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>{r.restaurant_name}</Text>
          </View>
          {r.status === "aktif" ? (
            suresiGecti ? (
              <Durum yazi="Süresi geçti" renk={colors.danger} arka={colors.dangerSoft} />
            ) : (
              <Durum yazi="Aktif" renk={colors.primaryDark} arka={colors.primarySoft} />
            )
          ) : r.status === "teslim_edildi" ? (
            <Durum yazi="Teslim alındı" renk={colors.primaryDark} arka={colors.primarySoft} />
          ) : (
            <Durum yazi="İptal" renk={colors.textMuted} arka={colors.surfaceAlt} />
          )}
        </View>

        {aktif && !suresiGecti ? (
          <View style={{ alignItems: "center", marginVertical: 14, padding: 12, borderRadius: 16, backgroundColor: colors.accentSoft }}>
            <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: "600" }}>TESLİM KODU</Text>
            <Text style={{ color: colors.accent, fontSize: 38, fontWeight: "900", letterSpacing: 8 }}>{r.code}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>Bu kodu dükkânda göster. Kod yalnızca bir kez kullanılır.</Text>
          </View>
        ) : null}

        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 6 }}>
          Teslim: {tarihSaatYazi(r.pickup_start)} – {saatYazi(r.pickup_end)}
        </Text>
        <Text style={{ color: colors.text, fontWeight: "700", marginTop: 4 }}>
          Dükkânda ödenecek: {fiyatYazi(r.unit_price * r.quantity)}{" "}
          <Text style={{ color: colors.textMuted, fontWeight: "400", textDecorationLine: "line-through" }}>{fiyatYazi(r.unit_old_price * r.quantity)}</Text>
        </Text>
        {r.address ? <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>{r.address}</Text> : null}

        {aktif ? (
          <View style={{ flexDirection: "row", marginTop: 12 }}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Buton title="Yol tarifi" icon="navigate" tur="ikincil" onPress={() => yolTarifi(r)} />
            </View>
            <View style={{ flex: 1 }}>
              <Buton title="İptal et" tur="tehlike" yukleniyor={islemId === r.id} onPress={() => iptal(r)} />
            </View>
          </View>
        ) : null}
        {r.status === "teslim_edildi" ? (
          <View style={{ marginTop: 12 }}>
            {r.has_review ? (
              <Text style={{ color: colors.accent, fontWeight: "700", fontSize: 13 }}>
                Değerlendirildi: {"★".repeat(r.my_rating ?? 5)}
              </Text>
            ) : (
              <Buton
                title="Puanla ve yorum yaz"
                icon="star-outline"
                tur="ikincil"
                onPress={() => {
                  setPuanHedef(r);
                  setPuan(5);
                  setYorum("");
                }}
              />
            )}
          </View>
        ) : null}
      </Kart>
    );
  };

  return (
    <Ekran
      onYenile={yukle}
      ustBanner={
        <YesilBanner
          baslik="Rezervasyonlarım"
          alt="Ödeme dükkânda, ürünü teslim alırken yapılır."
          sag={
            kota ? (
              <View style={{ backgroundColor: "rgba(255,255,255,0.2)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 }}>
                <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 12 }}>Bugün {kota.used}/{kota.max}</Text>
              </View>
            ) : null
          }
        >
          {/* Referans 6. ekrandaki sıcak vurgulu istatistik kartı */}
          <View
            style={{
              flexDirection: "row",
              backgroundColor: "rgba(255,255,255,0.16)",
              borderRadius: 20,
              padding: 14,
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.22)",
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: "#FFFFFF", fontSize: 24, fontWeight: "900" }}>{sayac.saved_meals}</Text>
              <Text style={{ color: colors.headerMuted, fontSize: 12, marginTop: 2 }}>Kurtarılan öğün</Text>
            </View>
            <View style={{ width: 1, backgroundColor: "rgba(255,255,255,0.24)", marginHorizontal: 14 }} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: "#FFE0B2", fontSize: 24, fontWeight: "900" }}>{fiyatYazi(sayac.saved_tl)}</Text>
              <Text style={{ color: colors.headerMuted, fontSize: 12, marginTop: 2 }}>Tasarruf edilen tutar</Text>
            </View>
          </View>
        </YesilBanner>
      }
    >
      <Mesaj tur={sonuc?.t ?? "bilgi"} metin={sonuc?.m ?? null} />
      {liste === null ? <ActivityIndicator color={colors.primary} style={{ marginTop: 30 }} /> : null}
      {liste && liste.length === 0 && askidalar.length === 0 ? (
        <Text style={{ color: colors.textMuted }}>Henüz rezervasyonun yok. Keşfet sekmesinden bir ürün ayırt.</Text>
      ) : null}
      {aktifAskida.map(askidaKart)}
      {aktifler.map(kart)}
      {gecmis.length > 0 || gecmisAskida.length > 0 ? (
        <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16, marginTop: 8, marginBottom: 10 }}>Geçmiş</Text>
      ) : null}
      {gecmisAskida.map(askidaKart)}
      {gecmis.map(kart)}

      <Modal visible={!!puanHedef} transparent animationType="fade" onRequestClose={() => setPuanHedef(null)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20 }}>
          <Kart>
            <Text style={{ color: colors.text, fontWeight: "800", fontSize: 17 }}>Değerlendir</Text>
            <Text style={{ color: colors.textMuted, marginTop: 2, marginBottom: 14 }}>
              {puanHedef?.restaurant_name} · {puanHedef?.product_name}
            </Text>
            <View style={{ flexDirection: "row", justifyContent: "center", marginBottom: 16 }}>
              {[1, 2, 3, 4, 5].map((y) => (
                <Pressable key={y} onPress={() => setPuan(y)} hitSlop={8} style={{ marginHorizontal: 6 }}>
                  <Ionicons name={y <= puan ? "star" : "star-outline"} size={34} color={colors.accent} />
                </Pressable>
              ))}
            </View>
            <Girdi label="Yorumun (isteğe bağlı)" value={yorum} onChangeText={setYorum} multiline maxLength={400} />
            <Buton title="Gönder" tur="vurgu" onPress={puanGonder} yukleniyor={puanGonderiyor} />
            <Buton title="Vazgeç" tur="ikincil" onPress={() => setPuanHedef(null)} />
          </Kart>
        </View>
      </Modal>
    </Ekran>
  );
}

// ===================== ESNAF: TESLİM =====================
export function TeslimScreen() {
  const { colors } = useTheme();
  const [kod, setKod] = useState("");
  const [liste, setListe] = useState<DukkanRezervasyon[] | null>(null);
  const [sonuc, setSonuc] = useState<{ t: "hata" | "bilgi"; m: string } | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [islemId, setIslemId] = useState<string | null>(null);

  const yukle = useCallback(async () => {
    const { data } = await supabase.rpc("shop_reservations");
    setListe((data ?? []) as DukkanRezervasyon[]);
  }, []);

  useFocusEffect(
    useCallback(() => {
      yukle();
    }, [yukle])
  );

  const teslimEt = async () => {
    if (kod.trim().length < 4) return setSonuc({ t: "hata", m: "Müşterinin teslim kodunu gir." });
    setYukleniyor(true);
    const { data, error } = await supabase.rpc("deliver_reservation", { p_code: kod.trim() });
    setYukleniyor(false);
    if (error) {
      setSonuc({ t: "hata", m: hata(error.message) });
    } else {
      const s = ((data as { product_name: string; quantity: number; customer_name: string; is_pending?: boolean; due_amount?: number }[] | null) ?? [])[0];
      if (s) {
        const odemeNotu = s.is_pending
          ? "Ödemesi önceden yapıldı (ücret alınmaz)."
          : s.due_amount != null
          ? `Dükkânda alınacak tutar: ${fiyatYazi(s.due_amount)}.`
          : "Ödemeyi dükkânda aldığından emin ol.";
        setSonuc({
          t: "bilgi",
          m: `Teslim edildi: ${s.quantity} × ${s.product_name}${s.customer_name ? ` (${s.customer_name})` : ""}. ${odemeNotu}`,
        });
      } else {
        setSonuc({ t: "bilgi", m: "Teslim edildi." });
      }
      setKod("");
    }
    yukle();
  };

  const iptal = (r: DukkanRezervasyon) =>
    Alert.alert("Rezervasyonu iptal et", `${r.customer_name || "Müşteri"} · ${r.product_name} iptal edilsin mi? Stok geri eklenir.`, [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "İptal et",
        style: "destructive",
        onPress: async () => {
          setIslemId(r.id);
          const { error } = await supabase.rpc(r.is_pending ? "cancel_pending_meal" : "cancel_reservation", { p_id: r.id });
          setIslemId(null);
          setSonuc(error ? { t: "hata", m: hata(error.message) } : { t: "bilgi", m: "Rezervasyon iptal edildi, stok geri eklendi." });
          yukle();
        },
      },
    ]);

  const bekleyenSayi = liste?.filter((r) => r.status === "aktif").length ?? 0;
  const teslimSayi = liste?.filter((r) => r.status === "teslim_edildi").length ?? 0;

  return (
    <Ekran
      onYenile={yukle}
      ustBanner={
        <YesilBanner
          renk="accent"
          baslik="Teslim Alım"
          alt="Müşterinin 6 haneli teslim kodunu gir. Her kod bir kez kullanılır."
        >
          <View
            style={{
              flexDirection: "row",
              backgroundColor: "rgba(255,255,255,0.18)",
              borderRadius: 20,
              paddingVertical: 12,
              paddingHorizontal: 14,
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.24)",
            }}
          >
            <View style={{ flex: 1, alignItems: "center" }}>
              <Text style={{ color: "#FFFFFF", fontSize: 22, fontWeight: "900" }}>{bekleyenSayi}</Text>
              <Text style={{ color: "#FFF3E0", fontSize: 11.5, marginTop: 2 }}>Teslim bekliyor</Text>
            </View>
            <View style={{ width: 1, backgroundColor: "rgba(255,255,255,0.25)" }} />
            <View style={{ flex: 1, alignItems: "center" }}>
              <Text style={{ color: "#FFFFFF", fontSize: 22, fontWeight: "900" }}>{teslimSayi}</Text>
              <Text style={{ color: "#FFF3E0", fontSize: 11.5, marginTop: 2 }}>Teslim edildi</Text>
            </View>
          </View>
        </YesilBanner>
      }
    >
      <Kart style={{ borderColor: colors.accent, borderWidth: 1.5 }}>
        <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: "800", textAlign: "center", letterSpacing: 1 }}>
          TESLİM KODU DOĞRULAMA
        </Text>
        <TextInput
          value={kod}
          onChangeText={setKod}
          keyboardType="number-pad"
          maxLength={6}
          placeholder="000000"
          placeholderTextColor={colors.border}
          style={{
            marginVertical: 14,
            height: 64,
            borderRadius: 18,
            borderWidth: 1.5,
            borderColor: kod.length === 6 ? colors.primary : colors.border,
            backgroundColor: colors.surfaceAlt,
            textAlign: "center",
            fontSize: 32,
            fontWeight: "900",
            letterSpacing: 10,
            color: colors.text,
          }}
        />
        <Buton title="Kodu onayla ve teslim et" tur="birincil" icon="checkmark-done" onPress={teslimEt} yukleniyor={yukleniyor} />
      </Kart>
      <Mesaj tur={sonuc?.t ?? "bilgi"} metin={sonuc?.m ?? null} />

      <Text style={{ color: colors.text, fontWeight: "900", fontSize: 18, marginTop: 4, marginBottom: 10 }}>
        Rezervasyonlar ({liste?.length ?? 0})
      </Text>
      {liste === null ? <ActivityIndicator color={colors.accent} /> : null}
      {liste?.length === 0 ? (
        <Kart>
          <Text style={{ color: colors.textMuted, textAlign: "center" }}>Henüz rezervasyon yok.</Text>
        </Kart>
      ) : null}
      {liste?.map((r) => {
        const isim = r.customer_name || "Müşteri";
        return (
          <Kart key={r.id} style={r.status === "aktif" ? { borderColor: colors.accent } : undefined}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: r.status === "aktif" ? colors.accentSoft : colors.surfaceAlt,
                  alignItems: "center",
                  justifyContent: "center",
                  marginRight: 12,
                }}
              >
                <Text style={{ color: r.status === "aktif" ? colors.accent : colors.textMuted, fontWeight: "900", fontSize: 17 }}>
                  {isim.charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: "800", fontSize: 15 }}>
                  {r.quantity} × {r.product_name}
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
                  {isim} · Bitiş {saatYazi(r.pickup_end)}
                </Text>
              </View>
              {r.status === "aktif" ? (
                <Durum yazi="Bekliyor" renk={colors.accent} arka={colors.accentSoft} />
              ) : r.status === "teslim_edildi" ? (
                <Durum yazi="Teslim edildi" renk={colors.primaryDark} arka={colors.primarySoft} />
              ) : (
                <Durum yazi="İptal" renk={colors.textMuted} arka={colors.surfaceAlt} />
              )}
            </View>
            {r.status === "aktif" ? (
              <View style={{ marginTop: 12 }}>
                <Buton title="İptal et" tur="tehlike" kucuk yukleniyor={islemId === r.id} onPress={() => iptal(r)} />
              </View>
            ) : null}
          </Kart>
        );
      })}
    </Ekran>
  );
}
