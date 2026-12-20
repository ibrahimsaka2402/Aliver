import React from "react";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../theme/theme";

export function sifreKontrol(s: string) {
  const uzunluk = s.length >= 8;
  const buyuk = /[A-ZÇĞİÖŞÜ]/.test(s);
  const kucuk = /[a-zçğıöşü]/.test(s);
  const rakam = /[0-9]/.test(s);
  const puan = [uzunluk, buyuk, kucuk, rakam].filter(Boolean).length;
  const gecerli = puan === 4;

  let hata: string | null = null;
  if (!uzunluk) hata = "Şifre en az 8 karakter olmalı.";
  else if (!buyuk) hata = "Şifre en az 1 büyük harf içermeli.";
  else if (!kucuk) hata = "Şifre en az 1 küçük harf içermeli.";
  else if (!rakam) hata = "Şifre en az 1 rakam içermeli.";

  return { uzunluk, buyuk, kucuk, rakam, puan, gecerli, hata };
}

export function SifreGucu({ sifre }: { sifre: string }) {
  const { colors } = useTheme();
  if (!sifre) return null;

  const k = sifreKontrol(sifre);
  const etiket = k.puan <= 1 ? "Zayıf" : k.puan === 2 ? "Orta" : k.puan === 3 ? "İyi" : "Güçlü";
  const renk = k.puan <= 1 ? colors.danger : k.puan === 2 ? colors.accent : k.puan === 3 ? colors.accent : colors.primary;

  const maddeler = [
    { ok: k.uzunluk, ad: "En az 8 karakter" },
    { ok: k.buyuk, ad: "Büyük harf (A-Z)" },
    { ok: k.kucuk, ad: "Küçük harf (a-z)" },
    { ok: k.rakam, ad: "Rakam (0-9)" },
  ];

  return (
    <View style={{ marginTop: -6, marginBottom: 14, padding: 12, borderRadius: 14, backgroundColor: colors.surfaceAlt }}>
      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
        <View style={{ flex: 1, flexDirection: "row", marginRight: 10 }}>
          {[1, 2, 3, 4].map((i) => (
            <View
              key={i}
              style={{
                flex: 1,
                height: 5,
                borderRadius: 3,
                marginRight: i < 4 ? 5 : 0,
                backgroundColor: i <= k.puan ? renk : colors.border,
              }}
            />
          ))}
        </View>
        <Text style={{ color: renk, fontWeight: "800", fontSize: 12 }}>{etiket}</Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {maddeler.map((m) => (
          <View key={m.ad} style={{ width: "50%", flexDirection: "row", alignItems: "center", marginTop: 4 }}>
            <Ionicons
              name={m.ok ? "checkmark-circle" : "ellipse-outline"}
              size={14}
              color={m.ok ? colors.primary : colors.textMuted}
            />
            <Text style={{ color: m.ok ? colors.text : colors.textMuted, fontSize: 11.5, marginLeft: 5, fontWeight: m.ok ? "700" : "400" }}>
              {m.ad}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
