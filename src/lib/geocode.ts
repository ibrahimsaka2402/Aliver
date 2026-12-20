export type Bulunan = { lat: number; lng: number; etiket: string };

// Adresi koordinata çevirir. Önce OpenStreetMap Nominatim (Türkiye), olmazsa cihazın kendi çözümleyicisi.
export async function adresBul(sorgu: string): Promise<Bulunan | null> {
  const q = sorgu.trim();
  if (q.length < 3) return null;

  try {
    const url =
      "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=tr&accept-language=tr&q=" +
      encodeURIComponent(q);
    const res = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "Aliver/1.0 (mobil uygulama)" } });
    if (res.ok) {
      const j = (await res.json()) as { lat: string; lon: string; display_name: string }[];
      if (j.length > 0) return { lat: parseFloat(j[0].lat), lng: parseFloat(j[0].lon), etiket: j[0].display_name };
    }
  } catch {
    // yedek yönteme geç
  }

  try {
    const Location = require("expo-location") as typeof import("expo-location");
    const r = await Location.geocodeAsync(q);
    if (r.length > 0) return { lat: r[0].latitude, lng: r[0].longitude, etiket: q };
  } catch {
    // bulunamadı
  }
  return null;
}
