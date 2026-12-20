import React, { useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type MapView from "react-native-maps";
import { useTheme } from "../theme/theme";
import { adresBul, Bulunan } from "../lib/geocode";

// ---------- Yüzen modern adres arama çubuğu ----------
export function AdresAra({
  onBulundu,
  style,
  placeholder = "Adres veya semt ara (örn. Kadıköy Moda)",
}: {
  onBulundu: (b: Bulunan) => void;
  style?: ViewStyle;
  placeholder?: string;
}) {
  const { colors } = useTheme();
  const [metin, setMetin] = useState("");
  const [araniyor, setAraniyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);

  const ara = async () => {
    if (metin.trim().length < 3) return setHata("En az 3 harf yaz.");
    setAraniyor(true);
    setHata(null);
    const b = await adresBul(metin);
    setAraniyor(false);
    if (!b) return setHata("Adres bulunamadı. Mahalle ve ilçe ekleyerek tekrar dene.");
    onBulundu(b);
  };

  return (
    <View style={style}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          height: 50,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          paddingLeft: 16,
          paddingRight: 5,
          shadowColor: colors.shadow,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: colors.isDark ? 0.35 : 0.12,
          shadowRadius: 10,
          elevation: 5,
        }}
      >
        <Ionicons name="search" size={19} color={colors.primary} />
        <TextInput
          value={metin}
          onChangeText={(t) => {
            setMetin(t);
            setHata(null);
          }}
          onSubmitEditing={ara}
          returnKeyType="search"
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          style={{ flex: 1, color: colors.text, marginLeft: 10, fontSize: 14 }}
        />
        {metin.length > 0 ? (
          <Pressable onPress={() => setMetin("")} hitSlop={8} style={{ paddingHorizontal: 6 }}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
        <Pressable
          onPress={ara}
          disabled={araniyor}
          style={{
            height: 40,
            paddingHorizontal: 16,
            borderRadius: 999,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.primary,
          }}
        >
          {araniyor ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <Text style={{ color: colors.onPrimary, fontWeight: "800", fontSize: 13 }}>Git</Text>
          )}
        </Pressable>
      </View>
      {hata ? (
        <View style={{ marginTop: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.dangerSoft }}>
          <Text style={{ color: colors.danger, fontSize: 12, fontWeight: "600" }}>{hata}</Text>
        </View>
      ) : null}
    </View>
  );
}

// ---------- Yakınlaştır / uzaklaştır düğmeleri ----------
export function ZoomDugmeleri({ harita }: { harita: React.RefObject<MapView | null> }) {
  const { colors } = useTheme();
  const degis = async (d: number) => {
    const c = await harita.current?.getCamera();
    if (!c) return;
    harita.current?.animateCamera({ zoom: Math.max(2, Math.min(20, (c.zoom ?? 14) + d)) }, { duration: 200 });
  };
  const dugme = (icon: "add" | "remove", d: number) => (
    <Pressable
      onPress={() => degis(d)}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 8,
        opacity: pressed ? 0.8 : 1,
        shadowColor: colors.shadow,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: colors.isDark ? 0.35 : 0.14,
        shadowRadius: 6,
        elevation: 4,
      })}
    >
      <Ionicons name={icon} size={22} color={colors.primary} />
    </Pressable>
  );
  return (
    <View>
      {dugme("add", 1)}
      {dugme("remove", -1)}
    </View>
  );
}
