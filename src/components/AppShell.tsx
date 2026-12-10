
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { User } from "@/lib/types";
import { api, AppProvider, Dialog, useApp } from "./client";
import {
  IconBell, IconCalendar, IconHistory, IconInbox, IconKeyboard, IconLogout, IconMoon, IconPlus, IconSun, IconWrench,
} from "./icons";

interface NavItem { href: string; label: string; short: string; key: string; icon: ReactNode; badge?: "unread" }

function navFor(user: User): { main: NavItem[]; ops: NavItem[] } {
  const main: NavItem[] = [
    { href: "/", label: "Nová rezervácia", short: "Nová", key: "N", icon: <IconPlus /> },
    { href: "/historia", label: "Moja história", short: "História", key: "H", icon: <IconHistory /> },
    { href: "/prehlad", label: "Prehľad vyťaženosti", short: "Prehľad", key: "P", icon: <IconCalendar /> },
    { href: "/notifikacie", label: "Upozornenia", short: "Upozornenia", key: "U", icon: <IconBell />, badge: "unread" },
  ];
  const ops: NavItem[] =
    user.role === "operations"
      ? [
          { href: "/prevadzka/ziadosti", label: "Žiadosti na schválenie", short: "Žiadosti", key: "Z", icon: <IconInbox /> },
          { href: "/prevadzka/auta", label: "Správa áut", short: "Autá", key: "A", icon: <IconWrench /> },
        ]
      : [];
  return { main, ops };
}

export function AppShell({ user, children }: { user: User; children: ReactNode }) {
  return (
    <AppProvider user={user}>
      <Shell>{children}</Shell>
    </AppProvider>
  );
}

function useTheme() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    const attr = document.documentElement.dataset.theme;
    setTheme(attr === "dark" || (!attr && matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light");
  }, []);
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch { /* súkromné okno */ }
    setTheme(next);
  };
  return { theme, toggle };
}

function Shell({ children }: { children: ReactNode }) {
  const { user, unread } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggle } = useTheme();
  const [help, setHelp] = useState(false);
  const { main, ops } = navFor(user);
  const all = [...main, ...ops];

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  const logout = async () => {
    await api("/api/auth/logout", { json: {} }).catch(() => {});
    window.location.hash = "#/";
    window.location.reload();
  };

  // Service worker (PWA) – len v produkčnom builde
  useEffect(() => {
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }, []);

  // Klávesové skratky
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable=true]")) return;
      if (document.querySelector("dialog[open]")) return;
      const k = e.key.toLowerCase();
      if (e.key === "?") { e.preventDefault(); setHelp(true); return; }
      if (k === "t") { toggle(); return; }
      if (k === "m") { window.dispatchEvent(new Event("app:voice")); return; }
      const item = all.find((i) => i.key.toLowerCase() === k);
      if (!item) return;
      e.preventDefault();
      if (item.href === "/") {
        try { sessionStorage.setItem("focusNew", "1"); } catch { /* nič */ }
        if (pathname === "/") window.dispatchEvent(new Event("app:new"));
        else router.push("/");
      } else router.push(item.href);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Spodná lišta na mobile: max. 5 položiek
  const bottom: NavItem[] =
    user.role === "operations"
      ? [main[0], ops[0], main[2], ops[1], main[1]]
      : main;

  const roleLabel = user.role === "operations" ? "Prevádzka" : "Zamestnanec";

  return (
    <div className="shell">
      <a href="#obsah" className="skip-link">Preskočiť na obsah</a>

      <aside className="sidebar" aria-label="Hlavné menu">
        <Link href="/" className="brand">
          <img src="./logo/kros-horizontalne-biele.svg" alt="KROS" />
          <span>Rezervácia firemných áut</span>
        </Link>
        <nav aria-label="Menu">
          {main.map((i) => (
            <NavLink key={i.href} item={i} active={isActive(i.href)} unread={unread} />
          ))}
          {ops.length > 0 && <div className="nav-group">Prevádzka</div>}
          {ops.map((i) => (
            <NavLink key={i.href} item={i} active={isActive(i.href)} unread={unread} />
          ))}
        </nav>
        <div className="side-foot">
          <div className="side-user">
            <b>{user.fullName}</b>
            <span>{roleLabel} · {user.email}</span>
          </div>
          <div className="side-actions">
            <button type="button" className="btn btn-outline btn-sm" onClick={toggle} title="Prepnúť tému (T)">
              {theme === "dark" ? <IconSun /> : <IconMoon />} {theme === "dark" ? "Svetlý" : "Tmavý"}
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setHelp(true)} title="Klávesové skratky (?)">
              <IconKeyboard /> Skratky
            </button>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={logout}>
            <IconLogout /> Odhlásiť sa
          </button>
        </div>
      </aside>

      <div>
        <header className="topbar">
          <Link href="/" className="brand" aria-label="Rezervácia áut – domov">
            <img src="./logo/kros-symbol-biele.svg" alt="" />
            <span className="brand-title">Rezervácia áut</span>
          </Link>
          <Link href="/notifikacie" className="icon-btn" aria-label={`Upozornenia${unread ? `, ${unread} neprečítané` : ""}`}>
            <IconBell />
            {unread > 0 && <span className="badge">{unread}</span>}
          </Link>
          <button type="button" className="icon-btn" onClick={toggle} aria-label="Prepnúť svetlý / tmavý režim">
            {theme === "dark" ? <IconSun /> : <IconMoon />}
          </button>
          <button type="button" className="icon-btn" onClick={logout} aria-label="Odhlásiť sa">
            <IconLogout />
          </button>
        </header>

        <main id="obsah" className="main" tabIndex={-1}>
          {children}
        </main>
      </div>

      <nav className="bottomnav" aria-label="Hlavné menu">
        {bottom.map((i) => (
          <Link key={i.href} href={i.href} aria-current={isActive(i.href) ? "page" : undefined}>
            {i.icon}
            {i.short}
            {i.badge === "unread" && unread > 0 && <span className="badge">{unread}</span>}
          </Link>
        ))}
      </nav>

      <Dialog open={help} onClose={() => setHelp(false)} title="Klávesové skratky">
        <div className="help-grid">
          {all.map((i) => (
            <FragmentRow key={i.key} k={i.key} label={i.label} />
          ))}
          <FragmentRow k="M" label="Hlasové zadanie (mikrofón)" />
          <FragmentRow k="T" label="Prepnúť svetlý / tmavý režim" />
          <FragmentRow k="?" label="Táto nápoveda" />
          <FragmentRow k="Enter" label="Potvrdiť (v dialógu)" />
          <FragmentRow k="Esc" label="Zavrieť dialóg" />
          <FragmentRow k="← →" label="Posun dní / týždňov (vo výbere dňa a v prehľade)" />
        </div>
        <p className="muted small">Skratky nefungujú počas písania do poľa formulára.</p>
      </Dialog>
    </div>
  );
}

function FragmentRow({ k, label }: { k: string; label: string }) {
  return (
    <>
      <kbd>{k}</kbd>
      <span>{label}</span>
    </>
  );
}

function NavLink({ item, active, unread }: { item: NavItem; active: boolean; unread: number }) {
  return (
    <Link href={item.href} className="nav-link" aria-current={active ? "page" : undefined}>
      {item.icon}
      {item.label}
      {item.badge === "unread" && unread > 0 && <span className="badge">{unread}</span>}
      <kbd aria-hidden="true">{item.key}</kbd>
    </Link>
  );
}

