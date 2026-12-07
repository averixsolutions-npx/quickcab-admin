import apiClient from "./client";
import type { ApiResponse, PaginatedResponse } from "@/types/api";

export type AdPlacement = "ALL" | "FEED" | "NEARBY" | "WALLET";

export const AD_PLACEMENT_LABELS: Record<AdPlacement, string> = {
  ALL: "All screens",
  FEED: "Home feed",
  NEARBY: "Nearby",
  WALLET: "Wallet",
};

export const AD_PLACEMENTS: AdPlacement[] = ["ALL", "FEED", "NEARBY", "WALLET"];

// Computed by the server from isActive + startsAt/endsAt.
export type AdStatus = "OFF" | "SCHEDULED" | "LIVE" | "ENDED";

export interface Ad {
  id: string;
  name: string;
  title: string | null;
  description: string | null;
  imageUrl: string;
  redirectUrl: string | null;
  whatsappNumber: string | null; // e.g. "919607024225"
  whatsappLabel: string | null;
  whatsappMessage: string | null;
  isActive: boolean;
  order: number;
  placement: AdPlacement;
  startsAt: string | null; // ISO instant, or null = no start limit
  endsAt: string | null; // ISO instant, or null = no end limit
  // Optional so an older server without it still works (client falls back).
  status?: AdStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAdPayload {
  name: string;
  title?: string;
  description?: string;
  imageUrl: string;
  redirectUrl?: string | null;
  placement?: AdPlacement;
  whatsappNumber?: string | null;
  whatsappLabel?: string | null;
  whatsappMessage?: string | null;
  // ISO with +05:30 offset; null clears the date on the server.
  startsAt?: string | null;
  endsAt?: string | null;
}

export interface UpdateAdPayload {
  name?: string;
  title?: string;
  description?: string;
  imageUrl?: string;
  redirectUrl?: string | null;
  isActive?: boolean;
  placement?: AdPlacement;
  whatsappNumber?: string | null;
  whatsappLabel?: string | null;
  whatsappMessage?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
}

// ─── Stats ────────────────────────────────────────────────

export interface AdStatsMetrics {
  views: number;
  clicks: number; // link taps
  whatsappClicks: number;
  ctr: number; // fraction 0..1
  uniqueViewers: number | null; // null = not available
}

export interface AdStatsPerAd extends AdStatsMetrics {
  adId: string;
  name: string | null; // null when the ad was deleted
  deleted: boolean;
  status: AdStatus | null;
  placement: AdPlacement | null;
}

export interface AdStatsPerDay extends AdStatsMetrics {
  date: string; // YYYY-MM-DD (IST day)
}

export interface AdStatsResponse {
  range: { from: string; to: string };
  totals: AdStatsMetrics;
  perAd: AdStatsPerAd[];
  perDay: AdStatsPerDay[];
}

export type AdStatsPlacement = Exclude<AdPlacement, "ALL">;

export interface AdStatsParams {
  from: string; // plain YYYY-MM-DD (IST) — never toISOString()
  to: string;
  placement?: AdStatsPlacement;
  adId?: string;
}

// Dev-only: the stats endpoint is not deployed yet. Set
// NEXT_PUBLIC_ADS_STATS_MOCK=1 in .env.local to use generated sample data.
export const ADS_STATS_MOCK = process.env.NEXT_PUBLIC_ADS_STATS_MOCK === "1";

export const adsApi = {
  getAllAds: async (params: {
    page?: number;
    limit?: number;
    isActive?: string;
  } = {}): Promise<PaginatedResponse<Ad>> => {
    const response = await apiClient.get<
      ApiResponse<Ad[]> & { pagination: PaginatedResponse<Ad>["pagination"] }
    >("/ads/admin", { params });
    return {
      items: response.data.data || [],
      pagination: response.data.pagination,
    };
  },

  createAd: async (payload: CreateAdPayload) => {
    const response = await apiClient.post("/ads/admin", payload);
    return response.data;
  },

  updateAd: async (id: string, payload: UpdateAdPayload) => {
    const response = await apiClient.put(`/ads/admin/${id}`, payload);
    return response.data;
  },

  deleteAd: async (id: string) => {
    const response = await apiClient.delete(`/ads/admin/${id}`);
    return response.data;
  },

  toggleAd: async (id: string, isActive: boolean) => {
    const response = await apiClient.patch(`/ads/admin/${id}/toggle`, {
      isActive,
    });
    return response.data;
  },

  reorderAds: async (ads: Array<{ id: string; order: number }>) => {
    const response = await apiClient.post("/ads/admin/reorder", { ads });
    return response.data;
  },

  getStats: async (params: AdStatsParams): Promise<AdStatsResponse> => {
    if (ADS_STATS_MOCK) {
      const { mockAdStats } = await import("./ads-stats.mock");
      return mockAdStats(params);
    }
    const response = await apiClient.get<ApiResponse<AdStatsResponse>>("/ads/admin/stats", {
      params,
    });
    return response.data.data;
  },

  getPresignedUploadUrl: async (
    fileExtension: string
  ): Promise<{ uploadUrl: string; fileKey: string; publicUrl: string }> => {
    const response = await apiClient.post<
      ApiResponse<{ uploadUrl: string; fileKey: string; publicUrl: string; isPrivate: boolean }>
    >("/upload/presigned-url-admin", {
      category: "ad-images",
      fileExtension,
    });
    return response.data.data;
  },
};
