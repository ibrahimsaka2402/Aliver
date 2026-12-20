import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, Modal, Pressable, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp, NativeStackScreenProps } from "@react-navigation/native-stack";
import { Buton, Ekran, Girdi, Kart, Mesaj, YesilBanner } from "../components/ui";
import { KonumSecici, Nokta, ZamanSec } from "../components/Secici";
import { supabase } from "../lib/supabase";
import { fotoYukle, galeridenSec } from "../lib/foto";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../theme/theme";
import {
  AskidaOzet,
  BenimDukkan,
  DURUM_ADI,
  EsnafRapor,
  EsnafStackParams,
  EsnafUrun,
  KATEGORILER,
  Kampanya,
  Kategori,
  Yorum,
  fiyatYazi,
  indirimYuzdesi,
  kategoriBilgi,
  saatYazi,
  tarihSaatYazi,
  urunDurumu,
} from "../types";

type Nav = NativeStackNavigationProp<EsnafStackParams>;

function hataYaz(m: string | undefined): string {
  return m && m.length < 140 ? m : "İşlem yapılamadı. Lütfen tekrar dene.";
}

function useBenimDukkan() {
  const [dukkan, setDukkan] = useState<BenimDukkan | null>(null);
  const [yuklendi, setYuklendi] = useState(false);
  const yenile = useCallback(async () => {
    const { data } = await supabase.rpc("my_restaurant");
    setDukkan(((data as BenimDukkan[] | null) ?? [])[0] ?? null);
    setYuklendi(true);
  }, []);
  useFocusEffect(
    useCallback(() => {
      yenile();
    }, [yenile])
  );
  return { dukkan, yuklendi, yenile };
}

