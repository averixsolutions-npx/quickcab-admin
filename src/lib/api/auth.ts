import apiClient, { tokenStorage } from "./client";
import type { ApiResponse } from "@/types/api";

interface LoginPayload {
  email: string;
  password: string;
}

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  admin: {
    id: string;
    email: string;
    name: string;
    role: string;
  };
}

export const authApi = {
  login: async (payload: LoginPayload): Promise<LoginResponse> => {
    const response = await apiClient.post<ApiResponse<LoginResponse>>(
      "/admin/auth/login",
      payload
    );

    const data = response.data.data;

    if (!data) {
      throw new Error("Unexpected response structure from server");
    }
    // Never store a missing token or let the page treat this as a login.
    if (!data.accessToken) {
      throw new Error("Login failed: no access token received from server");
    }

    const { accessToken, refreshToken } = data;
    tokenStorage.setTokens(accessToken, refreshToken);
    return data;
  },

  getMe: async () => {
    const response = await apiClient.get<
      ApiResponse<LoginResponse["admin"]>
    >("/admin/auth/me");
    return response.data.data;
  },

  logout: async () => {
    try {
      await apiClient.post("/admin/auth/logout");
    } finally {
      tokenStorage.clear();
    }
  },
};
