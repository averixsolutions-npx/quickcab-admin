"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Star } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { StatusBadge, Badge } from "@/components/ui/Badge";
import { TableRowSkeleton } from "@/components/ui/SkeletonLoader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { formatDateTime, formatRelative } from "@/lib/utils";
import type { PartnerAvailability } from "@/types/partner-availability";

interface AvailablePartnersTableProps {
  rows: PartnerAvailability[];
  isLoading: boolean;
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onPageChange: (page: number) => void;
  emptyDescription?: string;
}

const COLS = 8;

// The server returns the stored status, and the expiry sweep runs about once a
// minute, so a row can still say ACTIVE after its expiresAt. Show those as
// Expired. "now" ticks so rows flip while the page stays open.
function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function displayStatus(row: PartnerAvailability, now: number): PartnerAvailability["status"] {
  return row.status === "ACTIVE" && new Date(row.expiresAt).getTime() <= now
    ? "EXPIRED"
    : row.status;
}
const muted = "text-[11px] text-light-text-3 dark:text-dark-text-3";

export function AvailablePartnersTable({
  rows,
  isLoading,
  page,
  totalPages,
  total,
  limit,
  onPageChange,
  emptyDescription = "Try adjusting your search or filters",
}: AvailablePartnersTableProps) {
  const now = useNow();
  return (
    <div className="card p-0 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th className="pl-5">Partner</th>
              <th>Rating</th>
              <th>City / Area</th>
              <th>Vehicle</th>
              <th>Note</th>
              <th>Posted</th>
              <th>Expires</th>
              <th className="pr-5">Status</th>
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
                  <EmptyState title="No partner availability found" description={emptyDescription} />
                </td>
              </tr>
            ) : (
              rows.map((row, i) => {
                const name = row.partner.name || "Unnamed partner";
                return (
                  <motion.tr
                    key={row.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.03, duration: 0.25 }}
                    className="hover:bg-light-surface-2 dark:hover:bg-dark-surface transition-colors"
                  >
                    {/* Partner */}
                    <td className="pl-5">
                      <div className="flex items-center gap-3">
                        <Avatar name={name} size="sm" />
                        <div className="min-w-0">
                          <Link
                            href={`/partners/${row.partner.id}`}
                            className="text-[13px] font-medium text-light-text dark:text-dark-text hover:text-brand-purple transition-colors truncate block"
                          >
                            {name}
                          </Link>
                          <p className={muted}>{row.partner.mobile}</p>
                        </div>
                      </div>
                    </td>

                    {/* Rating (0 = no ratings yet) */}
                    <td>
                      {row.partner.rating > 0 ? (
                        <span className="inline-flex items-center gap-1 text-[12px] text-light-text dark:text-dark-text">
                          <Star size={12} className="text-brand-orange fill-brand-orange" />
                          {row.partner.rating.toFixed(1)}
                        </span>
                      ) : (
                        <span className={muted}>—</span>
                      )}
                    </td>

                    {/* City / Area */}
                    <td>
                      <p className="text-[12px] text-light-text dark:text-dark-text">{row.city}</p>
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

                    {/* Note */}
                    <td>
                      {row.note ? (
                        <p
                          className="text-[12px] text-light-text-2 dark:text-dark-text-2 max-w-[220px] truncate"
                          title={row.note}
                        >
                          {row.note}
                        </p>
                      ) : (
                        <span className={muted}>—</span>
                      )}
                    </td>

                    {/* Posted */}
                    <td>
                      <span
                        className="text-[12px] text-light-text-2 dark:text-dark-text-2"
                        title={formatDateTime(row.createdAt)}
                      >
                        {formatRelative(row.createdAt)}
                      </span>
                    </td>

                    {/* Expires */}
                    <td>
                      <p className="text-[12px] text-light-text-2 dark:text-dark-text-2">
                        {formatDateTime(row.expiresAt)}
                      </p>
                      <p className={`${muted} mt-0.5`}>{formatRelative(row.expiresAt)}</p>
                    </td>

                    {/* Status */}
                    <td
                      className="pr-5"
                      title={
                        displayStatus(row, now) !== row.status
                          ? "Past its expiry time; the server will mark it Expired shortly"
                          : undefined
                      }
                    >
                      <StatusBadge status={displayStatus(row, now)} />
                    </td>
                  </motion.tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {!isLoading && rows.length > 0 && (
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
