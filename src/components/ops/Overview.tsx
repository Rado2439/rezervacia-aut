
import { useEffect, useState } from "react";
import {
  addDays, DNI_KRATKO, eachDay, endOfMonth, formatDay, formatRangeLong, formatShort, formatTimes, isWeekend, MESIACE, parseISO, startOfMonth, startOfWeek, todayISO, weekday,
} from "@/lib/dates";
import type { Car, Reservation } from "@/lib/types";
import Link from "next/link";
import { Dialog, initials, useApi, useApp } from "../client";
import { IconChevronLeft, IconChevronRight } from "../icons";
import { StatusPill } from "../StatusPill";
import { DecisionDialog, type DecisionKind } from "./Decision";

type Mode = "day" | "week" | "month";

function period(mode: Mode, anchor: string): [string, string] {
  if (mode === "day") return [anchor, anchor];
  if (mode === "week") {
    const s = startOfWeek(anchor);
    return [s, addDays(s, 6)];
  }
  return [startOfMonth(anchor), endOfMonth(anchor)];
}

function shift(mode: Mode, anchor: string, dir: number): string {
  if (mode === "day") return addDays(anchor, dir);
  if (mode === "week") return addDays(anchor, 7 * dir);
  const d = parseISO(startOfMonth(anchor));
  d.setUTCMonth(d.getUTCMonth() + dir);
  return d.toISOString().slice(0, 10);
}

