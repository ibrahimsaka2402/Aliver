import React, { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Image, Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { Buton, Ekran, Girdi, Kart, Mesaj, YesilBanner } from "../components/ui";
import { supabase } from "../lib/supabase";
import { useTheme } from "../theme/theme";
import { AdminDukkan, DURUM_ADI, DukkanDurum, Sikayet, kategoriBilgi, tarihSaatYazi } from "../types";

type Filtre = DukkanDurum | "tumu";

const FILTRELER: { id: Filtre; ad: string }[] = [
  { id: "beklemede", ad: "Bekleyenler" },
  { id: "onayli", ad: "Onaylı" },
  { id: "reddedildi", ad: "Reddedilen" },
  { id: "tumu", ad: "Tümü" },
];

export function AdminPanel() {
  const { colors } = useTheme();
  const [filtre, setFiltre] = useState<Filtre>("beklemede");
  const [liste, setListe] = useState<AdminDukkan[] | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [islemId, setIslemId] = useState<string | null>(null);

  const [redHedef, setRedHedef] = useState<AdminDukkan | null>(null);
  const [redNot, setRedNot] = useState("");

  const yukle = useCallback(async () => {
    setHata(null);
    const { data, error } = await supabase.rpc("admin_restaurants", {
      p_status: filtre === "tumu" ? null : filtre,
    });
    if (error) {
      setHata("Dükkânlar yüklenemedi. 003_esnaf_admin.sql çalıştırıldı mı?");
      setListe([]);
    } else {
      setListe((data ?? []) as AdminDukkan[]);
    }
  }, [filtre]);

  useFocusEffect(
    useCallback(() => {
      yukle();
    }, [yukle])
  );

  const durumGuncelle = async (id: string, status: DukkanDurum, note: string | null) => {
    setIslemId(id);
    setHata(null);
    const { error } = await supabase
      .from("restaurants")
      .update({ status, review_note: note })
      .eq("id", id);
    setIslemId(null);
    if (error) {
      setHata(error.message);
    } else {
      await yukle();
    }
  };

  const reddetOnayla = async () => {
    if (!redHedef) return;
    const hedef = redHedef;
    const not = redNot.trim() || null;
    setRedHedef(null);
    setRedNot("");
    await durumGuncelle(hedef.id, "reddedildi", not);
  };

  return (
    <Ekran
      onYenile={yukle}
      ustBanner={
        <YesilBanner
          baslik="Yönetici Paneli"
          alt="Esnaf başvurularını incele, onayla veya not ile reddet."
        />
      }
    >
      <Mesaj tur="hata" metin={hata} />

      <View style={{ flexDirection: "row", flexWrap: "wrap", marginBottom: 14 }}>
        {FILTRELER.map((f) => {
          const secili = filtre === f.id;
          return (
            <Pressable
              key={f.id}
              onPress={() => setFiltre(f.id)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 999,
                marginRight: 8,
                marginBottom: 8,
                backgroundColor: secili ? colors.primary : colors.surface,
                borderWidth: 1,
                borderColor: secili ? colors.primary : colors.border,
              }}
            >
              <Text style={{ color: secili ? colors.onPrimary : colors.text, fontWeight: "700", fontSize: 13 }}>{f.ad}</Text>
            </Pressable>
          );
        })}
      </View>

      {liste === null ? <ActivityIndicator color={colors.primary} style={{ marginTop: 30 }} /> : null}
      {liste?.length === 0 ? (
        <Kart>
          <Text style={{ color: colors.textMuted, textAlign: "center" }}>Bu filtrede dükkân bulunmuyor.</Text>
        </Kart>
      ) : null}

      {liste?.map((d) => {
        const kat = kategoriBilgi(d.category);
        const durumRenk =
          d.status === "onayli" ? colors.success : d.status === "reddedildi" ? colors.danger : colors.accent;
        const yukleniyor = islemId === d.id;

        return (
          <Kart key={d.id}>
            {d.photo_url ? (
              <Image
                source={{ uri: d.photo_url }}
                style={{ height: 140, borderRadius: 14, marginBottom: 12, backgroundColor: colors.surfaceAlt }}
              />
            ) : null}
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  backgroundColor: colors.primarySoft,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name={kat.icon} size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}>{d.name}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                  {kat.ad} · Esnaf: {d.owner_name || "İsimsiz"}
                </Text>
              </View>
              <View style={{ backgroundColor: colors.surfaceAlt, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                <Text style={{ color: durumRenk, fontWeight: "800", fontSize: 11 }}>{DURUM_ADI[d.status]}</Text>
              </View>
            </View>

            {d.description ? <Text style={{ color: colors.text, marginTop: 10 }}>{d.description}</Text> : null}
            {d.address ? (
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 6 }}>Adres: {d.address}</Text>
            ) : null}
            {d.phone ? <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>Tel: {d.phone}</Text> : null}
            <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 4 }}>
              Konum: {d.lat.toFixed(4)}, {d.lng.toFixed(4)} · {tarihSaatYazi(d.created_at)}
            </Text>

            {d.review_note ? (
              <Text style={{ color: colors.danger, fontSize: 12, marginTop: 6 }}>Not: {d.review_note}</Text>
            ) : null}

            <View style={{ flexDirection: "row", marginTop: 12 }}>
              {d.status !== "onayli" ? (
                <View style={{ flex: 1, marginRight: d.status !== "reddedildi" ? 8 : 0 }}>
                  <Buton
                    title="Onayla"
                    icon="checkmark-circle-outline"
                    yukleniyor={yukleniyor}
                    onPress={() => durumGuncelle(d.id, "onayli", null)}
                  />
                </View>
              ) : null}
              {d.status !== "reddedildi" ? (
                <View style={{ flex: 1 }}>
                  <Buton
                    title="Reddet"
                    icon="close-circle-outline"
                    tur="tehlike"
                    yukleniyor={yukleniyor}
                    onPress={() => {
                      setRedHedef(d);
                      setRedNot(d.review_note ?? "");
                    }}
                  />
                </View>
              ) : null}
            </View>
          </Kart>
        );
      })}

      <Modal visible={!!redHedef} transparent animationType="fade" onRequestClose={() => setRedHedef(null)}>
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.5)",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <Kart>
            <Text style={{ color: colors.text, fontWeight: "800", fontSize: 17, marginBottom: 6 }}>
              Dükkânı reddet
            </Text>
            <Text style={{ color: colors.textMuted, marginBottom: 12 }}>
              {redHedef?.name} için esnafa gösterilecek bir neden yazabilirsin (isteğe bağlı).
            </Text>
            <Girdi label="Reddetme notu" value={redNot} onChangeText={setRedNot} multiline />
            <Buton title="Reddet" tur="tehlike" onPress={reddetOnayla} />
            <Buton title="Vazgeç" tur="ikincil" onPress={() => setRedHedef(null)} />
          </Kart>
        </View>
      </Modal>
    </Ekran>
  );
}

