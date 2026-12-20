import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../theme/theme";

export function Ekran({
  children,
  scroll = true,
  baslikli = false,
  onYenile,
  ustBanner,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  baslikli?: boolean;
  onYenile?: () => Promise<void> | void;
  ustBanner?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const [yenileniyor, setYenileniyor] = useState(false);

  const yenile = async () => {
    if (!onYenile) return;
    setYenileniyor(true);
    try {
      await onYenile();
    } finally {
      setYenileniyor(false);
    }
  };

  if (ustBanner) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          {scroll ? (
            <ScrollView
              contentContainerStyle={{ flexGrow: 1, paddingBottom: 36 }}
              keyboardShouldPersistTaps="handled"
              refreshControl={
                onYenile ? (
                  <RefreshControl refreshing={yenileniyor} onRefresh={yenile} tintColor={colors.primary} colors={[colors.primary]} />
                ) : undefined
              }
            >
              {ustBanner}
              <View style={s.scroll}>{children}</View>
            </ScrollView>
          ) : (
            <View style={{ flex: 1 }}>
              {ustBanner}
              <View style={[s.scroll, { flex: 1 }]}>{children}</View>
            </View>
          )}
        </KeyboardAvoidingView>
      </View>
    );
  }

  const icerik = scroll ? (
    <ScrollView
      contentContainerStyle={s.scroll}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onYenile ? (
          <RefreshControl refreshing={yenileniyor} onRefresh={yenile} tintColor={colors.primary} colors={[colors.primary]} />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  ) : (
    <View style={s.scroll}>{children}</View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={baslikli ? ["left", "right", "bottom"] : ["top", "left", "right"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {icerik}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// Referans görseldeki kıvrımlı yeşil üst banner
export function YesilBanner({
  baslik,
  alt,
  sag,
  renk,
  children,
}: {
  baslik: string;
  alt?: string;
  sag?: React.ReactNode;
  renk?: "primary" | "accent";
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bg = renk === "accent" ? (colors.isDark ? "#4A2E10" : "#E67E22") : colors.headerBg;
  return (
    <View
      style={{
        backgroundColor: bg,
        paddingTop: insets.top + 14,
        paddingHorizontal: 20,
        paddingBottom: 22,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        shadowColor: colors.shadow,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: colors.isDark ? 0.35 : 0.14,
        shadowRadius: 12,
        elevation: 6,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.headerText, fontSize: 24, fontWeight: "900", letterSpacing: -0.3 }}>{baslik}</Text>
          {alt ? <Text style={{ color: colors.headerMuted, fontSize: 13, marginTop: 4, lineHeight: 18 }}>{alt}</Text> : null}
        </View>
        {sag}
      </View>
      {children ? <View style={{ marginTop: 14 }}>{children}</View> : null}
    </View>
  );
}

export function Baslik({ children, alt, ortali }: { children: string; alt?: string; ortali?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ marginBottom: 20, alignItems: ortali ? "center" : "flex-start" }}>
      <Text style={[s.baslik, { color: colors.text, textAlign: ortali ? "center" : "left" }]}>{children}</Text>
      {alt ? <Text style={[s.alt, { color: colors.textMuted, textAlign: ortali ? "center" : "left" }]}>{alt}</Text> : null}
    </View>
  );
}

export function Kart({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        s.kart,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          shadowColor: colors.shadow,
          shadowOpacity: colors.isDark ? 0.25 : 0.07,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

type BtnProps = {
  title: string;
  onPress: () => void;
  tur?: "birincil" | "vurgu" | "ikincil" | "vurguCerceve" | "tehlike";
  yukleniyor?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  kucuk?: boolean;
};

export function Buton({ title, onPress, tur = "birincil", yukleniyor, icon, disabled, kucuk }: BtnProps) {
  const { colors } = useTheme();
  const map = {
    birincil: { bg: colors.primary, fg: colors.onPrimary, border: colors.primary, golge: true },
    vurgu: { bg: colors.accent, fg: colors.onAccent, border: colors.accent, golge: true },
    ikincil: { bg: colors.surface, fg: colors.primary, border: colors.primary, golge: false },
    vurguCerceve: { bg: colors.surface, fg: colors.accent, border: colors.accent, golge: false },
    tehlike: { bg: colors.dangerSoft, fg: colors.danger, border: colors.danger, golge: false },
  }[tur];

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || yukleniyor}
      style={({ pressed }) => [
        s.buton,
        kucuk && { height: 42, paddingHorizontal: 14 },
        {
          backgroundColor: map.bg,
          borderColor: map.border,
          opacity: disabled ? 0.5 : pressed ? 0.86 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
        map.golge && {
          shadowColor: map.bg,
          shadowOffset: { width: 0, height: 5 },
          shadowOpacity: colors.isDark ? 0.3 : 0.25,
          shadowRadius: 10,
          elevation: 4,
        },
      ]}
    >
      {yukleniyor ? (
        <ActivityIndicator color={map.fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={kucuk ? 16 : 18} color={map.fg} style={{ marginRight: 8 }} /> : null}
          <Text style={[s.butonYazi, kucuk && { fontSize: 13 }, { color: map.fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Girdi({
  label,
  sifre,
  icon,
  ...props
}: TextInputProps & { label: string; sifre?: boolean; icon?: keyof typeof Ionicons.glyphMap }) {
  const { colors } = useTheme();
  const [goster, setGoster] = useState(false);
  const [odak, setOdak] = useState(false);

  return (
    <View style={{ marginBottom: 15 }}>
      <Text style={[s.etiket, { color: colors.text }]}>{label}</Text>
      <View
        style={[
          s.girdiKutu,
          {
            backgroundColor: colors.surface,
            borderColor: odak ? colors.primary : colors.border,
            minHeight: props.multiline ? 76 : 52,
            alignItems: props.multiline ? "flex-start" : "center",
            paddingVertical: props.multiline ? 12 : 0,
          },
        ]}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={19}
            color={odak ? colors.primary : colors.textMuted}
            style={{ marginRight: 10, marginTop: props.multiline ? 2 : 0 }}
          />
        ) : null}
        <TextInput
          {...props}
          secureTextEntry={sifre && !goster}
          onFocus={(e) => {
            setOdak(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setOdak(false);
            props.onBlur?.(e);
          }}
          placeholderTextColor={colors.textMuted}
          style={[s.girdi, { color: colors.text }]}
        />
        {sifre ? (
          <Pressable onPress={() => setGoster(!goster)} hitSlop={10}>
            <Ionicons name={goster ? "eye-off-outline" : "eye-outline"} size={20} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function Mesaj({ metin, tur }: { metin: string | null; tur: "hata" | "bilgi" }) {
  const { colors } = useTheme();
  if (!metin) return null;
  const bg = tur === "hata" ? colors.dangerSoft : colors.primarySoft;
  const fg = tur === "hata" ? colors.danger : colors.primaryDark;
  return (
    <View style={[s.mesaj, { backgroundColor: bg, borderColor: tur === "hata" ? colors.danger : colors.primary }]}>
      <Ionicons name={tur === "hata" ? "alert-circle" : "checkmark-circle"} size={18} color={fg} />
      <Text style={{ color: fg, marginLeft: 8, flex: 1, fontSize: 13, fontWeight: "600", lineHeight: 18 }}>{metin}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 18, paddingBottom: 38, flexGrow: 1 },
  baslik: { fontSize: 26, fontWeight: "900", letterSpacing: -0.4 },
  alt: { fontSize: 14, marginTop: 5, lineHeight: 20 },
  kart: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 3,
  },
  buton: {
    height: 52,
    borderRadius: 999,
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
    paddingHorizontal: 20,
  },
  butonYazi: { fontSize: 15, fontWeight: "800", letterSpacing: 0.1 },
  etiket: { fontSize: 12, fontWeight: "700", marginBottom: 6, marginLeft: 2 },
  girdiKutu: {
    flexDirection: "row",
    borderWidth: 1.5,
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  girdi: { flex: 1, fontSize: 15 },
  mesaj: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
});
