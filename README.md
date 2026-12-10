# Rezervácia firemných áut

Webová aplikácia na rezerváciu 10 firemných áut. Zamestnanec požiada o auto a prevádzka žiadosť schváli alebo zamietne.
Funguje na PC aj v mobile a dá sa nainštalovať ako aplikácia (PWA). Celé UI je po slovensky, vo firemnom štýle KROS.

**Adresa:** https://rado2439.github.io/rezervacia-aut/

Beží rovnako ako Dovolenky a Prezenčka: statická stránka na **GitHub Pages** a dáta v **Supabase**
(projekt `bgkyrxfsenxvodtoffei`). Netreba žiadny server ani Node.js na PC.

## Prihlásenie a prístup

- Prihlasuje sa rovnakým **e-mailom a heslom ako do Dovoleniek** (Supabase → Authentication → Users).
- Prístup majú:
  - kolegovia zo zoznamu `allowed_emails` (tí istí ako pri Dovolenkách),
  - a navyše e-maily v tabuľke **`rez_pristup`**, napr. prevádzka alebo ďalší ľudia z firmy.
- Rola **prevádzka** (schvaľuje žiadosti, spravuje autá): v `rez_pristup` stĺpec `rola = 'prevadzka'`.
- Pri prvom prihlásení si človek zadá meno. To sa potom zobrazuje pri žiadostiach a v prehľade.

### Ako pridať človeka

1. Supabase → **Table Editor → `rez_pristup`** → *Insert row*: `email` (malými písmenami),
   `rola` = `zamestnanec` alebo `prevadzka`, voliteľne `meno`.
   Kolegov, ktorí už majú prístup do Dovoleniek, netreba pridávať, iba ak majú byť prevádzka.
2. Ak ešte nemá účet: **Authentication → Users → Add user** (e-mail + heslo, zaškrtnúť *Auto Confirm User*).

## Čo aplikácia vie

- **Nová rezervácia:** výber dňa alebo viac dní, celý deň / dopoludnia / poobede / vlastný čas,
  ponuka len voľných áut, sekcia **„Tvoje obľúbené“** s rezerváciou jedným klikom.
- **Hlasové zadanie** (Chrome, Edge, Safari): napr. „Rezervuj mi auto na štvrtok do Košíc“.
  Rezerváciu nikdy nevytvorí sama, vždy sa opýta na potvrdenie.
- **Moja história:** budúce a minulé rezervácie, zrušenie, zopakovanie.
- **Prehľad vyťaženosti:** kto má ktoré auto (týždeň / mesiac), vidia ho všetci.
- **Prevádzka:** žiadosti na schválenie (s komentárom), správa áut (pridať, upraviť, vyradiť do servisu).
- **Upozornenia** v aplikácii (zvonček): rozhodnutie prevádzky, nové žiadosti pre prevádzku.
- Klávesové skratky na PC (`?` zobrazí všetky), svetlý a tmavý režim, offline zobrazenie naposledy načítaných údajov.

## Ochrana dát a pravidiel

Všetky zápisy idú len cez databázové funkcie `rez_*` (Supabase RPC), ktoré pravidlá kontrolujú na serveri:

- **dvojitá rezervácia** je nemožná aj pri súbežných žiadostiach (`EXCLUDE` constraint na čas a auto),
- termín: nie v minulosti, najviac 14 dní, najviac pol roka dopredu,
- zamestnanec ruší len vlastnú rezerváciu (najneskôr v deň začiatku), schvaľuje a spravuje autá len prevádzka,
- čítať dáta smú len prihlásení ľudia s prístupom (Row Level Security).

Celá databáza je v súbore [`supabase/rezervacia-aut.sql`](supabase/rezervacia-aut.sql). Dá sa spustiť aj opakovane
(Supabase → SQL Editor), existujúce dáta nezmaže.

## Úpravy aplikácie

Zdrojový kód je v `src/` (React + TypeScript, Vite). Zostavená stránka, ktorú servíruje GitHub Pages, je v `docs/`.

```bash
npm install
npm test          # 58 unit testov (dostupnosť, obľúbené autá, hlasový parser)
npm run dev       # lokálne na http://localhost:5173
npm run build     # zostaví stránku do docs/ → commit + push = nasadené
```

GitHub Pages: *Settings → Pages → Deploy from a branch → `main` / `/docs`*.

## Štruktúra

```
src/main.tsx              štart, prihlásenie, stránky (#/historia, #/prehlad, …)
src/data/backend.ts       dáta zo Supabase (rovnaké „adresy“ ako pôvodné API)
src/components/           obrazovky (nová rezervácia, história, prehľad, prevádzka, …)
src/lib/                  logika: dátumy, dostupnosť, obľúbené autá, hlasový parser
supabase/                 SQL: tabuľky, pravidlá, funkcie, úvodné dáta
docs/                     zostavená stránka pre GitHub Pages
```
