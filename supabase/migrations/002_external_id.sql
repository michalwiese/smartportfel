-- SmartPortfel – migracja 002: deduplikacja importów
-- Wklej do Supabase Dashboard → SQL Editor → Run
-- (PO uruchomieniu migracji 001)

-- =====================================================================
-- Dodaj external_id do transakcji (id z systemu brokera, np. Position ID z XTB)
-- =====================================================================
alter table public.transactions
  add column if not exists external_id text;

-- Precyzyjny czas transakcji (XTB daje datetime, nie tylko date)
alter table public.transactions
  add column if not exists transaction_time timestamptz;

-- Indeks pomocniczy
create index if not exists transactions_external_idx
  on public.transactions(user_id, source_broker, external_id);

-- Unikalność: jeden user nie może mieć dwóch transakcji z tym samym external_id
-- u tego samego brokera. Pozwala bezpieczne re-importy.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'transactions_dedup_uq'
  ) then
    alter table public.transactions
      add constraint transactions_dedup_uq
      unique (user_id, source_broker, external_id);
  end if;
end$$;
