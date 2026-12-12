"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import type { Variants } from "framer-motion";
import {
  Activity,
  ArrowLeft,
  CheckCircle,
  ClipboardCheck,
  RefreshCw,
  X,
  XCircle,
} from "lucide-react";
import {
  useAdminAccounts,
  useSubAdminActivityByDate,
  useSubAdminActivityDetails,
} from "@/lib/hooks/useAdminAccounts";
import type {
  ActivityGroup,
  SubAdminActivityDetail,
  SubAdminActivityRow,
} from "@/lib/api/admin-accounts";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { StatCardSkeleton } from "@/components/ui/SkeletonLoader";
import { Button } from "@/components/ui/Button";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { Pagination } from "@/components/ui/Pagination";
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

// What each filter means, in terms of logged actions.
//   KYC Complete = final KYC approval only.
//   Approved     = final KYC approval + single-document approvals.
//   Rejected     = whole-KYC rejection + single-document rejections.
const GROUP_ACTIONS: Record<ActivityGroup, string[] | null> = {
  all: null,
  approved: ["KYC_APPROVED", "KYC_DOCUMENT_APPROVED"],
  rejected: ["KYC_REJECTED", "KYC_DOCUMENT_REJECTED"],
  kyc_complete: ["KYC_APPROVED"],
};

const GROUP_OPTIONS: { value: ActivityGroup; label: string; hint: string }[] = [
  { value: "all", label: "All", hint: "Every action" },
  { value: "approved", label: "Approved", hint: "KYC approvals + document approvals" },
  { value: "rejected", label: "Rejected", hint: "KYC rejections + document rejections" },
  { value: "kyc_complete", label: "KYC Complete", hint: "Final KYC approvals only" },
];

const ACTION_SHORT: Record<string, string> = {
  KYC_APPROVED: "KYC Complete",
  KYC_REJECTED: "KYC Rejected",
  KYC_DOCUMENT_APPROVED: "Doc Approved",
  KYC_DOCUMENT_REJECTED: "Doc Rejected",
  KYC_DOC_IMAGE_REPLACED: "Doc Replaced",
  USER_SUSPENDED: "Suspended",
  USER_UNSUSPENDED: "Unsuspended",
  USER_BLOCKED: "Blocked",
  USER_UNBLOCKED: "Unblocked",
  USER_DELETED: "Deleted",
  USER_IDENTITY_UPDATED: "Identity edited",
  BOOKING_CANCELLED: "Booking Cancelled",
  CALL_LOGGED: "Call Logged",
};

