-- ============================================================================
-- Controle Financeiro (David & Ana) — Schema Supabase + Realtime
-- Execute este script no SQL Editor do seu projeto Supabase.
-- ============================================================================

-- 1. Tabela de estado sincronizado por casal (household_id)
create table if not exists public.finance_households (
  household_id text primary key,
  state jsonb not null default '{}'::jsonb,
  updated_by text,
  updated_at timestamptz not null default timezone('utc', now())
);

-- 2. Trigger para atualizar automaticamente o campo updated_at
create or replace function public.set_finance_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists trg_finance_households_updated_at on public.finance_households;
create trigger trg_finance_households_updated_at
before update on public.finance_households
for each row
execute function public.set_finance_updated_at();

-- 3. Habilitar Row Level Security (RLS)
alter table public.finance_households enable row level security;

-- Política restrita ao household_id configurado (padrão: 'david-ana').
-- Dica: se alterar VITE_HOUSEHOLD_ID no seu .env, atualize também o valor abaixo
-- (ou utilize um código longo/secreto como 'david-ana-chave-privada').
drop policy if exists "Permitir acesso ao household do casal" on public.finance_households;
create policy "Permitir acesso ao household do casal"
on public.finance_households
for all
to anon, authenticated
using (household_id = 'david-ana')
with check (household_id = 'david-ana');

-- 4. Habilitar Supabase Realtime para INSERT, UPDATE e DELETE
alter table public.finance_households replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'finance_households'
  ) then
    alter publication supabase_realtime add table public.finance_households;
  end if;
end $$;
