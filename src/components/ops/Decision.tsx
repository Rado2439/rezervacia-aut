
import { useEffect, useState } from "react";
import { formatRangeLong } from "@/lib/dates";
import type { Reservation } from "@/lib/types";
import { api, Dialog, useApp } from "../client";

export type DecisionKind = "approve" | "reject";

/** Schválenie / zamietnutie s voliteľným komentárom. Enter potvrdí. */
export function DecisionDialog({
  target, onClose, onDone,
}: { target: { r: Reservation; kind: DecisionKind } | null; onClose: () => void; onDone: () => void }) {
  const { toast, refreshUnread } = useApp();
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setComment("");
    setError(null);
  }, [target]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    try {
      await api(`/api/reservations/${target.r.id}/decision`, { json: { decision: target.kind, comment } });
      toast(target.kind === "approve" ? `Schválené: ${target.r.userName}, ${target.r.carName}` : `Zamietnuté: ${target.r.userName}`);
      onDone();
      refreshUnread();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const approve = target?.kind === "approve";
  return (
    <Dialog open={!!target} onClose={onClose} title={approve ? "Schváliť žiadosť" : "Zamietnuť žiadosť"}>
      {target && (
        <form className="form-grid" onSubmit={submit}>
          <dl className="summary-list">
            <dt>Kto</dt><dd>{target.r.userName}</dd>
            <dt>Auto</dt><dd>{target.r.carName} <span className="plate">{target.r.carPlate}</span></dd>
            <dt>Termín</dt><dd>{formatRangeLong(target.r.dateFrom, target.r.dateTo, target.r.timeFrom, target.r.timeTo)}</dd>
            <dt>Účel</dt><dd>{target.r.purpose}</dd>
            {target.r.note && (<><dt>Poznámka</dt><dd>{target.r.note}</dd></>)}
          </dl>
          <label className="field">
            <span>Komentár pre zamestnanca {approve ? "(nepovinné)" : "(odporúčané)"}</span>
            <input
              className="input"
              autoFocus data-autofocus
              maxLength={500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={approve ? "napr. Kľúče sú na recepcii." : "napr. Auto ide v ten deň do servisu."}
            />
          </label>
          {error && <p className="error-text" role="alert">{error}</p>}
          <div className="dlg-foot">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Späť</button>
            <button className={`btn ${approve ? "" : "btn-danger"}`} disabled={busy}>
              {approve ? "Schváliť" : "Zamietnuť"} <kbd className="hide-mobile" aria-hidden="true">Enter</kbd>
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
