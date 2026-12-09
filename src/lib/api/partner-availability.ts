import apiClient from "./client";
import type { ApiResponse, PaginatedResponse } from "@/types/api";
import type {
  PartnerAvailability,
  PartnerAvailabilityFilters,
} from "@/types/partner-availability";

export const partnerAvailabilityApi = {
  getAll: async (
    filters: PartnerAvailabilityFilters = {}
  ): Promise<PaginatedResponse<PartnerAvailability>> => {
    const response = await apiClient.get<
      ApiResponse<PartnerAvailability[]> & {
        pagination: PaginatedResponse<PartnerAvailability>["pagination"];
      }
    >("/admin/partner-availability", { params: filters });

    return {
      items: response.data.data || [],
      pagination: response.data.pagination,
    };
  },
};
