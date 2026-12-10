/**
 * Náhrada za next/navigation pre statickú stránku (GitHub Pages).
 * Adresy sa držia za mriežkou: #/historia, #/?od=2026-12-10 …
 */
import { useMemo, useSyncExternalStore } from "react";

function current(): string {
  const h = window.location.hash.replace(/^#/, "");
  return h.startsWith("/") ? h : "/" + h;
}

function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

export function useHashPath(): string {
  return useSyncExternalStore(subscribe, current, () => "/");
}

export function navigate(href: string, replace = false) {
  const target = "#" + (href.startsWith("/") ? href : "/" + href);
  if (replace) window.location.replace(target);
  else window.location.hash = target;
  window.scrollTo(0, 0);
}

export function usePathname(): string {
  const p = useHashPath();
  return p.split("?")[0] || "/";
}

export function useSearchParams(): URLSearchParams {
  const p = useHashPath();
  const q = p.includes("?") ? p.slice(p.indexOf("?") + 1) : "";
  return useMemo(() => new URLSearchParams(q), [q]);
}

export function useRouter() {
  return {
    push: (href: string) => navigate(href),
    replace: (href: string) => navigate(href, true),
    refresh: () => window.dispatchEvent(new Event("hashchange")),
  };
}

export function redirect(href: string): never {
  navigate(href, true);
  throw new Error("redirect");
}
