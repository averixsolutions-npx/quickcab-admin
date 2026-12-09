import { useQuery } from "@tanstack/react-query";
import { partnerAvailabilityApi } from "@/lib/api/partner-availability";
import type { PartnerAvailabilityFilters } from "@/types/partner-availability";

export function usePartnerAvailability(filters: PartnerAvailabilityFilters = {}) {
  return useQuery({
    queryKey: ["partner-availability", filters],
    queryFn: () => partnerAvailabilityApi.getAll(filters),
    staleTime: 30 * 1000,
    // Rows expire on their own; refresh so "available now" doesn't go stale
    // while the page sits open.
    refetchInterval: 60 * 1000,
  });
}
