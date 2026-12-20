import React, { useRef, useState } from "react";
import { Modal, Platform, Pressable, Text, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "../theme/theme";
import { Buton } from "./ui";
import { AdresAra, ZoomDugmeleri } from "./HaritaAraclari";
import { tarihSaatYazi } from "../types";

// ---------- Tarih + saat seçici ----------
export function ZamanSec({ label, deger, onDeger, minimum }: { label: string; deger: Date | null; onDeger: (d: Date) => void; minimum?: Date }) {
  const { colors } = useTheme();
  const [iosAcik, setIosAcik] = useState(false);

  const ac = () => {
    const baslangic = deger ?? minimum ?? new Date();
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: baslangic,
        mode: "date",
        minimumDate: minimum,
        onChange: (e, tarih) => {
          if (e.type !== "set" || !tarih) return;
          DateTimePickerAndroid.open({
            value: tarih,
            mode: "time",
            is24Hour: true,
            onChange: (e2, saat) => {
              if (e2.type !== "set" || !saat) return;
              const son = new Date(tarih);
              son.setHours(saat.getHours(), saat.getMinutes(), 0, 0);
              onDeger(son);
            },
          });
        },
      });
    } else {
      setIosAcik(!iosAcik);
    }
  };

  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: "600", marginBottom: 6 }}>{label}</Text>
      <Pressable
        onPress={ac}
        style={{
          flexDirection: "row",
          alignItems: "center",
          height: 50,
          borderRadius: 14,
          borderWidth: 1.5,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          paddingHorizontal: 14,
        }}
      >
        <Ionicons name="calendar-outline" size={20} color={colors.primary} />
        <Text style={{ marginLeft: 10, color: deger ? colors.text : colors.textMuted, fontSize: 15 }}>
          {deger ? tarihSaatYazi(deger.toISOString()) : "Tarih ve saat seç"}
        </Text>
      </Pressable>
      {Platform.OS === "ios" && iosAcik ? (
        <DateTimePicker value={deger ?? minimum ?? new Date()} mode="datetime" minimumDate={minimum} onChange={(_, d) => d && onDeger(d)} />
      ) : null}
    </View>
  );
}

// ---------- Haritadan konum seçici ----------
export type Nokta = { lat: number; lng: number };

export function KonumSecici({
  deger,
  onDeger,
  label = "Dükkân konumu",
  baslik = "Dükkânının yerini seç",
}: {
  deger: Nokta | null;
  onDeger: (n: Nokta) => void;
  label?: string;
  baslik?: string;
}) {
  const { colors } = useTheme();
  const [acik, setAcik] = useState(false);
  const [gecici, setGecici] = useState<Nokta | null>(deger);
  const [mesaj, setMesaj] = useState<string | null>(null);
  const harita = useRef<MapView>(null);

  const odakla = (n: Nokta) =>
    harita.current?.animateToRegion(
      { latitude: n.lat, longitude: n.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 },
      350
    );

  const ac = () => {
    setGecici(deger);
    setMesaj(null);
    setAcik(true);
  };

  const konumum = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") return setMesaj("Konum izni yok. Haritaya dokunarak seç.");
    try {
      const k = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const n = { lat: k.coords.latitude, lng: k.coords.longitude };
      setGecici(n);
      setMesaj(null);
      odakla(n);
    } catch {
      setMesaj("Konum alınamadı. Adres arayabilir veya haritaya dokunabilirsin.");
    }
  };

  const baslangic = gecici ?? deger ?? { lat: 41.0082, lng: 28.9784 };

  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: "600", marginBottom: 6 }}>{label}</Text>
      <Pressable
        onPress={ac}
        style={{
          flexDirection: "row",
          alignItems: "center",
          height: 50,
          borderRadius: 14,
          borderWidth: 1.5,
          borderColor: deger ? colors.primary : colors.border,
          backgroundColor: colors.surface,
          paddingHorizontal: 14,
        }}
      >
        <Ionicons name="location" size={20} color={colors.accent} />
        <Text style={{ marginLeft: 10, color: deger ? colors.text : colors.textMuted, flex: 1 }}>
          {deger ? `${deger.lat.toFixed(5)}, ${deger.lng.toFixed(5)}` : "Haritadan konum seç"}
        </Text>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </Pressable>

      <Modal visible={acik} animationType="slide" onRequestClose={() => setAcik(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
          <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18, padding: 16 }}>{baslik}</Text>
          <Text style={{ color: colors.textMuted, paddingHorizontal: 16, marginBottom: 10 }}>
            Adresi yaz, haritaya dokun ya da pini sürükle.
          </Text>
          <AdresAra
            style={{ marginHorizontal: 16, marginBottom: 10 }}
            onBulundu={(b) => {
              const n = { lat: b.lat, lng: b.lng };
              setGecici(n);
              odakla(n);
            }}
          />
          <View style={{ flex: 1 }}>
          <MapView
            ref={harita}
            style={{ flex: 1 }}
            initialRegion={{ latitude: baslangic.lat, longitude: baslangic.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
            onPress={(e) => setGecici({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })}
            toolbarEnabled={false}
          >
            {gecici ? (
              <Marker
                coordinate={{ latitude: gecici.lat, longitude: gecici.lng }}
                draggable
                pinColor={colors.accent}
                onDragEnd={(e) => setGecici({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })}
              />
            ) : null}
          </MapView>
          <View style={{ position: "absolute", right: 14, bottom: 6 }}>
            <ZoomDugmeleri harita={harita} />
          </View>
          </View>
          <View style={{ padding: 16 }}>
            {mesaj ? <Text style={{ color: colors.danger, marginBottom: 8 }}>{mesaj}</Text> : null}
            <Buton title="Konumumu kullan" icon="locate" tur="ikincil" onPress={konumum} />
            <Buton
              title="Bu konumu seç"
              disabled={!gecici}
              onPress={() => {
                if (gecici) onDeger(gecici);
                setAcik(false);
              }}
            />
            <Buton title="Vazgeç" tur="ikincil" onPress={() => setAcik(false)} />
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}
