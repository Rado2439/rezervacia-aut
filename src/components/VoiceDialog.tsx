
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { DAY_END, DAY_START, validateRange } from "@/lib/availability";
import { addDays, formatRangeLong, todayISO } from "@/lib/dates";
import type { AvailabilityResponse, Car, Reservation } from "@/lib/types";
import { parseVoice } from "@/lib/voice/parse-sk";
import { api, Dialog, useApp } from "./client";
import { IconCheck, IconMic } from "./icons";
import { useSpeech } from "./useSpeech";

/**
 * Hlasové (alebo napísané) zadanie. Nikdy nič nevytvorí samo – na konci
 * vždy ukáže „Rozumel som: … – správne?“ a čaká na potvrdenie.
 */
export function VoiceDialog({
  open, onClose, cars, onEditInForm, onCreated,
}: {
  open: boolean;
  onClose: () => void;
  cars: Car[];
  onEditInForm: (d: { from?: string; to?: string; timeFrom?: string; timeTo?: string; car?: Car; purpose?: string }) => void;
  onCreated: () => void;
}) {
  const { online, toast, refreshUnread } = useApp();
  const speech = useSpeech();
  const today = todayISO();
  const [parts, setParts] = useState<string[]>([]);
  const [typed, setTyped] = useState("");
  const [destOverride, setDestOverride] = useState<string | null>(null);
  const [carOverride, setCarOverride] = useState<number | null>(null);
  const [avail, setAvail] = useState<AvailabilityResponse | null>(null);
  const [availError, setAvailError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Reservation | null>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const typedRef = useRef<HTMLInputElement>(null);

  const activeCars = useMemo(() => cars.filter((c) => c.active), [cars]);
  const parsed = useMemo(
    () => (parts.length ? parseVoice(parts.join(". "), today, activeCars) : null),
    [parts, today, activeCars],
  );
  const destination = destOverride ?? parsed?.destination ?? null;
  // čas z vety; bez neho celý deň
  const tf = parsed?.timeFrom ?? DAY_START;
  const tt = parsed?.timeTo ?? DAY_END;
  const rangeError = parsed?.dateFrom ? validateRange(parsed.dateFrom, parsed.dateTo!, today, { timeFrom: tf, timeTo: tt }) : null;

  // reset pri otvorení + hneď počúvať
  useEffect(() => {
    if (!open) return;
    setParts([]); setTyped(""); setDestOverride(null); setCarOverride(null);
    setAvail(null); setAvailError(null); setError(null); setDone(null);
    if (speech.supported) speech.start(addPart);
    else setTimeout(() => typedRef.current?.focus(), 50);
    return () => speech.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // dostupnosť pre rozpoznaný termín
  useEffect(() => {
    setAvail(null);
    setAvailError(null);
    if (!parsed?.dateFrom || rangeError) return;
    api<AvailabilityResponse>(`/api/availability?from=${parsed.dateFrom}&to=${parsed.dateTo}&tf=${tf}&tt=${tt}`)
      .then(setAvail)
      .catch((e) => setAvailError(e.message));
  }, [parsed?.dateFrom, parsed?.dateTo, tf, tt, rangeError]);

  // výber auta podľa zámeru
  const carChoice = useMemo(() => {
    if (!avail || !parsed) return { car: null as Car | null, note: null as string | null };
    const freeIds = new Set(avail.free.map((c) => c.id));
    const favFree = avail.favorites.filter((f) => f.available).map((f) => f.car);
    if (carOverride) return { car: avail.free.find((c) => c.id === carOverride) ?? null, note: null };
    const intent = parsed.car;
    if (intent?.kind === "model") {
      const free = intent.carIds.filter((id) => freeIds.has(id));
      if (free.length) {
        const pref = favFree.find((c) => free.includes(c.id));
        return { car: pref ?? avail.free.find((c) => c.id === free[0])!, note: null };
      }
      const name = cars.find((c) => c.id === intent.carIds[0])?.name ?? intent.query;
      return { car: null, note: `${name} je v tomto termíne obsadená. Vyber si iné auto:` };
    }
    if (intent?.kind === "favorite") {
      if (favFree.length) return { car: favFree[0], note: null };
      if (!avail.favorites.length) return { car: null, note: "Zatiaľ nemáš obľúbené auto. Vyber si:" };
      return { car: null, note: `Tvoje obľúbené auto (${avail.favorites[0].car.name}) je obsadené. Vyber si iné:` };
    }
    return { car: favFree[0] ?? null, note: favFree.length ? null : "Ktoré auto chceš?" };
  }, [avail, parsed, carOverride, cars]);

  function addPart(text: string) {
    setParts((p) => {
      // Odpoveď na otázku „Kam ideš?“ – ak v nej nie je dátum ani „do …“, ber ju ako cieľ.
      const prev = p.length ? parseVoice(p.join(". "), todayISO(), activeCars) : null;
      if (prev && prev.dateFrom && !prev.destination) {
        const alone = parseVoice(text, todayISO(), activeCars);
        if (!alone.dateFrom && !alone.destination && !alone.car) {
          setDestOverride(text.charAt(0).toLocaleUpperCase("sk") + text.slice(1));
          return p;
        }
      }
      return [...p, text];
    });
  }

  // mikrofón nefunguje → kurzor rovno do poľa na písanie
  useEffect(() => {
    if (speech.error) typedRef.current?.focus();
  }, [speech.error]);

  const ready = !!(parsed?.dateFrom && !rangeError && carChoice.car && destination);

  useEffect(() => {
    if (ready && !speech.listening) setTimeout(() => confirmRef.current?.focus(), 30);
  }, [ready, speech.listening]);

  const confirm = async () => {
    if (!ready || !parsed) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ reservation: Reservation }>("/api/reservations", {
        json: { carId: carChoice.car!.id, dateFrom: parsed.dateFrom, dateTo: parsed.dateTo, timeFrom: tf, timeTo: tt, purpose: destination, note: "" },
      });
      setDone(r.reservation);
      toast("Žiadosť odoslaná – čaká na schválenie prevádzkou.");
      onCreated();
      refreshUnread();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typed.trim()) return;
    addPart(typed.trim());
    setTyped("");
  };

  const quickDay = (d: string) => setParts((p) => [...p, d === today ? "dnes" : d === addDays(today, 1) ? "zajtra" : "pozajtra"]);

  const question = !parsed
    ? null
    : !parsed.dateFrom
      ? "Na ktorý deň potrebuješ auto?"
      : rangeError
        ? `${rangeError} Povedz iný termín.`
        : !destination
          ? "Kam ideš? Povedz alebo napíš cieľ či účel cesty."
          : null;

  return (
    <Dialog open={open} onClose={onClose} title="Hlasové zadanie">
      {done ? (
        <>
          <div className="notice info">
            <IconCheck />
            <p>
              Žiadosť odoslaná: <b>{done.carName} ({done.carPlate})</b>, {formatRangeLong(done.dateFrom, done.dateTo, done.timeFrom, done.timeTo)}.
              Čaká na schválenie prevádzkou.
            </p>
          </div>
          <div className="dlg-foot">
            <Link href="/historia" className="btn btn-outline">Moja história</Link>
            <button type="button" className="btn" onClick={onClose} autoFocus data-autofocus>Hotovo</button>
          </div>
        </>
      ) : (
        <>
          {speech.listening ? (
            <div className="listening" aria-live="polite">
              <div className="pulse"><IconMic /></div>
              <p className="muted">Počúvam… {parts.length === 0 && <>napr. <i>„Rezervuj mi auto na štvrtok do Košíc“</i></>}</p>
              <p className="transcript">{speech.interim || "…"}</p>
              <button type="button" className="btn btn-outline btn-sm" onClick={speech.stop}>Hotovo, prestaň počúvať</button>
            </div>
          ) : parts.length === 0 ? (
            <p className="muted">
              Povedz alebo napíš, čo potrebuješ – napr. <i>„Chcem auto zajtra od 8 do 12 do Košíc“</i> alebo{" "}
              <i>„Rezervuj moje obľúbené auto na zajtra“</i>.
            </p>
          ) : null}

          {speech.error && <p className="error-text" role="alert">{speech.error}</p>}

          {parsed && !speech.listening && (
            <div aria-live="polite" className="form-grid">
              <p className="small muted">Počul som: „{parts.join(" … ")}“</p>

              {ready ? (
                <p className="understood">
                  Rozumel som: <b>{formatRangeLong(parsed.dateFrom!, parsed.dateTo!, tf, tt)}</b>,{" "}
                  <b>{carChoice.car!.name} ({carChoice.car!.plate})</b>, cieľ <b>{destination}</b> – správne?
                </p>
              ) : (
                <div className="understood">
                  {parsed.dateFrom && !rangeError && <p>Termín: <b>{formatRangeLong(parsed.dateFrom, parsed.dateTo!, tf, tt)}</b></p>}
                  {carChoice.car && <p>Auto: <b>{carChoice.car.name} ({carChoice.car.plate})</b></p>}
                  {destination && <p>Cieľ: <b>{destination}</b></p>}
                  {question && <p style={{ marginTop: 6 }}><b>{question}</b></p>}
                </div>
              )}

              {!parsed.dateFrom && (
                <div className="btn-row">
                  {[0, 1, 2].map((n) => (
                    <button key={n} type="button" className="btn btn-outline btn-sm" onClick={() => quickDay(addDays(today, n))}>
                      {["Dnes", "Zajtra", "Pozajtra"][n]}
                    </button>
                  ))}
                </div>
              )}

              {availError && <p className="error-text">{availError}</p>}
              {avail && !carChoice.car && (
                <div className="form-grid">
                  <p><b>{carChoice.note}</b></p>
                  {avail.free.length === 0 ? (
                    <p className="error-text">V tomto termíne nie je voľné žiadne auto.</p>
                  ) : (
                    <div className="btn-row">
                      {avail.free.slice(0, 6).map((c) => (
                        <button key={c.id} type="button" className="btn btn-outline btn-sm" onClick={() => setCarOverride(c.id)}>
                          {c.name} · {c.plate}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {!speech.listening && !ready && (
            <form onSubmit={submitTyped} className="form-row" style={{ gridTemplateColumns: "1fr auto" }}>
              <label className="sr-only" htmlFor="voice-typed">Napíš vetou</label>
              <input
                id="voice-typed"
                ref={typedRef}
                className="input"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={question && parsed ? "Napíš odpoveď…" : "napr. zajtra do Košíc"}
              />
              <button className="btn btn-outline">OK</button>
            </form>
          )}

          {error && <p className="error-text" role="alert">{error}</p>}

          {!speech.listening && (
            <div className="dlg-foot">
              {speech.supported && (
                <button type="button" className="btn btn-ghost" onClick={() => speech.start(addPart)}>
                  <IconMic /> {parts.length ? (ready ? "Povedať znova" : "Odpovedať hlasom") : "Hovoriť"}
                </button>
              )}
              {parsed?.dateFrom && !rangeError && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => onEditInForm({ from: parsed.dateFrom!, to: parsed.dateTo!, timeFrom: tf, timeTo: tt, car: carChoice.car ?? undefined, purpose: destination ?? "" })}
                >
                  Upraviť vo formulári
                </button>
              )}
              {ready && (
                <button ref={confirmRef} type="button" className="btn" onClick={confirm} disabled={busy || !online}>
                  <IconCheck /> {busy ? "Odosielam…" : "Áno, odoslať žiadosť"}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}

