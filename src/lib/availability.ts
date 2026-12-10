/**
 * Logika dostupnosti áut – čisté funkcie bez databázy, aby sa dali
 * testovať. Server ich používa na zostavenie odpovede, samotnú ochranu
 * proti kolízii navyše drží databáza (transakcia + trigger).
 *
 * Rezervácia je súvislý úsek od (dátum_od + čas_od) do (dátum_do + čas_do),
 * koniec je výlučný. Celý deň = 00:00 – 24:00. Takže 8:00–12:00 a 12:00–16:00
 * sa neprekrývajú a auto môže mať v jeden deň viac rezervácií.
 */
import { addDays, diffDays } from "./dates";
import { BLOCKING_STATUSES, type Car, type ReservationStatus } from "./types";

export const MAX_DAYS = 14;
export const MAX_AHEAD_DAYS = 183;
export const DAY_START = "00:00";
export const DAY_END = "24:00";

export interface BookingLike {
  carId: number;
  dateFrom: string;
  dateTo: string;
  timeFrom?: string;
  timeTo?: string;
  status: ReservationStatus;
}

export interface Slot {
  dateFrom: string;
  dateTo: string;
  timeFrom?: string;
  timeTo?: string;
}

/** "YYYY-MM-DD HH:MM" – reťazce sa dajú porovnávať priamo. */
export const slotStart = (s: Slot) => `${s.dateFrom} ${s.timeFrom ?? DAY_START}`;
export const slotEnd = (s: Slot) => `${s.dateTo} ${s.timeTo ?? DAY_END}`;

/** Prekrývajú sa dva časové úseky? (koniec je výlučný) */
export function slotsOverlap(a: Slot, b: Slot): boolean {
  return slotStart(a) < slotEnd(b) && slotStart(b) < slotEnd(a);
}

/** Prekrývajú sa dva intervaly celých dní (vrátane krajných)? */
export function rangesOverlap(aFrom: string, aTo: string, bFrom: string, bTo: string): boolean {
  return aFrom <= bTo && bFrom <= aTo;
}

export function isBlocking(status: ReservationStatus): boolean {
  return BLOCKING_STATUSES.includes(status);
}

export function isFullDay(timeFrom?: string | null, timeTo?: string | null): boolean {
  return (timeFrom ?? DAY_START) === DAY_START && (timeTo ?? DAY_END) === DAY_END;
}

/** Auto je obsadené, ak má v danom čase čakajúcu alebo schválenú rezerváciu. */
export function isCarBusy(carId: number, bookings: BookingLike[], slot: Slot): boolean {
  return bookings.some((b) => b.carId === carId && isBlocking(b.status) && slotsOverlap(b, slot));
}

/** Voľné autá = aktívne a bez blokujúcej rezervácie v danom čase. */
export function freeCars(cars: Car[], bookings: BookingLike[], slot: Slot): Car[] {
  return cars.filter((c) => c.active && !isCarBusy(c.id, bookings, slot));
}

const TIME_RE = /^(?:([01]\d|2[0-3]):([0-5]\d)|24:00)$/;
export const isTime = (t: unknown): t is string => typeof t === "string" && TIME_RE.test(t);

/** Overí termín žiadosti. Vráti text chyby alebo null. */
export function validateRange(
  from: string,
  to: string,
  today: string,
  opts: { maxDays?: number; maxAheadDays?: number; timeFrom?: string; timeTo?: string } = {},
): string | null {
  const maxDays = opts.maxDays ?? MAX_DAYS;
  const maxAhead = opts.maxAheadDays ?? MAX_AHEAD_DAYS;
  const tf = opts.timeFrom ?? DAY_START;
  const tt = opts.timeTo ?? DAY_END;
  if (to < from) return "Dátum „do“ nemôže byť skôr ako dátum „od“.";
  if (from < today) return "Rezervovať sa dá len od dnešného dňa.";
  if (diffDays(from, to) + 1 > maxDays) return `Najdlhšia rezervácia je ${maxDays} dní.`;
  if (to > addDays(today, maxAhead)) return "Tak ďaleko dopredu sa rezervovať nedá (najviac pol roka).";
  if (!isTime(tf) || !isTime(tt) || tf === DAY_END) return "Neplatný čas.";
  if (tt === "00:00") return "Čas „do“ nemôže byť 0:00 – použite 24:00 alebo celý deň.";
  if (from === to && tt <= tf) return "Čas „do“ musí byť neskôr ako čas „od“.";
  return null;
}
