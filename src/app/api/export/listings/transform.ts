import { resolveImageUrl } from "@/lib/utils/image-url";

export const MAX_EXPORT_IMAGES = 4;

export interface ExportListingItem {
  id: string;
  title: string;
  description: string;
  price: number | null;
  category: string | null;
  lat: number | null;
  lng: number | null;
  area_label: string | null;
  province: string | null;
  amphoe: string | null;
  contact_phone: string;
  contact_line: string | null;
  images: string[];
  poster_name: string;
  poster_email: string | null;
  created_at: string;
}

interface RawImage {
  storage_path: string;
  display_order: number | null;
}

export interface RawListingRow {
  id: string;
  title: string | null;
  description: string | null;
  sale_price: number | null;
  rent_price: number | null;
  district: string | null;
  latitude: number | null;
  longitude: number | null;
  contact_name: string | null;
  contact_mobile: string | null;
  contact_line: string | null;
  user_id: string;
  created_at: string;
  categories: { name_th: string | null; slug: string | null } | null;
  provinces: { name_th: string | null } | null;
  listing_images: RawImage[] | null;
}

interface TransformContext {
  posterName: string | null;
  posterEmail: string | null;
}

export function transformListingForExport(
  row: RawListingRow,
  ctx: TransformContext
): ExportListingItem {
  const images = (row.listing_images ?? [])
    .slice()
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
    .slice(0, MAX_EXPORT_IMAGES)
    .map((img) => resolveImageUrl(img.storage_path));

  return {
    id: row.id,
    title: row.title ?? "",
    description: row.description ?? "",
    price: row.sale_price ?? row.rent_price ?? null,
    category: row.categories?.name_th ?? row.categories?.slug ?? null,
    lat: row.latitude,
    lng: row.longitude,
    area_label: row.district ?? null,
    province: row.provinces?.name_th ?? null,
    amphoe: row.district ?? null,
    contact_phone: row.contact_mobile ?? "",
    contact_line: row.contact_line ?? null,
    images,
    poster_name: ctx.posterName ?? row.contact_name ?? "",
    poster_email: ctx.posterEmail,
    created_at: row.created_at,
  };
}
