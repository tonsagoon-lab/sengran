import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export function hashApiKey(apiKey: string): string {
  return createHash("sha256").update(apiKey).digest("hex");
}

export async function checkApiRateLimit(
  admin: SupabaseClient,
  apiKey: string,
  maxPerMinute: number
): Promise<boolean> {
  const { data, error } = await admin.rpc("check_api_rate_limit", {
    p_key_hash: hashApiKey(apiKey),
    p_max_per_min: maxPerMinute,
  });

  if (error) {
    // Fail-open: DB blip shouldn't 503 a legitimate partner. Logged for ops.
    console.error("[rate-limit] rpc failed", error);
    return true;
  }

  return data === true;
}
