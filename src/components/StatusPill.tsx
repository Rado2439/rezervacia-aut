import { STATUS_LABEL, type ReservationStatus } from "@/lib/types";

export function StatusPill({ status }: { status: ReservationStatus }) {
  return <span className={`pill st-${status}`}>{STATUS_LABEL[status]}</span>;
}
