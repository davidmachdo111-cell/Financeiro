import { RealtimeChannel } from '@supabase/supabase-js';
import { FinanceState } from '../types/finance';
import {
  createInitialFinanceState,
  formatDateBR,
  getPersonLabel,
  MONTHS_SHORT,
} from '../utils/formatters';
import { HOUSEHOLD_ID, isSupabaseConfigured, supabase } from './supabaseClient';

const STORAGE_KEY = 'couple_finance_david_ana_v1';
const SUPABASE_TABLE = 'finance_households';

export interface FinanceStorageRepository {
  load(): FinanceState;
  save(state: FinanceState): void;
  clear(): FinanceState;
}

function sanitizeNumber(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : fallback;
}

export function normalizeFinanceState(raw: unknown): FinanceState {
  const fallback = createInitialFinanceState();
  if (!raw || typeof raw !== 'object') return fallback;

  const data = raw as Partial<FinanceState>;

  const profiles =
    Array.isArray(data.profiles) && data.profiles.length === 2
      ? data.profiles.map((p, idx) => ({
          id: p.id === 'david' || p.id === 'ana' ? p.id : fallback.profiles[idx].id,
          name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : fallback.profiles[idx].name,
          color: typeof p.color === 'string' ? p.color : fallback.profiles[idx].color,
        }))
      : fallback.profiles;

  const categories = Array.isArray(data.categories)
    ? data.categories.map((c) => ({
        id: String(c.id),
        name: String(c.name || 'Categoria'),
        monthlyBudget: sanitizeNumber(c.monthlyBudget, 0),
        color: typeof c.color === 'string' ? c.color : '#64748B',
      }))
    : fallback.categories;

  const cards = Array.isArray(data.cards)
    ? data.cards.map((c) => ({
        id: String(c.id),
        name: String(c.name || 'Cartão'),
        holderId: (c.holderId === 'ana' ? 'ana' : 'david') as 'david' | 'ana',
        closingDay: Math.max(1, Math.min(31, Math.round(sanitizeNumber(c.closingDay, 3)))),
        dueDay: Math.max(1, Math.min(31, Math.round(sanitizeNumber(c.dueDay, 10)))),
        color: typeof c.color === 'string' ? c.color : '#1E293B',
      }))
    : fallback.cards;

  const transactions = Array.isArray(data.transactions)
    ? data.transactions.map((t) => ({
        ...t,
        id: String(t.id),
        amount: sanitizeNumber(t.amount, 0),
        billingMonth: Math.max(0, Math.min(11, Math.round(sanitizeNumber(t.billingMonth, 0)))),
        billingYear: Math.round(sanitizeNumber(t.billingYear, new Date().getFullYear())),
        installmentLabel:
          typeof t.installmentLabel === 'string' ? t.installmentLabel : undefined,
      }))
    : [];

  const investments = Array.isArray(data.investments)
    ? data.investments.map((inv) => ({
        ...inv,
        id: String(inv.id),
        amount: sanitizeNumber(inv.amount, 0),
        month: Math.max(0, Math.min(11, Math.round(sanitizeNumber(inv.month, 0)))),
        year: Math.round(sanitizeNumber(inv.year, new Date().getFullYear())),
      }))
    : [];

  const goals = Array.isArray(data.goals)
    ? data.goals.map((g) => ({
        ...g,
        id: String(g.id),
        targetAmount: sanitizeNumber(g.targetAmount, 0),
        contributions: Array.isArray(g.contributions)
          ? g.contributions.map((c) => ({
              ...c,
              id: String(c.id),
              amount: sanitizeNumber(c.amount, 0),
              month: Math.max(0, Math.min(11, Math.round(sanitizeNumber(c.month, 0)))),
              year: Math.round(sanitizeNumber(c.year, new Date().getFullYear())),
            }))
          : [],
      }))
    : [];

  const cardInvoicePayments: Record<string, boolean> =
    data.cardInvoicePayments && typeof data.cardInvoicePayments === 'object'
      ? Object.fromEntries(
          Object.entries(data.cardInvoicePayments).map(([k, v]) => [k, Boolean(v)])
        )
      : {};

  return {
    version: 1,
    profiles,
    categories,
    cards,
    transactions,
    cardInvoicePayments,
    investments,
    goals,
    theme: data.theme === 'dark' ? 'dark' : 'light',
    defaultMonthMode:
      data.defaultMonthMode === 'current_month' ? 'current_month' : 'next_month',
  };
}

export const storageService: FinanceStorageRepository = {
  load(): FinanceState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return createInitialFinanceState('light', 'next_month');
      }
      const parsed = JSON.parse(raw);
      return normalizeFinanceState(parsed);
    } catch {
      return createInitialFinanceState('light', 'next_month');
    }
  },

  save(state: FinanceState): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.error('Erro ao salvar dados no localStorage:', error);
    }
  },

  clear(): FinanceState {
    const fresh = createInitialFinanceState('light', 'next_month');
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.error('Erro ao limpar localStorage:', error);
    }
    return fresh;
  },
};

export interface RemoteHouseholdRow {
  household_id: string;
  state: unknown;
  updated_by: string | null;
  updated_at: string;
}

