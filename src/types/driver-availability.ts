// GET /admin/driver-availability (read-only).
// Matches the server's getDriverAvailabilities (Quickcab-server
// feat/admin-driver-availability, 0fe2367): an explicit allow-list select,
// so the post's PIN is never returned, and the admin never sends one.
//
// A Driver (SERVICE_PROVIDER with category DRIVER) posts "I'm free on
// <availableDate> in <city>"; a Partner accepts it.

export type DriverAvailabilityStatus =
  | "OPEN"
  | "ACCEPTED" // still accepted by the server; accept now goes straight to CONFIRMED
  | "CONFIRMED"
  | "COMPLETED"
  | "CANCELLED"
  | "EXPIRED";

// "ALL" is a query value only (also the server default).
export type DriverAvailabilityStatusFilter = DriverAvailabilityStatus | "ALL";

export type ExpectedPaymentPeriod = "PER_DAY" | "PER_MONTH" | "PER_TRIP";

export interface DriverAvailabilityPerson {
  id: string;
  name: string | null;
  mobile: string;
}

export interface DriverAvailability {
  id: string;
  status: DriverAvailabilityStatus;
  city: string;
  area: string | null;
  vehicleType: string;
  availableDate: string | null; // null on legacy posts (old app versions)
  experienceYears: string | null; // "1".."20" or "20+"
  experienceVehicles: string | null; // free text, e.g. "Sedan, SUV"
  licenseTypes: string[];
  drivingBadges: string[];
  expectedPaymentAmount: number | null;
  expectedPaymentPeriod: ExpectedPaymentPeriod | string | null;
  createdAt: string;
  acceptedAt: string | null;
  confirmedAt: string | null;
  completedAt: string | null;
  // The driver (a service provider). rating = providerProfile.rating, 0 if none.
  postedBy: DriverAvailabilityPerson & { rating: number };
  acceptedBy: DriverAvailabilityPerson | null; // the partner, once accepted
}

export interface DriverAvailabilityFilters {
  status?: DriverAvailabilityStatusFilter; // server default: ALL
  city?: string;
  search?: string; // poster or acceptor name / mobile
  // yyyy-MM-dd, on createdAt. As with the other admin date filters, the server
  // reads a date-only dateTo as the start of that day.
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}