function actionLabel(action: string): string {
  return ACTION_SHORT[action] ?? action.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

const sumActions = (breakdown: Record<string, number>, actions: string[] | null): number =>
  actions
    ? actions.reduce((sum, a) => sum + (breakdown[a] ?? 0), 0)
    : Object.values(breakdown).reduce((sum, n) => sum + n, 0);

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

// 'YYYY-MM-DD HH:mm:ss' (already local) → '01 Dec 2026, 10:05'
function formatStamp(stamp: string): string {
  const [datePart, timePart = "00:00:00"] = stamp.split(" ");
  const [y, m, d] = datePart.split("-").map(Number);
  const day = new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  return `${day}, ${timePart.slice(0, 5)}`;
}

function humanizeDocument(key: string | null): string {
  if (!key) return "—";
  return key.replace(/([A-Z])/g, " $1").replace(/^\w/, (c) => c.toUpperCase());
}

const dateInputClass = cn(
  "px-3 py-2 text-sm rounded-xl border bg-white dark:bg-dark-surface",
  "border-light-border dark:border-dark-border text-light-text dark:text-dark-text",
  "focus:outline-none focus:border-brand-purple focus:ring-2 focus:ring-brand-purple/10",
  "transition-all duration-150 cursor-pointer"
);

function ActionBadge({ action }: { action: string }) {
  const tone = action.includes("REJECTED")
    ? "bg-brand-red-muted text-brand-red"
    : action.includes("APPROVED")
      ? "bg-green-50 text-green-700 dark:bg-brand-green-muted/20 dark:text-brand-green"
      : "bg-brand-purple-muted text-brand-purple dark:bg-brand-purple-muted-dark";
  return (
    <span className={cn("inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap", tone)}>
      {actionLabel(action)}
    </span>
  );
}

interface SubAdminSummaryRow {
  name: string;
  kycComplete: number;
  approved: number;
  rejected: number;
  total: number;
  lastActive: string;
  isActive: boolean | null; // null = no account found (old/removed)
}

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
  const [focus, setFocus] = useState<{ date: string; name: string } | null>(null);
  const [detailsPage, setDetailsPage] = useState(1);

  // One fetch for the whole range; filters below are applied in the browser so
  // the tiles, per-sub-admin table and day-wise table always agree.
  const { data, isLoading, isFetching } = useSubAdminActivityByDate(applied);
  const { data: accounts } = useAdminAccounts({ role: "SUBADMIN", pageSize: 100 });

  const allRows = useMemo(() => data?.rows ?? [], [data]);

  // ── Every sub-admin account, including ones with no work in this range ──
  const summary = useMemo<SubAdminSummaryRow[]>(() => {
    const map = new Map<string, SubAdminSummaryRow>();
    (accounts?.items ?? []).forEach((a) =>
      map.set(a.name, { name: a.name, kycComplete: 0, approved: 0, rejected: 0, total: 0, lastActive: "", isActive: a.isActive })
    );
    allRows.forEach((r) => {
      const row =
        map.get(r.subAdminName) ??
        { name: r.subAdminName, kycComplete: 0, approved: 0, rejected: 0, total: 0, lastActive: "", isActive: null };
      row.kycComplete += sumActions(r.breakdown, GROUP_ACTIONS.kyc_complete);
      row.approved += sumActions(r.breakdown, GROUP_ACTIONS.approved);
      row.rejected += sumActions(r.breakdown, GROUP_ACTIONS.rejected);
      row.total += r.total;
      if (r.date > row.lastActive) row.lastActive = r.date;
      map.set(r.subAdminName, row);
    });
    return [...map.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  }, [accounts, allRows]);

  const nameOptions = useMemo(
    () => summary.map((s) => ({ value: s.name, label: s.name })),
    [summary]
  );

  // ── Tiles (respect the sub-admin filter, not the action filter) ──
  const scoped = useMemo(
    () => allRows.filter((r) => !subAdmin || r.subAdminName === subAdmin),
    [allRows, subAdmin]
  );
  const tiles = useMemo(
    () =>
      scoped.reduce(
        (t, r) => ({
          total: t.total + r.total,
          kycComplete: t.kycComplete + sumActions(r.breakdown, GROUP_ACTIONS.kyc_complete),
          approved: t.approved + sumActions(r.breakdown, GROUP_ACTIONS.approved),
          rejected: t.rejected + sumActions(r.breakdown, GROUP_ACTIONS.rejected),
        }),
        { total: 0, kycComplete: 0, approved: 0, rejected: 0 }
      ),
    [scoped]
  );

  // ── Day-wise rows for the chosen action filter ──
  const dayRows = useMemo<SubAdminActivityRow[]>(() => {
    const actions = GROUP_ACTIONS[group];
    return scoped
      .map((r) => {
        if (!actions) return r;
        const breakdown = Object.fromEntries(
          Object.entries(r.breakdown).filter(([a]) => actions.includes(a))
        );
        return { ...r, breakdown, total: sumActions(breakdown, null) };
      })
      .filter((r) => r.total > 0);
  }, [scoped, group]);

  // ── Details (individual actions) ──
  const detailsQuery = useSubAdminActivityDetails({
    dateFrom: focus ? focus.date : applied.dateFrom,
    dateTo: focus ? focus.date : applied.dateTo,
    subAdminName: focus ? focus.name : subAdmin || undefined,
    group,
    page: detailsPage,
    limit: 20,
  });
  const details = detailsQuery.data;

  const rangeInvalid = fromInput > toInput;

  const handleApply = () => {
    if (rangeInvalid) return;
    setApplied({ dateFrom: fromInput, dateTo: toInput });
    setFocus(null);
    setDetailsPage(1);
  };
  const changeGroup = (g: ActivityGroup) => {
    setGroup(g);
    setDetailsPage(1);
  };
  const changeSubAdmin = (name: string) => {
    setSubAdmin(name);
    setFocus(null);
    setDetailsPage(1);
  };

  const summaryColumns: Column<SubAdminSummaryRow>[] = [
    {
      key: "name",
      header: "Sub-admin",
      sortable: true,
      render: (value, row) => (
        <span className="flex items-center gap-2">
          <span className="font-medium text-light-text dark:text-dark-text">{String(value)}</span>
          {row.isActive === false && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-light-surface-2 dark:bg-dark-surface text-light-text-3">Inactive</span>
          )}
        </span>
      ),
    },
    { key: "kycComplete", header: "KYC Complete", sortable: true, align: "right" },
    { key: "approved", header: "Approved", sortable: true, align: "right" },
    {
      key: "rejected",
      header: "Rejected",
      sortable: true,
      align: "right",
      render: (value) => (
        <span className={cn(Number(value) > 0 && "text-brand-red font-semibold")}>{String(value)}</span>
      ),
    },
    { key: "total", header: "All actions", sortable: true, align: "right" },
    {
      key: "lastActive",
      header: "Last active",
      sortable: true,
      render: (value) =>
        value ? (
          formatDay(String(value))
        ) : (
          <span className="text-light-text-3 dark:text-dark-text-3">No activity in range</span>
        ),
    },
  ];

  const dayColumns: Column<SubAdminActivityRow>[] = [
    {
      key: "date",
      header: "Date",
      sortable: true,
      render: (value) => (
        <span className="font-medium text-light-text dark:text-dark-text">{formatDay(String(value))}</span>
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
                className={cn(
                  "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium",
                  action.includes("REJECTED")
                    ? "bg-brand-red-muted text-brand-red"
                    : "bg-brand-purple-muted text-brand-purple dark:bg-brand-purple-muted-dark"
                )}
              >
                {actionLabel(action)}
                <span className="font-bold">{count}</span>
              </span>
            ))}
        </div>
      ),
    },
    { key: "total", header: "Total", sortable: true, align: "right" },
  ];

  const detailColumns: Column<SubAdminActivityDetail>[] = [
    {
      key: "createdAt",
      header: "When",
      render: (value) => <span className="whitespace-nowrap">{formatStamp(String(value))}</span>,
    },
    { key: "subAdminName", header: "Sub-admin" },
    {
      key: "action",
      header: "Action",
      render: (value) => <ActionBadge action={String(value)} />,
    },
    {
      key: "targetName",
      header: "User",
      render: (_value, row) =>
        row.targetName || row.targetMobile ? (
          <div>
            <p className="text-[13px] font-medium text-light-text dark:text-dark-text">{row.targetName ?? "—"}</p>
            <p className="text-[11px] text-light-text-3 dark:text-dark-text-3">{row.targetMobile ?? ""}</p>
          </div>
        ) : (
          <span className="text-[12px] text-light-text-3 dark:text-dark-text-3">
            Deleted user · #{row.targetId.slice(-8).toUpperCase()}
          </span>
        ),
    },
    {
      key: "document",
      header: "Document",
      render: (value) => humanizeDocument(value as string | null),
    },
    {
      key: "reason",
      header: "Reason / note",
      render: (value) =>
        value ? (
          <span className="text-[12px] text-light-text dark:text-dark-text">{String(value)}</span>
        ) : (
          <span className="text-light-text-3 dark:text-dark-text-3">—</span>
        ),
    },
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
          subtitle="Track every sub-admin: how much work they did each day, and exactly what they approved or rejected"
        />
      </motion.div>

      {/* ── Tiles ── */}
      <motion.div
        custom={1}
        variants={sectionVariants}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {isLoading ? (
          <>
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </>
        ) : (
          <>
            <StatCard index={0} label="All Actions" value={tiles.total.toLocaleString("en-IN")} icon={<Activity size={16} />} accentColor="purple" onClick={() => changeGroup("all")} />
            <StatCard index={1} label="KYC Complete" value={tiles.kycComplete.toLocaleString("en-IN")} subtext="Final KYC approvals" icon={<ClipboardCheck size={16} />} accentColor="green" onClick={() => changeGroup("kyc_complete")} />
            <StatCard index={2} label="Approved" value={tiles.approved.toLocaleString("en-IN")} subtext="KYC + documents" icon={<CheckCircle size={16} />} accentColor="green" onClick={() => changeGroup("approved")} />
            <StatCard index={3} label="Rejected" value={tiles.rejected.toLocaleString("en-IN")} subtext="KYC + documents" icon={<XCircle size={16} />} accentColor="red" onClick={() => changeGroup("rejected")} />
          </>
        )}
      </motion.div>

      {/* ── Filters ── */}
      <motion.div custom={2} variants={sectionVariants} initial="hidden" animate="visible" className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {GROUP_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => changeGroup(opt.value)}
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
            <FilterSelect value={subAdmin} onChange={changeSubAdmin} options={nameOptions} placeholder="All sub-admins" className="min-w-[180px]" />
          </div>
          <Button variant="primary" size="md" icon={<RefreshCw size={14} />} loading={isFetching} onClick={handleApply} disabled={rangeInvalid}>
            Apply
          </Button>
        </div>
        {rangeInvalid && (
          <p className="text-[12px] text-brand-red">The “From” date must be on or before the “To” date.</p>
        )}
      </motion.div>

      {/* ── All sub-admins ── */}
      <motion.div custom={3} variants={sectionVariants} initial="hidden" animate="visible" className="space-y-2">
        <p className="text-[13px] font-semibold text-light-text dark:text-dark-text">
          All sub-admins <span className="font-normal text-light-text-3 dark:text-dark-text-3">· click a name to filter</span>
        </p>
        <DataTable
          columns={summaryColumns}
          data={summary}
          isLoading={isLoading}
          rowKey="name"
          pageSize={10}
          onRowClick={(row) => changeSubAdmin(subAdmin === row.name ? "" : row.name)}
          emptyMessage="No sub-admins found"
          emptyDescription="Create a sub-admin from the SubAdmin Logs page."
        />
      </motion.div>

      {/* ── Day-wise ── */}
      <motion.div custom={4} variants={sectionVariants} initial="hidden" animate="visible" className="space-y-2">
        <p className="text-[13px] font-semibold text-light-text dark:text-dark-text">
          Day by day <span className="font-normal text-light-text-3 dark:text-dark-text-3">· click a row to see its details</span>
        </p>
        <DataTable
          columns={dayColumns}
          data={dayRows}
          isLoading={isLoading}
          rowKey={(r) => `${r.date}|${r.subAdminName}`}
          pageSize={15}
          onRowClick={(row) => {
            setFocus({ date: row.date, name: row.subAdminName });
            setDetailsPage(1);
          }}
          emptyMessage="No activity in this range"
          emptyDescription="No sub-admin did any matching work in the selected dates. Try a wider range or the All filter."
        />
      </motion.div>

      {/* ── Details ── */}
      <motion.div custom={5} variants={sectionVariants} initial="hidden" animate="visible" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] font-semibold text-light-text dark:text-dark-text">
            Details{" "}
            <span className="font-normal text-light-text-3 dark:text-dark-text-3">
              · {GROUP_OPTIONS.find((g) => g.value === group)?.label}
              {details ? ` · ${details.pagination.total.toLocaleString("en-IN")} action${details.pagination.total === 1 ? "" : "s"}` : ""}
            </span>
          </p>
          {focus && (
            <button
              onClick={() => {
                setFocus(null);
                setDetailsPage(1);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] bg-brand-purple-muted text-brand-purple"
            >
              {focus.name} · {formatDay(focus.date)}
              <X size={12} />
            </button>
          )}
        </div>
        <DataTable
          columns={detailColumns}
          data={details?.items ?? []}
          isLoading={detailsQuery.isLoading}
          rowKey="id"
          showPagination={false}
          pageSize={20}
          emptyMessage="No matching actions"
          emptyDescription="Nothing was logged for these filters."
        />
        {details && details.pagination.totalPages > 1 && (
          <Pagination
            page={details.pagination.page}
            totalPages={details.pagination.totalPages}
            total={details.pagination.total}
            limit={details.pagination.limit}
            onPageChange={setDetailsPage}
          />
        )}
      </motion.div>
    </div>
  );
}
