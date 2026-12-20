import React from "react";
import { ActivityIndicator, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { DefaultTheme, DarkTheme, NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import { ThemeProvider, useTheme } from "./src/theme/theme";
import { AuthProvider, useAuth } from "./src/context/AuthContext";
import { NotificationProvider, useNotifications } from "./src/context/NotificationContext";
import {
  AuthStackParams,
  GirisScreen,
  KarsilamaScreen,
  KayitScreen,
  SifreSifirlaScreen,
  YeniSifreScreen,
} from "./src/screens/AuthScreens";
import { Baslik, Buton, Ekran } from "./src/components/ui";
import AyarlarScreen from "./src/screens/AyarlarScreen";
import { AdminPanel, AdminSikayetler } from "./src/screens/AdminScreens";
import { RezervasyonlarimScreen, TeslimScreen } from "./src/screens/RezervasyonScreens";
import {
  DukkanFormScreen,
  EsnafPanel,
  KampanyaFormScreen,
  UrunFormScreen,
  UrunlerScreen,
} from "./src/screens/EsnafScreens";
import HaritaScreen from "./src/screens/HaritaScreen";
import DukkanScreen from "./src/screens/DukkanScreen";
import FavoriBildirimScreen from "./src/screens/FavoriBildirimScreen";
import type { EsnafStackParams, KullaniciStackParams } from "./src/types";

const Stack = createNativeStackNavigator<AuthStackParams>();
const Tab = createBottomTabNavigator();

function AuthNav() {
  return (
    <Stack.Navigator screenOptions={{ headerShadowVisible: false, headerTitle: "", headerBackTitle: "Geri" }}>
      <Stack.Screen name="Karsilama" component={KarsilamaScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Giris" component={GirisScreen} />
      <Stack.Screen name="Kayit" component={KayitScreen} />
      <Stack.Screen name="SifreSifirla" component={SifreSifirlaScreen} />
    </Stack.Navigator>
  );
}

const KStack = createNativeStackNavigator<KullaniciStackParams>();
const EStack = createNativeStackNavigator<EsnafStackParams>();

const EsnafSekmeler = () => <Sekmeler rol="esnaf" />;
const KullaniciSekmeler = () => <Sekmeler rol="kullanici" />;

function AnaNav({ rol }: { rol: "kullanici" | "esnaf" | "admin" }) {
  const { colors } = useTheme();
  const stackOpts = {
    headerShadowVisible: false,
    headerStyle: { backgroundColor: colors.bg },
    headerTintColor: colors.text,
    headerBackTitle: "Geri",
  };

  if (rol === "esnaf") {
    return (
      <EStack.Navigator screenOptions={stackOpts}>
        <EStack.Screen name="Sekmeler" component={EsnafSekmeler} options={{ headerShown: false }} />
        <EStack.Screen name="DukkanForm" component={DukkanFormScreen} options={{ title: "Dükkân" }} />
        <EStack.Screen name="UrunForm" component={UrunFormScreen} options={{ title: "Ürün" }} />
        <EStack.Screen name="KampanyaForm" component={KampanyaFormScreen} options={{ title: "Kampanya" }} />
      </EStack.Navigator>
    );
  }

  if (rol !== "kullanici") return <Sekmeler rol={rol} />;
  return (
    <KStack.Navigator screenOptions={stackOpts}>
      <KStack.Screen name="Sekmeler" component={KullaniciSekmeler} options={{ headerShown: false }} />
      <KStack.Screen name="Dukkan" component={DukkanScreen} options={{ title: "Dükkân" }} />
    </KStack.Navigator>
  );
}

function Sekmeler({ rol }: { rol: "kullanici" | "esnaf" | "admin" }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { okunmamis } = useNotifications();
  const ana = rol === "esnaf" ? EsnafPanel : rol === "admin" ? AdminPanel : HaritaScreen;
  const anaAd = rol === "esnaf" ? "Panelim" : rol === "admin" ? "Onaylar" : "Keşfet";
  const anaIcon = rol === "esnaf" ? "storefront" : rol === "admin" ? "shield-checkmark" : "compass";
  const altBosluk = Math.max(insets.bottom, 6);
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: rol === "esnaf" ? colors.accent : colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: "700", marginBottom: 2 },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 58 + altBosluk,
          paddingTop: 6,
          paddingBottom: altBosluk,
          shadowColor: colors.shadow,
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: colors.isDark ? 0.3 : 0.06,
          shadowRadius: 10,
          elevation: 8,
        },
      }}
    >
      <Tab.Screen
        name="Ana"
        component={ana}
        options={{ title: anaAd, tabBarIcon: ({ color, size }) => <Ionicons name={anaIcon as any} color={color} size={size} /> }}
      />
      {rol === "esnaf" ? (
        <Tab.Screen
          name="Urunler"
          component={UrunlerScreen}
          options={{ title: "Ürünler", tabBarIcon: ({ color, size }) => <Ionicons name="pricetag" color={color} size={size} /> }}
        />
      ) : null}
      {rol === "kullanici" ? (
        <>
          <Tab.Screen
            name="Favoriler"
            component={FavoriBildirimScreen}
            options={{
              title: "Favoriler",
              tabBarBadge: okunmamis > 0 ? okunmamis : undefined,
              tabBarBadgeStyle: { backgroundColor: colors.accent, color: colors.onAccent },
              tabBarIcon: ({ color, size }) => <Ionicons name="heart" color={color} size={size} />,
            }}
          />
          <Tab.Screen
            name="Rezervasyonlar"
            component={RezervasyonlarimScreen}
            options={{ title: "Rezervasyonlar", tabBarIcon: ({ color, size }) => <Ionicons name="bag-check" color={color} size={size} /> }}
          />
        </>
      ) : null}
      {rol === "esnaf" ? (
        <Tab.Screen
          name="Teslim"
          component={TeslimScreen}
          options={{ title: "Teslim", tabBarIcon: ({ color, size }) => <Ionicons name="checkmark-done" color={color} size={size} /> }}
        />
      ) : null}
      {rol === "admin" ? (
        <Tab.Screen
          name="Sikayetler"
          component={AdminSikayetler}
          options={{ title: "Şikâyetler", tabBarIcon: ({ color, size }) => <Ionicons name="flag" color={color} size={size} /> }}
        />
      ) : null}
      <Tab.Screen
        name="Ayarlar"
        component={AyarlarScreen}
        options={{ tabBarIcon: ({ color, size }) => <Ionicons name="settings" color={color} size={size} /> }}
      />
    </Tab.Navigator>
  );
}

