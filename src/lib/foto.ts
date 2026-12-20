import * as ImagePicker from "expo-image-picker";
import { supabase } from "./supabase";

// Galeriden fotoğraf seçer (base64 ile; Android'de file:// okuma sorunlarından kaçınmak için).
export async function galeridenSec(): Promise<{ asset?: ImagePicker.ImagePickerAsset; hata?: string }> {
  const izin = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!izin.granted) return { hata: "Fotoğraf seçmek için galeri izni gerekli." };
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [4, 3],
    quality: 0.6,
    base64: true,
  });
  if (r.canceled || !r.assets[0]) return {};
  return { asset: r.assets[0] };
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const kod = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const temiz = b64.replace(/[^A-Za-z0-9+/]/g, "");
  const bytes = new Uint8Array(Math.floor((temiz.length * 3) / 4));
  let p = 0;
  for (let i = 0; i < temiz.length; i += 4) {
    const a = kod.indexOf(temiz[i]);
    const b = kod.indexOf(temiz[i + 1]);
    const c = i + 2 < temiz.length ? kod.indexOf(temiz[i + 2]) : -1;
    const d = i + 3 < temiz.length ? kod.indexOf(temiz[i + 3]) : -1;
    bytes[p++] = (a << 2) | (b >> 4);
    if (c >= 0) bytes[p++] = ((b & 15) << 4) | (c >> 2);
    if (d >= 0) bytes[p++] = ((c & 3) << 6) | d;
  }
  return bytes.buffer.slice(0, p);
}

// Fotoğrafı shop-photos kovasına yükler ve herkese açık adresi döndürür. Hata olursa Error fırlatır.
export async function fotoYukle(uid: string, asset: ImagePicker.ImagePickerAsset, onek: string): Promise<string> {
  if (!asset.base64) throw new Error("Fotoğraf okunamadı. Başka bir fotoğraf dene.");
  const yol = `${uid}/${onek}-${Date.now()}.jpg`;
  const { error } = await supabase.storage
    .from("shop-photos")
    .upload(yol, base64ToArrayBuffer(asset.base64), { contentType: asset.mimeType ?? "image/jpeg" });
  if (error) throw new Error("Fotoğraf yüklenemedi.");
  return supabase.storage.from("shop-photos").getPublicUrl(yol).data.publicUrl;
}
