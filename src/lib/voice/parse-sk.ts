/**
 * Parser slovenských hlasových (alebo napísaných) viet o rezervácii auta.
 *
 *   parseVoice("Chcem auto od pondelka do stredy do Košíc", "2026-11-25")
 *   → { dateFrom: "2026-11-30", dateTo: "2026-12-02", destination: "Košice", … }
 *
 * Čistá funkcia: "dnes" dostane ako parameter (v zóne Europe/Bratislava),
 * nič nevolá a nič nevytvára. Výsledok je len návrh, ktorý musí potvrdiť
 * používateľ.
 */
import { addDays, makeISO, startOfWeek, weekday } from "../dates";

export interface CarRef {
  id: number;
  name: string;
  plate: string;
}

export type CarIntent =
  | { kind: "favorite" }
  | { kind: "model"; query: string; carIds: number[] }
  | null;

export interface VoiceParse {
  transcript: string;
  dateFrom: string | null;
  dateTo: string | null;
  /** "HH:MM" alebo null = celý deň */
  timeFrom: string | null;
  timeTo: string | null;
  destination: string | null;
  car: CarIntent;
  /** doplňujúce otázky, keď niečo chýba */
  questions: string[];
}

/* ------------------------------------------------------------------ */
/* Pomocné                                                              */
/* ------------------------------------------------------------------ */