// ===================== PANELİM =====================
export function EsnafPanel() {
  const { colors } = useTheme();
  const nav = useNavigation<Nav>();
  const { profil } = useAuth();
  const { dukkan, yuklendi, yenile } = useBenimDukkan();
  const [kampanyalar, setKampanyalar] = useState<Kampanya[]>([]);
  const [askida, setAskida] = useState<AskidaOzet>({ available_count: 0, reserved_count: 0, delivered_count: 0 });
  const [rapor, setRapor] = useState<EsnafRapor | null>(null);
  const [yorumlar, setYorumlar] = useState<Yorum[]>([]);
  const [askidaModal, setAskidaModal] = useState(false);
  const [askidaAdet, setAskidaAdet] = useState("1");
  const [askidaAciklama, setAskidaAciklama] = useState("");
  const [askidaEkliyor, setAskidaEkliyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);

  const kampanyalariYukle = useCallback(async () => {
    if (!dukkan) {
      setKampanyalar([]);
      return;
    }
    const [kRes, aRes, rRes, yRes] = await Promise.all([
      supabase.from("campaigns").select("*").eq("restaurant_id", dukkan.id).order("ends_at", { ascending: false }),
      supabase.rpc("shop_pending_summary"),
      supabase.rpc("shop_report"),
      supabase.rpc("restaurant_reviews", { p_restaurant_id: dukkan.id }),
    ]);
    setKampanyalar((kRes.data ?? []) as Kampanya[]);
    const oz = ((aRes.data as AskidaOzet[] | null) ?? [])[0];
    if (oz) setAskida(oz);
    const rp = ((rRes.data as EsnafRapor[] | null) ?? [])[0];
    if (rp) setRapor(rp);
    setYorumlar((yRes.data ?? []) as Yorum[]);
  }, [dukkan]);

  useFocusEffect(
    useCallback(() => {
      kampanyalariYukle();
    }, [kampanyalariYukle])
  );

  const askiyaEkle = async () => {
    const n = parseInt(askidaAdet, 10);
    if (!(n >= 1 && n <= 20)) return setHata("Tek seferde 1 ile 20 arasında öğün ekleyebilirsin.");
    setAskidaEkliyor(true);
    setHata(null);
    setBilgi(null);
    const { error } = await supabase.rpc("add_pending_meals", {
      p_count: n,
      p_description: askidaAciklama.trim() || null,
    });
    setAskidaEkliyor(false);
    if (error) {
      setHata(hataYaz(error.message));
    } else {
      setAskidaModal(false);
      setAskidaAdet("1");
      setAskidaAciklama("");
      setBilgi(`Askıya ${n} adet öğün eklendi. İyilik desteğin için teşekkürler!`);
      kampanyalariYukle();
    }
  };

  const sil = (k: Kampanya) =>
    Alert.alert("Kampanyayı sil", `"${k.title}" silinsin mi?`, [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Sil",
        style: "destructive",
        onPress: async () => {
          const { error } = await supabase.from("campaigns").delete().eq("id", k.id);
          if (error) setHata(hataYaz(error.message));
          kampanyalariYukle();
        },
      },
    ]);

  const basvuruSil = () => {
    if (!dukkan) return;
    Alert.alert(
      dukkan.status === "reddedildi" ? "Başvuruyu sil" : "Başvuruyu geri çek",
      "Dükkân başvurun ve bu dükkâna eklenmiş ürün/kampanyalar silinecek. Sonra yeni bir başvuru gönderebilirsin.",
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Sil",
          style: "destructive",
          onPress: async () => {
            const { data, error } = await supabase.from("restaurants").delete().eq("id", dukkan.id).select("id");
            if (error || !data || data.length === 0) {
              setHata("Başvuru silinemedi. Yayındaki veya rezervasyonu olan dükkânlar silinemez.");
            } else {
              setHata(null);
            }
            yenile();
          },
        },
      ]
    );
  };

  if (!yuklendi) {
    return (
      <Ekran>
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      </Ekran>
    );
  }

  const kat = dukkan ? kategoriBilgi(dukkan.category) : null;
  const durumRenk = !dukkan ? colors.accent : dukkan.status === "onayli" ? colors.success : dukkan.status === "reddedildi" ? colors.danger : colors.accent;
  const simdi = Date.now();

  return (
    <Ekran
      onYenile={async () => {
        await yenile();
        await kampanyalariYukle();
      }}
      ustBanner={
        <YesilBanner
          renk="accent"
          baslik={`Merhaba, ${profil?.full_name.split(" ")[0] ?? ""}`}
          alt={dukkan ? dukkan.name : "Esnaf paneline hoş geldin"}
          sag={
            dukkan ? (
              <View style={{ backgroundColor: "rgba(255,255,255,0.22)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 }}>
                <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 12 }}>{DURUM_ADI[dukkan.status]}</Text>
              </View>
            ) : null
          }
        >
          {dukkan && dukkan.status === "onayli" && rapor ? (
            <View
              style={{
                flexDirection: "row",
                backgroundColor: "rgba(255,255,255,0.18)",
                borderRadius: 20,
                paddingVertical: 12,
                paddingHorizontal: 10,
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.25)",
              }}
            >
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text style={{ color: "#FFFFFF", fontSize: 22, fontWeight: "900" }}>{rapor.sold_items}</Text>
                <Text style={{ color: "#FFF3E0", fontSize: 11, marginTop: 2 }}>Satılan ürün</Text>
              </View>
              <View style={{ width: 1, backgroundColor: "rgba(255,255,255,0.25)" }} />
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text style={{ color: "#FFFFFF", fontSize: 22, fontWeight: "900" }}>{rapor.prevented_waste_meals}</Text>
                <Text style={{ color: "#FFF3E0", fontSize: 11, marginTop: 2 }}>Önlenen israf</Text>
              </View>
              <View style={{ width: 1, backgroundColor: "rgba(255,255,255,0.25)" }} />
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text style={{ color: "#FFFFFF", fontSize: 22, fontWeight: "900" }}>
                  {rapor.avg_rating != null ? `★ ${rapor.avg_rating}` : "—"}
                </Text>
                <Text style={{ color: "#FFF3E0", fontSize: 11, marginTop: 2 }}>
                  {rapor.review_count > 0 ? `${rapor.review_count} yorum` : "Puan"}
                </Text>
              </View>
            </View>
          ) : null}
        </YesilBanner>
      }
    >
      <Mesaj tur="hata" metin={hata} />
      <Mesaj tur="bilgi" metin={bilgi} />

      {/* Dükkân Hero Kartı */}
      {!dukkan ? (
        <Kart style={{ alignItems: "center", paddingVertical: 26 }}>
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: colors.accentSoft,
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 14,
            }}
          >
            <Ionicons name="storefront" size={34} color={colors.accent} />
          </View>
          <Text style={{ color: colors.text, fontWeight: "900", fontSize: 19 }}>Dükkânını Oluştur</Text>
          <Text style={{ color: colors.textMuted, textAlign: "center", marginVertical: 10, lineHeight: 20 }}>
            Fotoğrafını, kategorini ve haritadan konumunu ekle. Yönetici onayladıktan sonra haritada yayınlanır.
          </Text>
          <View style={{ width: "100%", marginTop: 6 }}>
            <Buton title="Dükkân bilgilerini gir" tur="vurgu" icon="storefront-outline" onPress={() => nav.navigate("DukkanForm", { dukkan: null })} />
          </View>
        </Kart>
      ) : (
        <Kart style={{ padding: 0, overflow: "hidden" }}>
          <View style={{ height: 162, backgroundColor: kat?.yumusak ?? colors.surfaceAlt, alignItems: "center", justifyContent: "center" }}>
            {dukkan.photo_url ? (
              <Image source={{ uri: dukkan.photo_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
            ) : (
              <Text style={{ fontSize: 58 }}>{kat?.emoji}</Text>
            )}
            <View style={{ position: "absolute", top: 12, left: 12, flexDirection: "row" }}>
              <View style={{ backgroundColor: "rgba(24,40,34,0.82)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
                <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 11.5 }}>
                  {kat?.emoji} {kat?.ad}
                </Text>
              </View>
              {rapor?.has_kindness_badge ? (
                <View style={{ marginLeft: 6, flexDirection: "row", alignItems: "center", backgroundColor: colors.accent, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
                  <Ionicons name="heart" size={11} color="#FFFFFF" />
                  <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 11, marginLeft: 4 }}>İyilik Rozeti</Text>
                </View>
              ) : null}
            </View>
            <Pressable
              onPress={() => nav.navigate("DukkanForm", { dukkan })}
              style={{
                position: "absolute",
                top: 12,
                right: 12,
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: colors.surface,
                alignItems: "center",
                justifyContent: "center",
                shadowColor: "#000",
                shadowOpacity: 0.2,
                shadowRadius: 5,
                elevation: 4,
              }}
            >
              <Ionicons name="create-outline" size={20} color={colors.accent} />
            </Pressable>
          </View>

          <View style={{ padding: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Text style={{ color: colors.text, fontWeight: "900", fontSize: 19, flex: 1 }}>{dukkan.name}</Text>
              <View style={{ backgroundColor: colors.surfaceAlt, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                <Text style={{ color: durumRenk, fontWeight: "800", fontSize: 12 }}>{DURUM_ADI[dukkan.status]}</Text>
              </View>
            </View>

            {dukkan.address ? (
              <View style={{ flexDirection: "row", marginTop: 8 }}>
                <Ionicons name="location-outline" size={16} color={colors.textMuted} />
                <Text style={{ color: colors.textMuted, fontSize: 12.5, marginLeft: 6, flex: 1 }}>{dukkan.address}</Text>
              </View>
            ) : null}

            {dukkan.status === "beklemede" ? (
              <View style={{ marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: colors.accentSoft }}>
                <Text style={{ color: colors.text, fontSize: 12.5, lineHeight: 18 }}>
                  ⏳ Yönetici onayı bekleniyor. Onaylanana kadar dükkânın ve ürünlerin haritada görünmez.
                </Text>
              </View>
            ) : null}
            {dukkan.status === "reddedildi" ? (
              <View style={{ marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: colors.dangerSoft }}>
                <Text style={{ color: colors.danger, fontSize: 12.5, fontWeight: "600", lineHeight: 18 }}>
                  Reddedildi{dukkan.review_note ? `: ${dukkan.review_note}` : "."} Bilgileri düzenleyip tekrar gönderebilirsin.
                </Text>
              </View>
            ) : null}
            {dukkan.status === "onayli" ? (
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 8 }}>
                Dükkânın haritada yayında. Ad, konum veya fotoğraf değişirse yeniden onaya gider.
              </Text>
            ) : null}

            <View style={{ marginTop: 14 }}>
              <Buton title="Bilgileri düzenle" icon="create-outline" tur="ikincil" kucuk onPress={() => nav.navigate("DukkanForm", { dukkan })} />
              {dukkan.status !== "onayli" ? (
                <Buton
                  title={dukkan.status === "reddedildi" ? "Başvuruyu sil ve yeniden başla" : "Başvuruyu geri çek"}
                  icon="trash-outline"
                  tur="tehlike"
                  kucuk
                  onPress={basvuruSil}
                />
              ) : null}
            </View>
          </View>
        </Kart>
      )}

      {/* Askıda Yemek Kartı */}
      {dukkan && dukkan.status === "onayli" ? (
        <Kart style={{ backgroundColor: colors.primarySoft, borderColor: colors.primary, borderWidth: 1.5 }}>
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="heart" size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={{ color: colors.text, fontWeight: "900", fontSize: 17 }}>Askıda Yemek</Text>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 1 }}>
                Destekçi dükkânda öder, sen buradan askıya eklersin.
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", marginBottom: 14 }}>
            {[
              { etiket: "Askıda", sayi: askida.available_count, renk: colors.primary },
              { etiket: "Teslim bekliyor", sayi: askida.reserved_count, renk: colors.accent },
              { etiket: "Teslim edildi", sayi: askida.delivered_count, renk: colors.text },
            ].map((x) => (
              <View
                key={x.etiket}
                style={{
                  flex: 1,
                  alignItems: "center",
                  paddingVertical: 10,
                  marginHorizontal: 3,
                  borderRadius: 16,
                  backgroundColor: colors.surface,
                }}
              >
                <Text style={{ color: x.renk, fontSize: 22, fontWeight: "900" }}>{x.sayi}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>{x.etiket}</Text>
              </View>
            ))}
          </View>
          <Buton title="Askıya öğün ekle" icon="add-circle-outline" onPress={() => setAskidaModal(true)} />
        </Kart>
      ) : null}

      {/* Gelir & Müşteri Yorumları Kartı */}
      {dukkan && dukkan.status === "onayli" && rapor ? (
        <Kart>
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
            <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="wallet-outline" size={20} color={colors.accent} />
            </View>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>Teslim edilen satış geliri</Text>
              <Text style={{ color: colors.text, fontWeight: "900", fontSize: 21 }}>{fiyatYazi(rapor.total_revenue)}</Text>
            </View>
          </View>

          {yorumlar.length > 0 ? (
            <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
              <Text style={{ color: colors.text, fontWeight: "800", fontSize: 14, marginBottom: 10 }}>
                Son Müşteri Yorumları ({rapor.review_count})
              </Text>
              {yorumlar.slice(0, 5).map((y) => (
                <View
                  key={y.id}
                  style={{
                    flexDirection: "row",
                    backgroundColor: colors.surfaceAlt,
                    borderRadius: 14,
                    padding: 10,
                    marginBottom: 8,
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
                      marginRight: 10,
                    }}
                  >
                    <Text style={{ color: colors.primary, fontWeight: "900" }}>{y.reviewer_name.charAt(0).toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center" }}>
                      <Text style={{ color: colors.text, fontWeight: "800", fontSize: 13, flex: 1 }}>{y.reviewer_name}</Text>
                      <Text style={{ color: colors.accent, fontWeight: "800", fontSize: 12 }}>{"★".repeat(y.rating)}</Text>
                    </View>
                    {y.comment ? <Text style={{ color: colors.text, fontSize: 12.5, marginTop: 3, lineHeight: 18 }}>{y.comment}</Text> : null}
                    <Text style={{ color: colors.textMuted, fontSize: 10.5, marginTop: 4 }}>{tarihSaatYazi(y.created_at)}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <Text style={{ color: colors.textMuted, fontSize: 12.5 }}>Henüz müşteri yorumu gelmedi.</Text>
          )}
        </Kart>
      ) : null}

      {/* Kampanyalar */}
      {dukkan ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", marginTop: 6, marginBottom: 12 }}>
            <Text style={{ color: colors.text, fontWeight: "900", fontSize: 18, flex: 1 }}>Kampanyalar</Text>
            <Pressable
              onPress={() => nav.navigate("KampanyaForm", { dukkanId: dukkan.id })}
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: colors.accent,
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 999,
              }}
            >
              <Ionicons name="add" size={16} color={colors.onAccent} />
              <Text style={{ color: colors.onAccent, fontWeight: "800", fontSize: 12.5, marginLeft: 3 }}>Yeni Kampanya</Text>
            </Pressable>
          </View>
          {kampanyalar.length === 0 ? (
            <Kart>
              <Text style={{ color: colors.textMuted, textAlign: "center" }}>Henüz kampanya eklemedin.</Text>
            </Kart>
          ) : null}
          {kampanyalar.map((k) => {
            const bitti = new Date(k.ends_at).getTime() <= simdi;
            return (
              <Kart key={k.id} style={!bitti ? { borderColor: colors.accent } : undefined}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <View
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 14,
                      backgroundColor: bitti ? colors.surfaceAlt : colors.accentSoft,
                      alignItems: "center",
                      justifyContent: "center",
                      marginRight: 12,
                    }}
                  >
                    <Ionicons name="megaphone-outline" size={20} color={bitti ? colors.textMuted : colors.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: "800", fontSize: 15 }}>{k.title}</Text>
                    {k.description ? <Text style={{ color: colors.textMuted, fontSize: 12.5, marginTop: 2 }}>{k.description}</Text> : null}
                    <Text style={{ color: bitti ? colors.textMuted : colors.primary, fontWeight: "700", fontSize: 11.5, marginTop: 4 }}>
                      {tarihSaatYazi(k.starts_at)} – {tarihSaatYazi(k.ends_at)} · {bitti ? "Sona erdi" : "Aktif"}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => sil(k)}
                    hitSlop={10}
                    style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.dangerSoft, alignItems: "center", justifyContent: "center" }}
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.danger} />
                  </Pressable>
                </View>
              </Kart>
            );
          })}
        </>
      ) : null}

      {/* Askıya Öğün Ekle Modal */}
      <Modal visible={askidaModal} transparent animationType="fade" onRequestClose={() => setAskidaModal(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20 }}>
          <Kart>
            <Text style={{ color: colors.text, fontWeight: "900", fontSize: 18, marginBottom: 4 }}>Askıya Öğün Ekle</Text>
            <Text style={{ color: colors.textMuted, fontSize: 12.5, marginBottom: 14, lineHeight: 18 }}>
              Uygulama içi ödeme yoktur. Destekçi ödemeyi dükkânda yaptıktan sonra adedi seç.
            </Text>
            <View style={{ flexDirection: "row", marginBottom: 14 }}>
              {["1", "2", "3", "5", "10"].map((s) => (
                <Pressable
                  key={s}
                  onPress={() => setAskidaAdet(s)}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    marginHorizontal: 3,
                    borderRadius: 14,
                    alignItems: "center",
                    backgroundColor: askidaAdet === s ? colors.primary : colors.surfaceAlt,
                  }}
                >
                  <Text style={{ color: askidaAdet === s ? colors.onPrimary : colors.text, fontWeight: "900" }}>{s}</Text>
                </Pressable>
              ))}
            </View>
            <Girdi label="Öğün adedi (1-20)" icon="layers-outline" value={askidaAdet} onChangeText={setAskidaAdet} keyboardType="number-pad" maxLength={2} />
            <Girdi
              label="Menü açıklaması (isteğe bağlı)"
              icon="restaurant-outline"
              placeholder="Örn. Sıcak çorba + ekmek"
              value={askidaAciklama}
              onChangeText={setAskidaAciklama}
              maxLength={120}
            />
            <Buton title="Askıya ekle" icon="heart-outline" onPress={askiyaEkle} yukleniyor={askidaEkliyor} />
            <Buton title="Vazgeç" tur="ikincil" onPress={() => setAskidaModal(false)} />
          </Kart>
        </View>
      </Modal>
    </Ekran>
  );
}

