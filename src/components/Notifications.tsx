
import { useEffect, useState } from "react";
import type { Notification } from "@/lib/types";
import { api, useApi, useApp } from "./client";

function when(iso: string): string {
  const d = new Date(iso.replace(" ", "T") + "Z");
  return d.toLocaleString("sk-SK", { timeZone: "Europe/Bratislava", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function Notifications() {
  const { refreshUnread, unread } = useApp();
  const res = useApi<{ notifications: Notification[] }>("/api/notifications");
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");

  useEffect(() => {
    setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  }, []);

  // pri novej notifikácii obnov zoznam
  useEffect(() => {
    res.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unread]);

  const markAll = async () => {
    await api("/api/notifications", { json: {} }).catch(() => {});
    res.reload();
    refreshUnread();
  };

  const markOne = async (n: Notification) => {
    if (n.readAt) return;
    await api("/api/notifications", { json: { id: n.id } }).catch(() => {});
    res.reload();
    refreshUnread();
  };

  const askPermission = async () => {
    if (typeof Notification === "undefined") return;
    setPerm(await Notification.requestPermission());
  };

  const list = res.data?.notifications ?? [];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Upozornenia</h1>
          <p>Rozhodnutia prevádzky o tvojich žiadostiach{list.some((n) => n.type === "new_request") ? " a nové žiadosti na schválenie" : ""}.</p>
        </div>
        {list.some((n) => !n.readAt) && <button className="btn btn-outline" onClick={markAll}>Označiť všetky ako prečítané</button>}
      </div>

      {perm === "default" && (
        <div className="notice info" style={{ marginBottom: 16, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ flex: 1, minWidth: 220 }}>Chceš dostávať upozornenia aj mimo okna aplikácie (systémové notifikácie)?</span>
          <button className="btn btn-sm" onClick={askPermission}>Povoliť upozornenia</button>
        </div>
      )}

      {res.loading && !res.data && <p className="muted">Načítavam…</p>}
      {res.data && list.length === 0 && <p className="empty">Zatiaľ žiadne upozornenia.</p>}
      {list.length > 0 && (
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          {list.map((n) => (
            <button
              key={n.id}
              type="button"
              className={`notif ${n.readAt ? "read" : "unread"}`}
              onClick={() => markOne(n)}
              style={{ width: "100%", border: 0, borderBottom: "1px solid var(--border)", textAlign: "left", cursor: n.readAt ? "default" : "pointer", font: "inherit", color: "inherit" }}
              aria-label={`${n.readAt ? "" : "Neprečítané: "}${n.message}`}
            >
              <span className="dot" aria-hidden="true" />
              <span>
                <span style={{ fontWeight: n.readAt ? 300 : 500 }}>{n.message}</span>
                <span className="when" style={{ display: "block" }}>{when(n.createdAt)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      <p className="small muted" style={{ marginTop: 16 }}>
        V ostrej verzii príde rovnaká správa aj e-mailom. V tomto prototype sa e-maily len zapisujú do databázy (tabuľka <code>email_outbox</code>).
      </p>
    </>
  );
}
