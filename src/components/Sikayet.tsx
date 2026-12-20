import React, { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { Buton, Girdi, Kart, Mesaj } from "./ui";
import { supabase } from "../lib/supabase";
import { useTheme } from "../theme/theme";

const NEDENLER = [
  "Ürün bozuk / son tüketimi geçmiş",
  "Fiyat ya da bilgi yanlış",
  "Hijyen sorunu",
  "Dükkân ürünü vermedi",
  "Diğer",
];

export type SikayetHedef = { restaurantId?: string; productId?: string; baslik: string };

export function SikayetModal({ hedef, onKapat }: { hedef: SikayetHedef | null; onKapat: () => void }) {
  const { colors } = useTheme();
  const [neden, setNeden] = useState<string | null>(null);
  const [not, setNot] = useState("");
  const [yukleniyor, setYukleniyor] = useState(false);
  const [sonuc, setSonuc] = useState<{ t: "hata" | "bilgi"; m: string } | null>(null);

  const kapat = () => {
    setNeden(null);
    setNot("");
    setSonuc(null);
    onKapat();
  };

  const gonder = async () => {
    if (!neden) return setSonuc({ t: "hata", m: "Bir neden seç." });
    if (!hedef) return;
    setYukleniyor(true);
    const { error } = await supabase.rpc("submit_report", {
      p_restaurant_id: hedef.restaurantId ?? null,
      p_product_id: hedef.productId ?? null,
      p_reason: not.trim() ? `${neden}: ${not.trim()}` : neden,
    });
    setYukleniyor(false);
    if (error) return setSonuc({ t: "hata", m: error.message.length < 140 ? error.message : "Şikâyet gönderilemedi." });
    setSonuc({ t: "bilgi", m: "Şikâyetin yöneticiye iletildi. Teşekkürler." });
  };

  const gonderildi = sonuc?.t === "bilgi";

  return (
    <Modal visible={!!hedef} transparent animationType="fade" onRequestClose={kapat}>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20 }}>
        <Kart>
          <Text style={{ color: colors.text, fontWeight: "800", fontSize: 17, marginBottom: 4 }}>Şikâyet et</Text>
          <Text style={{ color: colors.textMuted, marginBottom: 12 }}>{hedef?.baslik}</Text>
          <Mesaj tur={sonuc?.t ?? "bilgi"} metin={sonuc?.m ?? null} />
          {!gonderildi ? (
            <>
              <View style={{ flexDirection: "row", flexWrap: "wrap", marginBottom: 8 }}>
                {NEDENLER.map((n) => (
                  <Pressable
                    key={n}
                    onPress={() => setNeden(n)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 999,
                      marginRight: 8,
                      marginBottom: 8,
                      backgroundColor: neden === n ? colors.accent : colors.surfaceAlt,
                    }}
                  >
                    <Text style={{ color: neden === n ? colors.onAccent : colors.text, fontWeight: "700", fontSize: 12 }}>{n}</Text>
                  </Pressable>
                ))}
              </View>
              <Girdi label="Ek açıklama (isteğe bağlı)" value={not} onChangeText={setNot} multiline maxLength={300} />
              <Buton title="Gönder" tur="vurgu" onPress={gonder} yukleniyor={yukleniyor} />
            </>
          ) : null}
          <Buton title={gonderildi ? "Kapat" : "Vazgeç"} tur="ikincil" onPress={kapat} />
        </Kart>
      </View>
    </Modal>
  );
}
