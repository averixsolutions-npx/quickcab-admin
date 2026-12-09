"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import type { Variants } from "framer-motion";
import { usePartnerAvailability } from "@/lib/hooks/usePartnerAvailability";
import { usePartnerCities } from "@/lib/hooks/usePartners";
import { AvailablePartnersTable } from "@/components/partners/AvailablePartnersTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { SearchInput } from "@/components/ui/SearchInput";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { Button } from "@/components/ui/Button";
import type { PartnerAvailabilityStatusFilter } from "@/types/partner-availability";

const sectionVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { delay: i * 0.06, duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] },
  }),
};

const PAGE_SIZE = 15;

// No `status` in the URL means ACTIVE, which is also the server default, so the
// select's empty option is "Available now".
const STATUS_OPTIONS: { value: PartnerAvailabilityStatusFilter; label: string }[] = [
  { value: "EXPIRED",   label: "Expired" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "ALL",       label: "All statuses" },
];
const VALID_STATUSES = STATUS_OPTIONS.map((o) => o.value as string);

function PartnerAvailabilityPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // ── URL-driven filter state ──────────────────────────────────────────────
  const page      = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const search    = searchParams.get("search") ?? "";
  const city      = searchParams.get("city")   ?? "";
  const rawStatus = searchParams.get("status") ?? "";
  const status    = VALID_STATUSES.includes(rawStatus) ? rawStatus : "";

  // SearchInput re-runs onSearch whenever the callback changes, so the
  // callbacks below must stay stable: read the latest params from a ref that is
  // synced after render, not from a dependency.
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

  const { data, isLoading } = usePartnerAvailability({
    page,
    limit: PAGE_SIZE,
    status: (status as PartnerAvailabilityStatusFilter) || undefined,
    city: city || undefined,
    search: search || undefined,
  });

  const rows       = data?.items ?? [];
  const pagination = data?.pagination;
  const hasFilters = !!(status || city || search);

  return (
    <div className="space-y-6 max-w-[1600px]">
      <motion.div custom={0} variants={sectionVariants} initial="hidden" animate="visible">
        <PageHeader
          title="Available Partners"
          subtitle="Partners who have posted that they are free to take a trip. Read-only."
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
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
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
            placeholder="Available now"
            className="sm:w-44"
          />
          <FilterSelect
            value={city}
            onChange={(v) => updateParams({ city: v, page: "1" })}
            options={cities.map((c) => ({ value: c.city, label: c.city }))}
            placeholder="All Cities"
            className="sm:w-44"
          />
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                updateParams({ status: "", city: "", search: "", page: "1" });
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

        <AvailablePartnersTable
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
              : "No partner is available right now"
          }
        />
      </motion.div>
    </div>
  );
}

export default function PartnerAvailabilityPage() {
  return (
    <Suspense fallback={null}>
      <PartnerAvailabilityPageContent />
    </Suspense>
  );
}
