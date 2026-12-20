import React, { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Baslik, Buton, Ekran, Girdi, Mesaj } from "../components/ui";
import { SifreGucu, sifreKontrol } from "../components/SifreGucu";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../theme/theme";
import { supabaseHazir } from "../lib/supabase";

const LOGO = require("../../assets/aliver-logo-fit.png");
const EPOSTA_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const gecerliEposta = (s: string) => EPOSTA_RE.test(s.trim());

export type AuthStackParams = {
  Karsilama: undefined;
  Giris: undefined;
  Kayit: { rol: "kullanici" | "esnaf" };
  SifreSifirla: undefined;
};
type P<K extends keyof AuthStackParams> = NativeStackScreenProps<AuthStackParams, K>;

function LogoRozet({ boyut = 172 }: { boyut?: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: boyut + 22,
        height: boyut + 22,
        borderRadius: (boyut + 22) / 2,
        backgroundColor: colors.primarySoft,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          width: boyut,
          height: boyut,
          borderRadius: boyut / 2,
          overflow: "hidden",
          borderWidth: 4,
          borderColor: colors.surface,
          backgroundColor: "#418E7A",
          alignItems: "center",
          justifyContent: "center",
          shadowColor: colors.primary,
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.24,
          shadowRadius: 16,
          elevation: 8,
        }}
      >
        <Image source={LOGO} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
      </View>
    </View>
  );
}

export function KarsilamaScreen({ navigation }: P<"Karsilama">) {
  const { colors } = useTheme();
  return (
    <Ekran>
      <View style={{ flex: 1, justifyContent: "space-between", paddingVertical: 14 }}>
        <View style={{ alignItems: "center", marginTop: 24 }}>
          <LogoRozet boyut={182} />
          <Text style={{ fontSize: 34, fontWeight: "900", color: colors.primary, marginTop: 22, letterSpacing: -0.5 }}>
            Alıver
          </Text>
          <Text
            style={{
              color: colors.textMuted,
              textAlign: "center",
              marginTop: 8,
              lineHeight: 22,
              fontSize: 15,
              paddingHorizontal: 18,
            }}
          >
            Günün fazlasını yakınındaki dükkânlardan uygun fiyata kurtar. Hem cebin hem doğa kazansın.
          </Text>
        </View>

        <View style={{ marginTop: 36 }}>
          {!supabaseHazir ? (
            <Mesaj tur="hata" metin="Supabase ayarları eksik. .env dosyasını doldurup uygulamayı yeniden başlat." />
          ) : null}
          <Buton title="Giriş yap" icon="log-in-outline" onPress={() => navigation.navigate("Giris")} />
          <View style={{ flexDirection: "row", alignItems: "center", marginVertical: 14 }}>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
            <Text style={{ color: colors.textMuted, marginHorizontal: 12, fontSize: 12, fontWeight: "700" }}>
              HESABIN YOK MU?
            </Text>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          </View>
          <Buton
            title="Kullanıcı olarak kayıt ol"
            icon="person-outline"
            tur="vurguCerceve"
            onPress={() => navigation.navigate("Kayit", { rol: "kullanici" })}
          />
          <Buton
            title="Esnaf olarak kayıt ol"
            icon="storefront-outline"
            tur="vurgu"
            onPress={() => navigation.navigate("Kayit", { rol: "esnaf" })}
          />
        </View>
      </View>
    </Ekran>
  );
}

export function GirisScreen({ navigation }: P<"Giris">) {
  const { girisYap } = useAuth();
  const { colors } = useTheme();
  const [email, setEmail] = useState("");
  const [sifre, setSifre] = useState("");
  const [hata, setHata] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);

  const gonder = async () => {
    if (!email.trim() || !sifre) return setHata("E-posta ve şifreni gir.");
    if (!gecerliEposta(email)) return setHata("Geçerli bir e-posta adresi gir (örn. ad@ornek.com).");
    setYukleniyor(true);
    setHata(null);
    const h = await girisYap(email, sifre);
    setYukleniyor(false);
    if (h) setHata(h);
  };

  return (
    <Ekran baslikli>
      <View style={{ alignItems: "center", marginTop: 6, marginBottom: 18 }}>
        <LogoRozet boyut={116} />
      </View>
      <Baslik ortali alt="Hesabına giriş yapmak için bilgilerini gir.">Giriş Yap</Baslik>
      <Mesaj tur="hata" metin={hata} />
      <Girdi
        label="E-posta"
        icon="mail-outline"
        placeholder="ornek@eposta.com"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
      />
      <Girdi
        label="Şifre"
        icon="lock-closed-outline"
        placeholder="••••••••"
        value={sifre}
        onChangeText={setSifre}
        sifre
        autoCapitalize="none"
      />
      <Pressable onPress={() => navigation.navigate("SifreSifirla")} style={{ alignSelf: "flex-end", marginBottom: 22 }}>
        <Text style={{ color: colors.accent, fontWeight: "700", fontSize: 13 }}>Şifremi unuttum</Text>
      </Pressable>
      <Buton title="Giriş yap" onPress={gonder} yukleniyor={yukleniyor} />
      <Pressable
        onPress={() => navigation.navigate("Karsilama")}
        style={{ flexDirection: "row", justifyContent: "center", marginTop: 14 }}
      >
        <Text style={{ color: colors.textMuted, fontSize: 14 }}>Hesabın yok mu? </Text>
        <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 14 }}>Kayıt ol</Text>
      </Pressable>
    </Ekran>
  );
}

