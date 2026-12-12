import apiClient from "./client";
import type { ApiResponse } from "@/types/api";

// Send only the fields that changed. Never log this payload: it holds
// a full Aadhaar number.
export interface IdentityUpdatePayload {
  fullName?: string;
  aadhaarNumber?: string;
  reason: string;
}

export interface IdentityUpdateResult {
  userId: string;
  fullName: string | null;
  /** Masked, e.g. "XXXX XXXX 1234". */
  aadhaar: string | null;
}

export const identityApi = {
  update: async (
    userId: string,
    payload: IdentityUpdatePayload
  ): Promise<IdentityUpdateResult> => {
    const response = await apiClient.patch<ApiResponse<IdentityUpdateResult>>(
      `/admin/users/${encodeURIComponent(userId)}/identity`,
      payload
    );
    return response.data.data;
  },
};
