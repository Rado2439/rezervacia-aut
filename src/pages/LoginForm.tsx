import { useState } from "react";
import { sb } from "@/data/supabase";

/** Prihlásenie e-mailom a heslom – ten istý účet ako Dovolenky a Prezenčka. */
export function LoginForm({ onLoggedIn }: { onLoggedIn: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { data, error: err } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (err || !data.session) {
        setError(/fetch|network/i.test(err?.message ?? "") ? "Prihlásenie zlyhalo – skontrolujte pripojenie." : "Nesprávny e-mail alebo heslo.");
        setBusy(false);
        return;
      }
      onLoggedIn();
    } catch {
      setError("Prihlásenie zlyhalo – skontrolujte pripojenie.");
      setBusy(false);
    }
  };

  return (
    <section className="login-form" aria-labelledby="login-title">
      <div>
        <h2 id="login-title" style={{ fontSize: "1.5rem" }}>Prihlásenie</h2>
        <p className="muted">Prihlás sa rovnakým e-mailom a heslom ako do Dovoleniek. V tomto prehliadači potom ostaneš prihlásený.</p>
      </div>
      <form className="form-grid" onSubmit={login}>
        <label className="field">
          <span>E-mail</span>
          <input className="input" type="email" autoComplete="username" required value={email}
            onChange={(e) => setEmail(e.target.value)} placeholder="meno@kros.sk" />
        </label>
        <label className="field">
          <span>Heslo</span>
          <input className="input" type="password" autoComplete="current-password" required value={password}
            onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="error-text" role="alert">{error}</p>}
        <button className="btn btn-lg" disabled={busy}>{busy ? "Prihlasujem…" : "Prihlásiť sa"}</button>
      </form>
      <p className="small muted">Nemáš účet alebo si zabudol heslo? Napíš správcovi, nastaví ti ho.</p>
    </section>
  );
}
