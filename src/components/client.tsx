import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { User } from "@/lib/types";
import { ApiError, handle } from "@/data/backend";

/* ------------------------------------------------------------------ */
/* API                                                                  */
/* ------------------------------------------------------------------ */

export { ApiError };

const CACHE_PREFIX = "rez-cache:";

/**
 * Volanie dát. Adresy sú rovnaké ako v pôvodnom API, obsluhuje ich
 * src/data/backend.ts (Supabase). Pri výpadku siete vráti posledné
 * uložené údaje (offline režim) s príznakom __fromCache.
 */
export async function api<T>(url: string, init?: { method?: string; json?: unknown }): Promise<T> {
  const method = init?.method ?? (init?.json !== undefined ? "POST" : "GET");
  const body = (init?.json ?? {}) as Record<string, unknown>;
  const cacheKey = CACHE_PREFIX + url.replace(/[?&]u=\d+/, "");
  try {
    const data = await handle(method, url, body);
    if (method === "GET") {
      try { localStorage.setItem(cacheKey, JSON.stringify(data)); } catch { /* plný disk / súkromné okno */ }
    }
    return data as T;
  } catch (e) {
    const err = e instanceof ApiError ? e : new ApiError(500, (e as Error)?.message ?? "Nastala chyba.");
    if (err.status === 401) {
      window.location.hash = "#/";
      window.location.reload();
    }
    if (err.status === 0 && method === "GET") {
      try {
        const hit = localStorage.getItem(cacheKey);
        if (hit) return { ...JSON.parse(hit), __fromCache: true } as T;
      } catch { /* nič */ }
    }
    throw err;
  }
}

export function useApi<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!url);
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!url) return;
    const my = ++seq.current;
    setLoading(true);
    try {
      const d = await api<T>(url);
      if (my === seq.current) {
        setData(d);
        setError(null);
      }
    } catch (e) {
      if (my === seq.current) setError((e as Error).message);
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, error, loading, reload: load, setData };
}

/* ------------------------------------------------------------------ */
/* Kontext aplikácie: používateľ, toasty, online stav                   */
/* ------------------------------------------------------------------ */

interface Toast { id: number; text: string; kind: "ok" | "error" }
interface AppCtx {
  user: User;
  online: boolean;
  toast: (text: string, kind?: "ok" | "error") => void;
  unread: number;
  refreshUnread: () => void;
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp mimo AppProvider");
  return c;
}

export function AppProvider({ user, children }: { user: User; children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [online, setOnline] = useState(true);
  const [unread, setUnread] = useState(0);
  const lastLatest = useRef<number | null>(null);

  const toast = useCallback((text: string, kind: "ok" | "error" = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);

  const refreshUnread = useCallback(async () => {
    try {
      const r = await api<{ count: number; latest: { id: number; message: string } | null }>("/api/notifications/unread");
      setUnread(r.count);
      // Systémová notifikácia, keď príde nová a appka je na pozadí
      if (r.latest && lastLatest.current !== null && r.latest.id > lastLatest.current) {
        if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
          new Notification("Rezervácia áut", { body: r.latest.message, icon: "./icons/icon-192.png" });
        } else if (!document.hidden) {
          toast(r.latest.message);
        }
      }
      lastLatest.current = r.latest?.id ?? lastLatest.current ?? 0;
    } catch {
      /* offline */
    }
  }, [toast]);

  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    refreshUnread();
    const t = setInterval(refreshUnread, 15000);
    const vis = () => !document.hidden && refreshUnread();
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      document.removeEventListener("visibilitychange", vis);
      clearInterval(t);
    };
  }, [refreshUnread]);

  return (
    <Ctx.Provider value={{ user, online, toast, unread, refreshUnread }}>
      {!online && <div className="offline-banner" role="status">Ste offline – zobrazujú sa naposledy načítané údaje. Nové rezervácie sa dajú vytvoriť len online.</div>}
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind === "error" ? "error" : ""}`} role={t.kind === "error" ? "alert" : "status"}>
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* Dialóg (natívny <dialog>: focus trap, Esc, prístupnosť)              */
/* ------------------------------------------------------------------ */

export function Dialog({
  open, onClose, title, children, labelledBy,
}: { open: boolean; onClose: () => void; title: string; children: ReactNode; labelledBy?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // showModal() presunie focus na prvé tlačidlo („Zavrieť“) – vrátime ho tam, kam patrí
      const el = d.querySelector<HTMLElement>("[data-autofocus]") ?? d.querySelector<HTMLElement>(".dlg-inner input, .dlg-inner textarea");
      el?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  const id = labelledBy ?? `dlg-${title.replace(/\W+/g, "-")}`;
  return (
    <dialog
      ref={ref}
      className="dlg"
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      {open && (
        <div className="dlg-inner">
          <div className="dlg-head">
            <h2 id={id}>{title}</h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Zavrieť">
              Zavrieť <kbd className="hide-mobile">Esc</kbd>
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function initials(name: string): string {
  return name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}
