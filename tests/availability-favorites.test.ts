import { describe, expect, it } from "vitest";
import { freeCars, isCarBusy, rangesOverlap, validateRange, type BookingLike } from "@/lib/availability";
import { computeFavorites } from "@/lib/favorites";
import type { Car } from "@/lib/types";

const TODAY = "2026-11-25";
const car = (id: number, active = true): Car => ({ id, name: `Auto ${id}`, plate: `BA-${id}`, note: "", active });

describe("rangesOverlap", () => {
  it("prekrytie vrátane krajných dní", () => {
    expect(rangesOverlap("2026-11-26", "2026-11-28", "2026-11-28", "2026-11-30")).toBe(true);
    expect(rangesOverlap("2026-11-26", "2026-11-27", "2026-11-28", "2026-11-30")).toBe(false);
    expect(rangesOverlap("2026-11-20", "2026-12-10", "2026-11-28", "2026-11-28")).toBe(true);
  });
});

describe("dostupnosť", () => {
  const cars = [car(1), car(2), car(3), car(4, false)];
  const bookings: BookingLike[] = [
    { carId: 1, dateFrom: "2026-11-26", dateTo: "2026-11-27", status: "approved" },
    { carId: 2, dateFrom: "2026-11-27", dateTo: "2026-11-27", status: "pending" },
    { carId: 3, dateFrom: "2026-11-26", dateTo: "2026-11-27", status: "rejected" },
    { carId: 3, dateFrom: "2026-11-26", dateTo: "2026-11-26", status: "cancelled" },
  ];
  it("schválená aj čakajúca blokuje, zamietnutá a zrušená nie", () => {
    expect(isCarBusy(1, bookings, { dateFrom: "2026-11-27", dateTo: "2026-11-27" })).toBe(true);
    expect(isCarBusy(2, bookings, { dateFrom: "2026-11-27", dateTo: "2026-11-27" })).toBe(true);
    expect(isCarBusy(3, bookings, { dateFrom: "2026-11-26", dateTo: "2026-11-27" })).toBe(false);
  });
  it("neaktívne auto (servis) nie je voľné", () => {
    expect(freeCars(cars, bookings, { dateFrom: "2026-11-30", dateTo: "2026-11-30" }).map((c) => c.id)).toEqual([1, 2, 3]);
  });
  it("voľné autá na konkrétny deň", () => {
    expect(freeCars(cars, bookings, { dateFrom: "2026-11-26", dateTo: "2026-11-26" }).map((c) => c.id)).toEqual([2, 3]);
    expect(freeCars(cars, bookings, { dateFrom: "2026-11-25", dateTo: "2026-11-28" }).map((c) => c.id)).toEqual([3]);
  });
});

describe("validateRange", () => {
  it("platný termín", () => expect(validateRange("2026-11-26", "2026-11-28", TODAY)).toBeNull());
  it("do pred od", () => expect(validateRange("2026-11-28", "2026-11-26", TODAY)).toMatch(/skôr/));
  it("minulosť", () => expect(validateRange("2026-11-24", "2026-11-24", TODAY)).toMatch(/dnešného/));
  it("príliš dlho", () => expect(validateRange("2026-11-26", "2026-12-20", TODAY)).toMatch(/14/));
  it("príliš ďaleko", () => expect(validateRange("2027-07-01", "2027-07-01", TODAY)).toMatch(/pol roka/));
});

