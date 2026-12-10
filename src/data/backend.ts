/**
 * Dátová vrstva nad Supabase. Pôvodná appka volala vlastné API (/api/...),
 * tu tie isté adresy obsluhujeme priamo v prehliadači cez Supabase.
 * Všetky zápisy idú cez databázové funkcie rez_*, ktoré pravidlá overia
 * na serveri (kolízie, oprávnenia, termíny) – prehliadaču sa neverí.
 */
import { DAY_END, DAY_START, freeCars, isTime, rangesOverlap, validateRange } from "@/lib/availability";
import { isISODate, todayISO } from "@/lib/dates";
import { computeFavorites } from "@/lib/favorites";
import type {
  AvailabilityResponse, Car, Notification, Reservation, ReservationStatus, Role, User,
} from "@/lib/types";
import { sb } from "./supabase";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/* ------------------------------------------------------------------ */
/* Prihlásený používateľ                                               */
/* ------------------------------------------------------------------ */

let ME: User | null = null;
export const setCurrentUser = (u: User | null) => { ME = u; };
function me(): User {
  if (!ME) throw new ApiError(401, "Nie ste prihlásený.");
  return ME;
}
function requireOps() {
  if (me().role !== "operations") throw new ApiError(403, "Na túto akciu nemáte oprávnenie.");
}

export type MeResult =
  | { allowed: false; email: string }
  | { allowed: true; id: string; email: string; fullName: string; role: Role };

export async function loadMe(fullName?: string): Promise<MeResult> {
  const { data, error } = await sb.rpc("rez_me", fullName ? { p_full_name: fullName } : {});
  if (error) throw toApiError(error);
  return data as MeResult;
}

/* ------------------------------------------------------------------ */
/* Pomocné                                                              */
/* ------------------------------------------------------------------ */

function toApiError(e: { message?: string; code?: string } | null): ApiError {
  const msg = e?.message ?? "Nastala chyba.";
  if (/fetch|network|Load failed/i.test(msg)) return new ApiError(0, "Ste offline – akcia vyžaduje pripojenie.");
  if (e?.code === "P0001") return new ApiError(400, msg);
  if (e?.code === "PGRST301" || /JWT/i.test(msg)) return new ApiError(401, "Prihlásenie vypršalo, prihláste sa znova.");
  return new ApiError(500, msg);
}

async function q<T>(p: PromiseLike<{ data: T | null; error: { message: string; code?: string } | null }>): Promise<T> {
  let res;
  try {
    res = await p;
  } catch (e) {
    throw toApiError({ message: String((e as Error)?.message ?? e) });
  }
  if (res.error) throw toApiError(res.error);
  return res.data as T;
}

interface CarRow { id: number; name: string; plate: string; note: string; active: boolean }
const toCar = (r: CarRow): Car => ({ id: Number(r.id), name: r.name, plate: r.plate, note: r.note ?? "", active: !!r.active });

interface ResRow {
  id: number; user_id: string; user_name: string; car_id: number; car_name: string; car_plate: string;
  date_from: string; date_to: string; time_from: string; time_to: string; purpose: string; note: string;
  status: ReservationStatus; decided_by: string | null; decided_by_name: string | null; decided_at: string | null;
  decision_comment: string | null; created_at: string;
}
const toRes = (r: ResRow): Reservation => ({
  id: Number(r.id), userId: r.user_id, userName: r.user_name, carId: Number(r.car_id), carName: r.car_name,
  carPlate: r.car_plate, dateFrom: r.date_from, dateTo: r.date_to, timeFrom: r.time_from, timeTo: r.time_to,
  purpose: r.purpose, note: r.note ?? "", status: r.status, decidedBy: r.decided_by, decidedByName: r.decided_by_name,
  decidedAt: r.decided_at, decisionComment: r.decision_comment, createdAt: r.created_at,
});

const BLOCKING = ["pending", "approved"];

async function listCars(): Promise<Car[]> {
  const rows = await q<CarRow[]>(sb.from("rez_cars").select("id,name,plate,note,active").order("name").order("plate"));
  return rows.map(toCar);
}

async function getReservation(id: number): Promise<Reservation> {
  const row = await q<ResRow | null>(sb.from("rez_reservations_v").select("*").eq("id", id).maybeSingle());
  if (!row) throw new ApiError(404, "Rezervácia neexistuje.");
  return toRes(row);
}

