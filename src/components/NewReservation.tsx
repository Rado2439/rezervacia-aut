
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  addDays, dayCountLabel, diffDays, DNI_KRATKO, formatRangeLong, formatTime, isISODate, isWeekend, MESIACE, parseISO, relativeLabel, startOfWeek, todayISO, weekday,
} from "@/lib/dates";
import { DAY_END, DAY_START, MAX_DAYS, validateRange } from "@/lib/availability";
import type { AvailabilityResponse, Car } from "@/lib/types";
import { useApi, useApp } from "./client";
import { IconAlert, IconCar, IconInfo, IconMic, IconRepeat, IconStar } from "./icons";
import { ReservationDialog, type DraftReservation } from "./ReservationDialog";
import { useSpeech } from "./useSpeech";
import { VoiceDialog } from "./VoiceDialog";

const CALENDAR_DAYS = 35;

type TimeMode = "full" | "am" | "pm" | "custom";
const TIME_PRESETS: { id: Exclude<TimeMode, "custom">; label: string; hint: string; from: string; to: string }[] = [
  { id: "full", label: "Celý deň", hint: "", from: "00:00", to: "24:00" },
  { id: "am", label: "Dopoludnia", hint: "8:00 – 12:00", from: "08:00", to: "12:00" },
  { id: "pm", label: "Poobede", hint: "12:00 – 17:00", from: "12:00", to: "17:00" },
];

