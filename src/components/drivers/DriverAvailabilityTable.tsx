"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { TableRowSkeleton } from "@/components/ui/SkeletonLoader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { CallButton } from "@/components/shared/CallButton";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
import type {
  DriverAvailability,
  DriverAvailabilityPerson,
  DriverAvailabilityStatus,
} from "@/types/driver-availability";

interface DriverAvailabilityTableProps {
  rows: DriverAvailability[];
  isLoading: boolean;
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onPageChange: (page: number) => void;
  emptyDescription?: string;
}

const COLS = 9;
const muted = "text-[11px] text-light-text-3 dark:text-dark-text-3";
const cell = "text-[12px] text-light-text dark:text-dark-text";

const STATUS_BADGE: Record<
  DriverAvailabilityStatus,
  { label: string; variant: React.ComponentProps<typeof Badge>["variant"] }
> = {
  OPEN:      { label: "Open",      variant: "open" },
  ACCEPTED:  { label: "Accepted",  variant: "purple" },
  CONFIRMED: { label: "Confirmed", variant: "approved" },
  COMPLETED: { label: "Completed", variant: "processed" },
  CANCELLED: { label: "Cancelled", variant: "cancelled" },
  EXPIRED:   { label: "Expired",   variant: "expired" },
};

const PERIOD_LABEL: Record<string, string> = {
  PER_DAY: "per day",
  PER_MONTH: "per month",
  PER_TRIP: "per trip",
};

// CallButton dials +<digits>; stored mobiles are usually 10 digits.
function toDialDigits(mobile: string): string {
  const digits = mobile.replace(/\D/g, "");
  return digits.length === 10 ? `91${digits}` : digits;
}

function experienceLabel(years: string | null): string | null {
  if (!years) return null;
  return years === "1" ? "1 yr" : `${years} yrs`;
}

function Person({
  person,
  href,
  fallbackName,
}: {
  person: DriverAvailabilityPerson;
  href: string;
  fallbackName: string;
}) {
  const name = person.name || fallbackName;
  return (
    <div className="flex items-center gap-3">
      <Avatar name={name} size="sm" />
      <div className="min-w-0 flex-1">
        <Link
          href={href}
          className="text-[13px] font-medium text-light-text dark:text-dark-text hover:text-brand-purple transition-colors truncate block"
        >
          {name}
        </Link>
        <p className={muted}>{person.mobile}</p>
      </div>
      {person.mobile && (
        <CallButton
          userId={person.id}
          phone={toDialDigits(person.mobile)}
          targetName={person.name}
        />
      )}
    </div>
  );
}

function TimeLine({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <p className="text-[11px] text-light-text-2 dark:text-dark-text-2 whitespace-nowrap">
      <span className="text-light-text-3 dark:text-dark-text-3">{label}</span>{" "}
      {formatDateTime(value)}
    </p>
  );
}

export function DriverAvailabilityTable({
  rows,
  isLoading,
  page,
  totalPages,
  total,
  limit,
  onPageChange,
  emptyDescription = "Try adjusting your search or filters",
}: DriverAvailabilityTableProps) {
  return (
    <div className="card p-0 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th className="pl-5">Posted by</th>
              <th>Accepted by</th>
              <th>City / Area</th>
              <th>Vehicle</th>
              <th>Experience</th>
              <th>Expected pay</th>
              <th>Available</th>
              <th>Status</th>
              <th className="pr-5">Times</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <TableRowSkeleton key={i} cols={COLS} />
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={COLS}>
                  <EmptyState title="No driver availability found" description={emptyDescription} />
                </td>
              </tr>
            ) : (
              rows.map((row, i) => {
                const badge = STATUS_BADGE[row.status] ?? { label: row.status, variant: "gray" as const };
                const exp = experienceLabel(row.experienceYears);
                return (
                  <motion.tr
                    key={row.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.03, duration: 0.25 }}
                    className="hover:bg-light-surface-2 dark:hover:bg-dark-surface transition-colors"
                  >
                    {/* Posted by: the driver, a service provider */}
                    <td className="pl-5 min-w-[220px]">
                      <Person
                        person={row.postedBy}
                        href={`/providers/${row.postedBy.id}`}
                        fallbackName="Unnamed driver"
                      />
                    </td>

                    {/* Accepted by: the partner */}
                    <td className="min-w-[220px]">
                      {row.acceptedBy ? (
                        <Person
                          person={row.acceptedBy}
                          href={`/partners/${row.acceptedBy.id}`}
                          fallbackName="Unnamed partner"
                        />
                      ) : (
                        <span className={muted}>Not accepted yet</span>
                      )}
                    </td>

                    {/* City / Area */}
                    <td>
                      <p className={cell}>{row.city}</p>
                      {row.area && <p className={`${muted} mt-0.5`}>{row.area}</p>}
                    </td>

                    {/* Vehicle */}
                    <td>
                      {row.vehicleType ? (
                        <Badge variant="blue">{row.vehicleType}</Badge>
                      ) : (
                        <span className={muted}>—</span>
                      )}
                    </td>

                    {/* Experience */}
                    <td>
                      {exp || row.experienceVehicles ? (
                        <>
                          {exp && <p className={cell}>{exp}</p>}
                          {row.experienceVehicles && (
                            <p
                              className={`${muted} mt-0.5 max-w-[180px] truncate`}
                              title={row.experienceVehicles}
                            >
                              {row.experienceVehicles}
                            </p>
                          )}
                        </>
                      ) : (
                        <span className={muted}>—</span>
                      )}
                    </td>

                    {/* Expected pay */}
                    <td>
                      {row.expectedPaymentAmount != null ? (
                        <>
                          <p className={`${cell} font-medium`}>
                            {formatCurrency(row.expectedPaymentAmount)}
                          </p>
                          {row.expectedPaymentPeriod && (
                            <p className={`${muted} mt-0.5`}>
                              {PERIOD_LABEL[row.expectedPaymentPeriod] ?? row.expectedPaymentPeriod}
                            </p>
                          )}
                        </>
                      ) : (
                        <span className={muted}>—</span>
                      )}
                    </td>

                    {/* Available date (null on legacy posts) */}
                    <td className="whitespace-nowrap">
                      {row.availableDate ? (
                        <p className={cell}>{formatDate(row.availableDate)}</p>
                      ) : (
                        <span className={muted}>—</span>
                      )}
                    </td>

                    {/* Status */}
                    <td>
                      <Badge variant={badge.variant} dot>
                        {badge.label}
                      </Badge>
                    </td>

                    {/* Posted / accepted / confirmed */}
                    <td className="pr-5 space-y-0.5">
                      <TimeLine label="Posted" value={row.createdAt} />
                      <TimeLine label="Accepted" value={row.acceptedAt} />
                      <TimeLine label="Confirmed" value={row.confirmedAt} />
                    </td>
                  </motion.tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination renders nothing for one page; skip its bordered footer too. */}
      {!isLoading && rows.length > 0 && totalPages > 1 && (
        <div className="px-5 py-4 border-t border-light-border dark:border-dark-border">
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            limit={limit}
            onPageChange={onPageChange}
          />
        </div>
      )}
    </div>
  );
}