export async function fetchRemoteState(): Promise<{
  ok: boolean;
  state: FinanceState | null;
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, state: null, error: 'Supabase não configurado' };
  }

  const { data, error } = await supabase
    .from(SUPABASE_TABLE)
    .select('household_id, state, updated_by, updated_at')
    .eq('household_id', HOUSEHOLD_ID)
    .maybeSingle();

  if (error) {
    return { ok: false, state: null, error: error.message };
  }

  if (!data || !data.state) {
    return { ok: true, state: null };
  }

  return { ok: true, state: normalizeFinanceState(data.state) };
}

export async function upsertRemoteState(
  state: FinanceState,
  clientId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase não configurado' };
  }

  const { error } = await supabase.from(SUPABASE_TABLE).upsert(
    {
      household_id: HOUSEHOLD_ID,
      state,
      updated_by: clientId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'household_id' }
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true };
}

export interface RemoteSyncHandlers {
  clientId: string;
  onRemoteState: (remoteState: FinanceState, eventType: 'INSERT' | 'UPDATE') => void;
  onRemoteDelete: () => void;
  onStatusChange?: (status: 'SUBSCRIBED' | 'ERROR' | 'CLOSED') => void;
}

export function subscribeToRemoteState(handlers: RemoteSyncHandlers): (() => void) | null {
  if (!isSupabaseConfigured || !supabase) return null;

  const client = supabase;
  const channel: RealtimeChannel = client
    .channel(`finance_households_${HOUSEHOLD_ID}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: SUPABASE_TABLE,
        filter: `household_id=eq.${HOUSEHOLD_ID}`,
      },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          handlers.onRemoteDelete();
          return;
        }

        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const row = payload.new as Partial<RemoteHouseholdRow> | null;
          if (!row) return;
          // Ignore echo from the same browser session
          if (row.updated_by && row.updated_by === handlers.clientId) {
            return;
          }
          if (row.state) {
            handlers.onRemoteState(normalizeFinanceState(row.state), payload.eventType);
          }
        }
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        handlers.onStatusChange?.('SUBSCRIBED');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        handlers.onStatusChange?.('ERROR');
      } else if (status === 'CLOSED') {
        handlers.onStatusChange?.('CLOSED');
      }
    });

  return () => {
    void client.removeChannel(channel);
  };
}

export function exportBackupJson(state: FinanceState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `backup-financeiro-david-ana-${today}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseBackupJson(jsonText: string): { ok: true; state: FinanceState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.transactions)) {
      return {
        ok: false,
        error: 'Arquivo JSON inválido. Verifique se é um backup gerado por este aplicativo.',
      };
    }
    return { ok: true, state: normalizeFinanceState(parsed) };
  } catch {
    return {
      ok: false,
      error: 'Não foi possível ler o arquivo JSON. Verifique a formatação do arquivo.',
    };
  }
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTransactionsCsv(state: FinanceState): void {
  const categoryMap = new Map(state.categories.map((c) => [c.id, c.name]));
  const cardMap = new Map(state.cards.map((c) => [c.id, c.name]));

  const typeLabelMap: Record<string, string> = {
    income: 'Entrada',
    debit: 'Débito/Pix',
    credit: 'Cartão de Crédito',
    fixed: 'Conta Fixa',
  };

  const headers = [
    'Mês/Ano',
    'Data',
    'Tipo',
    'Descrição',
    'Categoria',
    'Cartão / Pagamento',
    'Parcela',
    'Pessoa',
    'Valor (R$)',
    'Status',
  ];

  const sorted = [...state.transactions].sort((a, b) => {
    if (a.billingYear !== b.billingYear) return a.billingYear - b.billingYear;
    if (a.billingMonth !== b.billingMonth) return a.billingMonth - b.billingMonth;
    return a.date.localeCompare(b.date);
  });

  const rows = sorted.map((t) => {
    const monthYear = `${MONTHS_SHORT[t.billingMonth]}/${t.billingYear}`;
    const categoryName = t.categoryId ? categoryMap.get(t.categoryId) || 'Sem categoria' : '—';
    const payment =
      t.type === 'credit' || (t.type === 'fixed' && t.paymentMethod === 'credit')
        ? cardMap.get(t.cardId || '') || 'Crédito'
        : t.type === 'income'
          ? 'Recebimento'
          : 'Débito/Pix';
    const status =
      t.type === 'fixed' && t.paymentMethod !== 'credit'
        ? t.isPaid
          ? 'Pago'
          : 'Pendente'
        : t.type === 'credit' || (t.type === 'fixed' && t.paymentMethod === 'credit')
          ? state.cardInvoicePayments[`${t.cardId}_${t.billingYear}_${t.billingMonth}`]
            ? 'Fatura Paga'
            : 'Fatura Aberta'
          : 'Confirmado';

    return [
      monthYear,
      formatDateBR(t.date),
      typeLabelMap[t.type] || t.type,
      t.description,
      categoryName,
      payment,
      // Prefix apostrophe-free plain text; Excel pt-BR treats ="1/10" safely as text
      t.installmentLabel ? `="${t.installmentLabel}"` : '—',
      getPersonLabel(t.personId, state.profiles),
      t.amount.toFixed(2).replace('.', ','),
      status,
    ];
  });

  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCsvCell).join(';'), ...rows.map((r) => r.map(escapeCsvCell).join(';'))].join(
      '\n'
    );

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `relatorio-financeiro-david-ana-${today}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
