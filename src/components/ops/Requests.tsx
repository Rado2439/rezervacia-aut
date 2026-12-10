
import { useState } from "react";
import { formatRange, relativeLabel, todayISO } from "@/lib/dates";
import type { Reservation } from "@/lib/types";
import { useApi, useApp } from "../client";
import { IconCheck, IconX } from "../icons";
import { StatusPill } from "../StatusPill";
import { DecisionDialog, type DecisionKind } from "./Decision";

export function Requests() {
  const { unread } = useApp();
  const [tab, setTab] = useState<"pending" | "all">("pending");
  const url = tab === "pending" ? "/api/reservations?scope=all&status=pending" : "/api/reservations?scope=all";
  const res = useApi<{ reservations: Reservation[] }>(`${url}&u=${unread}`);
  const [target, setTarget] = useState<{ r: Reservation; kind: DecisionKind } | null>(null);
  const today = todayISO();
  const list = res.data?.reservations ?? [];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Žiadosti</h1>
          <p>Schvaľuj alebo zamietaj žiadosti zamestnancov. Zamestnanec dostane upozornenie aj s tvojím komentárom.</p>
        </div>
        <div className="segments" role="tablist" aria-label="Filter">
          <button role="tab" aria-selected={tab === "pending"} onClick={() => setTab("pending")}>Čakajúce</button>
          <button role="tab" aria-selected={tab === "all"} onClick={() => setTab("all")}>Všetky</button>
        </div>
      </div>

      {res.loading && !res.data && <p className="muted">Načítavam…</p>}
      {res.error && <p className="error-text">{res.error}</p>}
      {res.data && list.length === 0 && (
        <p className="empty">{tab === "pending" ? "Žiadne čakajúce žiadosti. Všetko je vybavené. ✓" : "Žiadne rezervácie."}</p>
      )}

      {list.length > 0 && (
        <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Zamestnanec</th>
              <th>Termín</th>
              <th>Auto</th>
              <th>Účel</th>
              <th>{tab === "pending" ? "Podané" : "Stav"}</th>
              <th className="actions"><span className="sr-only">Akcie</span></th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const rel = relativeLabel(r.dateFrom, today);
              return (
                <tr key={r.id}>
                  <td className="primary"><b>{r.userName}</b></td>
                  <td data-label="Termín" className="nowrap">
                    {formatRange(r.dateFrom, r.dateTo, r.timeFrom, r.timeTo)}
                    {rel && <span className="small muted"> · {rel}</span>}
                  </td>
                  <td data-label="Auto">{r.carName} <span className="plate">{r.carPlate}</span></td>
                  <td data-label="Účel">
                    {r.purpose}
                    {r.note && <div className="small muted">{r.note}</div>}
                    {r.decisionComment && <div className="small muted">Komentár: „{r.decisionComment}“</div>}
                  </td>
                  <td data-label={tab === "pending" ? "Podané" : "Stav"}>
                    {tab === "pending" ? (
                      <span className="small">{new Date(r.createdAt.replace(" ", "T") + "Z").toLocaleString("sk-SK", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
                    ) : (
                      <StatusPill status={r.status} />
                    )}
                  </td>
                  <td className="actions">
                    {r.status === "pending" && (
                      <>
                        <button className="btn btn-sm" onClick={() => setTarget({ r, kind: "approve" })}>
                          <IconCheck /> Schváliť
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={() => setTarget({ r, kind: "reject" })}>
                          <IconX /> Zamietnuť
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      )}

      <DecisionDialog target={target} onClose={() => setTarget(null)} onDone={res.reload} />
    </>
  );
}
