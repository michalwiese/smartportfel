# SmartPortfel

Inteligentna aplikacja webowa do śledzenia i optymalizacji portfela inwestycyjnego.

## Status: Krok 2 / 7 — Import XTB

Krok 1 dał fundament. **Krok 2 dodaje:**
- Parser plików Excel z XTB (4 arkusze: OPEN POSITION, CLOSED POSITION HISTORY, CASH OPERATION HISTORY, PENDING ORDERS)
- Strona Import z drag-and-drop, podglądem statystyk i bulk-importem do Supabase
- Deduplikacja po `external_id` (możesz bezpiecznie wczytywać kolejne wersje wyciągu, duplikaty będą pominięte)
- Wykrywanie walut i klas aktywów po sufiksie tickera (.PL=PLN/stock_pl, .US=USD/stock_us, etc.)
- Migracja `002_external_id.sql` z unique constraint

Kolejne kroki:
3. Pełny onboarding profilu inwestycyjnego (formularz wieloetapowy)
4. Rekonstrukcja portfela: Average Cost, holdings, P&L (widok zmaterializowany w SQL)
5. Pobieranie cen rynkowych (Stooq, CoinGecko, NBP) przez Edge Function
6. Dashboard z wykresami (Recharts) i alokacją vs target
7. Analiza AI (Claude API) – etap 1 (ocena portfela) i etap 2 (sugestie zakupów)

---

## Setup (od zera)

### 1. Supabase
1. https://supabase.com → New project (region Frankfurt)
2. SQL Editor → wklej **migrację 001** (`supabase/migrations/001_initial_schema.sql`) → Run
3. SQL Editor → wklej **migrację 002** (`supabase/migrations/002_external_id.sql`) → Run
4. Authentication → Providers → Email → wyłącz "Confirm email" (dev)
5. Project Settings → API → skopiuj URL i anon key

### 2. Projekt
```bash
cp .env.example .env
# Wklej VITE_SUPABASE_URL i VITE_SUPABASE_ANON_KEY

npm install
npm run dev
```

### 3. Test end-to-end
1. `/signup` → załóż konto
2. `/onboarding` → "Ustaw profil i przejdź dalej"
3. `/import` → przeciągnij swój wyciąg `.xlsx` z XTB
4. Zobaczysz podgląd: ile pozycji otwartych, zamkniętych, dywidend, equity
5. Klik "Importuj N transakcji" → bulk insert do Supabase
6. Po imporcie → przycisk "Zobacz portfel"

### Jak wyeksportować plik z XTB

xStation 5 (web/desktop) → **Historia → Eksport → Excel (xlsx)** → wybierz zakres dat (lub "Cały okres") → Pobierz.

W xStation Mobile niestety nie ma eksportu — trzeba zalogować się przez przeglądarkę.

---

## Jak to działa technicznie

Plik jest parsowany **w przeglądarce** (SheetJS) — nie wysyłamy go nigdzie. Z 4 arkuszy bierzemy:

| Arkusz                    | Zachowujemy jako                                                |
|---------------------------|------------------------------------------------------------------|
| OPEN POSITION             | jedna transakcja `buy` per pozycja (twoje aktualne holdings)    |
| CLOSED POSITION HISTORY   | dwie transakcje per pozycja: `buy` (open) + `sell` (close)      |
| CASH OPERATION HISTORY    | `dividend`, `fee` (WHT), `deposit`, `withdrawal`, `other`       |
| PENDING ORDERS HISTORY    | pominięte (nieistotne)                                          |

Pomijane typy cash: `Stock sale`, `Stock purchase`, `close trade` (są już w CLOSED), `fractional shares`, `transfer` (currency conversion).

Deduplikacja: każda transakcja dostaje deterministyczny `external_id`:
- `xtb_open_<positionId>`
- `xtb_closed_<positionId>_buy`
- `xtb_closed_<positionId>_sell`
- `xtb_cash_<operationId>`

Unique constraint `(user_id, source_broker, external_id)` blokuje duplikaty, `upsert` z `ignoreDuplicates: true` po prostu pomija konflikty.

---

## Struktura

```
smartportfel/
├── package.json                   (xlsx dodane)
├── src/
│   ├── lib/
│   │   ├── supabase.ts
│   │   ├── utils.ts
│   │   └── xtb-parser.ts          ★ nowe
│   ├── components/ui/
│   │   ├── ... (button, input, label, card)
│   │   └── badge.tsx              ★ nowe
│   └── pages/
│       └── Import.tsx             ★ przepisane
└── supabase/migrations/
    ├── 001_initial_schema.sql
    └── 002_external_id.sql        ★ nowe
```

---

## Disclaimer
SmartPortfel nie stanowi rekomendacji inwestycyjnej.
