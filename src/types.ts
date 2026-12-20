import { Ionicons } from "@expo/vector-icons";

export type Kategori = "firin" | "lokanta" | "pastane" | "market";

export const KATEGORILER: {
  id: Kategori;
  ad: string;
  icon: keyof typeof Ionicons.glyphMap;
  emoji: string;
  renk: string;
  yumusak: string;
}[] = [
  { id: "firin", ad: "Fırın", icon: "flame", emoji: "🥐", renk: "#D97706", yumusak: "#FEF3C7" },
  { id: "lokanta", ad: "Lokanta", icon: "restaurant", emoji: "🍲", renk: "#2E7D65", yumusak: "#E2F4EE" },
  { id: "pastane", ad: "Pastane", icon: "ice-cream", emoji: "🧁", renk: "#DB2777", yumusak: "#FCE7F3" },
  { id: "market", ad: "Market", icon: "cart", emoji: "🛒", renk: "#2563EB", yumusak: "#DBEAFE" },
];

export function indirimYuzdesi(eski: number, yeni: number): number {
  if (!(eski > 0) || yeni >= eski) return 0;
  return Math.round(((eski - yeni) / eski) * 100);
}

export const kategoriBilgi = (id: Kategori) => KATEGORILER.find((k) => k.id === id)!;

export type Dukkan = {
  id: string;
  name: string;
  description: string | null;
  category: Kategori;
  address: string | null;
  phone: string | null;
  photo_url: string | null;
  lat: number;
  lng: number;
  distance_m: number;
  min_price: number | null;
  offer_count: number;
  pending_count?: number;
  has_kindness_badge?: boolean;
  avg_rating?: number | null;
  review_count?: number;
};

export type Urun = {
  id: string;
  photo_url: string | null;
  name: string;
  description: string | null;
  old_price: number;
  new_price: number;
  quantity: number;
  expires_at: string;
  pickup_start: string;
  pickup_end: string;
};

export type KullaniciStackParams = {
  Sekmeler: undefined;
  Dukkan: { dukkan: Dukkan };
};

export function mesafeYazi(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`;
}

export function fiyatYazi(v: number): string {
  return `₺${Number(v).toFixed(2).replace(".", ",")}`;
}

const iki = (n: number) => String(n).padStart(2, "0");
export function saatYazi(iso: string): string {
  const d = new Date(iso);
  return `${iki(d.getHours())}:${iki(d.getMinutes())}`;
}
export function tarihSaatYazi(iso: string): string {
  const d = new Date(iso);
  return `${iki(d.getDate())}.${iki(d.getMonth() + 1)} ${saatYazi(iso)}`;
}

export type DukkanDurum = "beklemede" | "onayli" | "reddedildi";

export const DURUM_ADI: Record<DukkanDurum, string> = {
  beklemede: "Onay bekliyor",
  onayli: "Yayında",
  reddedildi: "Reddedildi",
};

export type BenimDukkan = {
  id: string;
  name: string;
  description: string | null;
  category: Kategori;
  address: string | null;
  phone: string | null;
  photo_url: string | null;
  lat: number;
  lng: number;
  status: DukkanDurum;
  review_note: string | null;
};

export type AdminDukkan = BenimDukkan & { owner_name: string; created_at: string };

export type EsnafUrun = Urun & { is_active: boolean; spoiled: boolean; restaurant_id: string };

export type Kampanya = {
  id: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
};

export type EsnafStackParams = {
  Sekmeler: undefined;
  DukkanForm: { dukkan: BenimDukkan | null };
  UrunForm: { dukkanId: string; kopya?: EsnafUrun };
  KampanyaForm: { dukkanId: string };
};

// Ürünün şu an satışta olup olmadığını (ve değilse nedenini) hesaplar.
export function urunDurumu(u: EsnafUrun): { canli: boolean; neden: string } {
  const simdi = Date.now();
  if (u.spoiled) return { canli: false, neden: "Bozuldu" };
  if (!u.is_active) return { canli: false, neden: "Kaldırıldı" };
  if (new Date(u.expires_at).getTime() <= simdi || new Date(u.pickup_end).getTime() <= simdi)
    return { canli: false, neden: "Süresi doldu" };
  if (u.quantity <= 0) return { canli: false, neden: "Tükendi" };
  return { canli: true, neden: "Satışta" };
}

export type Rezervasyon = {
  id: string;
  code: string;
  status: "aktif" | "teslim_edildi" | "iptal";
  quantity: number;
  created_at: string;
  delivered_at: string | null;
  product_id: string;
  product_name: string;
  photo_url: string | null;
  unit_price: number;
  unit_old_price: number;
  restaurant_id: string;
  restaurant_name: string;
  address: string | null;
  lat: number;
  lng: number;
  pickup_start: string;
  pickup_end: string;
  expires_at: string;
  has_review?: boolean;
  my_rating?: number | null;
};

export type DukkanRezervasyon = {
  id: string;
  status: "aktif" | "teslim_edildi" | "iptal";
  quantity: number;
  created_at: string;
  delivered_at: string | null;
  product_name: string;
  customer_name: string;
  pickup_end: string;
  is_pending?: boolean;
};

export type Sikayet = {
  id: string;
  reason: string;
  status: "acik" | "incelendi" | "kapandi";
  created_at: string;
  reporter_name: string;
  restaurant_id: string | null;
  restaurant_name: string | null;
  product_id: string | null;
  product_name: string | null;
  product_active: boolean | null;
};

export type Bildirim = {
  id: string;
  restaurant_id: string | null;
  product_id: string | null;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
};

export type AskidaOgun = {
  id: string;
  code: string;
  status: "askida" | "ayirtildi" | "alindi";
  description: string;
  claimed_at: string;
  delivered_at: string | null;
  restaurant_id: string;
  restaurant_name: string;
  address: string | null;
  lat: number;
  lng: number;
};

export type AskidaOzet = {
  available_count: number;
  reserved_count: number;
  delivered_count: number;
};

export type Yorum = {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  reviewer_name: string;
};

export type IsrafSayaci = {
  saved_meals: number;
  saved_tl: number;
  delivered_orders: number;
};

export type EsnafRapor = {
  sold_items: number;
  delivered_pending: number;
  prevented_waste_meals: number;
  total_revenue: number;
  avg_rating: number | null;
  review_count: number;
  has_kindness_badge: boolean;
};