// ===================== ÜRÜNLER =====================
export function UrunlerScreen() {
  const { colors } = useTheme();
  const nav = useNavigation<Nav>();
  const { dukkan, yuklendi } = useBenimDukkan();
  const [urunler, setUrunler] = useState<EsnafUrun[] | null>(null);
  const [filtre, setFiltre] = useState<"tumu" | "canli" | "pasif">("tumu");
  const [hata, setHata] = useState<string | null>(null);

  const yukle = useCallback(async () => {
    if (!dukkan) return;
    const { data } = await supabase
      .from("products")
      .select("*")
      .eq("restaurant_id", dukkan.id)
      .order("created_at", { ascending: false });
    setUrunler((data ?? []) as EsnafUrun[]);
  }, [dukkan]);

  useFocusEffect(
    useCallback(() => {
      yukle();
    }, [yukle])
  );

  const guncelle = async (u: EsnafUrun, alan: Partial<EsnafUrun>) => {
    const { error } = await supabase.from("products").update(alan).eq("id", u.id);
    setHata(error ? hataYaz(error.message) : null);
    yukle();
  };

  const bozuldu = (u: EsnafUrun) =>
    Alert.alert("Bozuldu olarak işaretle", "Bu ürün bir daha satılamaz. Emin misin?", [
      { text: "Vazgeç", style: "cancel" },
      { text: "Bozuldu", style: "destructive", onPress: () => guncelle(u, { spoiled: true }) },
    ]);

  if (!yuklendi) {
    return (
      <Ekran>
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      </Ekran>
    );
  }

  const canliSayi = urunler?.filter((u) => urunDurumu(u).canli).length ?? 0;
  const pasifSayi = (urunler?.length ?? 0) - canliSayi;
  const gosterilenler = urunler?.filter((u) => {
    const canli = urunDurumu(u).canli;
    if (filtre === "canli") return canli;
    if (filtre === "pasif") return !canli;
    return true;
  });

  const sekmePill = (id: "tumu" | "canli" | "pasif", ad: string, sayi: number) => {
    const secili = filtre === id;
    return (
      <Pressable
        key={id}
        onPress={() => setFiltre(id)}
        style={{
          flex: 1,
          paddingVertical: 9,
          borderRadius: 999,
          marginHorizontal: 3,
          alignItems: "center",
          backgroundColor: secili ? colors.surface : "rgba(255,255,255,0.18)",
        }}
      >
        <Text style={{ color: secili ? colors.accent : "#FFFFFF", fontWeight: "800", fontSize: 12.5 }}>
          {ad} ({sayi})
        </Text>
      </Pressable>
    );
  };

  return (
    <Ekran
      onYenile={yukle}
      ustBanner={
        <YesilBanner
          renk="accent"
          baslik="Ürünlerim"
          alt="Günün fazlalarını ekle, süresi dolanlar otomatik kapanır."
          sag={
            dukkan ? (
              <Pressable
                onPress={() => nav.navigate("UrunForm", { dukkanId: dukkan.id })}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: colors.surface,
                  paddingHorizontal: 14,
                  paddingVertical: 9,
                  borderRadius: 999,
                }}
              >
                <Ionicons name="add" size={18} color={colors.accent} />
                <Text style={{ color: colors.accent, fontWeight: "900", fontSize: 13, marginLeft: 4 }}>Yeni</Text>
              </Pressable>
            ) : null
          }
        >
          {dukkan ? (
            <View style={{ flexDirection: "row" }}>
              {sekmePill("tumu", "Tümü", urunler?.length ?? 0)}
              {sekmePill("canli", "Satışta", canliSayi)}
              {sekmePill("pasif", "Geçmiş", pasifSayi)}
            </View>
          ) : null}
        </YesilBanner>
      }
    >
      <Mesaj tur="hata" metin={hata} />
      {!dukkan ? (
        <Kart>
          <Text style={{ color: colors.textMuted, textAlign: "center", lineHeight: 20 }}>
            Ürün eklemek için önce Panelim sekmesinden dükkânını oluştur.
          </Text>
        </Kart>
      ) : (
        <>
          {dukkan.status !== "onayli" ? (
            <Mesaj tur="bilgi" metin="Dükkânın onaylanana kadar ürünlerin haritada görünmez." />
          ) : null}
          {gosterilenler?.length === 0 ? (
            <Kart style={{ alignItems: "center", paddingVertical: 24 }}>
              <Ionicons name="pricetag-outline" size={34} color={colors.textMuted} />
              <Text style={{ color: colors.textMuted, marginTop: 8, textAlign: "center" }}>
                Bu sekmede ürün bulunmuyor.
              </Text>
              <View style={{ width: "100%", marginTop: 14 }}>
                <Buton title="Yeni ürün ekle" icon="add-circle-outline" tur="vurgu" onPress={() => nav.navigate("UrunForm", { dukkanId: dukkan.id })} />
              </View>
            </Kart>
          ) : null}
          {gosterilenler?.map((u) => {
            const d = urunDurumu(u);
            const yuzde = indirimYuzdesi(u.old_price, u.new_price);
            return (
              <Kart key={u.id} style={{ padding: 0, overflow: "hidden" }}>
                {u.photo_url ? (
                  <View style={{ height: 138, backgroundColor: colors.surfaceAlt }}>
                    <Image source={{ uri: u.photo_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
                    {yuzde > 0 ? (
                      <View style={{ position: "absolute", top: 10, left: 10, backgroundColor: colors.accent, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                        <Text style={{ color: "#FFFFFF", fontWeight: "900", fontSize: 11.5 }}>-%{yuzde}</Text>
                      </View>
                    ) : null}
                    <View
                      style={{
                        position: "absolute",
                        top: 10,
                        right: 10,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 999,
                        backgroundColor: d.canli ? colors.primary : "rgba(24,40,34,0.8)",
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "800", color: "#FFFFFF" }}>{d.neden}</Text>
                    </View>
                  </View>
                ) : null}

                <View style={{ padding: 15 }}>
                  <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap" }}>
                        <Text style={{ color: colors.text, fontWeight: "900", fontSize: 17, marginRight: 6 }}>{u.name}</Text>
                        {!u.photo_url && yuzde > 0 ? (
                          <View style={{ backgroundColor: colors.accent, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 }}>
                            <Text style={{ color: "#FFFFFF", fontWeight: "900", fontSize: 10.5 }}>-%{yuzde}</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>
                        🕒 Teslim: {tarihSaatYazi(u.pickup_start)} – {saatYazi(u.pickup_end)}
                      </Text>
                      <Text style={{ color: colors.textMuted, fontSize: 12 }}>📅 Son tüketim: {tarihSaatYazi(u.expires_at)}</Text>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={{ color: colors.textMuted, textDecorationLine: "line-through", fontSize: 12.5 }}>{fiyatYazi(u.old_price)}</Text>
                      <Text style={{ color: colors.primary, fontWeight: "900", fontSize: 21 }}>{fiyatYazi(u.new_price)}</Text>
                      {!u.photo_url ? (
                        <View
                          style={{
                            marginTop: 5,
                            paddingHorizontal: 9,
                            paddingVertical: 3,
                            borderRadius: 999,
                            backgroundColor: d.canli ? colors.primarySoft : colors.surfaceAlt,
                          }}
                        >
                          <Text style={{ fontSize: 11, fontWeight: "800", color: d.canli ? colors.primaryDark : colors.textMuted }}>{d.neden}</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  {/* Hızlı stok kontrolü */}
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginTop: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 14,
                      backgroundColor: colors.surfaceAlt,
                    }}
                  >
                    <Text style={{ color: colors.text, fontWeight: "700", fontSize: 13 }}>Kalan stok: {u.quantity} adet</Text>
                    {d.canli ? (
                      <View style={{ flexDirection: "row", alignItems: "center" }}>
                        <Pressable
                          onPress={() => u.quantity > 1 && guncelle(u, { quantity: u.quantity - 1 })}
                          hitSlop={6}
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 15,
                            backgroundColor: colors.surface,
                            borderWidth: 1,
                            borderColor: colors.border,
                            alignItems: "center",
                            justifyContent: "center",
                            marginRight: 8,
                            opacity: u.quantity <= 1 ? 0.4 : 1,
                          }}
                        >
                          <Ionicons name="remove" size={17} color={colors.text} />
                        </Pressable>
                        <Pressable
                          onPress={() => guncelle(u, { quantity: u.quantity + 1 })}
                          hitSlop={6}
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 15,
                            backgroundColor: colors.primary,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Ionicons name="add" size={17} color={colors.onPrimary} />
                        </Pressable>
                      </View>
                    ) : null}
                  </View>

                  <View style={{ flexDirection: "row", marginTop: 12 }}>
                    {d.canli ? (
                      <>
                        <View style={{ flex: 1, marginRight: 8 }}>
                          <Buton title="Kaldır" tur="ikincil" kucuk onPress={() => guncelle(u, { is_active: false })} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Buton title="Bozuldu" tur="tehlike" kucuk onPress={() => bozuldu(u)} />
                        </View>
                      </>
                    ) : (
                      <View style={{ flex: 1 }}>
                        <Buton
                          title="Tek tuşla yeniden yayınla"
                          icon="refresh"
                          kucuk
                          onPress={() => nav.navigate("UrunForm", { dukkanId: dukkan.id, kopya: u })}
                        />
                      </View>
                    )}
                  </View>
                </View>
              </Kart>
            );
          })}
        </>
      )}
    </Ekran>
  );
}

// ===================== DÜKKÂN FORMU =====================
type FormProps<K extends keyof EsnafStackParams> = NativeStackScreenProps<EsnafStackParams, K>;

export function DukkanFormScreen({ route, navigation }: FormProps<"DukkanForm">) {
  const { colors } = useTheme();
  const { session } = useAuth();
  const mevcut = route.params.dukkan;
  const [ad, setAd] = useState(mevcut?.name ?? "");
  const [kat, setKat] = useState<Kategori>(mevcut?.category ?? "firin");
  const [aciklama, setAciklama] = useState(mevcut?.description ?? "");
  const [adres, setAdres] = useState(mevcut?.address ?? "");
  const [tel, setTel] = useState(mevcut?.phone ?? "");
  const [konum, setKonum] = useState<Nokta | null>(mevcut ? { lat: mevcut.lat, lng: mevcut.lng } : null);
  const [foto, setFoto] = useState<string | null>(mevcut?.photo_url ?? null);
  const [yeniFoto, setYeniFoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title: mevcut ? "Dükkânı Düzenle" : "Dükkân Bilgileri" });
  }, [mevcut, navigation]);

  const fotoSec = async () => {
    const r = await galeridenSec();
    if (r.hata) return setHata(r.hata);
    if (r.asset) {
      setYeniFoto(r.asset);
      setFoto(r.asset.uri);
    }
  };

  const kaydet = async () => {
    setHata(null);
    if (!ad.trim()) return setHata("Dükkân adını gir.");
    if (!konum) return setHata("Haritadan dükkân konumunu seç.");
    setYukleniyor(true);
    try {
      let fotoUrl = mevcut?.photo_url ?? null;
      if (yeniFoto && session) {
        fotoUrl = await fotoYukle(session.user.id, yeniFoto, "dukkan");
      }
      const { error } = await supabase.rpc("save_my_restaurant", {
        p_name: ad,
        p_category: kat,
        p_description: aciklama.trim() || null,
        p_address: adres.trim() || null,
        p_phone: tel.trim() || null,
        p_photo_url: fotoUrl,
        p_lat: konum.lat,
        p_lng: konum.lng,
      });
      if (error) throw new Error(error.message);
      navigation.goBack();
    } catch (e: any) {
      setHata(hataYaz(e?.message));
    }
    setYukleniyor(false);
  };

  return (
    <Ekran baslikli>
      <Mesaj tur="hata" metin={hata} />
      {mevcut?.status === "onayli" ? (
        <Mesaj tur="bilgi" metin="Ad, kategori, fotoğraf, açıklama veya konum değişirse dükkân yeniden yönetici onayına gider." />
      ) : null}

      <Pressable onPress={fotoSec} style={{ marginBottom: 16 }}>
        {foto ? (
          <View style={{ borderRadius: 22, overflow: "hidden" }}>
            <Image source={{ uri: foto }} style={{ height: 180, backgroundColor: colors.surfaceAlt }} />
            <View style={{ position: "absolute", bottom: 10, right: 10, flexDirection: "row", alignItems: "center", backgroundColor: "rgba(24,40,34,0.8)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 }}>
              <Ionicons name="camera" size={14} color="#FFFFFF" />
              <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 12, marginLeft: 5 }}>Değiştir</Text>
            </View>
          </View>
        ) : (
          <View
            style={{
              height: 150,
              borderRadius: 22,
              borderWidth: 1.5,
              borderStyle: "dashed",
              borderColor: colors.accent,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.accentSoft,
            }}
          >
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="camera" size={26} color={colors.accent} />
            </View>
            <Text style={{ color: colors.text, fontWeight: "800", marginTop: 8 }}>Dükkân fotoğrafı ekle</Text>
            <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>Müşteriler dükkânını bu fotoğrafla görür</Text>
          </View>
        )}
      </Pressable>

      <Kart>
        <Girdi label="Dükkân adı" icon="storefront-outline" placeholder="Örn. Bereket Fırını" value={ad} onChangeText={setAd} />
        <Text style={{ color: colors.text, fontSize: 12, fontWeight: "700", marginBottom: 8, marginLeft: 2 }}>Kategori</Text>
        <View style={{ flexDirection: "row", marginBottom: 16 }}>
          {KATEGORILER.map((k) => {
            const secili = kat === k.id;
            return (
              <Pressable
                key={k.id}
                onPress={() => setKat(k.id)}
                style={{
                  flex: 1,
                  marginHorizontal: 3,
                  paddingVertical: 10,
                  borderRadius: 16,
                  alignItems: "center",
                  backgroundColor: secili ? colors.primary : colors.surfaceAlt,
                  borderWidth: 1.5,
                  borderColor: secili ? colors.primary : "transparent",
                }}
              >
                <Text style={{ fontSize: 22 }}>{k.emoji}</Text>
                <Text style={{ color: secili ? colors.onPrimary : colors.text, fontWeight: "800", fontSize: 11.5, marginTop: 4 }}>
                  {k.ad}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Girdi label="Açıklama" icon="document-text-outline" placeholder="Dükkânını kısaca tanıt" value={aciklama} onChangeText={setAciklama} multiline />
        <Girdi label="Adres" icon="location-outline" placeholder="Mahalle, sokak, no" value={adres} onChangeText={setAdres} />
        <Girdi label="Telefon" icon="call-outline" placeholder="05xx xxx xx xx" value={tel} onChangeText={setTel} keyboardType="phone-pad" />
        <KonumSecici deger={konum} onDeger={setKonum} />
      </Kart>

      <Buton title={mevcut ? "Değişiklikleri kaydet" : "Onaya gönder"} icon="checkmark-circle-outline" tur="vurgu" onPress={kaydet} yukleniyor={yukleniyor} />
    </Ekran>
  );
}

// ===================== ÜRÜN FORMU =====================
const sayi = (s: string) => parseFloat(s.replace(",", "."));

export function UrunFormScreen({ route, navigation }: FormProps<"UrunForm">) {
  const { dukkanId, kopya } = route.params;
  const { colors } = useTheme();
  const [ad, setAd] = useState(kopya?.name ?? "");
  const [aciklama, setAciklama] = useState(kopya?.description ?? "");
  const [eski, setEski] = useState(kopya ? String(kopya.old_price) : "");
  const [yeni, setYeni] = useState(kopya ? String(kopya.new_price) : "");
  const [adet, setAdet] = useState(kopya ? String(kopya.quantity) : "");
  const { session } = useAuth();
  const [foto, setFoto] = useState<string | null>(kopya?.photo_url ?? null);
  const [yeniFoto, setYeniFoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  // Yeniden yayınlamada tarih ve saatler bilerek boş bırakılır; yeniden girilmesi gerekir.
  const [sonTuketim, setSonTuketim] = useState<Date | null>(null);
  const [teslimBas, setTeslimBas] = useState<Date | null>(null);
  const [teslimBit, setTeslimBit] = useState<Date | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);

  const canliIndirim = indirimYuzdesi(sayi(eski), sayi(yeni));

  const fotoSec = async () => {
    const r = await galeridenSec();
    if (r.hata) return setHata(r.hata);
    if (r.asset) {
      setYeniFoto(r.asset);
      setFoto(r.asset.uri);
    }
  };

  useEffect(() => {
    navigation.setOptions({ title: kopya ? "Yeniden Yayınla" : "Yeni Ürün" });
  }, [kopya, navigation]);

  const kaydet = async () => {
    setHata(null);
    const o = sayi(eski);
    const n = sayi(yeni);
    const a = parseInt(adet, 10);
    const simdi = new Date();
    if (!ad.trim()) return setHata("Ürün adını gir.");
    if (!(o > 0) || !(n >= 0)) return setHata("Eski ve yeni fiyatı gir.");
    if (n > o) return setHata("Yeni fiyat eski fiyattan yüksek olamaz.");
    if (!(a >= 1)) return setHata("Adet en az 1 olmalı.");
    if (!sonTuketim || !teslimBas || !teslimBit) return setHata("Son tüketim ile teslim başlangıç ve bitiş saatlerini seç.");
    if (sonTuketim <= simdi || teslimBit <= simdi) return setHata("Geçmiş bir tarih seçemezsin. Süresi geçmiş ürün satılamaz.");
    if (teslimBas >= teslimBit) return setHata("Teslim başlangıcı bitişten önce olmalı.");
    if (teslimBit > sonTuketim) return setHata("Teslim saati son tüketim tarihinden sonra olamaz.");

    setYukleniyor(true);
    let fotoUrl: string | null = kopya?.photo_url ?? null;
    if (yeniFoto && session) {
      try {
        fotoUrl = await fotoYukle(session.user.id, yeniFoto, "urun");
      } catch (e: any) {
        setYukleniyor(false);
        return setHata(hataYaz(e?.message));
      }
    }
    const { error } = await supabase.from("products").insert({
      photo_url: fotoUrl,
      restaurant_id: dukkanId,
      name: ad.trim(),
      description: aciklama.trim() || null,
      old_price: o,
      new_price: n,
      quantity: a,
      expires_at: sonTuketim.toISOString(),
      pickup_start: teslimBas.toISOString(),
      pickup_end: teslimBit.toISOString(),
    });
    setYukleniyor(false);
    if (error) return setHata(hataYaz(error.message));
    navigation.goBack();
  };

  return (
    <Ekran baslikli>
      {kopya ? <Mesaj tur="bilgi" metin="Ürün bilgileri kopyalandı. Tarih ve saatleri yeniden girmelisin." /> : null}
      <Mesaj tur="hata" metin={hata} />

      <Pressable onPress={fotoSec} style={{ marginBottom: 16 }}>
        {foto ? (
          <View style={{ borderRadius: 22, overflow: "hidden" }}>
            <Image source={{ uri: foto }} style={{ height: 170, backgroundColor: colors.surfaceAlt }} />
            <View style={{ position: "absolute", bottom: 10, right: 10, flexDirection: "row", alignItems: "center", backgroundColor: "rgba(24,40,34,0.8)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 }}>
              <Ionicons name="camera" size={14} color="#FFFFFF" />
              <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 12, marginLeft: 5 }}>Değiştir</Text>
            </View>
          </View>
        ) : (
          <View
            style={{
              height: 124,
              borderRadius: 22,
              borderWidth: 1.5,
              borderStyle: "dashed",
              borderColor: colors.accent,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.accentSoft,
            }}
          >
            <Ionicons name="camera" size={28} color={colors.accent} />
            <Text style={{ color: colors.text, fontWeight: "800", marginTop: 6 }}>Ürün fotoğrafı ekle (isteğe bağlı)</Text>
          </View>
        )}
      </Pressable>

      <Kart>
        <Girdi label="Ürün adı" icon="fast-food-outline" placeholder="Örn. Günün Sürpriz Poğaça Paketi" value={ad} onChangeText={setAd} />
        <Girdi label="Açıklama (isteğe bağlı)" icon="document-text-outline" placeholder="İçindekiler veya kısa not" value={aciklama} onChangeText={setAciklama} multiline />
        <View style={{ flexDirection: "row" }}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Girdi label="Eski fiyat (₺)" icon="pricetag-outline" placeholder="120" value={eski} onChangeText={setEski} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Girdi label="Yeni fiyat (₺)" icon="sparkles-outline" placeholder="50" value={yeni} onChangeText={setYeni} keyboardType="decimal-pad" />
          </View>
        </View>
        {canliIndirim > 0 ? (
          <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: colors.primarySoft, padding: 10, borderRadius: 12, marginBottom: 14 }}>
            <Ionicons name="trending-down" size={18} color={colors.primary} />
            <Text style={{ color: colors.primaryDark, fontWeight: "800", fontSize: 13, marginLeft: 8 }}>
              %{canliIndirim} indirim · Müşteri {fiyatYazi(sayi(eski) - sayi(yeni))} tasarruf edecek
            </Text>
          </View>
        ) : null}
        <Girdi label="Adet" icon="layers-outline" placeholder="5" value={adet} onChangeText={setAdet} keyboardType="number-pad" />
      </Kart>

      <Kart>
        <Text style={{ color: colors.text, fontWeight: "800", fontSize: 15, marginBottom: 10 }}>Teslim ve Son Tüketim</Text>
        <ZamanSec label="Teslim başlangıcı" deger={teslimBas} onDeger={setTeslimBas} minimum={new Date()} />
        <ZamanSec label="Teslim bitişi" deger={teslimBit} onDeger={setTeslimBit} minimum={new Date()} />
        <ZamanSec label="Son tüketim tarihi" deger={sonTuketim} onDeger={setSonTuketim} minimum={new Date()} />
      </Kart>

      <Buton title="Ürünü yayınla" icon="rocket-outline" tur="vurgu" onPress={kaydet} yukleniyor={yukleniyor} />
    </Ekran>
  );
}

// ===================== KAMPANYA FORMU =====================
export function KampanyaFormScreen({ route, navigation }: FormProps<"KampanyaForm">) {
  const { dukkanId } = route.params;
  const [baslik, setBaslik] = useState("");
  const [aciklama, setAciklama] = useState("");
  const [bas, setBas] = useState<Date | null>(new Date());
  const [bit, setBit] = useState<Date | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title: "Yeni Kampanya" });
  }, [navigation]);

  const kaydet = async () => {
    setHata(null);
    if (!baslik.trim()) return setHata("Kampanya başlığını gir.");
    if (!bas || !bit) return setHata("Başlangıç ve bitiş zamanını seç.");
    if (bit <= bas) return setHata("Bitiş, başlangıçtan sonra olmalı.");
    if (bit <= new Date()) return setHata("Bitiş zamanı geçmişte olamaz.");
    setYukleniyor(true);
    const { error } = await supabase.from("campaigns").insert({
      restaurant_id: dukkanId,
      title: baslik.trim(),
      description: aciklama.trim() || null,
      starts_at: bas.toISOString(),
      ends_at: bit.toISOString(),
    });
    setYukleniyor(false);
    if (error) return setHata(hataYaz(error.message));
    navigation.goBack();
  };

  return (
    <Ekran baslikli>
      <Mesaj tur="hata" metin={hata} />
      <Kart>
        <Girdi label="Kampanya başlığı" icon="megaphone-outline" placeholder="Örn. Hafta sonu ekmek indirimi" value={baslik} onChangeText={setBaslik} />
        <Girdi label="Açıklama" icon="document-text-outline" placeholder="Kampanya detayları" value={aciklama} onChangeText={setAciklama} multiline />
        <ZamanSec label="Başlangıç" deger={bas} onDeger={setBas} />
        <ZamanSec label="Bitiş" deger={bit} onDeger={setBit} minimum={new Date()} />
      </Kart>
      <Buton title="Kampanyayı yayınla" icon="checkmark-circle-outline" tur="vurgu" onPress={kaydet} yukleniyor={yukleniyor} />
    </Ekran>
  );
}
