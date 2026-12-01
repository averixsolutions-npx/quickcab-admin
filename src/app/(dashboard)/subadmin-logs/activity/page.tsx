"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import type { Variants } from "framer-motion";
import { Activity, ArrowLeft, CalendarDays, RefreshCw, Users } from "lucide-react";
import { useSubAdminActivityByDate } from "@/lib/hooks/useAdminAccounts";
import type { ActivityGroup, SubAdminActivityRow } from "@/lib/api/admin-accounts";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { StatCardSkeleton } from "@/components/ui/SkeletonLoader";
import { Button } from "@/components/ui/Button";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { cn } from "@/lib/utils";

const sectionVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.06, duration: 0.35, ease: "easeOut" },
  }),
};

const GROUP_OPTIONS: { value: ActivityGroup; label: string; hint: string }[] = [
  { value: "all", label: "All", hint: "Every action" },
  { value: "approved", label: "Approved", hint: "KYC + document approvals" },
  { value: "rejected", label: "Rejected", hint: "KYC + document rejections" },
  { value: "kyc_complete", label: "KYC Complete", hint: "Final KYC approvals only" },
];

const ACTION_SHORT: Record<string, string> = {
  KYC_APPROVED: "KYC Approved",
  KYC_REJECTED: "KYC Rejected",
  KYC_DOCUMENT_APPROVED: "Doc Approved",
  KYC_DOCUMENT_REJECTED: "Doc Rejected",
  KYC_DOC_IMAGE_REPLACED: "Doc Replaced",
  USER_SUSPENDED: "Suspended",
  USER_UNSUSPENDED: "Unsuspended",
  USER_BLOCKED: "Blocked",
  USER_UNBLOCKED: "Unblocked",
  USER_DELETED: "Deleted",
  BOOKING_CANCELLED: "Booking Cancelled",
  BOOKING_DELETED: "Booking Deleted",
};

// Local calendar date as YYYY-MM-DD. The backend stores naive local (IST)
// timestamps, so this must never go through toISOString() (shifts by 5.5h).
function toDateInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

