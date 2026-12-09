"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import type { Variants } from "framer-motion";
import { useDriverAvailability } from "@/lib/hooks/useDriverAvailability";
import { usePartnerCities } from "@/lib/hooks/usePartners";
import { DriverAvailabilityTable } from "@/components/drivers/DriverAvailabilityTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { SearchInput } from "@/components/ui/SearchInput";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { Button } from "@/components/ui/Button";
import type { DriverAvailabilityStatusFilter } from "@/types/driver-availability";

const sectionVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { delay: i * 0.06, duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] },
  }),
};

const PAGE_SIZE = 15;

// No `status` in the URL means all statuses (the select's empty option).
const STATUS_OPTIONS: { value: DriverAvailabilityStatusFilter; label: string }[] = [
  { value: "OPEN",      label: "Open" },
  { value: "ACCEPTED",  label: "Accepted" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "EXPIRED",   label: "Expired" },
];
const VALID_STATUSES = STATUS_OPTIONS.map((o) => o.value as string);

// dateFrom / dateTo filter on createdAt and go to the server as picked
// (yyyy-MM-dd), the same convention as the other admin date filters.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (v: string | null) => (v && DATE_RE.test(v) ? v : "");

function DriverAvailabilityPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // ── URL-driven filter state ──────────────────────────────────────────────
  const page      = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const search    = searchParams.get("search") ?? "";
  const city      = searchParams.get("city")   ?? "";
  const rawStatus = searchParams.get("status") ?? "";
  const status    = VALID_STATUSES.includes(rawStatus) ? rawStatus : "";
  const dateFrom  = validDate(searchParams.get("dateFrom"));
  const dateTo    = validDate(searchParams.get("dateTo"));

  // SearchInput re-runs onSearch whenever the callback changes, so the
  // callbacks below must stay stable: read the latest params from a ref.
  const searchParamsRef = useRef(new URLSearchParams(searchParams.toString()));
  useEffect(() => {
    searchParamsRef.current = new URLSearchParams(searchParams.toString());
  }, [searchParams]);

  // Bumped by "Clear filters" to remount SearchInput, which keeps its own text.
  const [searchKey, setSearchKey] = useState(0);

  const updateParams = useCallback((updates: Record<string, string>) => {
    const params = new URLSearchParams(searchParamsRef.current.toString());
    Object.entries(updates).forEach(([k, v]) => {
      if (v) params.set(k, v);
      else params.delete(k);
    });
    // Update the ref now, not after the URL lands: a SearchInput remounted by
    // "Clear filters" reports "" on mount and must see the cleared params.
    searchParamsRef.current = params;
    router.replace(`?${params.toString()}`);
  }, [router]);

  const handleSearch = useCallback((v: string) => {
    if (v === (searchParamsRef.current.get("search") ?? "")) return;
    updateParams({ search: v, page: "1" });
  }, [updateParams]);

  // ── Data ─────────────────────────────────────────────────────────────────
  const { data: citiesData } = usePartnerCities();
  const cities = citiesData ?? [];

  const { data, isLoading } = useDriverAvailability({
    page,
    limit: PAGE_SIZE,
    status: (status as DriverAvailabilityStatusFilter) || undefined,
    city: city || undefined,
    search: search || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  });

  const rows       = data?.items ?? [];
  const pagination = data?.pagination;
  const hasFilters = !!(status || city || search || dateFrom || dateTo);

  return (
    <div className="space-y-6 max-w-[1600px]">
      <motion.div custom={0} variants={sectionVariants} initial="hidden" animate="visible">
        <PageHeader
          title="Driver Availability"
          subtitle="Drivers who have posted that they are free to drive, and the partners who accepted them. Read-only."
        />
      </motion.div>

      <motion.div
        custom={1}
        variants={sectionVariants}
        initial="hidden"
        animate="visible"
        className="space-y-4"
      >
        {/* ── Filters ──────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
          <SearchInput
            key={searchKey}
            placeholder="Search by name or mobile..."
            onSearch={handleSearch}
            // Only "Clear filters" remounts it, in the same render as the URL
            // update, so `search` is still the old value then: start empty.
            defaultValue={searchKey === 0 ? search : ""}
            className="sm:w-64"
          />
          <FilterSelect
            value={status}
            onChange={(v) => updateParams({ status: v, page: "1" })}
            options={STATUS_OPTIONS}
            placeholder="All statuses"
            className="sm:w-40"
          />
          <FilterSelect
            value={city}
            onChange={(v) => updateParams({ city: v, page: "1" })}
            options={cities.map((c) => ({ value: c.city, label: c.city }))}
            placeholder="All Cities"
            className="sm:w-40"
          />
          <div className="flex items-center gap-2">
            <label
              htmlFor="da-from"
              className="text-[13px] text-light-text-2 dark:text-dark-text-2 whitespace-nowrap"
            >
              Posted from
            </label>
            <input
              id="da-from"
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => updateParams({ dateFrom: e.target.value, page: "1" })}
              className="input-base py-1.5 text-sm sm:w-40"
            />
          </div>
          <div className="flex items-center gap-2">
            <label
              htmlFor="da-to"
              className="text-[13px] text-light-text-2 dark:text-dark-text-2 whitespace-nowrap"
            >
              to
            </label>
            <input
              id="da-to"
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => updateParams({ dateTo: e.target.value, page: "1" })}
              className="input-base py-1.5 text-sm sm:w-40"
            />
          </div>
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                updateParams({
                  status: "", city: "", search: "", dateFrom: "", dateTo: "", page: "1",
                });
                setSearchKey((k) => k + 1);
              }}
            >
              Clear filters
            </Button>
          )}
          <div className="flex-1" />
          {pagination && (
            <span className="text-[12px] text-light-text-3 dark:text-dark-text-3">
              {pagination.total.toLocaleString("en-IN")} result{pagination.total === 1 ? "" : "s"}
            </span>
          )}
        </div>

        <DriverAvailabilityTable
          rows={rows}
          isLoading={isLoading}
          page={page}
          totalPages={pagination?.totalPages ?? 1}
          total={pagination?.total ?? 0}
          limit={PAGE_SIZE}
          onPageChange={(n) => updateParams({ page: String(n) })}
          emptyDescription={
            hasFilters
              ? "Try adjusting your search or filters"
              : "No driver has posted availability yet"
          }
        />
      </motion.div>
    </div>
  );
}

export default function DriverAvailabilityPage() {
  return (
    <Suspense fallback={null}>
      <DriverAvailabilityPageContent />
    </Suspense>
  );
}
