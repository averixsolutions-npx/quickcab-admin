"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import type { Variants } from "framer-motion";
import {
  ArrowLeft,
  BarChart3,
  Eye,
  Link2,
  MessageCircle,
  MousePointerClick,
  RefreshCw,
  X,
} from "lucide-react";
import { useAdStats } from "@/lib/hooks/useAds";
import {
  ADS_STATS_MOCK,
  AD_PLACEMENT_LABELS,
  type AdStatsPerAd,
  type AdStatsPerDay,
  type AdStatsPlacement,
} from "@/lib/api/ads";
import { AD_STATUS_META, addDays, formatYmd, istToday } from "@/lib/adSchedule";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { StatCardSkeleton, Skeleton } from "@/components/ui/SkeletonLoader";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { EmptyState } from "@/components/ui/EmptyState";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { AreaChart } from "@/components/charts/AreaChart";
import { cn } from "@/lib/utils";

const sectionVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.06, duration: 0.35, ease: "easeOut" },
  }),
};

type Metric = "views" | "clicks" | "whatsappClicks" | "ctr";

const METRICS: { key: Metric; label: string; color: string; unit: string }[] = [
  { key: "views", label: "Views", color: "#5E5CE6", unit: "views" },
  { key: "clicks", label: "Link taps", color: "#0A84FF", unit: "link taps" },
  { key: "whatsappClicks", label: "WhatsApp taps", color: "#16A34A", unit: "WhatsApp taps" },
  { key: "ctr", label: "CTR", color: "#F97316", unit: "CTR" },
];

const PRESETS = [7, 30, 90] as const;

const PLACEMENT_OPTIONS: { value: AdStatsPlacement; label: string }[] = [
  { value: "FEED", label: AD_PLACEMENT_LABELS.FEED },
  { value: "NEARBY", label: AD_PLACEMENT_LABELS.NEARBY },
  { value: "WALLET", label: AD_PLACEMENT_LABELS.WALLET },
];

const dateInputClass = cn(
  "px-3 py-2 text-sm rounded-xl border bg-white dark:bg-dark-surface",
  "border-light-border dark:border-dark-border text-light-text dark:text-dark-text",
  "focus:outline-none focus:border-brand-purple focus:ring-2 focus:ring-brand-purple/10",
  "transition-all duration-150 cursor-pointer"
);

const fmtInt = (n: number) => n.toLocaleString("en-IN");
const fmtPct = (fraction: number) => `${(fraction * 100).toFixed(1)}%`;
const fmtUnique = (n: number | null) => (n == null ? "—" : fmtInt(n));

interface Applied {
  from: string;
  to: string;
  placement: AdStatsPlacement | "";
}

