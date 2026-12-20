import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type Palette = {
  bg: string;
  surface: string;
  surfaceAlt: string;
  headerBg: string;
  headerText: string;
  headerMuted: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  onPrimary: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  cream: string;
  text: string;
  textMuted: string;
  border: string;
  shadow: string;
  danger: string;
  dangerSoft: string;
  success: string;
  isDark: boolean;
};

// Logo yeşili (#348870) + sıcak krem (#FAF5E4) + canlı turuncu vurgu (#F28C28)
export const lightPalette: Palette = {
  bg: "#F6F9F7",
  surface: "#FFFFFF",
  surfaceAlt: "#EEF4F0",
  headerBg: "#348870",
  headerText: "#FFFFFF",
  headerMuted: "#D7EFE7",
  primary: "#348870",
  primaryDark: "#236250",
  primarySoft: "#E2F4EE",
  onPrimary: "#FFFFFF",
  accent: "#F28C28",
  accentSoft: "#FFF0DF",
  onAccent: "#FFFFFF",
  cream: "#FAF5E4",
  text: "#182822",
  textMuted: "#687C74",
  border: "#E2ECE7",
  shadow: "#15382C",
  danger: "#D63B3B",
  dangerSoft: "#FCE8E8",
  success: "#2E8B67",
  isDark: false,
};

export const darkPalette: Palette = {
  bg: "#0E1714",
  surface: "#16241F",
  surfaceAlt: "#1E3029",
  headerBg: "#1A4236",
  headerText: "#F2FAF7",
  headerMuted: "#9ECAB9",
  primary: "#4CC19C",
  primaryDark: "#70D4B4",
  primarySoft: "#1B3A30",
  onPrimary: "#081712",
  accent: "#FFA245",
  accentSoft: "#3B2915",
  onAccent: "#1B0E02",
  cream: "#263831",
  text: "#EDF6F2",
  textMuted: "#95ADA3",
  border: "#253932",
  shadow: "#000000",
  danger: "#F26D6D",
  dangerSoft: "#3A1C1C",
  success: "#4CC19C",
  isDark: true,
};

export type ThemeMode = "sistem" | "acik" | "koyu";

type Ctx = { colors: Palette; mode: ThemeMode; setMode: (m: ThemeMode) => void };
const ThemeCtx = createContext<Ctx>({ colors: lightPalette, mode: "sistem", setMode: () => {} });
const KEY = "aliver_tema";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("sistem");

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => {
      if (v === "acik" || v === "koyu" || v === "sistem") setModeState(v);
    });
  }, []);

  const setMode = (m: ThemeMode) => {
    setModeState(m);
    AsyncStorage.setItem(KEY, m);
  };

  const colors = useMemo(() => {
    const dark = mode === "koyu" || (mode === "sistem" && system === "dark");
    return dark ? darkPalette : lightPalette;
  }, [mode, system]);

  return <ThemeCtx.Provider value={{ colors, mode, setMode }}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);
