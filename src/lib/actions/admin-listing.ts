"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  addEditorialPick,
  removeEditorialPick,
} from "@/lib/db/editorial-picks";
import {
  addHomeFeaturedPick,
  removeHomeFeaturedPick,
} from "@/lib/db/home-featured";

type Result = { error?: string };

function isPrivileged(email: string | undefined): boolean {
  if (!email) return false;
  const admin = process.env.ADMIN_EMAIL ?? "";
  const staff = (process.env.STAFF_EMAILS ?? "").split(",").map((e) => e.trim()).filter(Boolean);
  return email === admin || staff.includes(email);
}

async function requirePrivileged() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !isPrivileged(user.email ?? undefined)) return null;
  return user;
}

function revalidateListing(slug: string) {
  revalidatePath(`/property/${slug}`);
  revalidatePath("/");
  revalidatePath("/listings");
  revalidatePath("/editorial-picks");
  revalidatePath("/admin");
}

async function getSlug(listingId: string): Promise<string | null> {
  const { data } = await createAdminClient()
    .from("listings")
    .select("slug")
    .eq("id", listingId)
    .maybeSingle();
  return (data as { slug: string } | null)?.slug ?? null;
}

/** ซ่อน / แสดงประกาศ (admin/staff เท่านั้น) */
export async function adminSetListingHiddenAction(
  listingId: string,
  hidden: boolean
): Promise<Result> {
  if (!(await requirePrivileged())) return { error: "ไม่มีสิทธิ์" };
  const slug = await getSlug(listingId);
  if (!slug) return { error: "ไม่พบประกาศ" };

  const { error } = await createAdminClient()
    .from("listings")
    .update({ status: hidden ? "hidden" : "published" })
    .eq("id", listingId);
  if (error) return { error: error.message };

  revalidateListing(slug);
  return {};
}

/** ลบประกาศถาวร พร้อมรูปภาพ (admin/staff เท่านั้น) */
export async function adminDeleteListingAction(listingId: string): Promise<Result> {
  if (!(await requirePrivileged())) return { error: "ไม่มีสิทธิ์" };
  const admin = createAdminClient();
  const slug = await getSlug(listingId);
  if (!slug) return { error: "ไม่พบประกาศ" };

  const { data: images } = await admin
    .from("listing_images")
    .select("storage_path")
    .eq("listing_id", listingId);

  const { error } = await admin.from("listings").delete().eq("id", listingId);
  if (error) return { error: error.message };

  const paths = (images ?? [])
    .map((i: { storage_path: string }) => i.storage_path)
    .filter((p) => p && !p.startsWith("http"));
  if (paths.length > 0) {
    const { error: storageError } = await admin.storage.from("listings").remove(paths);
    if (storageError) {
      console.error("adminDeleteListing: failed to remove images:", storageError.message);
    }
  }

  revalidateListing(slug);
  revalidatePath("/my-listings");
  return {};
}

/** เพิ่ม/เอาออกจาก "ฝากเซ้ง-ประเมินคืนทุน" (editorial_picks) */
export async function adminToggleEditorialPickAction(
  listingId: string,
  on: boolean
): Promise<Result> {
  const user = await requirePrivileged();
  if (!user) return { error: "ไม่มีสิทธิ์" };
  const slug = await getSlug(listingId);
  if (!slug) return { error: "ไม่พบประกาศ" };

  try {
    if (on) await addEditorialPick(listingId, user.id);
    else await removeEditorialPick(listingId);
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidateListing(slug);
  return {};
}

/** เพิ่ม/เอาออกจาก "ประกาศแนะนำ" บนสุดหน้าแรก (home_featured_picks) */
export async function adminToggleHomeFeaturedAction(
  listingId: string,
  on: boolean
): Promise<Result> {
  const user = await requirePrivileged();
  if (!user) return { error: "ไม่มีสิทธิ์" };
  const slug = await getSlug(listingId);
  if (!slug) return { error: "ไม่พบประกาศ" };

  try {
    if (on) await addHomeFeaturedPick(listingId, user.id);
    else await removeHomeFeaturedPick(listingId);
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidateListing(slug);
  return {};
}
