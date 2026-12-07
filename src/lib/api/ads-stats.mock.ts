// DEV-ONLY sample data for GET /ads/admin/stats, used while the endpoint is
// not deployed (NEXT_PUBLIC_ADS_STATS_MOCK=1). Loaded via dynamic import, so it
// never ships when the flag is off. Shape matches the agreed API contract.
import type {
  AdPlacement,
  AdStatsMetrics,
  AdStatsParams,
  AdStatsPerAd,
  AdStatsPerDay,
  AdStatsResponse,
  AdStatus,
} from "./ads";
import { addDays, istToday } from "@/lib/adSchedule";

interface MockAd {
  adId: string;
  name: string | null;
  deleted: boolean;
  status: AdStatus | null;
  placement: AdPlacement | null;
  weight: number; // relative traffic
  waShare: number; // share of taps that go to WhatsApp
}

const MOCK_ADS: MockAd[] = [
  { adId: "mock-ad-1", name: "Diwali Fuel Cashback", deleted: false, status: "LIVE", placement: "ALL", weight: 1.0, waShare: 0.35 },
  { adId: "mock-ad-2", name: "Tyre Shop — Pune", deleted: false, status: "LIVE", placement: "FEED", weight: 0.7, waShare: 0.6 },
  { adId: "mock-ad-3", name: "Insurance Renewal", deleted: false, status: "ENDED", placement: "NEARBY", weight: 0.45, waShare: 0.2 },
  { adId: "mock-ad-4", name: "Wallet Top-up Bonus", deleted: false, status: "OFF", placement: "WALLET", weight: 0.3, waShare: 0 },
  { adId: "mock-ad-5", name: null, deleted: true, status: null, placement: null, weight: 0.25, waShare: 0.5 },
];

// Share of an "All screens" ad's traffic per screen.
const SCREEN_SHARE: Record<Exclude<AdPlacement, "ALL">, number> = {
  FEED: 0.6,
  NEARBY: 0.25,
  WALLET: 0.15,
};

// No data before this day → lets you see the empty state.
const TRACKING_START = "2026-10-01";

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000; // 0..1
}

function ctr(m: { views: number; clicks: number; whatsappClicks: number }): number {
  return m.views > 0 ? (m.clicks + m.whatsappClicks) / m.views : 0;
}

function dayFor(ad: MockAd, date: string, placement?: AdStatsParams["placement"]) {
  // Screen share for this ad under the placement filter.
  let share = 1;
  if (placement) {
    if (ad.placement === "ALL" || ad.placement === null) share = SCREEN_SHARE[placement];
    else share = ad.placement === placement ? 1 : 0;
  }
  if (share === 0) return { views: 0, clicks: 0, whatsappClicks: 0, unique: 0 };

  const r = hash(`${ad.adId}|${date}`);
  const weekend = new Date(`${date}T00:00:00Z`).getUTCDay() % 6 === 0 ? 1.25 : 1;
  const views = Math.round((180 + 420 * r) * ad.weight * weekend * share);
  const taps = Math.round(views * (0.025 + 0.05 * hash(`${date}|${ad.adId}`)));
  const whatsappClicks = Math.round(taps * ad.waShare);
  return { views, clicks: taps - whatsappClicks, whatsappClicks, unique: Math.round(views * 0.62) };
}

export async function mockAdStats(params: AdStatsParams): Promise<AdStatsResponse> {
  await new Promise((r) => setTimeout(r, 350)); // feel like a network call

  const today = istToday();
  const from = params.from < TRACKING_START ? TRACKING_START : params.from;
  const to = params.to > today ? today : params.to;
  const ads = MOCK_ADS.filter((a) => !params.adId || a.adId === params.adId);

  const perDay: AdStatsPerDay[] = [];
  const perAdAcc = new Map<string, { views: number; clicks: number; whatsappClicks: number; unique: number }>();

  for (let d = from; d <= to; d = addDays(d, 1)) {
    const day = { views: 0, clicks: 0, whatsappClicks: 0, unique: 0 };
    for (const ad of ads) {
      const m = dayFor(ad, d, params.placement);
      day.views += m.views;
      day.clicks += m.clicks;
      day.whatsappClicks += m.whatsappClicks;
      day.unique += m.unique;
      const acc = perAdAcc.get(ad.adId) ?? { views: 0, clicks: 0, whatsappClicks: 0, unique: 0 };
      acc.views += m.views;
      acc.clicks += m.clicks;
      acc.whatsappClicks += m.whatsappClicks;
      acc.unique += m.unique;
      perAdAcc.set(ad.adId, acc);
    }
    if (day.views > 0) {
      perDay.push({
        date: d,
        views: day.views,
        clicks: day.clicks,
        whatsappClicks: day.whatsappClicks,
        ctr: ctr(day),
        uniqueViewers: day.unique,
      });
    }
  }

  const perAd: AdStatsPerAd[] = ads
    .map((ad) => {
      const acc = perAdAcc.get(ad.adId) ?? { views: 0, clicks: 0, whatsappClicks: 0, unique: 0 };
      return {
        adId: ad.adId,
        name: ad.name,
        deleted: ad.deleted,
        status: ad.status,
        placement: ad.placement,
        views: acc.views,
        clicks: acc.clicks,
        whatsappClicks: acc.whatsappClicks,
        ctr: ctr(acc),
        // Deleted ad: unique viewers not kept → null ("—" in the UI).
        uniqueViewers: ad.deleted ? null : Math.round(acc.unique * 0.55),
      };
    })
    .filter((a) => a.views > 0);

  const sum = perAd.reduce(
    (t, a) => ({ views: t.views + a.views, clicks: t.clicks + a.clicks, whatsappClicks: t.whatsappClicks + a.whatsappClicks }),
    { views: 0, clicks: 0, whatsappClicks: 0 }
  );
  const totals: AdStatsMetrics = {
    ...sum,
    ctr: ctr(sum),
    uniqueViewers: sum.views > 0 ? Math.round(sum.views * 0.3) : 0,
  };

  return { range: { from: params.from, to: params.to }, totals, perAd, perDay };
}
