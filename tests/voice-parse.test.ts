import { describe, expect, it } from "vitest";
import { parseVoice } from "@/lib/voice/parse-sk";

// 25. 11. 2026 je streda
const TODAY = "2026-11-25";
const CARS = [
  { id: 1, name: "Škoda Octavia Combi", plate: "BA-101AA" },
  { id: 2, name: "Škoda Octavia Combi", plate: "BA-102AA" },
  { id: 3, name: "Škoda Superb", plate: "BA-201BB" },
  { id: 4, name: "Škoda Fabia", plate: "BA-301CC" },
  { id: 5, name: "Hyundai i30", plate: "BA-501EE" },
];

const p = (t: string) => parseVoice(t, TODAY, CARS);

describe("dni v týždni", () => {
  it("Rezervuj mi auto na štvrtok → zajtrajší štvrtok", () => {
    const r = p("Rezervuj mi auto na štvrtok");
    expect([r.dateFrom, r.dateTo]).toEqual(["2026-11-26", "2026-11-26"]);
  });
  it("v piatok / v sobotu", () => {
    expect(p("v piatok").dateFrom).toBe("2026-11-27");
    expect(p("auto v sobotu").dateFrom).toBe("2026-11-28");
  });
  it("dnešný deň v týždni znamená ten nasledujúci", () => {
    expect(p("na stredu").dateFrom).toBe("2026-12-02");
  });
  it("budúci pondelok / budúci štvrtok = deň budúceho týždňa", () => {
    expect(p("na budúci pondelok").dateFrom).toBe("2026-11-30");
    expect(p("budúci štvrtok").dateFrom).toBe("2026-12-03");
    expect(p("budúcu stredu").dateFrom).toBe("2026-12-02");
  });
  it("tento piatok", () => {
    expect(p("tento piatok").dateFrom).toBe("2026-11-27");
  });
});

describe("relatívne dni", () => {
  it("dnes, zajtra, pozajtra", () => {
    expect(p("dnes").dateFrom).toBe("2026-11-25");
    expect(p("Rezervuj moje obľúbené auto na zajtra").dateFrom).toBe("2026-11-26");
    expect(p("pozajtra").dateFrom).toBe("2026-11-27");
  });
});

describe("rozsahy", () => {
  it("Chcem auto od pondelka do stredy do Košíc", () => {
    const r = p("Chcem auto od pondelka do stredy do Košíc");
    expect([r.dateFrom, r.dateTo]).toEqual(["2026-11-30", "2026-12-02"]);
    expect(r.destination).toBe("Košice");
  });
  it("od štvrtka do piatka", () => {
    const r = p("od štvrtka do piatka");
    expect([r.dateFrom, r.dateTo]).toEqual(["2026-11-26", "2026-11-27"]);
  });
  it("od piatku do budúceho utorka", () => {
    const r = p("od piatku do budúceho utorka");
    expect([r.dateFrom, r.dateTo]).toEqual(["2026-11-27", "2026-12-01"]);
  });
  it("na štvrtok a piatok", () => {
    const r = p("na štvrtok a piatok");
    expect([r.dateFrom, r.dateTo]).toEqual(["2026-11-26", "2026-11-27"]);
  });
  it("na tri dni od pondelka", () => {
    const r = p("na tri dni od pondelka");
    expect([r.dateFrom, r.dateTo]).toEqual(["2026-11-30", "2026-12-02"]);
  });
  it("na budúci týždeň do Žiliny = po–pi", () => {
    const r = p("auto na budúci týždeň do Žiliny");
    expect([r.dateFrom, r.dateTo]).toEqual(["2026-11-30", "2026-12-04"]);
    expect(r.destination).toBe("Žilina");
  });
  it("potrebujem auto do piatku = od dnes do piatku", () => {
    const r = p("potrebujem auto do piatku");
    expect([r.dateFrom, r.dateTo]).toEqual(["2026-11-25", "2026-11-27"]);
  });
});

describe("konkrétne dátumy", () => {
  it("27. novembra", () => expect(p("na 27. novembra").dateFrom).toBe("2026-11-27"));
  it("27. 11.", () => expect(p("na 27. 11.").dateFrom).toBe("2026-11-27"));
  it("minulý mesiac bez roka → budúci rok", () => expect(p("3. januára").dateFrom).toBe("2027-01-03"));
  it("štvrtok 26. 11. je jeden deň", () => {
    const r = p("štvrtok 26. 11.");
    expect([r.dateFrom, r.dateTo]).toEqual(["2026-11-26", "2026-11-26"]);
  });
  it("od 1. do 3. decembra", () => {
    const r = p("od 1. 12. do 3. 12.");
    expect([r.dateFrom, r.dateTo]).toEqual(["2026-12-01", "2026-12-03"]);
  });
});

describe("destinácia", () => {
  it("mesto zo slovníka sa vráti v základnom tvare", () => {
    expect(p("zajtra do Banskej Bystrice").destination).toBe("Banská Bystrica");
    expect(p("zajtra na stretnutie v Trnave").destination).toBe("Trnava");
  });
  it("Dunajská Streda nie je streda", () => {
    const r = p("do Dunajskej Stredy v piatok");
    expect(r.destination).toBe("Dunajská Streda");
    expect(r.dateFrom).toBe("2026-11-27");
  });
  it("neznáme mesto ostane tak, ako zaznelo", () => {
    expect(p("zajtra do Holíča").destination).toBe("Holíča");
  });
  it("„do piatku“ nie je destinácia", () => {
    expect(p("od stredy do piatku").destination).toBeNull();
  });
});

