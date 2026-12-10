import type { ReactNode } from "react";
import { LoginForm } from "./LoginForm";

/** Úvodná obrazovka: vľavo firemný „hero“, vpravo formulár alebo správa. */
export function LoginLayout({ children }: { children: ReactNode }) {
  return (
    <div className="login">
      <section className="login-hero">
        <img src="./logo/kros-horizontalne-biele.svg" alt="KROS" />
        <h1>
          Firemné autá
          <b>na pár klikov</b>
        </h1>
        <svg className="pointer" viewBox="0 0 160 18" aria-hidden="true">
          <path d="M0 14H130L142 4" stroke="#FFFFFF" strokeWidth="2" fill="none" />
          <circle cx="146" cy="4" r="3.5" fill="none" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
        <p>Požiadaj o auto na služobnú cestu, sleduj stav žiadosti a nechaj si ponúknuť obľúbené auto. Hlasom alebo klikaním.</p>
        <svg className="pattern" viewBox="0 0 200 200" aria-hidden="true">
          <g stroke="#D1DBE8" strokeWidth="1.2" fill="none">
            <path d="M0 60 140 200M20 0l180 180M0 140 140 0M60 200 200 60M100 0 0 100M200 100 100 200" />
          </g>
        </svg>
      </section>
      {children}
    </div>
  );
}

export function LoginPage({ onLoggedIn }: { onLoggedIn: () => void }) {
  return (
    <LoginLayout>
      <LoginForm onLoggedIn={onLoggedIn} />
    </LoginLayout>
  );
}
