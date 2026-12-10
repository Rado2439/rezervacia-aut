/**
 * Práca s dátumami. Rezervácie sú na celé dni, preto dátum držíme ako
 * reťazec "YYYY-MM-DD" (bez času) a "dnes" vždy počítame v časovej zóne
 * Europe/Bratislava – nezávisle od toho, kde beží server.
 */

export const TZ = "Europe/Bratislava";

export const DNI = ["pondelok", "utorok", "streda", "štvrtok", "piatok", "sobota", "nedeľa"];
export const DNI_KRATKO = ["po", "ut", "st", "št", "pi", "so", "ne"];
export const MESIACE = [
  "január", "február", "marec", "apríl", "máj", "jún",
  "júl", "august", "september", "október", "november", "december",
];

export function todayISO(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function isISODate(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = parseISO(s);
  return toISO(d) === s;
}

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function makeISO(year: number, month: number, day: number): string | null {
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return toISO(d);
}

export function addDays(iso: string, n: number): string {
  const d = parseISO(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
}

/** Počet dní od `a` do `b` (b − a). */
export function diffDays(a: string, b: string): number {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86_400_000);
}

/** 0 = pondelok … 6 = nedeľa */
export function weekday(iso: string): number {
  return (parseISO(iso).getUTCDay() + 6) % 7;
}

export function startOfWeek(iso: string): string {
  return addDays(iso, -weekday(iso));
}

export function startOfMonth(iso: string): string {
  return iso.slice(0, 8) + "01";
}

export function endOfMonth(iso: string): string {
  const d = parseISO(startOfMonth(iso));
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return toISO(d);
}

export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function isWeekend(iso: string): boolean {
  return weekday(iso) >= 5;
}

/** "26. 11." */
export function formatShort(iso: string): string {
  const d = parseISO(iso);
  return `${d.getUTCDate()}. ${d.getUTCMonth() + 1}.`;
}

/** "štvrtok 26. 11." */
export function formatDay(iso: string): string {
  return `${DNI[weekday(iso)]} ${formatShort(iso)}`;
}

/** "08:00" → "8:00" */
export function formatTime(t: string): string {
  return t.replace(/^0(\d)/, "$1");
}

const isStart = (t?: string | null) => !t || t === "00:00";
const isEnd = (t?: string | null) => !t || t === "24:00";

/** "8:00 – 12:00", alebo "" pri celom dni */
export function formatTimes(timeFrom?: string | null, timeTo?: string | null): string {
  if (isStart(timeFrom) && isEnd(timeTo)) return "";
  return `${formatTime(timeFrom ?? "00:00")} – ${formatTime(timeTo ?? "24:00")}`;
}

/**
 * "št 26. 11." · "št 26. 11., 8:00 – 12:00" · "po 30. 11. – st 2. 12."
 * · "po 30. 11. 8:00 – st 2. 12. 16:00"
 */
export function formatRange(from: string, to: string, timeFrom?: string | null, timeTo?: string | null): string {
  const a = `${DNI_KRATKO[weekday(from)]} ${formatShort(from)}`;
  const b = `${DNI_KRATKO[weekday(to)]} ${formatShort(to)}`;
  const times = formatTimes(timeFrom, timeTo);
  if (from === to) return times ? `${a}, ${times}` : a;
  if (!times) return `${a} – ${b}`;
  return `${a} ${formatTime(timeFrom ?? "00:00")} – ${b} ${formatTime(timeTo ?? "24:00")}`;
}

/** Dlhý popis pre potvrdenie: "štvrtok 26. 11., 8:00 – 12:00" alebo "pondelok 30. 11. – streda 2. 12. (3 dni)" */
export function formatRangeLong(from: string, to: string, timeFrom?: string | null, timeTo?: string | null): string {
  const times = formatTimes(timeFrom, timeTo);
  if (from === to) return times ? `${formatDay(from)}, ${times}` : formatDay(from);
  const a = `${formatDay(from)}${isStart(timeFrom) ? "" : ` od ${formatTime(timeFrom!)}`}`;
  const b = `${formatDay(to)}${isEnd(timeTo) ? "" : ` do ${formatTime(timeTo!)}`}`;
  return `${a} – ${b} (${diffDays(from, to) + 1} dni)`;
}

export function relativeLabel(iso: string, today: string): string | null {
  const n = diffDays(today, iso);
  if (n === 0) return "dnes";
  if (n === 1) return "zajtra";
  if (n === 2) return "pozajtra";
  if (n === -1) return "včera";
  return null;
}

export function dayCountLabel(n: number): string {
  if (n === 1) return "1 deň";
  if (n >= 2 && n <= 4) return `${n} dni`;
  return `${n} dní`;
}