function periodLabel(mode: Mode, from: string, to: string): string {
  if (mode === "day") return formatDay(from);
  if (mode === "week") return `${formatShort(from)} – ${formatShort(to)} ${to.slice(0, 4)}`;
  const d = parseISO(from);
  return `${MESIACE[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Prehľad vyťaženosti. Prevádzka v ňom aj schvaľuje, zamestnanec ho vidí len na čítanie. */
export function Overview() {
  const { user } = useApp();
  const isOps = user.role === "operations";
  const today = todayISO();
  const tomorrow = addDays(today, 1);
  const [mode, setMode] = useState<Mode>("week");
  const [anchor, setAnchor] = useState(today);
  const [detail, setDetail] = useState<Reservation | null>(null);
  const [decision, setDecision] = useState<{ r: Reservation; kind: DecisionKind } | null>(null);
  const [from, to] = period(mode, anchor);
  const res = useApi<{ cars: Car[]; reservations: Reservation[] }>(`/api/overview?from=${from}&to=${to}`);

  useEffect(() => {
    if (matchMedia("(max-width: 899px)").matches) setMode("day");
  }, []);

  // ← → posun obdobia
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select") || document.querySelector("dialog[open]")) return;
      if (e.key === "ArrowLeft") setAnchor((a) => shift(mode, a, -1));
      if (e.key === "ArrowRight") setAnchor((a) => shift(mode, a, 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode]);

  const cars = res.data?.cars ?? [];
  const reservations = res.data?.reservations ?? [];
  const days = eachDay(from, to);
  const activeCars = cars.filter((c) => c.active);

  /** všetky rezervácie auta v daný deň (môže ich byť viac – na časť dňa), zoradené podľa času */
  const allAt = (carId: number, d: string) =>
    reservations
      .filter((r) => r.carId === carId && r.dateFrom <= d && r.dateTo >= d)
      .sort((a, b) => (a.dateFrom + a.timeFrom).localeCompare(b.dateFrom + b.timeFrom));
  const at = (carId: number, d: string) => allAt(carId, d)[0];
  /** čas rezervácie v rámci jedného dňa, "" = celý deň */
  const dayTimes = (r: Reservation, d: string) =>
    formatTimes(r.dateFrom === d ? r.timeFrom : "00:00", r.dateTo === d ? r.timeTo : "24:00");

  // štatistiky za pracovné dni obdobia
  const workDays = days.filter((d) => !isWeekend(d));
  const booked = workDays.reduce((s, d) => s + activeCars.filter((c) => at(c.id, d)).length, 0);
  const capacity = workDays.length * activeCars.length || 1;
  const pending = reservations.filter((r) => r.status === "pending").length;
  const freeToday = activeCars.filter((c) => !at(c.id, today)).length;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Prehľad vyťaženosti</h1>
          <p>
            {isOps
              ? `${mode === "day" ? "Stav všetkých áut v zvolený deň." : "Riadky = autá, stĺpce = dni."} Klikni na rezerváciu pre detail alebo schválenie.`
              : "Kto má ktoré auto a ktoré sú voľné. Klikni na rezerváciu pre detail."}
          </p>
        </div>
      </div>

      <div className="stats">
        <div className="stat"><b>{Math.round((booked / capacity) * 100)} %</b><span>vyťaženosť v pracovné dni</span></div>
        <div className="stat"><b>{reservations.filter((r) => r.status === "approved").length}</b><span>schválených rezervácií</span></div>
        <div className="stat"><b>{pending}</b><span>čaká na schválenie</span></div>
        <div className="stat"><b>{freeToday} / {activeCars.length}</b><span>voľných áut dnes</span></div>
      </div>

      <div className="cal-toolbar">
        <div className="segments" role="group" aria-label="Zobrazenie">
          {(["day", "week", "month"] as Mode[]).map((m) => (
            <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
              {{ day: "Deň", week: "Týždeň", month: "Mesiac" }[m]}
            </button>
          ))}
        </div>
        <div className="btn-row" style={{ alignItems: "center" }}>
          <button className="btn btn-outline btn-sm" onClick={() => setAnchor(shift(mode, anchor, -1))} aria-label="Predchádzajúce obdobie (←)"><IconChevronLeft /></button>
          <button className="btn btn-outline btn-sm" onClick={() => setAnchor(today)}>Dnes</button>
          <button className="btn btn-outline btn-sm" onClick={() => { setMode("day"); setAnchor(tomorrow); }} aria-pressed={mode === "day" && anchor === tomorrow}>Zajtra</button>
          <button className="btn btn-outline btn-sm" onClick={() => setAnchor(shift(mode, anchor, 1))} aria-label="Ďalšie obdobie (→)"><IconChevronRight /></button>
        </div>
        <span className="period" aria-live="polite">{periodLabel(mode, from, to)}</span>
      </div>

      {res.error && <p className="error-text">{res.error}</p>}

      {mode === "day" ? (
        <div className="day-list">
          {cars.map((c) => {
            const list = allAt(c.id, from);
            const fullyBooked = list.some((r) => dayTimes(r, from) === "");
            return (
              <div key={c.id} className={`day-row ${!list.length && c.active ? "free" : ""}`}>
                <div className="grow">
                  <b>{c.name}</b> <span className="plate">{c.plate}</span>
                  {!c.active && <div className="small muted">{c.note || "V servise"}</div>}
                  {c.active && !list.length && <div className="small muted">Voľné celý deň</div>}
                  {list.map((r) => (
                    <button key={r.id} type="button" className="day-res" onClick={() => setDetail(r)} aria-label={`Detail rezervácie ${r.userName}`}>
                      <span className="day-res-time">{dayTimes(r, from) || "celý deň"}</span>
                      <span className="day-res-who">{r.userName} · {r.purpose}</span>
                      <StatusPill status={r.status} />
                    </button>
                  ))}
                  {c.active && list.length > 0 && !fullyBooked && <div className="small muted">V ostatnom čase voľné</div>}
                </div>
                {!c.active ? (
                  <span className="pill st-cancelled" style={{ textDecoration: "none" }}>servis</span>
                ) : !fullyBooked && from >= today ? (
                  <Link href={`/?od=${from}`} className="btn btn-outline btn-sm">Rezervovať</Link>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="cal-scroll">
          <table className={`cal ${mode}`}>
            <thead>
              <tr>
                <th className="car-col" scope="col">Auto</th>
                {days.map((d) => (
                  <th key={d} scope="col" className={`${isWeekend(d) ? "weekend" : ""} ${d === today ? "today" : ""}`}>
                    {DNI_KRATKO[weekday(d)]}
                    <span className="d">{parseISO(d).getUTCDate()}.</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cars.map((c) => (
                <tr key={c.id} className={c.active ? "" : "service-row"}>
                  <th scope="row" className="car-col" title={c.note}>
                    <b>{c.name}</b>
                    <span className="plate">{c.plate}</span>
                    {!c.active && <span className="small muted"> servis</span>}
                  </th>
                  {days.map((d) => {
                    const list = allAt(c.id, d);
                    const multi = list.length > 1;
                    return (
                      <td key={d} className={`${isWeekend(d) ? "weekend" : ""} ${d === today ? "today" : ""}`}>
                        {list.map((r) => {
                          const startHere = r.dateFrom === d || d === from;
                          const contL = r.dateFrom < d;
                          const contR = r.dateTo > d;
                          const t = dayTimes(r, d);
                          const state = r.status === "pending" ? "čaká" : "schválená";
                          return (
                            <button
                              key={r.id}
                              className={`slot ${r.status} ${contL ? "cont-l" : ""} ${contR ? "cont-r" : ""} ${multi ? "multi" : ""}`}
                              onClick={() => setDetail(r)}
                              title={`${r.userName}${t ? `, ${t}` : ""} – ${r.purpose} (${state})`}
                              aria-label={`${formatDay(d)}${t ? ` ${t}` : ""}: ${r.userName}, ${r.purpose}, ${state}`}
                              tabIndex={startHere || t ? 0 : -1}
                            >
                              {mode === "month"
                                ? startHere || t ? initials(r.userName) : "\u00a0"
                                : startHere ? (multi ? `${t ? t.split(" – ")[0] + " " : ""}${r.userName.split(" ")[0]}` : r.userName) : t || "\u00a0"}
                              {startHere && mode === "week" && !multi && <small>{t || r.purpose}</small>}
                            </button>
                          );
                        })}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="legend" aria-label="Legenda">
        <span><i style={{ background: "#5AD3FF" }} /> schválená</span>
        <span><i style={{ background: "repeating-linear-gradient(135deg,#F6B696 0 4px,rgba(246,182,150,.6) 4px 8px)" }} /> čaká na schválenie</span>
        <span><i style={{ background: "repeating-linear-gradient(45deg,rgba(105,107,148,.35) 0 3px,transparent 3px 6px)", border: "1px solid var(--border)" }} /> v servise</span>
        <span className="hide-mobile muted">Šípky ← → posúvajú obdobie</span>
      </div>

      <Dialog open={!!detail} onClose={() => setDetail(null)} title="Detail rezervácie">
        {detail && (
          <>
            <dl className="summary-list">
              <dt>Kto</dt><dd>{detail.userName}</dd>
              <dt>Auto</dt><dd>{detail.carName} <span className="plate">{detail.carPlate}</span></dd>
              <dt>Termín</dt><dd>{formatRangeLong(detail.dateFrom, detail.dateTo, detail.timeFrom, detail.timeTo)}</dd>
              <dt>Účel</dt><dd>{detail.purpose}</dd>
              {detail.note && (<><dt>Poznámka</dt><dd>{detail.note}</dd></>)}
              <dt>Stav</dt><dd><StatusPill status={detail.status} /></dd>
              {detail.decidedByName && (<><dt>Rozhodol/a</dt><dd>{detail.decidedByName}{detail.decisionComment && ` – „${detail.decisionComment}“`}</dd></>)}
            </dl>
            <div className="dlg-foot">
              {detail.status === "pending" && isOps ? (
                <>
                  <button className="btn btn-danger" onClick={() => { setDecision({ r: detail, kind: "reject" }); setDetail(null); }}>Zamietnuť</button>
                  <button className="btn" autoFocus data-autofocus onClick={() => { setDecision({ r: detail, kind: "approve" }); setDetail(null); }}>Schváliť</button>
                </>
              ) : (
                <button className="btn" onClick={() => setDetail(null)} autoFocus data-autofocus>Zavrieť</button>
              )}
            </div>
          </>
        )}
      </Dialog>
      <DecisionDialog target={decision} onClose={() => setDecision(null)} onDone={res.reload} />
    </>
  );
}
