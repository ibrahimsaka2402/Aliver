import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { supabase } from "../lib/supabase";
import { useAuth } from "./AuthContext";
import type { Bildirim } from "../types";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

type Ctx = {
  okunmamis: number;
  bildirimler: Bildirim[];
  yukle: () => Promise<void>;
  tumunuOkunduIsaretle: () => Promise<void>;
  okunduIsaretle: (id: string) => Promise<void>;
  izinIste: () => Promise<boolean>;
};

const NotifCtx = createContext<Ctx>({
  okunmamis: 0,
  bildirimler: [],
  yukle: async () => {},
  tumunuOkunduIsaretle: async () => {},
  okunduIsaretle: async () => {},
  izinIste: async () => false,
});

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { session, profil } = useAuth();
  const [bildirimler, setBildirimler] = useState<Bildirim[]>([]);

  const izinIste = useCallback(async () => {
    try {
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("default", {
          name: "Alıver Bildirimleri",
          importance: Notifications.AndroidImportance.HIGH,
        });
      }
      const { status: mevcut } = await Notifications.getPermissionsAsync();
      if (mevcut === "granted") return true;
      const { status } = await Notifications.requestPermissionsAsync();
      return status === "granted";
    } catch {
      return false;
    }
  }, []);

  const yukle = useCallback(async () => {
    if (!session) {
      setBildirimler([]);
      return;
    }
    const { data } = await supabase
      .from("notifications")
      .select("id,restaurant_id,product_id,title,body,is_read,created_at")
      .order("created_at", { ascending: false })
      .limit(50);
    setBildirimler((data ?? []) as Bildirim[]);
  }, [session]);

  const uid = session?.user.id;
  const rol = profil?.role;
  const izinli = profil?.notify_enabled;

  useEffect(() => {
    if (!uid || rol !== "kullanici") {
      setBildirimler([]);
      return;
    }
    yukle();
    if (izinli) {
      izinIste();
    }

    const kanal = supabase
      .channel(`bildirimler:${uid}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${uid}`,
        },
        async (payload) => {
          const yeni = payload.new as Bildirim;
          setBildirimler((onceki) => [yeni, ...onceki.filter((b) => b.id !== yeni.id)]);
          try {
            const { status } = await Notifications.getPermissionsAsync();
            if (status === "granted") {
              await Notifications.scheduleNotificationAsync({
                content: { title: yeni.title, body: yeni.body },
                trigger: null,
              });
            }
          } catch {
            // yerel bildirim desteklenmiyorsa sessizce geç
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(kanal);
    };
  }, [uid, rol, izinli, yukle, izinIste]);

  const tumunuOkunduIsaretle = useCallback(async () => {
    await supabase.rpc("mark_notifications_read");
    setBildirimler((o) => o.map((b) => ({ ...b, is_read: true })));
  }, []);

  const okunduIsaretle = useCallback(async (id: string) => {
    await supabase.from("notifications").update({ is_read: true }).eq("id", id);
    setBildirimler((o) => o.map((b) => (b.id === id ? { ...b, is_read: true } : b)));
  }, []);

  const okunmamis = bildirimler.filter((b) => !b.is_read).length;

  return (
    <NotifCtx.Provider value={{ okunmamis, bildirimler, yukle, tumunuOkunduIsaretle, okunduIsaretle, izinIste }}>
      {children}
    </NotifCtx.Provider>
  );
}

export const useNotifications = () => useContext(NotifCtx);
