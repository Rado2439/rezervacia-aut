export type Role = "employee" | "operations";

export type ReservationStatus = "pending" | "approved" | "rejected" | "cancelled";

export const STATUS_LABEL: Record<ReservationStatus, string> = {
  pending: "čaká na schválenie",
  approved: "schválená",
  rejected: "zamietnutá",
  cancelled: "zrušená",
};

/** Stavy, ktoré auto v danom termíne blokujú. */
export const BLOCKING_STATUSES: ReservationStatus[] = ["pending", "approved"];

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
}

export interface Car {
  id: number;
  name: string;
  plate: string;
  note: string;
  active: boolean;
}

export interface Reservation {
  id: number;
  userId: string;
  userName: string;
  carId: number;
  carName: string;
  carPlate: string;
  dateFrom: string;
  dateTo: string;
  /** "HH:MM"; celý deň = "00:00" – "24:00" */
  timeFrom: string;
  timeTo: string;
  purpose: string;
  note: string;
  status: ReservationStatus;
  decidedBy: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  decisionComment: string | null;
  createdAt: string;
}

export interface FavoriteOffer {
  car: Car;
  count: number;
  score: number;
  available: boolean;
}

export interface AvailabilityResponse {
  from: string;
  to: string;
  timeFrom: string;
  timeTo: string;
  free: Car[];
  favorites: FavoriteOffer[];
  /** posledný účel cesty, s ktorým používateľ dané auto rezervoval */
  lastPurpose: Record<number, string>;
}

export interface Notification {
  id: number;
  reservationId: number | null;
  type: string;
  message: string;
  readAt: string | null;
  createdAt: string;
}
