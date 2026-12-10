
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { dayCountLabel, diffDays, formatRangeLong } from "@/lib/dates";
import type { Car, Reservation } from "@/lib/types";
import { api, Dialog, useApp } from "./client";
import { IconCheck } from "./icons";

export interface DraftReservation {
  car: Car;
  from: string;
  to: string;
  timeFrom?: string;
  timeTo?: string;
  purpose: string;
  note?: string;
}

/** Formulár žiadosti – potvrdenie jedným Enterom. */
export function ReservationDialog({
  draft, onClose, onCreated,
}: { draft: DraftReservation | null; onClose: () => void; onCreated: () => void }) {
  const { online, toast, refreshUnread } = useApp();
  const [purpose, setPurpose] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Reservation | null>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const purposeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!draft) return;
    setPurpose(draft.purpose);
    setNote(draft.note ?? "");
    setError(null);
    setDone(null);
    setBusy(false);
    // s predvyplneným účelom stačí Enter
    setTimeout(() => (draft.purpose ? submitRef.current : purposeRef.current)?.focus(), 30);
  }, [draft]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ reservation: Reservation }>("/api/reservations", {
        json: { carId: draft.car.id, dateFrom: draft.from, dateTo: draft.to, timeFrom: draft.timeFrom, timeTo: draft.timeTo, purpose, note },
      });
      setDone(r.reservation);
      toast("Žiadosť odoslaná – čaká na schválenie prevádzkou.");
      onCreated();
      refreshUnread();
    } catch (err) {
      setError((err as Error).message);
      if ((err as { status?: number }).status === 409) onCreated(); // obnoviť zoznam voľných áut
    } finally {
      setBusy(false);
    }
  };

  const days = draft ? diffDays(draft.from, draft.to) + 1 : 0;

  return (
    <Dialog open={!!draft} onClose={onClose} title={done ? "Žiadosť odoslaná" : "Rezervovať auto"}>
      {draft && done && (
        <>
          <div className="notice info">
            <IconCheck />
            <p>
              <b>{done.carName} ({done.carPlate})</b> na {formatRangeLong(done.dateFrom, done.dateTo, done.timeFrom, done.timeTo)}<br />
              Žiadosť čaká na schválenie prevádzkou. Keď rozhodne, dostaneš upozornenie.
            </p>
          </div>
          <div className="dlg-foot">
            <Link href="/historia" className="btn btn-outline">Moja história</Link>
            <button type="button" className="btn" onClick={onClose} autoFocus data-autofocus>Hotovo</button>
          </div>
        </>
      )}
      {draft && !done && (
        <form className="form-grid" onSubmit={submit}>
          <dl className="summary-list">
            <dt>Auto</dt>
            <dd>{draft.car.name} <span className="plate">{draft.car.plate}</span></dd>
            <dt>Termín</dt>
            <dd>{formatRangeLong(draft.from, draft.to, draft.timeFrom, draft.timeTo)}<span className="muted small">({dayCountLabel(days)})</span></dd>
          </dl>
          <label className="field">
            <span>Účel / cieľ cesty *</span>
            <input
              ref={purposeRef}
              className="input"
              required
              minLength={2}
              maxLength={200}
              placeholder="napr. Košice – stretnutie s klientom"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Poznámka (nepovinné)</span>
            <input className="input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="napr. potrebujem detskú sedačku" />
          </label>
          {error && <p className="error-text" role="alert">{error}</p>}
          {!online && <p className="error-text">Ste offline – žiadosť sa dá odoslať len online.</p>}
          <div className="dlg-foot">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Zrušiť</button>
            <button ref={submitRef} className="btn" disabled={busy || !online}>
              {busy ? "Odosielam…" : "Odoslať žiadosť"} <kbd className="hide-mobile" aria-hidden="true">Enter</kbd>
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