describe("auto", () => {
  it("obľúbené", () => {
    expect(p("Rezervuj moje obľúbené auto na zajtra").car).toEqual({ kind: "favorite" });
  });
  it("model v inom páde nájde všetky autá daného modelu", () => {
    const r = p("chcem Octaviu na piatok");
    expect(r.car).toEqual({ kind: "model", query: "octavia", carIds: [1, 2] });
  });
  it("Superb a i30", () => {
    expect(p("superba zajtra").car).toMatchObject({ carIds: [3] });
    expect(p("i30 zajtra").car).toMatchObject({ carIds: [5] });
  });
  it("bez auta", () => expect(p("zajtra do Nitry").car).toBeNull());
});

describe("doplňujúce otázky", () => {
  it("chýba dátum aj cieľ", () => {
    const r = p("Rezervuj mi auto");
    expect(r.dateFrom).toBeNull();
    expect(r.questions).toHaveLength(2);
  });
  it("všetko je jasné", () => {
    expect(p("zajtra do Košíc").questions).toEqual([]);
  });
});

describe("reálny vozový park (Toyota)", () => {
  const FLEET = [
    { id: 1, name: "Toyota Auris Combi", plate: "ZA-877FR" },
    { id: 2, name: "Toyota Auris", plate: "ZA-856HK" },
    { id: 3, name: "Toyota Corolla Hybrid", plate: "AA-086ZI" },
    { id: 4, name: "Toyota Corolla Hybrid", plate: "AB-997AZ" },
  ];
  it("Aurisa nájde všetky Aurisy, Corollu všetky Corolly", () => {
    expect(parseVoice("chcem Aurisa na piatok", TODAY, FLEET).car).toMatchObject({ carIds: [1, 2] });
    expect(parseVoice("Corollu zajtra do Žiliny", TODAY, FLEET).car).toMatchObject({ carIds: [3, 4] });
  });
});

describe("čas rezervácie", () => {
  it("bez času = celý deň", () => {
    const r = p("zajtra do Košíc");
    expect([r.timeFrom, r.timeTo]).toEqual([null, null]);
  });
  it("zajtra od 8 do 12", () => {
    const r = p("Rezervuj mi auto zajtra od 8 do 12 do Košíc");
    expect([r.dateFrom, r.timeFrom, r.timeTo, r.destination]).toEqual(["2026-11-26", "08:00", "12:00", "Košice"]);
  });
  it("od 7:30 do 15:45", () => {
    const r = p("v piatok od 7:30 do 15:45");
    expect([r.dateFrom, r.timeFrom, r.timeTo]).toEqual(["2026-11-27", "07:30", "15:45"]);
  });
  it("slovom: od ôsmej do štvrtej (štvrtá = 16:00, nie štvrtok)", () => {
    const r = p("zajtra od ôsmej do štvrtej");
    expect([r.dateFrom, r.dateTo, r.timeFrom, r.timeTo]).toEqual(["2026-11-26", "2026-11-26", "08:00", "16:00"]);
  });
  it("o piatej nie je piatok", () => {
    const r = p("pozajtra o piatej");
    expect([r.dateFrom, r.timeFrom, r.timeTo]).toEqual(["2026-11-27", "17:00", "24:00"]);
  });
  it("o deviatej a pol", () => {
    expect(p("zajtra o deviatej a pol").timeFrom).toBe("09:30");
  });
  it("od 10 do 2 = do 14:00", () => {
    const r = p("zajtra od 10 do 2");
    expect([r.timeFrom, r.timeTo]).toEqual(["10:00", "14:00"]);
  });
  it("dopoludnia / poobede", () => {
    expect([p("zajtra dopoludnia").timeFrom, p("zajtra dopoludnia").timeTo]).toEqual(["08:00", "12:00"]);
    expect([p("v piatok poobede").timeFrom, p("v piatok poobede").timeTo]).toEqual(["12:00", "17:00"]);
    expect([p("zajtra poobede od 1 do 5").timeFrom, p("zajtra poobede od 1 do 5").timeTo]).toEqual(["13:00", "17:00"]);
  });
  it("viac dní s časom: od pondelka 8:00 do stredy 16:00", () => {
    const r = p("od pondelka od 8:00 do stredy do 16:00");
    expect([r.dateFrom, r.dateTo, r.timeFrom, r.timeTo]).toEqual(["2026-11-30", "2026-12-02", "08:00", "16:00"]);
  });
  it("„do 14“ nie je destinácia a dátum ostáva", () => {
    const r = p("zajtra do 14 do Trnavy");
    expect([r.dateFrom, r.timeFrom, r.timeTo, r.destination]).toEqual(["2026-11-26", "00:00", "14:00", "Trnava"]);
  });
  it("dátum 27. 11. nie je čas", () => {
    const r = p("na 27. 11. od 9 do 11");
    expect([r.dateFrom, r.timeFrom, r.timeTo]).toEqual(["2026-11-27", "09:00", "11:00"]);
  });
});
