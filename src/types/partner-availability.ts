// GET /admin/partner-availability (read-only).
// A partner posts "I'm free in <city> until <expiresAt>"; a sweep later flips
// stale ACTIVE rows to EXPIRED. The server's ACTIVE filter also requires
// expiresAt > now, so ACTIVE results never include rows the sweep hasn't
// reached yet.

export type PartnerAvailabilityStatus = "ACTIVE" | "EXPIRED" | "CANCELLED";

// "ALL" is a query value only; rows always carry one of the three statuses.
export type PartnerAvailabilityStatusFilter = PartnerAvailabilityStatus | "ALL";

export interface PartnerAvailability {
  id: string;
  status: PartnerAvailabilityStatus;
  city: string;
  area: string | null;
  vehicleType: string | null;
  note: string | null;
  createdAt: string;
  expiresAt: string;
  partner: {
    id: string;
    name: string | null;
    mobile: string;
    rating: number; // partnerProfile.rating; 0 when the partner has no profile
  };
}

export interface PartnerAvailabilityFilters {
  status?: PartnerAvailabilityStatusFilter; // server default: ACTIVE
  city?: string;
  search?: string; // partner name or mobile
  page?: number;
  limit?: number;
}
