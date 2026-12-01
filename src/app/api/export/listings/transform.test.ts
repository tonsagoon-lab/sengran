// Run with Node's built-in test runner + native TS stripping (Node 23.6+):
//   node --test src/app/api/export/listings/transform.test.ts
//
// If your Node is older, use tsx:
//   npx tsx --test src/app/api/export/listings/transform.test.ts

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  transformListingForExport,
  MAX_EXPORT_IMAGES,
  type RawListingRow,
} from "./transform";

// resolveImageUrl snapshots NEXT_PUBLIC_SUPABASE_URL at module load, so the test
// script sets it inline (see package.json "test"). Guard here as a belt-and-braces.
if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
}

const baseRow: RawListingRow = {
  id: "listing-1",
  title: "Test Shop",
  description: "A test shop",
  sale_price: 500000,
  rent_price: null,
  district: "ห้วยขวาง",
  latitude: 13.75,
  longitude: 100.53,
  contact_name: "John (fallback)",
  contact_mobile: "0812345678",
  contact_line: "@test",
  user_id: "user-1",
  created_at: "2026-11-15T10:30:00Z",
  categories: { name_th: "ร้านอาหาร", slug: "restaurant" },
  provinces: { name_th: "กรุงเทพฯ" },
  listing_images: [
    { storage_path: "img1.jpg", display_order: 0 },
    { storage_path: "img2.jpg", display_order: 1 },
  ],
};

describe("transformListingForExport", () => {
  it("maps all fields to the export shape", () => {
    const result = transformListingForExport(baseRow, {
      posterName: "Display Name",
      posterEmail: "test@example.com",
    });

    assert.equal(result.id, "listing-1");
    assert.equal(result.title, "Test Shop");
    assert.equal(result.price, 500000);
    assert.equal(result.category, "ร้านอาหาร");
    assert.equal(result.province, "กรุงเทพฯ");
    assert.equal(result.amphoe, "ห้วยขวาง");
    assert.equal(result.area_label, "ห้วยขวาง");
    assert.equal(result.contact_phone, "0812345678");
    assert.equal(result.contact_line, "@test");
    assert.equal(result.poster_name, "Display Name");
    assert.equal(result.poster_email, "test@example.com");
    assert.equal(result.created_at, "2026-11-15T10:30:00Z");
  });

  it("falls back from sale_price to rent_price", () => {
    const result = transformListingForExport(
      { ...baseRow, sale_price: null, rent_price: 25000 },
      { posterName: null, posterEmail: null }
    );
    assert.equal(result.price, 25000);
  });

  it("returns null price when neither sale nor rent is set", () => {
    const result = transformListingForExport(
      { ...baseRow, sale_price: null, rent_price: null },
      { posterName: null, posterEmail: null }
    );
    assert.equal(result.price, null);
  });

  it("uses contact_name when posterName is null", () => {
    const result = transformListingForExport(baseRow, {
      posterName: null,
      posterEmail: null,
    });
    assert.equal(result.poster_name, "John (fallback)");
  });

  it("caps images at 4", () => {
    const row = {
      ...baseRow,
      listing_images: Array.from({ length: 10 }, (_, i) => ({
        storage_path: `img${i}.jpg`,
        display_order: i,
      })),
    };
    const result = transformListingForExport(row, {
      posterName: null,
      posterEmail: null,
    });
    assert.equal(result.images.length, MAX_EXPORT_IMAGES);
    assert.equal(result.images.length, 4);
  });

  it("sorts images by display_order", () => {
    const row = {
      ...baseRow,
      listing_images: [
        { storage_path: "c.jpg", display_order: 2 },
        { storage_path: "a.jpg", display_order: 0 },
        { storage_path: "b.jpg", display_order: 1 },
      ],
    };
    const result = transformListingForExport(row, {
      posterName: null,
      posterEmail: null,
    });
    assert.ok(result.images[0]!.endsWith("a.jpg"));
    assert.ok(result.images[1]!.endsWith("b.jpg"));
    assert.ok(result.images[2]!.endsWith("c.jpg"));
  });

  it("returns absolute https URLs for images", () => {
    const result = transformListingForExport(baseRow, {
      posterName: null,
      posterEmail: null,
    });
    for (const url of result.images) {
      assert.match(url, /^https:\/\//);
    }
  });

  it("returns null for missing coords (does not skip the row)", () => {
    const row = { ...baseRow, latitude: null, longitude: null };
    const result = transformListingForExport(row, {
      posterName: null,
      posterEmail: null,
    });
    assert.equal(result.lat, null);
    assert.equal(result.lng, null);
  });

  it("handles empty images array", () => {
    const row = { ...baseRow, listing_images: [] };
    const result = transformListingForExport(row, {
      posterName: null,
      posterEmail: null,
    });
    assert.deepEqual(result.images, []);
  });

  it("falls back to category slug when name_th is missing", () => {
    const row = {
      ...baseRow,
      categories: { name_th: null, slug: "restaurant" },
    };
    const result = transformListingForExport(row, {
      posterName: null,
      posterEmail: null,
    });
    assert.equal(result.category, "restaurant");
  });
});
