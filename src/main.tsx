import { StrictMode, Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { History } from "@/components/History";
import { NewReservation } from "@/components/NewReservation";
import { Notifications } from "@/components/Notifications";
import { CarsAdmin } from "@/components/ops/CarsAdmin";
import { Overview } from "@/components/ops/Overview";
import { Requests } from "@/components/ops/Requests";
import { loadMe, setCurrentUser } from "@/data/backend";
import { sb } from "@/data/supabase";
import type { User } from "@/lib/types";
import { LoginLayout, LoginPage } from "@/pages/LoginPage";
import { navigate, usePathname } from "@/shim/next-navigation";

type Phase =
  | { k: "loading" }
  | { k: "login" }
  | { k: "denied"; email: string }
  | { k: "name"; email: string }
  | { k: "error"; msg: string }
  | { k: "ok"; user: User };

const TITLES: Record<string, string> = {
  "/": "Nová rezervácia",
  "/historia": "Moja história",
  "/prehlad": "Prehľad",
  "/notifikacie": "Upozornenia",
  "/prevadzka/ziadosti": "Žiadosti",
  "/prevadzka/auta": "Autá",
};

function Routes({ user }: { user: User }) {
  const path = usePathname();
  const ops = user.role === "operations";

  useEffect(() => {
    document.title = `${TITLES[path] ?? TITLES["/"]} – Rezervácia áut`;
    if (path === "/prevadzka/prehlad") navigate("/prehlad", true);
    if (!ops && path.startsWith("/prevadzka/")) navigate("/", true);
  }, [path, ops]);

  let page: ReactNode;
  switch (path) {
    case "/historia": page = <History />; break;
    case "/prehlad":
    case "/prevadzka/prehlad": page = <Overview />; break;
    case "/notifikacie": page = <Notifications />; break;
    case "/prevadzka/ziadosti": page = ops ? <Requests /> : null; break;
    case "/prevadzka/auta": page = ops ? <CarsAdmin /> : null; break;
    default: page = <Suspense><NewReservation /></Suspense>;
  }
  // key = cesta: pri prechode na inú stránku sa komponent načíta nanovo
  return <div key={path}>{page}</div>;
}

function NameForm({ email, onSaved }: { email: string; onSaved: (u: User) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3) { setError("Zadaj meno a priezvisko."); return; }
    setBusy(true);
    setError(null);
    try {
      const r = await loadMe(name.trim());
      if (r.allowed) onSaved({ id: r.id, email: r.email, fullName: r.fullName, role: r.role });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <section className="login-form" aria-labelledby="name-title">
      <div>
        <h2 id="name-title" style={{ fontSize: "1.5rem" }}>Vitaj!</h2>
        <p className="muted">Si tu prvýkrát ({email}). Napíš svoje meno. Uvidí ho prevádzka pri žiadostiach a kolegovia v prehľade áut.</p>
      </div>
      <form className="form-grid" onSubmit={save}>
        <label className="field">
          <span>Meno a priezvisko</span>
          <input className="input" autoFocus autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="napr. Jana Nováková" />
        </label>
        {error && <p className="error-text" role="alert">{error}</p>}
        <button className="btn btn-lg" disabled={busy}>Pokračovať</button>
      </form>
    </section>
  );
}

function Message({ children, onLogout }: { children: ReactNode; onLogout?: () => void }) {
  return (
    <LoginLayout>
      <section className="login-form">
        <div>{children}</div>
        {onLogout && <button className="btn btn-outline" onClick={onLogout}>Prihlásiť sa iným e-mailom</button>}
      </section>
    </LoginLayout>
  );
}

function App() {
  const [phase, setPhase] = useState<Phase>({ k: "loading" });

  const start = useCallback(async () => {
    setPhase({ k: "loading" });
    try {
      const { data } = await sb.auth.getSession();
      if (!data.session) { setPhase({ k: "login" }); return; }
      const r = await loadMe();
      if (!r.allowed) { setPhase({ k: "denied", email: r.email }); return; }
      if (!r.fullName) { setPhase({ k: "name", email: r.email }); return; }
      const user: User = { id: r.id, email: r.email, fullName: r.fullName, role: r.role };
      setCurrentUser(user);
      setPhase({ k: "ok", user });
    } catch (e) {
      const msg = (e as Error).message;
      if (/prihl|JWT/i.test(msg)) { await sb.auth.signOut(); setPhase({ k: "login" }); return; }
      setPhase({ k: "error", msg });
    }
  }, []);

  useEffect(() => {
    start();
    const { data } = sb.auth.onAuthStateChange((ev) => {
      if (ev === "SIGNED_OUT") { setCurrentUser(null); setPhase({ k: "login" }); }
    });
    return () => data.subscription.unsubscribe();
  }, [start]);

  const logout = async () => { await sb.auth.signOut(); };

  switch (phase.k) {
    case "loading":
      return <div className="boot" role="status">Načítavam…</div>;
    case "login":
      return <LoginPage onLoggedIn={start} />;
    case "denied":
      return (
        <Message onLogout={logout}>
          <h2 style={{ fontSize: "1.5rem" }}>Nemáš prístup</h2>
          <p className="muted">E-mail <b>{phase.email}</b> nie je v zozname ľudí s prístupom k rezervácii áut. Požiadaj správcu, aby ťa pridal, a potom stránku obnov.</p>
        </Message>
      );
    case "name":
      return (
        <LoginLayout>
          <NameForm email={phase.email} onSaved={(user) => { setCurrentUser(user); setPhase({ k: "ok", user }); }} />
        </LoginLayout>
      );
    case "error":
      return (
        <Message onLogout={logout}>
          <h2 style={{ fontSize: "1.5rem" }}>Nepodarilo sa načítať údaje</h2>
          <p className="muted">{phase.msg}</p>
          <p><button className="btn" onClick={start}>Skúsiť znova</button></p>
        </Message>
      );
    case "ok":
      return (
        <AppShell user={phase.user}>
          <Routes user={phase.user} />
        </AppShell>
      );
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
