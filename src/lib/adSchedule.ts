import type { Ad, AdStatus } from "@/lib/api/ads";

// ─── IST date helpers ─────────────────────────────────────
// Ad start/end dates are whole IST days, inclusive. Payloads are built as
// strings with an explicit +05:30 offset — never via toISOString(), which
// would depend on the browser's timezone.

const IST_YMD = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Server ISO string → IST calendar day "YYYY-MM-DD" ("" for null/invalid). */
export function isoToIstDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : IST_YMD.format(d);
}

/** "YYYY-MM-DD" → start of that IST day, or null when empty. */
export function istDayStart(ymd: string): string | null {
  return ymd ? `${ymd}T00:00:00+05:30` : null;
}

/** "YYYY-MM-DD" → end of that IST day (inclusive), or null when empty. */
export function istDayEnd(ymd: string): string | null {
  return ymd ? `${ymd}T23:59:59+05:30` : null;
}

/** Today's IST calendar day as "YYYY-MM-DD". */
export function istToday(): string {
  return IST_YMD.format(new Date());
}

/** Calendar arithmetic on "YYYY-MM-DD" strings (timezone-free). */
export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** "YYYY-MM-DD" → "07 Dec 2026" (or "07 Dec" with year: false). */
export function formatYmd(ymd: string, opts: { year?: boolean } = {}): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    ...(opts.year === false ? {} : { year: "numeric" }),
  });
}

/** Short schedule line for an ad, or null when it has no dates. */
export function formatSchedule(ad: Pick<Ad, "startsAt" | "endsAt">): string | null {
  const start = isoToIstDate(ad.startsAt);
  const end = isoToIstDate(ad.endsAt);
  if (start && end) return `${formatYmd(start)} – ${formatYmd(end)}`;
  if (start) return `From ${formatYmd(start)}`;
  if (end) return `Until ${formatYmd(end)}`;
  return null;
}

// ─── Status ───────────────────────────────────────────────

export const AD_STATUS_META: Record<
  AdStatus,
  { label: string; variant: "gray" | "blue" | "orange" | "green" }
> = {
  OFF: { label: "Off", variant: "gray" },
  SCHEDULED: { label: "Scheduled", variant: "blue" },
  ENDED: { label: "Ended", variant: "orange" },
  LIVE: { label: "Live", variant: "green" },
};

/** Server status when present; otherwise the same rule computed locally. */
export function resolveAdStatus(
  ad: Pick<Ad, "isActive" | "startsAt" | "endsAt" | "status">
): AdStatus {
  if (ad.status) return ad.status;
  if (!ad.isActive) return "OFF";
  const now = Date.now();
  if (ad.startsAt && new Date(ad.startsAt).getTime() > now) return "SCHEDULED";
  if (ad.endsAt && new Date(ad.endsAt).getTime() < now) return "ENDED";
  return "LIVE";
}
