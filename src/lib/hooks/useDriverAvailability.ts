import { useQuery } from "@tanstack/react-query";
import { driverAvailabilityApi } from "@/lib/api/driver-availability";
import type { DriverAvailabilityFilters } from "@/types/driver-availability";

export function useDriverAvailability(filters: DriverAvailabilityFilters = {}) {
  return useQuery({
    queryKey: ["driver-availability", filters],
    queryFn: () => driverAvailabilityApi.getAll(filters),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });
}