/** malé písmená bez diakritiky; dĺžka reťazca zostáva rovnaká ako NFC originál */
export function fold(s: string): string {
  return s
    .normalize("NFC")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function mask(s: string, start: number, end: number): string {
  return s.slice(0, start) + " ".repeat(end - start) + s.slice(end);
}

function prevWord(n: string, start: number): string {
  const m = /(\S+)\s*$/.exec(n.slice(0, start));
  return m ? m[1] : "";
}

const WEEKDAY_STEMS = ["pondel", "utor", "stred", "stvrt", "piat", "sobot", "nedel"];
const MONTH_STEMS = [
  "januar", "februar", "marc", "april", "maj", "jun",
  "jul", "august", "septemb", "oktob", "novemb", "decemb",
];
const NUMBER_WORDS: Record<string, number> = {
  jeden: 1, jedna: 1, jednu: 1, dva: 2, dve: 2, tri: 3, styri: 4, pat: 5,
  sest: 6, sedem: 7, osem: 8, devat: 9, desat: 10,
};

/** Mestá: základný tvar + tvary po „do“, „v/vo“, „na“ (bez diakritiky). */
const CITIES: { nom: string; forms: string[] }[] = [
  { nom: "Bratislava", forms: ["bratislavy", "bratislave", "bratislavu", "bratislava"] },
  { nom: "Košice", forms: ["kosic", "kosiciach", "kosice"] },
  { nom: "Žilina", forms: ["ziliny", "ziline", "zilinu", "zilina"] },
  { nom: "Prešov", forms: ["presova", "presove", "presov"] },
  { nom: "Nitra", forms: ["nitry", "nitre", "nitru", "nitra"] },
  { nom: "Trnava", forms: ["trnavy", "trnave", "trnavu", "trnava"] },
  { nom: "Trenčín", forms: ["trencina", "trencine", "trencin"] },
  { nom: "Banská Bystrica", forms: ["banskej bystrice", "banskej bystrici", "bansku bystricu", "banska bystrica"] },
  { nom: "Dunajská Streda", forms: ["dunajskej stredy", "dunajskej strede", "dunajsku stredu", "dunajska streda"] },
  { nom: "Liptovský Mikuláš", forms: ["liptovskeho mikulasa", "liptovskom mikulasi", "liptovsky mikulas"] },
  { nom: "Nové Zámky", forms: ["novych zamkov", "novych zamkoch", "nove zamky"] },
  { nom: "Spišská Nová Ves", forms: ["spisskej novej vsi", "spisska nova ves"] },
  { nom: "Poprad", forms: ["popradu", "poprade", "poprad"] },
  { nom: "Martin", forms: ["martina", "martine"] },
  { nom: "Zvolen", forms: ["zvolena", "zvolene", "zvolen"] },
  { nom: "Piešťany", forms: ["piestan", "piestanoch", "piestany"] },
  { nom: "Senec", forms: ["senca", "senci", "senec"] },
  { nom: "Levice", forms: ["levic", "leviciach", "levice"] },
  { nom: "Komárno", forms: ["komarna", "komarne", "komarno"] },
  { nom: "Michalovce", forms: ["michaloviec", "michalovciach", "michalovce"] },
  { nom: "Ružomberok", forms: ["ruzomberka", "ruzomberku", "ruzomberok"] },
  { nom: "Prievidza", forms: ["prievidze", "prievidzi", "prievidzu", "prievidza"] },
  { nom: "Bardejov", forms: ["bardejova", "bardejove", "bardejov"] },
  { nom: "Humenné", forms: ["humenneho", "humennom", "humenne"] },
  { nom: "Viedeň", forms: ["viedne", "viedni", "vieden"] },
  { nom: "Praha", forms: ["prahy", "prahe", "prahu", "praha"] },
  { nom: "Brno", forms: ["brna", "brne", "brno"] },
  { nom: "Budapešť", forms: ["budapesti", "budapest"] },
];

const DEST_PREPS = "(?:do|v|vo|na|smer|smerom na|smerom do)";

const NOT_DESTINATION_STEMS = [
  ...WEEKDAY_STEMS, ...MONTH_STEMS, "zajtr", "pozajtr", "dnes", "buduc", "dalsi", "tyzd",
  "konca", "obeda", "vecera", "rana", "auto", "kancelari", "prace", "roboty",
];
const NOT_DESTINATION = {
  test: (w: string) => /^\d/.test(w) || NOT_DESTINATION_STEMS.some((s) => w.startsWith(s)),
};

function capitalizeWords(s: string): string {
  return s
    .split(/\s+/)
    .map((w) => (w ? w[0].toLocaleUpperCase("sk") + w.slice(1) : w))
    .join(" ");
}

function nextOccurrence(wd: number, after: string, inclusive: boolean): string {
  let delta = (wd - weekday(after) + 7) % 7;
  if (delta === 0 && !inclusive) delta = 7;
  return addDays(after, delta);
}

/* ------------------------------------------------------------------ */
/* Hlavná funkcia                                                       */
/* ------------------------------------------------------------------ */

interface Hit {
  start: number;
  end: number;
  kind: "abs" | "weekday";
  iso?: string; // pre abs
  explicitYear?: boolean;
  wd?: number; // pre weekday
  modifier?: "next" | "this" | null;
  prep: string;
}

export function parseVoice(text: string, today: string, cars: CarRef[] = []): VoiceParse {
  const orig = text.normalize("NFC");
  let n = fold(orig);

  /* 1) Destinácia zo slovníka miest – skôr než dátumy, aby „Dunajskej Stredy“ nebola streda. */
  let destination: string | null = null;
  for (const city of CITIES) {
    const re = new RegExp(`\\b${DEST_PREPS}\\s+(${city.forms.map((f) => f.replace(/ /g, "\\s+")).join("|")})\\b`);
    const m = re.exec(n);
    if (m) {
      destination = city.nom;
      n = mask(n, m.index, m.index + m[0].length);
      break;
    }
  }

  /* 2) Auto */
  let car: CarIntent = null;
  const fav = /\b(oblub\w*|ako minule|to iste auto|rovnake auto|moje auto)\b/.exec(n);
  if (fav) {
    car = { kind: "favorite" };
    n = mask(n, fav.index, fav.index + fav[0].length);
  } else if (cars.length) {
    const found = matchCarModel(n, cars);
    if (found) {
      car = { kind: "model", query: found.query, carIds: found.carIds };
      n = mask(n, found.start, found.end);
    }
  }

  /* 3) Celý týždeň */
  let weekFlag: "next" | "this" | null = null;
  const wk = /\b(?:(?:na|cely|cez)\s+)?(buduci|buducom|dalsi|dalsom|tento|tomto)\s+tyzd\w*/.exec(n);
  if (wk) {
    weekFlag = /^(buduc|dalsi|dalso)/.test(wk[1]) ? "next" : "this";
    n = mask(n, wk.index, wk.index + wk[0].length);
  }

  /* 4) Trvanie: „na tri dni“, „na týždeň“ */
  let duration: number | null = null;
  const dur = /\bna\s+(\d{1,2}|[a-z]+)\s+(dni|den|dna)\b/.exec(n);
  if (dur) {
    const v = /^\d+$/.test(dur[1]) ? Number(dur[1]) : NUMBER_WORDS[dur[1]];
    if (v) {
      duration = v;
      n = mask(n, dur.index, dur.index + dur[0].length);
    }
  }
  const durWeek = /\bna\s+(?:cely\s+)?tyzden\b/.exec(n);
  if (!duration && durWeek) {
    duration = 7;
    n = mask(n, durWeek.index, durWeek.index + durWeek[0].length);
  }

  /* 5) Dátumy */
  const hits: Hit[] = [];
  const take = (m: RegExpExecArray, hit: Omit<Hit, "start" | "end" | "prep">) => {
    hits.push({ ...hit, start: m.index, end: m.index + m[0].length, prep: prevWord(n, m.index) });
    n = mask(n, m.index, m.index + m[0].length);
  };
  const year = Number(today.slice(0, 4));

  // 27. novembra (2026)
  for (const m of n.matchAll(/\b(\d{1,2})\.?\s+([a-z]+)(?:\s+(\d{4}))?/g)) {
    const mi = MONTH_STEMS.findIndex((s) => m[2].startsWith(s));
    if (mi < 0) continue;
    const iso = makeISO(m[3] ? Number(m[3]) : year, mi + 1, Number(m[1]));
    if (iso) take(m as RegExpExecArray, { kind: "abs", iso, explicitYear: !!m[3] });
  }
  // 27. 11. (2026)
  for (const m of n.matchAll(/\b(\d{1,2})\.\s?(\d{1,2})\.?(?:\s?(\d{4}))?/g)) {
    if (n.slice(m.index, m.index + m[0].length).trim() === "") continue; // už zamaskované
    const iso = makeISO(m[3] ? Number(m[3]) : year, Number(m[2]), Number(m[1]));
    if (iso) take(m as RegExpExecArray, { kind: "abs", iso, explicitYear: !!m[3] });
  }
  // Čas – až po konkrétnych dátumoch (tie sú jednoznačné), ale pred dňami v týždni,
  // aby „o piatej“ nebol piatok a „o štvrtej“ štvrtok.
  const times = parseTimes(n);
  n = times.masked;

  for (const m of n.matchAll(/\bpozajtr\w*/g)) take(m as RegExpExecArray, { kind: "abs", iso: addDays(today, 2), explicitYear: true });
  for (const m of n.matchAll(/\bzajtr\w*/g)) take(m as RegExpExecArray, { kind: "abs", iso: addDays(today, 1), explicitYear: true });
  for (const m of n.matchAll(/\b(dnes|dneska|dnesok|dnesny\w*)\b/g)) take(m as RegExpExecArray, { kind: "abs", iso: today, explicitYear: true });
  for (const m of n.matchAll(
    /\b(?:(buduc\w*|dalsi\w*|dalsie\w*|najbliz\w*|tento|tuto|tohto|tejto|tomto)\s+)?(pondel\w*|utor\w*|stred\w*|stvrt\w*|piat\w*|sobot\w*|nedel\w*)/g,
  )) {
    const wd = WEEKDAY_STEMS.findIndex((s) => m[2].startsWith(s));
    const mod = m[1]
      ? /^(buduc|dalsi|dalsie)/.test(m[1]) ? "next" : /^najbliz/.test(m[1]) ? null : "this"
      : null;
    const start = m.index;
    hits.push({ kind: "weekday", wd, modifier: mod, start, end: start + m[0].length, prep: prevWord(n, start) });
    n = mask(n, start, start + m[0].length);
  }
  hits.sort((a, b) => a.start - b.start);

  // „štvrtok 26. 11.“ – deň v týždni hneď pred konkrétnym dátumom je ten istý deň
  for (let i = hits.length - 2; i >= 0; i--) {
    if (hits[i].kind === "weekday" && hits[i + 1].kind === "abs" && hits[i + 1].start - hits[i].end <= 3) {
      hits.splice(i, 1);
    }
  }

  /* 6) Prevod na konkrétne dni */
  const resolved: string[] = [];
  for (const h of hits) {
    const prev = resolved[resolved.length - 1] ?? null;
    let iso: string;
    if (h.kind === "abs") {
      iso = h.iso!;
      if (!h.explicitYear) {
        const floor = prev ?? today;
        if (iso < floor) iso = (Number(iso.slice(0, 4)) + 1).toString() + iso.slice(4);
      }
    } else {
      const wd = h.wd!;
      const mod = h.modifier ?? (prev ? null : weekFlag);
      if (mod === "next") iso = addDays(startOfWeek(today), 7 + wd);
      else if (mod === "this") iso = addDays(startOfWeek(today), wd);
      else if (prev) iso = nextOccurrence(wd, prev, true);
      else iso = nextOccurrence(wd, today, false);
    }
    resolved.push(iso);
  }

  let dateFrom: string | null = null;
  let dateTo: string | null = null;
  if (resolved.length >= 2) {
    dateFrom = resolved[0];
    dateTo = resolved[resolved.length - 1];
    if (dateTo < dateFrom) [dateFrom, dateTo] = [dateTo, dateFrom];
  } else if (resolved.length === 1) {
    const prep = hits[0].prep;
    if ((prep === "do" || prep === "az") && resolved[0] >= today) {
      dateFrom = today;
      dateTo = resolved[0];
    } else {
      dateFrom = dateTo = resolved[0];
    }
  } else if (weekFlag === "next") {
    dateFrom = addDays(startOfWeek(today), 7);
    dateTo = addDays(dateFrom, 4);
  } else if (weekFlag === "this") {
    const friday = addDays(startOfWeek(today), 4);
    if (friday >= today) {
      dateFrom = today;
      dateTo = friday;
    }
  }
  if (dateFrom && duration && resolved.length <= 1) dateTo = addDays(dateFrom, duration - 1);

  /* 7) Destinácia mimo slovníka: „do Senca“, „smer Skalica“ */
  if (!destination) destination = genericDestination(orig, n);

  const questions: string[] = [];
  if (!dateFrom) questions.push("Na ktorý deň potrebuješ auto?");
  if (!destination) questions.push("Kam ideš? Povedz alebo napíš cieľ či účel cesty.");

  return {
    transcript: text.trim(), dateFrom, dateTo, timeFrom: times.timeFrom, timeTo: times.timeTo,
    destination, car, questions,
  };
}

/* ------------------------------------------------------------------ */
/* Čas                                                                  */
/* ------------------------------------------------------------------ */

const HOUR_WORDS: Record<string, number> = {
  jednej: 1, druhej: 2, tretej: 3, stvrtej: 4, piatej: 5, siestej: 6, siedmej: 7, osmej: 8,
  deviatej: 9, desiatej: 10, jedenastej: 11, dvanastej: 12, trinastej: 13, strnastej: 14,
  patnastej: 15, sestnastej: 16, sedemnastej: 17, osemnastej: 18, devatnastej: 19, dvadsiatej: 20,
};

const PERIODS: { re: RegExp; from: number; to: number; afternoon?: boolean }[] = [
  { re: /\b(rano|dopoludn\w*|doobed\w*|predpoludn\w*)\b/, from: 8 * 60, to: 12 * 60 },
  { re: /\b(poobed\w*|popoludn\w*|odpoludn\w*)\b/, from: 12 * 60, to: 17 * 60, afternoon: true },
  { re: /\b(vecer\w*)\b/, from: 17 * 60, to: 22 * 60, afternoon: true },
];

const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/**
 * „od 8 do 12“, „od 8:30 do 14:00“, „o 9“, „od ôsmej do pol…“ (len celé/„a pol“),
 * „do 14“, „dopoludnia“, „poobede od 2 do 5“, „celý deň“.
 * Vráti časy "HH:MM" (null = celý deň) a text so zamaskovanými nájdenými časťami.
 */
export function parseTimes(n: string): { timeFrom: string | null; timeTo: string | null; masked: string } {
  let masked = n;
  const cely = /\bcely\s+den\b/.exec(masked);
  if (cely) masked = mask(masked, cely.index, cely.index + cely[0].length);

  let period: (typeof PERIODS)[number] | null = null;
  for (const p of PERIODS) {
    const m = p.re.exec(masked);
    if (m) {
      period = p;
      masked = mask(masked, m.index, m.index + m[0].length);
      break;
    }
  }

  const words = Object.keys(HOUR_WORDS).join("|");
  const re = new RegExp(
    String.raw`\b(od|o|do|az)\s+(?:(\d{1,2})(?:[:.](\d{2}))?(?:\s*(?:h|hod|hodin\w*)\b)?(?![\d:])(?!\.\s*\d)|(${words})\b(\s+a\s+pol)?)`,
    "g",
  );
  const found: { prep: string; min: number; index: number }[] = [];
  for (const m of masked.matchAll(re)) {
    let h: number;
    let min = 0;
    if (m[2] !== undefined) {
      h = Number(m[2]);
      min = m[3] ? Number(m[3]) : 0;
    } else {
      h = HOUR_WORDS[m[4]];
      if (m[5]) min = 30;
    }
    if (h > 24 || min > 59) continue;
    found.push({ prep: m[1], min: h * 60 + min, index: m.index });
  }
  // holé „8:30 – 12:00“
  if (!found.length) {
    for (const m of masked.matchAll(/\b(\d{1,2}):(\d{2})\b/g)) {
      found.push({ prep: found.length ? "do" : "od", min: Number(m[1]) * 60 + Number(m[2]), index: m.index });
    }
  }
  // zamaskuj celé nájdené výrazy
  for (const m of masked.matchAll(re)) masked = mask(masked, m.index, m.index + m[0].length);
  for (const m of masked.matchAll(/\b(\d{1,2}):(\d{2})\b/g)) masked = mask(masked, m.index, m.index + m[0].length);

  let start = found.find((f) => f.prep === "od" || f.prep === "o")?.min ?? null;
  let end = found.find((f) => f.prep === "do" || f.prep === "az")?.min ?? null;

  // poobede / ráno 1–5 h → popoludní; „od 10 do 2“ → do 14:00
  const pm = (x: number) => x < 12 * 60 && (period?.afternoon || x < 6 * 60) && x >= 60 ? x + 12 * 60 : x;
  if (start !== null) start = pm(start);
  if (end !== null) end = pm(end);
  if (start !== null && end !== null && end <= start && end + 12 * 60 > start && end + 12 * 60 <= 24 * 60) end += 12 * 60;

  if (start === null && end === null) {
    if (period && !cely) return { timeFrom: hhmm(period.from), timeTo: hhmm(period.to), masked };
    return { timeFrom: null, timeTo: null, masked };
  }
  return {
    timeFrom: hhmm(start ?? 0),
    timeTo: end === null || end >= 24 * 60 ? "24:00" : hhmm(end),
    masked,
  };
}

function matchCarModel(n: string, cars: CarRef[]): { query: string; carIds: number[]; start: number; end: number } | null {
  const BRANDS = ["skoda", "volkswagen", "vw", "hyundai", "toyota", "ford", "kia", "renault", "peugeot", "opel", "dacia"];
  let best: { query: string; carIds: number[]; start: number; end: number } | null = null;
  const plateHay = n.replace(/[\s-]/g, "");
  for (const c of cars) {
    const plate = fold(c.plate).replace(/[\s-]/g, "");
    if (plate.length >= 5 && plateHay.includes(plate)) {
      return { query: c.plate, carIds: [c.id], start: 0, end: 0 };
    }
    const words = fold(c.name).split(/\s+/).filter((w) => !BRANDS.includes(w));
    const model = words[0];
    if (!model) continue;
    const stem = model.length <= 4 ? model : model.slice(0, Math.max(4, model.length - 1));
    const re = new RegExp(`\\b${stem.replace(/[^a-z0-9]/g, "")}\\w*`);
    const m = re.exec(n);
    if (!m) continue;
    if (best && best.query === model) best.carIds.push(c.id);
    else if (!best) best = { query: model, carIds: [c.id], start: m.index, end: m.index + m[0].length };
  }
  return best;
}

function genericDestination(orig: string, masked: string): string | null {
  for (const m of masked.matchAll(/\b(?:do|smer|smerom do|smerom na)\s+(\S+)(?:\s+(\S+))?/dg)) {
    const w1 = m[1];
    if (NOT_DESTINATION.test(w1) || w1.length < 3) continue;
    const [s1, e1] = m.indices![1];
    let text = orig.slice(s1, e1);
    // druhé slovo berieme, len ak je v origináli s veľkým písmenom (napr. „do Starej Ľubovne“)
    if (m[2] && m.indices![2] && !NOT_DESTINATION.test(m[2])) {
      const [s2, e2] = m.indices![2];
      const w2 = orig.slice(s2, e2);
      if (/^\p{Lu}/u.test(w2)) text += " " + w2;
    }
    return capitalizeWords(text.replace(/[.,!?]+$/, ""));
  }
  return null;
}