// ===================== ŞİKÂYETLER =====================
type SFiltre = "acik" | "incelendi" | "kapandi";
const SFILTRELER: { id: SFiltre; ad: string }[] = [
  { id: "acik", ad: "Açık" },
  { id: "incelendi", ad: "İncelendi" },
  { id: "kapandi", ad: "Kapandı" },
];

export function AdminSikayetler() {
  const { colors } = useTheme();
  const [filtre, setFiltre] = useState<SFiltre>("acik");
  const [liste, setListe] = useState<Sikayet[] | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [islemId, setIslemId] = useState<string | null>(null);

  const yukle = useCallback(async () => {
    const { data, error } = await supabase.rpc("admin_reports", { p_status: filtre });
    setHata(error ? "Şikâyetler yüklenemedi. 005_rezervasyon_sikayet.sql çalıştırıldı mı?" : null);
    setListe((data ?? []) as Sikayet[]);
  }, [filtre]);

  useFocusEffect(
    useCallback(() => {
      yukle();
    }, [yukle])
  );

  const durumDegistir = async (id: string, status: SFiltre) => {
    setIslemId(id);
    const { error } = await supabase.from("reports").update({ status }).eq("id", id);
    setIslemId(null);
    if (error) setHata(error.message);
    yukle();
  };

  const urunuKaldir = async (s: Sikayet) => {
    if (!s.product_id) return;
    setIslemId(s.id);
    const { error } = await supabase.rpc("admin_remove_product", { p_id: s.product_id });
    setIslemId(null);
    if (error) setHata(error.message);
    yukle();
  };

  const dukkaniAskiyaAl = (s: Sikayet) => {
    if (!s.restaurant_id) return;
    Alert.alert(
      "Dükkânı yayından kaldır",
      `"${s.restaurant_name ?? "Bu dükkân"}" haritadan kaldırılsın ve reddedildi durumuna çekilsin mi?`,
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Yayından kaldır",
          style: "destructive",
          onPress: async () => {
            setIslemId(s.id);
            const { error } = await supabase.rpc("admin_suspend_restaurant", {
              p_id: s.restaurant_id,
              p_note: `Şikâyet incelemesi: ${s.reason}`,
            });
            setIslemId(null);
            if (error) setHata(error.message);
            yukle();
          },
        },
      ]
    );
  };

  return (
    <Ekran
      onYenile={yukle}
      ustBanner={
        <YesilBanner
          baslik="Şikâyetler"
          alt="Kullanıcılardan gelen dükkân ve ürün şikâyetleri."
        />
      }
    >
      <Mesaj tur="hata" metin={hata} />
      <View style={{ flexDirection: "row", marginBottom: 14 }}>
        {SFILTRELER.map((f) => {
          const secili = filtre === f.id;
          return (
            <Pressable
              key={f.id}
              onPress={() => setFiltre(f.id)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 999,
                marginRight: 8,
                backgroundColor: secili ? colors.primary : colors.surface,
                borderWidth: 1,
                borderColor: secili ? colors.primary : colors.border,
              }}
            >
              <Text style={{ color: secili ? colors.onPrimary : colors.text, fontWeight: "700", fontSize: 13 }}>{f.ad}</Text>
            </Pressable>
          );
        })}
      </View>

      {liste === null ? <ActivityIndicator color={colors.primary} style={{ marginTop: 30 }} /> : null}
      {liste?.length === 0 ? (
        <Kart>
          <Text style={{ color: colors.textMuted, textAlign: "center" }}>Bu durumda şikâyet yok.</Text>
        </Kart>
      ) : null}

      {liste?.map((s) => (
        <Kart key={s.id}>
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 6 }}>
            <Ionicons name={s.product_id ? "pricetag-outline" : "storefront-outline"} size={18} color={colors.accent} />
            <Text style={{ color: colors.text, fontWeight: "800", marginLeft: 8, flex: 1 }}>
              {s.product_name ? `${s.product_name} · ` : ""}
              {s.restaurant_name ?? "Dükkân"}
            </Text>
          </View>
          <Text style={{ color: colors.text }}>{s.reason}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 6 }}>
            Şikâyet eden: {s.reporter_name || "Kullanıcı"} · {tarihSaatYazi(s.created_at)}
          </Text>
          <View style={{ marginTop: 10 }}>
            {s.product_id && s.product_active ? (
              <Buton title="Ürünü yayından kaldır" tur="tehlike" yukleniyor={islemId === s.id} onPress={() => urunuKaldir(s)} />
            ) : null}
            {s.restaurant_id && s.status !== "kapandi" ? (
              <Buton title="Dükkânı yayından kaldır" tur="tehlike" yukleniyor={islemId === s.id} onPress={() => dukkaniAskiyaAl(s)} />
            ) : null}
            {s.status === "acik" ? (
              <Buton title="İncelendi olarak işaretle" tur="ikincil" onPress={() => durumDegistir(s.id, "incelendi")} />
            ) : null}
            {s.status !== "kapandi" ? <Buton title="Kapat" onPress={() => durumDegistir(s.id, "kapandi")} /> : null}
          </View>
        </Kart>
      ))}
    </Ekran>
  );
}