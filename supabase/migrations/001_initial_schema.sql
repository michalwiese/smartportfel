-- SmartPortfel – migracja 001: schemat początkowy
-- Wklej całość do Supabase Dashboard → SQL Editor → Run

-- =====================================================================
-- PROFILES — profil inwestycyjny użytkownika
-- =====================================================================
create table if not exists public.profiles (
  user_id           uuid primary key references auth.users(id) on delete cascade,
  strategy_type     text check (strategy_type in ('defensive','balanced','aggressive')),
  risk_level        smallint check (risk_level between 1 and 10),
  horizon_years     smallint check (horizon_years between 0 and 60),
  goal              text check (goal in ('retirement','wealth','capital_protection','income','other')),
  target_allocation jsonb default '{}'::jsonb,
  onboarded         boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- =====================================================================
-- TRANSACTIONS — surowe transakcje zaimportowane z brokerów
-- =====================================================================
create table if not exists public.transactions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  transaction_date date not null,
  type            text not null check (type in ('buy','sell','dividend','deposit','withdrawal','fee','split','other')),
  ticker          text,
  asset_class     text,                  -- np. stock_pl, stock_us, etf, crypto, bond, cash
  quantity        numeric(20,8),
  price           numeric(20,8),
  currency        text default 'PLN',
  fee             numeric(20,4) default 0,
  source_broker   text,                  -- xtb, mbank, pko, ibkr, manual, …
  raw_row         jsonb,                 -- oryginalny wiersz CSV dla audytu
  created_at      timestamptz not null default now()
);

create index if not exists transactions_user_idx        on public.transactions(user_id);
create index if not exists transactions_user_date_idx   on public.transactions(user_id, transaction_date desc);
create index if not exists transactions_user_ticker_idx on public.transactions(user_id, ticker);

-- =====================================================================
-- PRICES_CACHE — cache aktualnych cen rynkowych
-- =====================================================================
create table if not exists public.prices_cache (
  ticker      text primary key,
  price       numeric(20,8) not null,
  currency    text not null,
  source      text,                      -- stooq, coingecko, manual, …
  updated_at  timestamptz not null default now()
);

-- =====================================================================
-- AI_REPORTS — wygenerowane analizy AI (cache, historia)
-- =====================================================================
create table if not exists public.ai_reports (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  report_type text not null check (report_type in ('portfolio_analysis','buy_suggestions','monthly_report')),
  model      text,
  content    jsonb not null,
  prompt_tokens int,
  completion_tokens int,
  created_at timestamptz not null default now()
);

create index if not exists ai_reports_user_idx on public.ai_reports(user_id, created_at desc);

-- =====================================================================
-- ROW LEVEL SECURITY
-- =====================================================================
alter table public.profiles      enable row level security;
alter table public.transactions  enable row level security;
alter table public.ai_reports    enable row level security;
-- prices_cache jest publiczny (read-only dla zalogowanych)
alter table public.prices_cache  enable row level security;

-- profiles
drop policy if exists "users select own profile" on public.profiles;
create policy "users select own profile" on public.profiles
  for select using (auth.uid() = user_id);

drop policy if exists "users insert own profile" on public.profiles;
create policy "users insert own profile" on public.profiles
  for insert with check (auth.uid() = user_id);

drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile" on public.profiles
  for update using (auth.uid() = user_id);

-- transactions
drop policy if exists "users crud own transactions" on public.transactions;
create policy "users crud own transactions" on public.transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ai_reports
drop policy if exists "users crud own ai_reports" on public.ai_reports;
create policy "users crud own ai_reports" on public.ai_reports
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- prices_cache: każdy zalogowany może czytać, zapis tylko przez service role (Edge Functions)
drop policy if exists "authenticated select prices" on public.prices_cache;
create policy "authenticated select prices" on public.prices_cache
  for select to authenticated using (true);

-- =====================================================================
-- UPDATED_AT TRIGGER dla profiles
-- =====================================================================
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();
