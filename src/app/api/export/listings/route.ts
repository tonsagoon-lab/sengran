import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkApiRateLimit } from "@/lib/api/rate-limit";
import {
  transformListingForExport,
  type RawListingRow,
} from "./transform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 50;
const RATE_LIMIT_PER_MIN = 60;
const DEFAULT_SINCE_DAYS = 60;

const SELECT_COLUMNS = `
  id, title, description, sale_price, rent_price,
  district, latitude, longitude,
  contact_name, contact_mobile, contact_line,
  user_id, created_at,
  categories(name_th, slug),
  provinces(name_th),
  listing_images(storage_path, display_order)
`;

export async function GET(req: NextRequest) {
  const expected = process.env.EXPORT_API_KEY;
  const provided = req.headers.get("x-api-key");

  if (!expected || !provided || provided !== expected) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();

  const allowed = await checkApiRateLimit(admin, provided, RATE_LIMIT_PER_MIN);
  if (!allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded (60/min)" },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  const url = new URL(req.url);

  // since
  const sinceParam = url.searchParams.get("since");
  let since: Date;
  if (sinceParam) {
    const parsed = new Date(sinceParam);
    if (isNaN(parsed.getTime())) {
      return NextResponse.json(
        { error: "Invalid 'since' — must be ISO timestamp" },
        { status: 400 }
      );
    }
    since = parsed;
  } else {
    since = new Date(Date.now() - DEFAULT_SINCE_DAYS * 24 * 60 * 60 * 1000);
  }

  // limit
  const limitParam = url.searchParams.get("limit");
  let limit = DEFAULT_LIMIT;
  if (limitParam) {
    const n = Number.parseInt(limitParam, 10);
    if (!Number.isFinite(n) || n < 1) {
      return NextResponse.json(
        { error: "Invalid 'limit' — must be a positive integer" },
        { status: 400 }
      );
    }
    limit = Math.min(n, MAX_LIMIT);
  }

  // cursor — resolve listing id to its created_at
  const cursorParam = url.searchParams.get("cursor");
  let cursorCreatedAt: string | null = null;
  if (cursorParam) {
    const { data: cursorRow, error: cursorErr } = await admin
      .from("listings")
      .select("created_at")
      .eq("id", cursorParam)
      .maybeSingle();
    if (cursorErr) {
      console.error("[export] cursor lookup failed", cursorErr);
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }
    if (!cursorRow) {
      return NextResponse.json(
        { error: "Invalid cursor — listing not found" },
        { status: 400 }
      );
    }
    cursorCreatedAt = cursorRow.created_at as string;
  }

  // Query listings. Fetch limit+1 to detect next page.
  let query = admin
    .from("listings")
    .select(SELECT_COLUMNS)
    .eq("status", "published")
    .gte("created_at", since.toISOString())
    .order("created_at", { ascending: false })
    .limit(limit + 1);

  if (cursorCreatedAt) {
    query = query.lt("created_at", cursorCreatedAt);
  }

  const { data: rows, error } = await query;
  if (error) {
    console.error("[export] listings query failed", error);
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }

  const typedRows = (rows ?? []) as unknown as RawListingRow[];
  const hasNext = typedRows.length > limit;
  const page = typedRows.slice(0, limit);

  // Batch-fetch poster display_name + email (service role only; never leaked elsewhere).
  const userIds = Array.from(new Set(page.map((r) => r.user_id).filter(Boolean)));

  const profileMap = new Map<string, { display_name: string | null }>();
  const emailMap = new Map<string, string>();

  if (userIds.length > 0) {
    const [profilesRes, emailsRes] = await Promise.all([
      admin.from("profiles").select("id, display_name").in("id", userIds),
      admin.rpc("get_user_emails", { p_user_ids: userIds }),
    ]);

    if (profilesRes.error) {
      console.error("[export] profiles fetch failed", profilesRes.error);
    } else {
      for (const p of profilesRes.data ?? []) {
        profileMap.set(p.id as string, {
          display_name: (p.display_name as string | null) ?? null,
        });
      }
    }

    if (emailsRes.error) {
      console.error("[export] get_user_emails rpc failed", emailsRes.error);
    } else {
      for (const e of (emailsRes.data as Array<{ id: string; email: string | null }>) ?? []) {
        if (e.email) emailMap.set(e.id, e.email);
      }
    }
  }

  const items = page.map((row) =>
    transformListingForExport(row, {
      posterName: profileMap.get(row.user_id)?.display_name ?? null,
      posterEmail: emailMap.get(row.user_id) ?? null,
    })
  );

  const next_cursor = hasNext ? page[page.length - 1]!.id : null;

  return NextResponse.json({ items, next_cursor });
}
