
import { useState } from "react";
import { formatRange } from "@/lib/dates";
import type { Car, Reservation } from "@/lib/types";
import { api, Dialog, useApi, useApp } from "../client";
import { IconAlert, IconEdit, IconPlus } from "../icons";

type Edit = { id: number | null; name: string; plate: string; note: string; active: boolean };

export function CarsAdmin() {
  const { toast } = useApp();
  const res = useApi<{ cars: Car[] }>("/api/cars");
  const [edit, setEdit] = useState<Edit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [affected, setAffected] = useState<{ car: Car; list: Reservation[] } | null>(null);

  const cars = res.data?.cars ?? [];
  const active = cars.filter((c) => c.active).length;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    setError(null);
    try {
      const body = { name: edit.name, plate: edit.plate, note: edit.note, active: edit.active };
      if (edit.id) {
        const r = await api<{ car: Car; affected: Reservation[] }>(`/api/cars/${edit.id}`, { method: "PATCH", json: body });
        if (r.affected.length) setAffected({ car: r.car, list: r.affected });
      } else {
        await api("/api/cars", { json: body });
      }
      toast(edit.id ? "Auto bolo upravené." : "Auto bolo pridané.");
      setEdit(null);
      res.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const toggle = async (c: Car) => {
    try {
      const r = await api<{ car: Car; affected: Reservation[] }>(`/api/cars/${c.id}`, { method: "PATCH", json: { active: !c.active } });
      toast(r.car.active ? `${c.name} (${c.plate}) je opäť k dispozícii.` : `${c.name} (${c.plate}) je vyradené – nedá sa rezervovať.`);
      if (r.affected.length) setAffected({ car: r.car, list: r.affected });
      res.reload();
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Správa áut</h1>
          <p>{active} z {cars.length} áut je k dispozícii. Auto v servise vyraď – zamestnanci ho neuvidia.</p>
        </div>
        <button className="btn" onClick={() => { setError(null); setEdit({ id: null, name: "", plate: "", note: "", active: true }); }}>
          <IconPlus /> Pridať auto
        </button>
      </div>

      {res.loading && !res.data && <p className="muted">Načítavam…</p>}
      {cars.length > 0 && (
        <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Auto</th>
              <th>EČV</th>
              <th>Poznámka</th>
              <th>Stav</th>
              <th className="actions"><span className="sr-only">Akcie</span></th>
            </tr>
          </thead>
          <tbody>
            {cars.map((c) => (
              <tr key={c.id}>
                <td className="primary"><b>{c.name}</b></td>
                <td data-label="EČV"><span className="plate">{c.plate}</span></td>
                <td data-label="Poznámka" className="small">{c.note || <span className="muted">—</span>}</td>
                <td data-label="Stav">
                  {c.active ? <span className="pill st-approved">k dispozícii</span> : <span className="pill st-pending">v servise</span>}
                </td>
                <td className="actions">
                  <button className="btn btn-outline btn-sm" onClick={() => { setError(null); setEdit({ ...c }); }}>
                    <IconEdit /> Upraviť
                  </button>
                  <button className={`btn btn-sm ${c.active ? "btn-danger" : ""}`} onClick={() => toggle(c)}>
                    {c.active ? "Vyradiť (servis)" : "Vrátiť do prevádzky"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}

      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Upraviť auto" : "Pridať auto"}>
        {edit && (
          <form className="form-grid" onSubmit={save}>
            <label className="field">
              <span>Názov *</span>
              <input className="input" required autoFocus data-autofocus maxLength={80} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="napr. Toyota Corolla Hybrid" />
            </label>
            <label className="field">
              <span>EČV *</span>
              <input className="input" required value={edit.plate} onChange={(e) => setEdit({ ...edit, plate: e.target.value.toUpperCase() })} placeholder="BA-123AB" />
            </label>
            <label className="field">
              <span>Poznámka</span>
              <input className="input" maxLength={200} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} placeholder="napr. ťažné zariadenie, servis do 30. 11." />
            </label>
            <label className="check">
              <input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />
              K dispozícii na rezerváciu (odškrtni pri servise)
            </label>
            {error && <p className="error-text" role="alert">{error}</p>}
            <div className="dlg-foot">
              <button type="button" className="btn btn-ghost" onClick={() => setEdit(null)}>Zrušiť</button>
              <button className="btn">Uložiť <kbd className="hide-mobile" aria-hidden="true">Enter</kbd></button>
            </div>
          </form>
        )}
      </Dialog>

      <Dialog open={!!affected} onClose={() => setAffected(null)} title="Pozor na budúce rezervácie">
        {affected && (
          <>
            <p className="notice"><IconAlert /> <span><b>{affected.car.name} ({affected.car.plate})</b> má {affected.list.length} budúcich rezervácií. Vyriešte ich so zamestnancami (napr. zrušte a ponúknite iné auto).</span></p>
            <ul>
              {affected.list.map((r) => (
                <li key={r.id}>{formatRange(r.dateFrom, r.dateTo, r.timeFrom, r.timeTo)} – {r.userName} ({r.purpose})</li>
              ))}
            </ul>
            <div className="dlg-foot"><button className="btn" onClick={() => setAffected(null)} autoFocus data-autofocus>Rozumiem</button></div>
          </>
        )}
      </Dialog>
    </>
  );
}
