/**
 * Výpočet „obľúbených“ áut používateľa.
 *
 * Každá jeho rezervácia (schválená alebo čakajúca) pridá autu body.
 * Váha klesá s vekom rezervácie: polčas 90 dní, teda rezervácia spred
 * troch mesiacov má polovičnú váhu ako dnešná. Za obľúbené považujeme
 * autá s aspoň 2 rezerváciami, najviac 3 najlepšie.
 */
import { diffDays } from "./dates";
import type { ReservationStatus } from "./types";

export interface HistoryItem {
  carId: number;
  dateFrom: string;
  status: ReservationStatus;
}

export interface FavoriteScore {
  carId: number;
  count: number;
  score: number;
}

export interface FavoriteOptions {
  halfLifeDays?: number;
  minCount?: number;
  limit?: number;
}

const COUNTED: ReservationStatus[] = ["approved", "pending"];

export function computeFavorites(
  history: HistoryItem[],
  today: string,
  opts: FavoriteOptions = {},
): FavoriteScore[] {
  const halfLife = opts.halfLifeDays ?? 90;
  const minCount = opts.minCount ?? 2;
  const limit = opts.limit ?? 3;

  const byCar = new Map<number, FavoriteScore>();
  for (const h of history) {
    if (!COUNTED.includes(h.status)) continue;
    const age = Math.max(0, diffDays(h.dateFrom, today));
    const weight = Math.pow(0.5, age / halfLife);
    const cur = byCar.get(h.carId) ?? { carId: h.carId, count: 0, score: 0 };
    cur.count += 1;
    cur.score += weight;
    byCar.set(h.carId, cur);
  }

  return [...byCar.values()]
    .filter((f) => f.count >= minCount)
    .sort((a, b) => b.score - a.score || b.count - a.count || a.carId - b.carId)
    .slice(0, limit)
    .map((f) => ({ ...f, score: Math.round(f.score * 1000) / 1000 }));
}
