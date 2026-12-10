
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatRange, todayISO } from "@/lib/dates";
import type { Reservation } from "@/lib/types";
import { api, Dialog, useApi, useApp } from "./client";
import { IconRepeat, IconX } from "./icons";
import { StatusPill } from "./StatusPill";

export function History() {
  const { toast, online } = useApp();
  const router = useRouter();
  const today = todayISO();
  const res = useApi<{ reservations: Reservation[]; __fromCache?: boolean }>("/api/reservations?scope=mine");
  const [tab, setTab] = useState<"future" | "past">("future");
  const [cancelling, setCancelling] = useState<Reservation | null>(null);
  const [busy, setBusy] = useState(false);

  const all = res.data?.reservations ?? [];
  const future = all.filter((r) => r.dateTo >= today).sort((a, b) => a.dateFrom.localeCompare(b.dateFrom));
  const past = all.filter((r) => r.dateTo < today);
  const list = tab === "future" ? future : past;

  const repeat = (r: Reservation) =>
    router.push(`/?auto=${r.carId}&ucel=${encodeURIComponent(r.purpose)}`);

  const doCancel = async () => {
    if (!cancelling) return;
    setBusy(true);
    try {
      await api(`/api/reservations/${cancelling.id}/cancel`, { json: {} });
      toast("Rezervácia bola zrušená.");
      setCancelling(null);
      res.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const canCancel = (r: Reservation) => (r.status === "pending" || r.status === "approved") && r.dateFrom >= today;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Moja história</h1>
          <p>Budúce a minulé rezervácie. Minulú cestu môžeš jedným klikom zopakovať.</p>
        </div>
        <div className="segments" role="tablist" aria-label="Obdobie">
          <button role="tab" aria-selected={tab === "future"} onClick={() => setTab("future")}>
            Budúce ({future.length})
          </button>
          <button role="tab" aria-selected={tab === "past"} onClick={() => setTab("past")}>
            Minulé ({past.length})
          </button>
        </div>
      </div>

      {res.data?.__fromCache && <p className="notice" style={{ marginBottom: 12 }}>Zobrazujem uložené údaje (offline).</p>}
      {res.loading && !res.data && <p className="muted">Načítavam…</p>}
      {res.error && <p className="error-text">{res.error}</p>}

      {res.data && list.length === 0 && (
        <p className="empty">{tab === "future" ? "Nemáš žiadne naplánované rezervácie." : "Zatiaľ žiadne minulé rezervácie."}</p>
      )}

      {list.length > 0 && (
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Termín</th>
                <th>Auto</th>
                <th>Účel</th>
                <th>Stav</th>
                <th className="actions"><span className="sr-only">Akcie</span></th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id}>
                  <td className="primary nowrap"><b>{formatRange(r.dateFrom, r.dateTo, r.timeFrom, r.timeTo)}</b></td>
                  <td data-label="Auto">{r.carName} <span className="plate">{r.carPlate}</span></td>
                  <td data-label="Účel">
                    {r.purpose}
                    {r.decisionComment && <div className="small muted">Prevádzka: „{r.decisionComment}“</div>}
                  </td>
                  <td data-label="Stav"><StatusPill status={r.status} /></td>
                  <td className="actions">
                    {canCancel(r) && (
                      <button className="btn btn-danger btn-sm" onClick={() => setCancelling(r)} disabled={!online}>
                        <IconX /> Zrušiť
                      </button>
                    )}
                    <button className="btn btn-outline btn-sm" onClick={() => repeat(r)}>
                      <IconRepeat /> Zopakovať
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={!!cancelling} onClose={() => setCancelling(null)} title="Zrušiť rezerváciu?">
        {cancelling && (
          <>
            <p>
              <b>{cancelling.carName} ({cancelling.carPlate})</b>, {formatRange(cancelling.dateFrom, cancelling.dateTo, cancelling.timeFrom, cancelling.timeTo)} – {cancelling.purpose}.
              Auto sa uvoľní pre ostatných.
            </p>
            <div className="dlg-foot">
              <button className="btn btn-ghost" onClick={() => setCancelling(null)}>Nechať tak</button>
              <button className="btn" onClick={doCancel} disabled={busy} autoFocus data-autofocus>Áno, zrušiť</button>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}
