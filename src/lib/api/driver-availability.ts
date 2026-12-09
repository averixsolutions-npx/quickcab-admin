import apiClient from "./client";
import type { ApiResponse, PaginatedResponse } from "@/types/api";
import type {
  DriverAvailability,
  DriverAvailabilityFilters,
} from "@/types/driver-availability";

export const driverAvailabilityApi = {
  getAll: async (
    filters: DriverAvailabilityFilters = {}
  ): Promise<PaginatedResponse<DriverAvailability>> => {
    const response = await apiClient.get<
      ApiResponse<DriverAvailability[]> & {
        pagination: PaginatedResponse<DriverAvailability>["pagination"];
      }
    >("/admin/driver-availability", { params: filters });

    return {
      items: response.data.data || [],
      pagination: response.data.pagination,
    };
  },
};
