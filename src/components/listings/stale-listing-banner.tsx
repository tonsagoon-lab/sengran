import { AlertTriangle } from "lucide-react";

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

/** True when a listing was posted (or last renewed) more than 1 year ago. */
export function isListingOlderThanOneYear(
  publishedAt: string | null | undefined,
  now: number = Date.now()
): boolean {
  if (!publishedAt) return false;
  const time = new Date(publishedAt).getTime();
  if (Number.isNaN(time)) return false;
  return now - time > ONE_YEAR_MS;
}

interface StaleListingBannerProps {
  publishedAt: string | null;
}

/**
 * Prominent banner shown at the top of a listing detail page when the
 * listing is over a year old, so visitors know it may no longer be available.
 */
export function StaleListingBanner({ publishedAt }: StaleListingBannerProps) {
  const postedDate = publishedAt
    ? new Date(publishedAt).toLocaleDateString("th-TH", {
        year: "numeric",
        month: "long",
        day: "numeric",
        timeZone: "Asia/Bangkok",
      })
    : null;

  return (
    <div
      role="alert"
      className="border-y-2 border-amber-400 bg-amber-100 px-4 py-3 text-amber-900"
    >
      <div className="mx-auto flex max-w-6xl items-start gap-3 sm:items-center">
        <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-600 sm:mt-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="text-base font-bold sm:text-lg">
            ประกาศนี้ลงไว้นานกว่า 1 ปีแล้ว
            {postedDate && (
              <span className="font-normal"> (ลงประกาศเมื่อ {postedDate})</span>
            )}
          </p>
          <p className="text-sm">
            ร้านหรือพื้นที่นี้อาจเซ้งหรือปล่อยเช่าไปแล้ว แนะนำให้สอบถามผู้ประกาศก่อนตัดสินใจ
          </p>
        </div>
      </div>
    </div>
  );
}