export function NewReservation() {
  const { user, online } = useApp();
  const params = useSearchParams();
  const today = todayISO();
  // ?od=YYYY-MM-DD – predvolený deň (napr. z prehľadu vyťaženosti)
  const odParam = params.get("od");
  const initialDay = isISODate(odParam) && odParam >= today ? odParam : today;
  const [from, setFrom] = useState(initialDay);
  const [to, setTo] = useState(initialDay);
  const [multi, setMulti] = useState(false);
  // čas: predvolene celý deň (00:00 – 24:00)
  // čas: Celý deň (predvolené) / Dopoludnia / Poobede / Vlastný čas
  const [timeMode, setTimeMode] = useState<TimeMode>("full");
  const [timeFrom, setTimeFrom] = useState("08:00");
  const [timeTo, setTimeTo] = useState("16:00");
  const preset = TIME_PRESETS.find((t) => t.id === timeMode);
  const tf = preset ? preset.from : timeFrom;
  const tt = preset ? preset.to : timeTo;
  const fullDay = tf === DAY_START && tt === DAY_END;
  const [pickingEnd, setPickingEnd] = useState(false);
  const [draft, setDraft] = useState<DraftReservation | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const speech = useSpeech();
  const stripRef = useRef<HTMLDivElement>(null);

  const repeatCarId = params.get("auto") ? Number(params.get("auto")) : null;
  const repeatPurpose = params.get("ucel") ?? "";

  const rangeError = validateRange(from, to, today, { timeFrom: tf, timeTo: tt });
  const avail = useApi<AvailabilityResponse>(
    rangeError ? null : `/api/availability?from=${from}&to=${to}${fullDay ? "" : `&tf=${tf}&tt=${tt}`}`,
  );
  const cars = useApi<{ cars: Car[] }>("/api/cars");

  // kalendár: 5 týždňov od pondelka tohto týždňa
  const days = useMemo(() => {
    const start = startOfWeek(today);
    return Array.from({ length: CALENDAR_DAYS }, (_, i) => addDays(start, i));
  }, [today]);

  // skratka N, mikrofón M
  useEffect(() => {
    const focusFirst = () => {
      const el = stripRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ??
        stripRef.current?.querySelector<HTMLButtonElement>("button:not([disabled])");
      el?.focus();
    };
    try {
      if (sessionStorage.getItem("focusNew")) {
        sessionStorage.removeItem("focusNew");
        setTimeout(focusFirst, 50);
      }
    } catch { /* nič */ }
    const onVoice = () => setVoiceOpen(true);
    window.addEventListener("app:new", focusFirst);
    window.addEventListener("app:voice", onVoice);
    return () => {
      window.removeEventListener("app:new", focusFirst);
      window.removeEventListener("app:voice", onVoice);
    };
  }, []);

  const pick = (d: string) => {
    if (!multi) {
      setFrom(d);
      setTo(d);
      return;
    }
    if (!pickingEnd || d < from) {
      setFrom(d);
      setTo(d);
      setPickingEnd(true);
    } else {
      setTo(d);
      setPickingEnd(false);
    }
  };

  const onStripKey = (e: React.KeyboardEvent) => {
    const target = e.target as HTMLElement;
    const d = target.dataset.day;
    if (!d) return;
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" ? 7 : e.key === "ArrowUp" ? -7 : 0;
    if (!step) return;
    e.preventDefault();
    const next = addDays(d, step);
    stripRef.current?.querySelector<HTMLButtonElement>(`[data-day="${next}"]:not([disabled])`)?.focus();
  };

  const toggleMulti = (on: boolean) => {
    setMulti(on);
    setPickingEnd(on);
    if (!on) setTo(from);
  };

  const data = avail.data;
  const favorites = data?.favorites ?? [];
  const favFree = favorites.filter((f) => f.available);
  const favBusy = favorites.filter((f) => !f.available);
  const favIds = new Set(favFree.map((f) => f.car.id));
  const others = (data?.free ?? []).filter((c) => !favIds.has(c.id));
  const repeatCar = repeatCarId ? cars.data?.cars.find((c) => c.id === repeatCarId) : null;
  const repeatFree = repeatCarId ? data?.free.find((c) => c.id === repeatCarId) : null;

  const open = (car: Car, purpose?: string) =>
    setDraft({ car, from, to, timeFrom: tf, timeTo: tt, purpose: purpose ?? (repeatCarId === car.id ? repeatPurpose : data?.lastPurpose[car.id] ?? "") });

  const nDays = diffDays(from, to) + 1;
  const firstName = user.fullName.split(" ")[0];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Nová rezervácia</h1>
          <p>Ahoj {firstName}, vyber deň a ukážem ti voľné autá.</p>
        </div>
        {speech.supported ? (
          <button type="button" className="mic-btn" onClick={() => setVoiceOpen(true)} title="Hlasové zadanie (M)">
            <span className="mic-dot"><IconMic /></span> Povedz, čo potrebuješ <kbd className="hide-mobile">M</kbd>
          </button>
        ) : (
          <button type="button" className="btn btn-outline" onClick={() => setVoiceOpen(true)} title="Zadať vetou (M)">
            Zadať vetou <kbd className="hide-mobile">M</kbd>
          </button>
        )}
      </div>

      {repeatCar && (
        <div className="notice info" style={{ marginBottom: 16 }}>
          <IconRepeat />
          <p>
            Opakuješ rezerváciu <b>{repeatCar.name} ({repeatCar.plate})</b>{repeatPurpose && <> – {repeatPurpose}</>}. Vyber termín
            {data && (repeatFree ? ", auto je voľné." : ", toto auto však v zvolenom termíne nie je voľné.")}
          </p>
        </div>
      )}

      <div className="two-col">
        <section className="card sticky" aria-labelledby="kedy">
          <div className="section-head" style={{ marginBottom: 8 }}>
            <h2 id="kedy">Kedy?</h2>
            <label className="check small">
              <input type="checkbox" checked={multi} onChange={(e) => toggleMulti(e.target.checked)} />
              Viac dní
            </label>
          </div>

          <div className="cal-head" aria-hidden="true">
            {DNI_KRATKO.map((d) => <span key={d}>{d}</span>)}
          </div>
          <div className="day-strip" ref={stripRef} role="group" aria-label="Výber dňa" onKeyDown={onStripKey}>
            {days.map((d) => {
              const past = d < today;
              const selected = d === from || d === to;
              const inRange = d > from && d < to;
              const rel = relativeLabel(d, today);
              const dt = parseISO(d);
              return (
                <button
                  key={d}
                  type="button"
                  data-day={d}
                  disabled={past}
                  className={`day-chip ${isWeekend(d) ? "weekend" : ""} ${inRange ? "in-range" : ""} ${past ? "past" : ""}`}
                  aria-pressed={selected}
                  aria-label={`${formatRangeLong(d, d)}${rel ? `, ${rel}` : ""}`}
                  onClick={() => pick(d)}
                  tabIndex={selected || (!past && d === today && !days.includes(from)) ? 0 : -1}
                >
                  <span className="dw">{rel === "dnes" ? "dnes" : DNI_KRATKO[weekday(d)]}</span>
                  <span className="dn">{dt.getUTCDate()}</span>
                  <span className="dm">{MESIACE[dt.getUTCMonth()].slice(0, 3)}</span>
                </button>
              );
            })}
          </div>

          <div className="form-row" style={{ marginTop: 8 }}>
            <label className="field">
              <span>{multi ? "Od" : "Iný dátum"}</span>
              <input
                className="input"
                type="date"
                min={today}
                value={from}
                onChange={(e) => {
                  const v = e.target.value;
                  if (!v) return;
                  setFrom(v);
                  if (!multi || to < v) setTo(v);
                }}
              />
            </label>
            {multi && (
              <label className="field">
                <span>Do</span>
                <input className="input" type="date" min={from} value={to} onChange={(e) => e.target.value && setTo(e.target.value)} />
              </label>
            )}
          </div>

          <div className="range-summary" aria-live="polite">
            <strong>{formatRangeLong(from, to, tf, tt)}</strong>
            <span className="muted small">{dayCountLabel(nDays)}{multi && pickingEnd ? " · klikni na posledný deň" : ""}</span>
          </div>
          {multi && <p className="small muted" style={{ marginTop: 4 }}>Najviac {MAX_DAYS} dní.</p>}
          {rangeError && <p className="error-text" role="alert" style={{ marginTop: 8 }}>{rangeError}</p>}
        </section>

        <div>
          <section className="card time-card" aria-labelledby="cas">
            <div className="time-card-head">
              <h2 id="cas">Na aký čas?</h2>
              <span className="small muted">{fullDay ? "auto bude tvoje celý deň" : "auto je obsadené len v tomto čase"}</span>
            </div>
            <div className="time-options" role="radiogroup" aria-labelledby="cas">
              {TIME_PRESETS.map((t) => (
                <button key={t.id} type="button" role="radio" aria-checked={timeMode === t.id} className="time-opt" onClick={() => setTimeMode(t.id)}>
                  {t.label}
                  {t.hint && <small>{t.hint}</small>}
                </button>
              ))}
              <button type="button" role="radio" aria-checked={timeMode === "custom"} className="time-opt" onClick={() => setTimeMode("custom")}>
                Vlastný čas
                <small>{timeMode === "custom" ? `${formatTime(timeFrom)} – ${formatTime(timeTo)}` : "od – do"}</small>
              </button>
            </div>
            {timeMode === "custom" && (
              <div className="form-row" style={{ marginTop: 12 }}>
                <label className="field">
                  <span>{multi ? "Čas od (prvý deň)" : "Čas od"}</span>
                  <input className="input" type="time" step={900} value={timeFrom} onChange={(e) => e.target.value && setTimeFrom(e.target.value)} />
                </label>
                <label className="field">
                  <span>{multi ? "Čas do (posledný deň)" : "Čas do"}</span>
                  <input className="input" type="time" step={900} value={timeTo} onChange={(e) => e.target.value && setTimeTo(e.target.value)} />
                </label>
              </div>
            )}
          </section>

          {avail.loading && !data && <p className="muted">Hľadám voľné autá…</p>}
          {avail.error && <p className="error-text" role="alert">{avail.error}</p>}
          {!online && <p className="notice" style={{ marginBottom: 12 }}><IconAlert /> Offline sa dostupnosť nedá overiť. Rezervovať môžeš po pripojení.</p>}

          {data && !rangeError && (
            <>
              {(favFree.length > 0 || favBusy.length > 0) && (
                <section aria-labelledby="oblubene">
                  <div className="section-head">
                    <h2 id="oblubene">Tvoje obľúbené</h2>
                    <span className="small muted">podľa toho, čo si rezervuješ najčastejšie</span>
                  </div>
                  {favFree.length > 0 && (
                    <div className="grid">
                      {favFree.map((f, i) => (
                        <CarCard
                          key={f.car.id}
                          car={f.car}
                          favorite
                          meta={`Rezervované ${f.count}×${f.car.id === favorites[0].car.id ? " · najčastejšie" : ""}`}
                          purpose={data.lastPurpose[f.car.id]}
                          onPick={() => open(f.car)}
                          primary
                          autoFocusable={i === 0}
                        />
                      ))}
                    </div>
                  )}
                  {favBusy.map((f) => (
                    <p key={f.car.id} className="notice" style={{ marginTop: 10 }}>
                      <IconInfo />
                      <span>
                        Tvoje obľúbené auto <b>{f.car.name} ({f.car.plate})</b> je v tomto termíne obsadené
                        {favFree.length === 0 && others.length > 0 ? " – vyber si z ostatných voľných áut." : "."}
                      </span>
                    </p>
                  ))}
                </section>
              )}

              <section className="section" aria-labelledby="volne" style={favorites.length ? undefined : { marginTop: 0 }}>
                <div className="section-head">
                  <h2 id="volne">{favFree.length ? "Ďalšie voľné autá" : "Voľné autá"}</h2>
                  <span className="small muted">{data.free.length} z {cars.data?.cars.filter((c) => c.active).length ?? "…"} voľných</span>
                </div>
                {data.free.length === 0 ? (
                  <p className="empty">Na {formatRangeLong(from, to, tf, tt)} nie je voľné žiadne auto. Skús iný termín.</p>
                ) : others.length === 0 ? (
                  <p className="muted small">Ostatné autá sú obsadené alebo v servise.</p>
                ) : (
                  <div className="grid">
                    {others.map((c) => (
                      <CarCard key={c.id} car={c} onPick={() => open(c)} highlight={c.id === repeatCarId} />
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>

      {speech.supported && (
        <button type="button" className="mic-fab" onClick={() => setVoiceOpen(true)} aria-label="Hlasové zadanie">
          <IconMic />
        </button>
      )}

      <ReservationDialog draft={draft} onClose={() => setDraft(null)} onCreated={avail.reload} />
      <VoiceDialog
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        cars={cars.data?.cars ?? []}
        onCreated={avail.reload}
        onEditInForm={(d) => {
          setVoiceOpen(false);
          const p = TIME_PRESETS.find((t) => t.from === (d.timeFrom ?? DAY_START) && t.to === (d.timeTo ?? DAY_END));
          if (p) setTimeMode(p.id);
          else if (d.timeFrom && d.timeTo) {
            setTimeMode("custom");
            setTimeFrom(d.timeFrom);
            setTimeTo(d.timeTo === DAY_END ? "23:59" : d.timeTo);
          }
          if (d.from && d.to) {
            setFrom(d.from);
            setTo(d.to);
            setMulti(d.from !== d.to);
            setPickingEnd(false);
          }
          if (d.car) setDraft({ car: d.car, from: d.from!, to: d.to!, timeFrom: d.timeFrom ?? DAY_START, timeTo: d.timeTo ?? DAY_END, purpose: d.purpose ?? "" });
        }}
      />
    </>
  );
}

function CarCard({
  car, onPick, favorite, meta, purpose, primary, highlight, autoFocusable,
}: {
  car: Car; onPick: () => void; favorite?: boolean; meta?: string; purpose?: string; primary?: boolean; highlight?: boolean; autoFocusable?: boolean;
}) {
  return (
    <article className={`card car-card ${favorite || highlight ? "fav-card" : ""}`} data-autofocus={autoFocusable || undefined}>
      <div className="car-top">
        <span className="car-icon"><IconCar /></span>
        <div style={{ minWidth: 0 }}>
          {favorite && <span className="fav-tag"><IconStar /> Obľúbené</span>}
          <div className="car-name">{car.name}</div>
          <span className="plate">{car.plate}</span>
        </div>
      </div>
      {car.note && <p className="small muted">{car.note}</p>}
      {meta && <p className="small">{meta}{purpose ? <> · naposledy <i>{purpose}</i></> : null}</p>}
      <div className="car-actions">
        <button type="button" className={`btn ${primary ? "" : "btn-outline"}`} onClick={onPick}>
          {favorite ? "Rezervovať jedným klikom" : "Rezervovať"}
        </button>
      </div>
    </article>
  );
}