export default function AdStatsPage() {
  const router = useRouter();
  const today = istToday();

  // Dates are plain IST "YYYY-MM-DD" strings end to end (never toISOString).
  const [fromInput, setFromInput] = useState(() => addDays(today, -6));
  const [toInput, setToInput] = useState(today);
  const [placementInput, setPlacementInput] = useState<AdStatsPlacement | "">("");
  const [applied, setApplied] = useState<Applied>(() => ({
    from: addDays(today, -6),
    to: today,
    placement: "",
  }));
  const [preset, setPreset] = useState<number | null>(7);
  const [metric, setMetric] = useState<Metric>("views");
  const [focus, setFocus] = useState<{ adId: string; label: string } | null>(null);

  const baseParams = {
    from: applied.from,
    to: applied.to,
    ...(applied.placement ? { placement: applied.placement } : {}),
  };
  const overall = useAdStats(baseParams);
  const focused = useAdStats({ ...baseParams, adId: focus?.adId }, !!focus);

  // Tiles + chart follow the focused ad; the table always lists every ad.
  const view = focus ? focused.data : overall.data;
  const viewLoading = focus ? focused.isLoading : overall.isLoading;
  const isFetching = overall.isFetching || focused.isFetching;

  const rangeInvalid = fromInput > toInput;

  const apply = (next: Applied) => {
    setApplied(next);
    setFocus(null);
  };
  const handleApply = () => {
    if (rangeInvalid) return;
    setPreset(null);
    apply({ from: fromInput, to: toInput, placement: placementInput });
  };
  const handlePreset = (days: number) => {
    const from = addDays(today, -(days - 1));
    setPreset(days);
    setFromInput(from);
    setToInput(today);
    apply({ from, to: today, placement: placementInput });
  };
  const handlePlacement = (value: string) => {
    const placement = value as AdStatsPlacement | "";
    setPlacementInput(placement);
    if (!rangeInvalid) apply({ from: fromInput, to: toInput, placement });
  };

  // One point per day in range (missing days → 0), capped at today.
  const chartData = useMemo(() => {
    if (!view) return [];
    const byDate = new Map<string, AdStatsPerDay>(view.perDay.map((d) => [d.date, d]));
    const last = applied.to > today ? today : applied.to;
    const points: { label: string; value: number }[] = [];
    for (let d = applied.from; d <= last; d = addDays(d, 1)) {
      const row = byDate.get(d);
      const raw = row ? row[metric] : 0;
      points.push({
        label: formatYmd(d, { year: false }),
        value: metric === "ctr" ? Math.round(raw * 1000) / 10 : raw,
      });
    }
    return points;
  }, [view, applied.from, applied.to, metric, today]);

  const perAd = useMemo(
    () => [...(overall.data?.perAd ?? [])].sort((a, b) => b.views - a.views),
    [overall.data]
  );

  const totals = view?.totals;
  const isEmpty = !!view && view.totals.views === 0 && view.perAd.length === 0;
  const activeMetric = METRICS.find((m) => m.key === metric)!;
  const rangeLabel = `${formatYmd(applied.from)} – ${formatYmd(applied.to)}`;

  const columns: Column<AdStatsPerAd>[] = [
    {
      key: "name",
      header: "Ad",
      sortable: true,
      render: (_v, row) =>
        row.deleted || !row.name ? (
          <span className="italic text-light-text-3 dark:text-dark-text-3">Deleted ad</span>
        ) : (
          <span className="font-medium text-light-text dark:text-dark-text">{row.name}</span>
        ),
    },
    {
      key: "status",
      header: "Status",
      render: (_v, row) =>
        row.status ? (
          <Badge variant={AD_STATUS_META[row.status].variant}>{AD_STATUS_META[row.status].label}</Badge>
        ) : (
          <span className="text-light-text-3 dark:text-dark-text-3">—</span>
        ),
    },
    {
      key: "placement",
      header: "Placement",
      render: (_v, row) => (row.placement ? AD_PLACEMENT_LABELS[row.placement] : "—"),
    },
    { key: "views", header: "Views", sortable: true, align: "right", render: (v) => fmtInt(Number(v)) },
    {
      key: "uniqueViewers",
      header: "Unique",
      sortable: true,
      align: "right",
      render: (v) => fmtUnique(v as number | null),
    },
    { key: "clicks", header: "Link taps", sortable: true, align: "right", render: (v) => fmtInt(Number(v)) },
    {
      key: "whatsappClicks",
      header: "WhatsApp taps",
      sortable: true,
      align: "right",
      render: (v) => fmtInt(Number(v)),
    },
    {
      key: "ctr",
      header: "CTR",
      sortable: true,
      align: "right",
      render: (v) => <span className="font-semibold">{fmtPct(Number(v))}</span>,
    },
  ];

  return (
    <div className="space-y-6 max-w-[1400px]">
      <motion.div custom={0} variants={sectionVariants} initial="hidden" animate="visible">
        <button
          onClick={() => router.push("/ads")}
          className="flex items-center gap-1.5 text-[12px] text-light-text-3 dark:text-dark-text-3 hover:text-brand-purple mb-3 transition-colors"
        >
          <ArrowLeft size={13} />
          Back to Advertisements
        </button>
        <PageHeader
          title="Ad Stats"
          subtitle="Views, taps and click-through rate for in-app ads (IST days)"
        />
        {ADS_STATS_MOCK && (
          <p className="-mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] font-medium bg-orange-50 text-orange-700 dark:bg-brand-orange-muted dark:text-brand-orange">
            Sample data: the stats API is not connected yet (NEXT_PUBLIC_ADS_STATS_MOCK=1)
          </p>
        )}
      </motion.div>

      {/* ── Filters ── */}
      <motion.div custom={1} variants={sectionVariants} initial="hidden" animate="visible" className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((days) => (
            <button
              key={days}
              onClick={() => handlePreset(days)}
              className={cn(
                "px-3.5 py-1.5 rounded-xl text-[13px] font-medium border transition-all duration-150",
                preset === days
                  ? "bg-brand-purple text-white border-brand-purple"
                  : "bg-white dark:bg-dark-surface border-light-border dark:border-dark-border text-light-text-2 dark:text-dark-text-2 hover:border-brand-purple/40"
              )}
            >
              Last {days} days
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-light-text-3 dark:text-dark-text-3">From</label>
            <input
              type="date"
              value={fromInput}
              max={toInput}
              onChange={(e) => setFromInput(e.target.value)}
              className={dateInputClass}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-light-text-3 dark:text-dark-text-3">To</label>
            <input
              type="date"
              value={toInput}
              min={fromInput}
              max={today}
              onChange={(e) => setToInput(e.target.value)}
              className={dateInputClass}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-light-text-3 dark:text-dark-text-3">Screen</label>
            <FilterSelect
              value={placementInput}
              onChange={handlePlacement}
              options={PLACEMENT_OPTIONS}
              placeholder="All screens"
              className="min-w-[160px]"
            />
          </div>
          <Button
            variant="primary"
            size="md"
            icon={<RefreshCw size={14} />}
            loading={isFetching}
            onClick={handleApply}
            disabled={rangeInvalid}
          >
            Apply
          </Button>
        </div>
        {rangeInvalid && (
          <p className="text-[12px] text-brand-red">The “From” date must be on or before the “To” date.</p>
        )}
      </motion.div>

      {overall.isError ? (
        <div className="card flex flex-col items-center justify-center py-16 gap-2 text-center">
          <p className="text-[14px] font-medium text-light-text dark:text-dark-text">Couldn&apos;t load ad stats</p>
          <p className="text-[13px] text-light-text-3 dark:text-dark-text-3">
            The server returned an error. Please try again in a moment.
          </p>
        </div>
      ) : (
        <>
          {/* ── Tiles ── */}
          <motion.div
            custom={2}
            variants={sectionVariants}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-2 lg:grid-cols-4 gap-4"
          >
            {viewLoading || !totals ? (
              <>
                <StatCardSkeleton />
                <StatCardSkeleton />
                <StatCardSkeleton />
                <StatCardSkeleton />
              </>
            ) : (
              <>
                <StatCard
                  index={0}
                  label="Views"
                  value={fmtInt(totals.views)}
                  subtext={`${fmtUnique(totals.uniqueViewers)} unique viewers`}
                  hint="Unique viewers: the number of different people who saw an ad in this range. One person viewing several times counts once. Shows — when the server doesn't report it for the chosen dates or screen."
                  hintAlign="start"
                  icon={<Eye size={16} />}
                  accentColor="purple"
                  onClick={() => setMetric("views")}
                />
                <StatCard
                  index={1}
                  label="Link taps"
                  value={fmtInt(totals.clicks)}
                  icon={<Link2 size={16} />}
                  accentColor="purple"
                  onClick={() => setMetric("clicks")}
                />
                <StatCard
                  index={2}
                  label="WhatsApp taps"
                  value={fmtInt(totals.whatsappClicks)}
                  icon={<MessageCircle size={16} />}
                  accentColor="green"
                  onClick={() => setMetric("whatsappClicks")}
                />
                <StatCard
                  index={3}
                  label="CTR"
                  value={fmtPct(totals.ctr)}
                  subtext="(link + WhatsApp taps) ÷ views"
                  hint="Click-through rate: link taps plus WhatsApp taps, divided by views. One view can lead to both a link tap and a WhatsApp tap, so with small numbers CTR can go above 100%."
                  icon={<MousePointerClick size={16} />}
                  accentColor="orange"
                  onClick={() => setMetric("ctr")}
                />
              </>
            )}
          </motion.div>

          {/* ── Per-day chart ── */}
          <motion.div custom={3} variants={sectionVariants} initial="hidden" animate="visible" className="card">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <p className="text-[15px] font-semibold text-light-text dark:text-dark-text">
                  {activeMetric.label} per day
                </p>
                <p className="text-[12px] text-light-text-3 dark:text-dark-text-3">
                  {rangeLabel}
                  {applied.placement ? ` · ${AD_PLACEMENT_LABELS[applied.placement]}` : " · All screens"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {focus && (
                  <button
                    onClick={() => setFocus(null)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] bg-brand-purple-muted text-brand-purple dark:bg-brand-purple-muted-dark"
                  >
                    {focus.label}
                    <X size={12} />
                  </button>
                )}
                <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-xl bg-light-surface-2 dark:bg-dark-surface">
                  {METRICS.map((m) => (
                    <button
                      key={m.key}
                      onClick={() => setMetric(m.key)}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all duration-200",
                        metric === m.key
                          ? "bg-brand-purple text-white"
                          : "text-light-text-2 dark:text-dark-text-2 hover:text-light-text dark:hover:text-dark-text"
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {viewLoading ? (
              <Skeleton className="w-full h-[240px]" rounded="lg" />
            ) : isEmpty ? (
              <EmptyState
                icon={<BarChart3 size={22} />}
                title="No ad activity in this range"
                description="No views or taps were recorded for these dates. Try a wider range or All screens."
              />
            ) : (
              <AreaChart
                data={chartData}
                height={240}
                color={activeMetric.color}
                valueLabel={metric === "ctr" ? "CTR" : activeMetric.unit}
                formatValue={metric === "ctr" ? (v) => `${v}%` : (v) => fmtInt(v)}
              />
            )}
          </motion.div>

          {/* ── Per-ad table ── */}
          <motion.div custom={4} variants={sectionVariants} initial="hidden" animate="visible" className="space-y-2">
            <p className="text-[13px] font-semibold text-light-text dark:text-dark-text">
              By ad{" "}
              <span className="font-normal text-light-text-3 dark:text-dark-text-3">
                · click a row to chart that ad
              </span>
            </p>
            <DataTable
              columns={columns}
              data={perAd}
              isLoading={overall.isLoading}
              rowKey="adId"
              pageSize={15}
              onRowClick={(row) =>
                setFocus((f) =>
                  f?.adId === row.adId ? null : { adId: row.adId, label: row.name ?? "Deleted ad" }
                )
              }
              emptyMessage="No ad activity in this range"
              emptyDescription="No ad was viewed or tapped on these dates."
            />
          </motion.div>
        </>
      )}
    </div>
  );
}