function Kok() {
  const { colors } = useTheme();
  const { session, profil, yukleniyor, sifreYenileniyor, profilDenendi, profilYenidenDene, cikisYap } = useAuth();
  const base = colors.isDark ? DarkTheme : DefaultTheme;
  const navTema = {
    ...base,
    colors: { ...base.colors, background: colors.bg, card: colors.bg, text: colors.text, border: colors.border, primary: colors.primary },
  };

  let icerik: React.ReactNode;
  if (session && !profil && profilDenendi && !yukleniyor && !sifreYenileniyor) {
    icerik = (
      <Ekran>
        <Baslik alt="Hesabın oluşmuş ama profil kaydın bulunamadı. Büyük olasılıkla veritabanı kurulumu (001_temel_sema.sql) çalıştırılmamış ya da yarım kalmış.">
          Profil bulunamadı
        </Baslik>
        <Buton title="Tekrar dene" onPress={profilYenidenDene} />
        <Buton title="Çıkış yap" tur="ikincil" onPress={cikisYap} />
      </Ekran>
    );
  } else if (yukleniyor || (session && !profil && !sifreYenileniyor)) {
    icerik = (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  } else if (session && sifreYenileniyor) {
    icerik = <YeniSifreScreen />;
  } else if (session && profil) {
    icerik = <AnaNav key={profil.role} rol={profil.role} />;
  } else {
    icerik = <AuthNav />;
  }

  return (
    <NavigationContainer theme={navTema}>
      <StatusBar style={colors.isDark ? "light" : "dark"} />
      {icerik}
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <NotificationProvider>
            <Kok />
          </NotificationProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