function checkRange(from: unknown, to: unknown, tfRaw?: unknown, ttRaw?: unknown) {
  if (!isISODate(from) || !isISODate(to)) throw new ApiError(400, "Neplatný dátum.");
  const timeFrom = tfRaw == null || tfRaw === "" ? DAY_START : tfRaw;
  const timeTo = ttRaw == null || ttRaw === "" ? DAY_END : ttRaw;
  if (!isTime(timeFrom) || !isTime(timeTo)) throw new ApiError(400, "Neplatný čas (formát HH:MM).");
  const err = validateRange(from, to, todayISO(), { timeFrom, timeTo });
  if (err) throw new ApiError(400, err);
  return { from, to, timeFrom, timeTo };
}

/* ------------------------------------------------------------------ */
/* Jednotlivé „endpointy“                                               */
/* ------------------------------------------------------------------ */

async function availability(p: URLSearchParams): Promise<AvailabilityResponse> {
  const user = me();
  const { from, to, timeFrom, timeTo } = checkRange(p.get("from"), p.get("to"), p.get("tf"), p.get("tt"));
  const [cars, blocking, history] = await Promise.all([
    listCars(),
    q<{ car_id: number; date_from: string; date_to: string; time_from: string; time_to: string; status: ReservationStatus }[]>(
      sb.from("rez_reservations_v").select("car_id,date_from,date_to,time_from,time_to,status")
        .in("status", BLOCKING).lte("date_from", to).gte("date_to", from),
    ),
    q<{ car_id: number; date_from: string; status: ReservationStatus; purpose: string }[]>(
      sb.from("rez_reservations").select("car_id,date_from,status,purpose").eq("user_id", user.id).order("date_from", { ascending: false }),
    ),
  ]);
  const bookings = blocking.map((b) => ({
    carId: Number(b.car_id), dateFrom: b.date_from, dateTo: b.date_to, timeFrom: b.time_from, timeTo: b.time_to, status: b.status,
  }));
  const free = freeCars(cars, bookings, { dateFrom: from, dateTo: to, timeFrom, timeTo });
  const freeIds = new Set(free.map((c) => c.id));
  const activeIds = new Set(cars.filter((c) => c.active).map((c) => c.id));
  const today = todayISO();
  const favorites = computeFavorites(
    history.filter((h) => activeIds.has(Number(h.car_id))).map((h) => ({ carId: Number(h.car_id), dateFrom: h.date_from, status: h.status })),
    today,
  ).map((f) => ({ car: cars.find((c) => c.id === f.carId)!, count: f.count, score: f.score, available: freeIds.has(f.carId) }));
  const lastPurpose: Record<number, string> = {};
  for (const h of history) if (!(Number(h.car_id) in lastPurpose)) lastPurpose[Number(h.car_id)] = h.purpose;
  return { from, to, timeFrom, timeTo, free, favorites, lastPurpose };
}

async function listReservations(p: URLSearchParams): Promise<{ reservations: Reservation[] }> {
  const user = me();
  let query = sb.from("rez_reservations_v").select("*");
  if (p.get("scope") === "all") {
    requireOps();
    const status = p.get("status");
    const from = p.get("from");
    const to = p.get("to");
    if (status) query = query.eq("status", status);
    if (from && to) query = query.lte("date_from", to).gte("date_to", from);
    query = status === "pending"
      ? query.order("date_from").order("time_from").order("created_at")
      : query.order("date_from", { ascending: false }).order("time_from", { ascending: false });
    query = query.limit(500);
  } else {
    query = query.eq("user_id", user.id)
      .order("date_from", { ascending: false }).order("time_from", { ascending: false }).order("id", { ascending: false });
  }
  const rows = await q<ResRow[]>(query);
  return { reservations: rows.map(toRes) };
}

async function createReservation(body: Record<string, unknown>): Promise<{ reservation: Reservation }> {
  me();
  const { from, to, timeFrom, timeTo } = checkRange(body.dateFrom, body.dateTo, body.timeFrom, body.timeTo);
  const carId = Number(body.carId);
  if (!Number.isInteger(carId)) throw new ApiError(400, "Vyberte auto.");
  const id = await q<number>(sb.rpc("rez_create", {
    p_car_id: carId, p_date_from: from, p_date_to: to, p_time_from: timeFrom, p_time_to: timeTo,
    p_purpose: String(body.purpose ?? ""), p_note: String(body.note ?? ""),
  }));
  return { reservation: await getReservation(Number(id)) };
}