describe("obľúbené autá", () => {
  it("najčastejšie auto je prvé, jednorazové sa nepočíta", () => {
    const fav = computeFavorites(
      [
        { carId: 1, dateFrom: "2026-11-10", status: "approved" },
        { carId: 1, dateFrom: "2026-10-20", status: "approved" },
        { carId: 1, dateFrom: "2026-09-15", status: "approved" },
        { carId: 2, dateFrom: "2026-11-01", status: "approved" },
        { carId: 2, dateFrom: "2026-11-15", status: "approved" },
        { carId: 3, dateFrom: "2026-11-20", status: "approved" },
      ],
      TODAY,
    );
    expect(fav.map((f) => f.carId)).toEqual([1, 2]);
    expect(fav[0].count).toBe(3);
  });

  it("nedávne rezervácie majú väčšiu váhu ako staré", () => {
    const fav = computeFavorites(
      [
        // auto 1: 3× pred rokom
        { carId: 1, dateFrom: "2025-11-01", status: "approved" },
        { carId: 1, dateFrom: "2025-11-05", status: "approved" },
        { carId: 1, dateFrom: "2025-11-10", status: "approved" },
        // auto 2: 2× tento mesiac
        { carId: 2, dateFrom: "2026-11-02", status: "approved" },
        { carId: 2, dateFrom: "2026-11-16", status: "approved" },
      ],
      TODAY,
    );
    expect(fav[0].carId).toBe(2);
  });

  it("zamietnuté a zrušené sa nepočítajú", () => {
    const fav = computeFavorites(
      [
        { carId: 1, dateFrom: "2026-11-10", status: "rejected" },
        { carId: 1, dateFrom: "2026-11-11", status: "cancelled" },
        { carId: 1, dateFrom: "2026-11-12", status: "approved" },
      ],
      TODAY,
    );
    expect(fav).toEqual([]);
  });

  it("najviac 3 obľúbené", () => {
    const h = [1, 2, 3, 4].flatMap((carId) => [
      { carId, dateFrom: "2026-11-01", status: "approved" as const },
      { carId, dateFrom: "2026-11-02", status: "approved" as const },
    ]);
    expect(computeFavorites(h, TODAY)).toHaveLength(3);
  });
});

describe("rezervácie s časom", () => {
  const cars = [car(1), car(2)];
  const bookings: BookingLike[] = [
    // auto 1: zajtra 8:00–12:00
    { carId: 1, dateFrom: "2026-11-26", dateTo: "2026-11-26", timeFrom: "08:00", timeTo: "12:00", status: "approved" },
    // auto 2: celý deň
    { carId: 2, dateFrom: "2026-11-26", dateTo: "2026-11-26", status: "pending" },
  ];
  const slot = (tf: string, tt: string, from = "2026-11-26", to = from) => ({ dateFrom: from, dateTo: to, timeFrom: tf, timeTo: tt });

  it("poobede je auto s rannou rezerváciou voľné", () => {
    expect(freeCars(cars, bookings, slot("12:00", "17:00")).map((c) => c.id)).toEqual([1]);
  });
  it("prekrytie o pol hodiny je kolízia", () => {
    expect(isCarBusy(1, bookings, slot("11:30", "15:00"))).toBe(true);
    expect(isCarBusy(1, bookings, slot("06:00", "08:00"))).toBe(false);
  });
  it("celodenná rezervácia blokuje akýkoľvek čas v ten deň", () => {
    expect(isCarBusy(2, bookings, slot("18:00", "19:00"))).toBe(true);
  });
  it("viacdňová rezervácia s časom: od pondelka 14:00 do stredy 10:00", () => {
    const b: BookingLike[] = [{ carId: 1, dateFrom: "2026-11-30", dateTo: "2026-12-02", timeFrom: "14:00", timeTo: "10:00", status: "approved" }];
    expect(isCarBusy(1, b, slot("08:00", "12:00", "2026-11-30"))).toBe(false); // pondelok dopoludnia
    expect(isCarBusy(1, b, slot("08:00", "09:00", "2026-12-01"))).toBe(true); // utorok
    expect(isCarBusy(1, b, slot("10:00", "16:00", "2026-12-02"))).toBe(false); // streda po 10:00
  });
  it("validácia času", () => {
    expect(validateRange("2026-11-26", "2026-11-26", TODAY, { timeFrom: "12:00", timeTo: "08:00" })).toMatch(/neskôr/);
    expect(validateRange("2026-11-26", "2026-11-26", TODAY, { timeFrom: "8:00", timeTo: "12:00" })).toMatch(/Neplatný/);
    expect(validateRange("2026-11-26", "2026-11-27", TODAY, { timeFrom: "14:00", timeTo: "10:00" })).toBeNull();
  });
});