export function KayitScreen({ route }: P<"Kayit">) {
  const { kayitOl } = useAuth();
  const rol = route.params.rol;
  const esnaf = rol === "esnaf";
  const [ad, setAd] = useState("");
  const [email, setEmail] = useState("");
  const [sifre, setSifre] = useState("");
  const [sifre2, setSifre2] = useState("");
  const [mesaj, setMesaj] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);

  const gonder = async () => {
    setMesaj(null);
    if (!ad.trim() || !email.trim()) return setMesaj("Tüm alanları doldur.");
    if (!gecerliEposta(email)) return setMesaj("Geçerli bir e-posta adresi gir (örn. ad@ornek.com).");
    const sk = sifreKontrol(sifre);
    if (!sk.gecerli) return setMesaj(sk.hata);
    if (sifre !== sifre2) return setMesaj("Şifreler aynı değil.");
    setYukleniyor(true);
    const h = await kayitOl(email, sifre, ad, rol);
    setYukleniyor(false);
    if (h) setMesaj(h);
  };

  return (
    <Ekran baslikli>
      <View style={{ alignItems: "center", marginTop: 4, marginBottom: 14 }}>
        <LogoRozet boyut={104} />
      </View>
      <Baslik
        ortali
        alt={
          esnaf
            ? "Dükkânını kaydet, günün fazlasını sat. Yayına almadan önce yönetici onayı gerekir."
            : "Yakınındaki indirimli ürünleri ve askıda öğünleri keşfet."
        }
      >
        {esnaf ? "Esnaf Kaydı" : "Kullanıcı Kaydı"}
      </Baslik>
      <Mesaj tur={mesaj?.startsWith("Kayıt oluşturuldu") ? "bilgi" : "hata"} metin={mesaj} />
      <Girdi label={esnaf ? "Yetkili adı soyadı" : "Ad soyad"} icon="person-outline" placeholder="Adın soyadın" value={ad} onChangeText={setAd} />
      <Girdi
        label="E-posta"
        icon="mail-outline"
        placeholder="ornek@eposta.com"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <Girdi label="Şifre" icon="lock-closed-outline" placeholder="En az 8 karakter, büyük/küçük harf ve rakam" value={sifre} onChangeText={setSifre} sifre autoCapitalize="none" />
      <SifreGucu sifre={sifre} />
      <Girdi
        label="Şifre (tekrar)"
        icon="shield-checkmark-outline"
        placeholder="Şifreni tekrar gir"
        value={sifre2}
        onChangeText={setSifre2}
        sifre
        autoCapitalize="none"
      />
      <View style={{ height: 6 }} />
      <Buton title="Hesap oluştur" tur={esnaf ? "vurgu" : "birincil"} onPress={gonder} yukleniyor={yukleniyor} />
    </Ekran>
  );
}

export function SifreSifirlaScreen() {
  const { sifreSifirlamaMaili } = useAuth();
  const [email, setEmail] = useState("");
  const [mesaj, setMesaj] = useState<{ t: "hata" | "bilgi"; m: string } | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);

  const gonder = async () => {
    if (!email.trim()) return setMesaj({ t: "hata", m: "E-posta adresini gir." });
    if (!gecerliEposta(email)) return setMesaj({ t: "hata", m: "Geçerli bir e-posta adresi gir (örn. ad@ornek.com)." });
    setYukleniyor(true);
    const h = await sifreSifirlamaMaili(email);
    setYukleniyor(false);
    setMesaj(h ? { t: "hata", m: h } : { t: "bilgi", m: "Şifre sıfırlama bağlantısı e-postana gönderildi." });
  };

  return (
    <Ekran baslikli>
      <Baslik ortali alt="E-posta adresine bir şifre sıfırlama bağlantısı göndereceğiz.">Şifreni mi unuttun?</Baslik>
      <Mesaj tur={mesaj?.t ?? "bilgi"} metin={mesaj?.m ?? null} />
      <Girdi label="E-posta" icon="mail-outline" placeholder="ornek@eposta.com" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Buton title="Bağlantı gönder" icon="send-outline" onPress={gonder} yukleniyor={yukleniyor} />
    </Ekran>
  );
}

export function YeniSifreScreen() {
  const { yeniSifreBelirle, cikisYap } = useAuth();
  const [sifre, setSifre] = useState("");
  const [sifre2, setSifre2] = useState("");
  const [hata, setHata] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);

  const gonder = async () => {
    const sk = sifreKontrol(sifre);
    if (!sk.gecerli) return setHata(sk.hata);
    if (sifre !== sifre2) return setHata("Şifreler aynı değil.");
    setYukleniyor(true);
    const h = await yeniSifreBelirle(sifre);
    setYukleniyor(false);
    if (h) setHata(h);
  };

  return (
    <Ekran>
      <Baslik ortali alt="Hesabın için yeni bir şifre belirle.">Yeni Şifre</Baslik>
      <Mesaj tur="hata" metin={hata} />
      <Girdi label="Yeni şifre" icon="lock-closed-outline" value={sifre} onChangeText={setSifre} sifre autoCapitalize="none" />
      <SifreGucu sifre={sifre} />
      <Girdi label="Yeni şifre (tekrar)" icon="shield-checkmark-outline" value={sifre2} onChangeText={setSifre2} sifre autoCapitalize="none" />
      <Buton title="Şifreyi kaydet" onPress={gonder} yukleniyor={yukleniyor} />
      <Buton title="Vazgeç" tur="ikincil" onPress={cikisYap} />
    </Ekran>
  );
}