async function overview(p: URLSearchParams) {
  me();
  const from = p.get("from");
  const to = p.get("to");
  if (!isISODate(from) || !isISODate(to) || to < from) throw new ApiError(400, "Neplatné obdobie.");
  const [cars, rows] = await Promise.all([
    listCars(),
    q<ResRow[]>(sb.from("rez_reservations_v").select("*").in("status", BLOCKING).lte("date_from", to).gte("date_to", from)
      .order("date_from", { ascending: false }).limit(1000)),
  ]);
  const reservations = rows.map(toRes).filter((r) => rangesOverlap(r.dateFrom, r.dateTo, from, to));
  return { from, to, cars, reservations };
}

async function saveCar(id: number | null, body: Record<string, unknown>) {
  requireOps();
  const newId = await q<number>(sb.rpc("rez_car_save", {
    p_id: id,
    p_name: body.name === undefined ? null : String(body.name),
    p_plate: body.plate === undefined ? null : String(body.plate),
    p_note: body.note === undefined ? null : String(body.note),
    p_active: body.active === undefined ? null : !!body.active,
  }));
  const car = (await listCars()).find((c) => c.id === Number(newId));
  if (!car) throw new ApiError(404, "Auto neexistuje.");
  let affected: Reservation[] = [];
  if (!car.active) {
    const rows = await q<ResRow[]>(sb.from("rez_reservations_v").select("*").eq("car_id", car.id)
      .in("status", BLOCKING).gte("date_to", todayISO()).order("date_from"));
    affected = rows.map(toRes);
  }
  return { car, affected };
}

interface NotifRow { id: number; reservation_id: number | null; type: string; message: string; read_at: string | null; created_at: string }
const toNotif = (n: NotifRow): Notification => ({
  id: Number(n.id), reservationId: n.reservation_id == null ? null : Number(n.reservation_id), type: n.type,
  message: n.message, readAt: n.read_at, createdAt: n.created_at,
});

async function listNotifications(): Promise<Notification[]> {
  const rows = await q<NotifRow[]>(sb.from("rez_notifications").select("*").eq("user_id", me().id)
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(100));
  return rows.map(toNotif);
}

async function unread() {
  const rows = await q<NotifRow[]>(sb.from("rez_notifications").select("*").eq("user_id", me().id).is("read_at", null)
    .order("id", { ascending: false }).limit(50));
  return { count: rows.length, latest: rows[0] ? toNotif(rows[0]) : null };
}

/* ------------------------------------------------------------------ */
/* Smerovač – rovnaké adresy ako pôvodné API                            */
/* ------------------------------------------------------------------ */

export async function handle(method: string, url: string, body: Record<string, unknown>): Promise<unknown> {
  const u = new URL(url, "http://x");
  const path = u.pathname;
  const p = u.searchParams;
  let m: RegExpMatchArray | null;

  if (method === "GET") {
    if (path === "/api/cars") return { cars: await listCars() };
    if (path === "/api/availability") return availability(p);
    if (path === "/api/reservations") return listReservations(p);
    if (path === "/api/overview") return overview(p);
    if (path === "/api/notifications") return { notifications: await listNotifications() };
    if (path === "/api/notifications/unread") return unread();
    if (path === "/api/me") return { user: me() };
  }
  if (method === "POST") {
    if (path === "/api/reservations") return createReservation(body);
    if ((m = path.match(/^\/api\/reservations\/(\d+)\/cancel$/))) {
      await q(sb.rpc("rez_cancel", { p_id: Number(m[1]) }));
      return { reservation: await getReservation(Number(m[1])) };
    }
    if ((m = path.match(/^\/api\/reservations\/(\d+)\/decision$/))) {
      requireOps();
      await q(sb.rpc("rez_decide", { p_id: Number(m[1]), p_decision: String(body.decision ?? ""), p_comment: body.comment == null ? null : String(body.comment) }));
      return { reservation: await getReservation(Number(m[1])) };
    }
    if (path === "/api/cars") return saveCar(null, body);
    if (path === "/api/notifications") {
      await q(sb.rpc("rez_mark_read", { p_id: body.id ? Number(body.id) : null }));
      return { ok: true };
    }
    if (path === "/api/auth/logout") {
      await sb.auth.signOut();
      return { ok: true };
    }
  }
  if (method === "PATCH" && (m = path.match(/^\/api\/cars\/(\d+)$/))) return saveCar(Number(m[1]), body);

  throw new ApiError(404, "Neznáma akcia.");
}
