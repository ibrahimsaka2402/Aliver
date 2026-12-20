import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import * as Linking from "expo-linking";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";

export type Rol = "kullanici" | "esnaf" | "admin";

export type Profil = {
  id: string;
  role: Rol;
  full_name: string;
  phone: string | null;
  notify_enabled: boolean;
  notify_new_product: boolean;
  default_lat: number | null;
  default_lng: number | null;
  default_radius_km: number;
};

type Ctx = {
  session: Session | null;
  profil: Profil | null;
  yukleniyor: boolean;
  sifreYenileniyor: boolean;
  profilDenendi: boolean;
  profilYenidenDene: () => void;
  girisYap: (email: string, sifre: string) => Promise<string | null>;
  kayitOl: (email: string, sifre: string, ad: string, rol: "kullanici" | "esnaf") => Promise<string | null>;
  sifreSifirlamaMaili: (email: string) => Promise<string | null>;
  yeniSifreBelirle: (sifre: string) => Promise<string | null>;
  cikisYap: () => Promise<void>;
  profilGuncelle: (alanlar: Partial<Omit<Profil, "id" | "role">>) => Promise<string | null>;
  hesapSil: () => Promise<string | null>;
};

const AuthCtx = createContext<Ctx>(null as unknown as Ctx);

export function hataMetni(mesaj: string): string {
  const m = mesaj.toLowerCase();
  if (m.includes("invalid login")) return "E-posta veya şifre hatalı.";
  if (m.includes("already registered")) return "Bu e-posta zaten kayıtlı.";
  if (m.includes("email not confirmed")) return "E-postanı doğrulaman gerekiyor. Gelen kutunu kontrol et.";
  if (m.includes("password should be")) return "Şifre en az 6 karakter olmalı.";
  if (m.includes("rate limit")) return "Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.";
  if (!process.env.EXPO_PUBLIC_SUPABASE_URL) return "Supabase ayarı okunamadı. Expo'yu 'npx expo start -c' ile yeniden başlat.";
  if (m.includes("network") || m.includes("fetch")) return `Sunucuya ulaşılamadı (${mesaj}). İnternet bağlantını kontrol et.`;
  return `Bir sorun oluştu: ${mesaj}`;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profil, setProfil] = useState<Profil | null>(null);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [sifreYenileniyor, setSifreYenileniyor] = useState(false);
  const [profilDenendi, setProfilDenendi] = useState(false);

  const profilYukle = useCallback(async (uid: string | undefined) => {
    if (!uid) {
      setProfil(null);
      return;
    }
    setProfilDenendi(false);
    const { data } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
    setProfil((data as Profil) ?? null);
    setProfilDenendi(true);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await profilYukle(data.session?.user.id);
      setYukleniyor(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((olay, s) => {
      setSession(s);
      if (olay === "PASSWORD_RECOVERY") setSifreYenileniyor(true);
      // Supabase çağrısını callback içinde beklememek için erteliyoruz.
      setTimeout(() => profilYukle(s?.user.id), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [profilYukle]);

  // Şifre sıfırlama bağlantısı uygulamayı açtığında oturumu kur.
  useEffect(() => {
    const isle = async (url: string | null) => {
      if (!url || !url.includes("access_token")) return;
      const parca = url.split("#")[1] ?? url.split("?")[1] ?? "";
      const p = new URLSearchParams(parca);
      const access_token = p.get("access_token");
      const refresh_token = p.get("refresh_token");
      if (access_token && refresh_token && p.get("type") === "recovery") {
        await supabase.auth.setSession({ access_token, refresh_token });
        setSifreYenileniyor(true);
      }
    };
    Linking.getInitialURL().then(isle);
    const sub = Linking.addEventListener("url", (e) => isle(e.url));
    return () => sub.remove();
  }, []);

  const value: Ctx = {
    session,
    profil,
    yukleniyor,
    sifreYenileniyor,
    profilDenendi,
    profilYenidenDene: () => profilYukle(session?.user.id),
    girisYap: async (email, sifre) => {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: sifre });
      return error ? hataMetni(error.message) : null;
    },
    kayitOl: async (email, sifre, ad, rol) => {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password: sifre,
        options: { data: { full_name: ad.trim(), role: rol } },
      });
      if (error) return hataMetni(error.message);
      if (!data.session) return "Kayıt oluşturuldu. E-postana gelen bağlantıyla hesabını doğrula, sonra giriş yap.";
      return null;
    },
    sifreSifirlamaMaili: async (email) => {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: Linking.createURL("sifre-yenile"),
      });
      return error ? hataMetni(error.message) : null;
    },
    yeniSifreBelirle: async (sifre) => {
      const { error } = await supabase.auth.updateUser({ password: sifre });
      if (error) return hataMetni(error.message);
      setSifreYenileniyor(false);
      return null;
    },
    cikisYap: async () => {
      setSifreYenileniyor(false);
      await supabase.auth.signOut();
    },
    profilGuncelle: async (alanlar) => {
      if (!session) return "Oturum bulunamadı.";
      const { error } = await supabase.from("profiles").update(alanlar).eq("id", session.user.id);
      if (error) return hataMetni(error.message);
      await profilYukle(session.user.id);
      return null;
    },
    hesapSil: async () => {
      const { error } = await supabase.rpc("delete_my_account");
      if (error) return hataMetni(error.message);
      await supabase.auth.signOut();
      return null;
    },
  };

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