function formatDay(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const dateInputClass = cn(
  "px-3 py-2 text-sm rounded-xl border bg-white dark:bg-dark-surface",
  "border-light-border dark:border-dark-border text-light-text dark:text-dark-text",
  "focus:outline-none focus:border-brand-purple focus:ring-2 focus:ring-brand-purple/10",
  "transition-all duration-150 cursor-pointer"
);

export default function SubAdminActivityByDatePage() {
  const router = useRouter();

  const [fromInput, setFromInput] = useState(() => toDateInput(daysAgo(6)));
  const [toInput, setToInput] = useState(() => toDateInput(new Date()));
  const [applied, setApplied] = useState(() => ({
    dateFrom: toDateInput(daysAgo(6)),
    dateTo: toDateInput(new Date()),
  }));
  const [group, setGroup] = useState<ActivityGroup>("all");
  const [subAdmin, setSubAdmin] = useState("");

  const { data, isLoading, isFetching } = useSubAdminActivityByDate({ ...applied, group });

  // Sub-admin options come from the unfiltered-by-name result, so picking one
  // doesn't make the other names disappear from the dropdown.
  const nameOptions = useMemo(
    () =>
      Object.keys(data?.totals.bySubAdmin ?? {})
        .sort((a, b) => a.localeCompare(b))
        .map((name) => ({ value: name, label: name })),
    [data]
  );

  const rows = useMemo(
    () => (data?.rows ?? []).filter((r) => !subAdmin || r.subAdminName === subAdmin),
    [data, subAdmin]
  );

  const total = rows.reduce((sum, r) => sum + r.total, 0);
  const activeSubAdmins = new Set(rows.map((r) => r.subAdminName)).size;
  const activeDays = new Set(rows.map((r) => r.date)).size;

  // Per-sub-admin totals for the selected range + filters.
  const perSubAdmin = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((r) => map.set(r.subAdminName, (map.get(r.subAdminName) ?? 0) + r.total));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [rows]);

  const rangeInvalid = fromInput > toInput;

  const handleApply = () => {
    if (rangeInvalid) return;
    setApplied({ dateFrom: fromInput, dateTo: toInput });
  };

  const columns: Column<SubAdminActivityRow>[] = [
    {
      key: "date",
      header: "Date",
      sortable: true,
      render: (value) => (
        <span className="font-medium text-light-text dark:text-dark-text">
          {formatDay(String(value))}
        </span>
      ),
    },
    { key: "subAdminName", header: "Sub-admin", sortable: true },
    {
      key: "breakdown",
      header: "What they did",
      render: (_value, row) => (
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(row.breakdown)
            .sort((a, b) => b[1] - a[1])
            .map(([action, count]) => (
              <span
                key={action}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-brand-purple-muted text-brand-purple dark:bg-brand-purple-muted-dark"
              >
                {ACTION_SHORT[action] ?? action.replace(/_/g, " ")}
                <span className="font-bold">{count}</span>
              </span>
            ))}
        </div>
      ),
    },
    { key: "total", header: "Total", sortable: true, align: "right" },
  ];

  return (
    <div className="space-y-6 max-w-[1400px]">
      <motion.div custom={0} variants={sectionVariants} initial="hidden" animate="visible">
        <button
          onClick={() => router.push("/subadmin-logs")}
          className="flex items-center gap-1.5 text-[12px] text-light-text-3 dark:text-dark-text-3 hover:text-brand-purple mb-3 transition-colors"
        >
          <ArrowLeft size={13} />
          Back to SubAdmin Logs
        </button>
        <PageHeader
          title="SubAdmin Activity by Date"
          subtitle="How much work each sub-admin did, day by day"
        />
      </motion.div>

      {/* ── Stats ── */}
      <motion.div
        custom={1}
        variants={sectionVariants}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
      >
        {isLoading ? (
          <>
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </>
        ) : (
          <>
            <StatCard
              index={0}
              label="Total Actions"
              value={total.toLocaleString("en-IN")}
              icon={<Activity size={16} />}
              accentColor="purple"
            />
            <StatCard
              index={1}
              label="Active Sub-admins"
              value={activeSubAdmins}
              icon={<Users size={16} />}
              accentColor="green"
            />
            <StatCard
              index={2}
              label="Days With Activity"
              value={activeDays}
              icon={<CalendarDays size={16} />}
              accentColor="purple"
            />
          </>
        )}
      </motion.div>

      {/* ── Filters ── */}
      <motion.div custom={2} variants={sectionVariants} initial="hidden" animate="visible" className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {GROUP_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setGroup(opt.value)}
              title={opt.hint}
              className={cn(
                "px-3.5 py-1.5 rounded-xl text-[13px] font-medium border transition-all duration-150",
                group === opt.value
                  ? "bg-brand-purple text-white border-brand-purple"
                  : "bg-white dark:bg-dark-surface border-light-border dark:border-dark-border text-light-text-2 dark:text-dark-text-2 hover:border-brand-purple/40"
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-light-text-3 dark:text-dark-text-3">From</label>
            <input type="date" value={fromInput} max={toInput} onChange={(e) => setFromInput(e.target.value)} className={dateInputClass} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-light-text-3 dark:text-dark-text-3">To</label>
            <input type="date" value={toInput} min={fromInput} onChange={(e) => setToInput(e.target.value)} className={dateInputClass} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-light-text-3 dark:text-dark-text-3">Sub-admin</label>
            <FilterSelect
              value={subAdmin}
              onChange={setSubAdmin}
              options={nameOptions}
              placeholder="All sub-admins"
              className="min-w-[180px]"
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

      {/* ── Per sub-admin totals ── */}
      {!isLoading && perSubAdmin.length > 0 && (
        <motion.div custom={3} variants={sectionVariants} initial="hidden" animate="visible" className="card">
          <p className="text-[12px] font-semibold text-light-text-2 dark:text-dark-text-2 mb-3">
            Total per sub-admin in this range
          </p>
          <div className="flex flex-wrap gap-2">
            {perSubAdmin.map(([name, count]) => (
              <button
                key={name}
                onClick={() => setSubAdmin(subAdmin === name ? "" : name)}
                className={cn(
                  "inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-[13px] border transition-all duration-150",
                  subAdmin === name
                    ? "bg-brand-purple-muted border-brand-purple text-brand-purple"
                    : "border-light-border dark:border-dark-border text-light-text dark:text-dark-text hover:border-brand-purple/40"
                )}
              >
                {name}
                <span className="font-bold">{count.toLocaleString("en-IN")}</span>
              </button>
            ))}
          </div>
        </motion.div>
      )}

      {/* ── Date-wise table ── */}
      <motion.div custom={4} variants={sectionVariants} initial="hidden" animate="visible">
        <DataTable
          columns={columns}
          data={rows}
          isLoading={isLoading}
          rowKey={(r) => `${r.date}|${r.subAdminName}`}
          pageSize={20}
          emptyMessage="No activity in this range"
          emptyDescription="No sub-admin did any matching work in the selected dates. Try a wider range or the All filter."
        />
      </motion.div>
    </div>
  );
}
