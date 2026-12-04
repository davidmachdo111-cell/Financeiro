import { RealtimeChannel } from '@supabase/supabase-js';
import { FinanceState, IndividualPersonId } from '../types/finance';
import {
  createInitialFinanceState,
  formatDateBR,
  getPersonLabel,
  MONTHS_SHORT,
} from '../utils/formatters';
import { HOUSEHOLD_ID, isSupabaseConfigured, supabase } from './supabaseClient';

const STORAGE_KEY = 'couple_finance_david_ana_v1';
const DEVICE_OWNER_STORAGE_KEY = 'couple_finance_device_owner_v1';
const SUPABASE_TABLE = 'finance_households';

export function loadDeviceOwner(): IndividualPersonId | null {
  try {
    const raw = localStorage.getItem(DEVICE_OWNER_STORAGE_KEY);
    if (raw === 'david' || raw === 'ana') return raw;
    return null;
  } catch {
    return null;
  }
}

export function saveDeviceOwner(owner: IndividualPersonId | null): void {
  try {
    if (owner === null) {
      localStorage.removeItem(DEVICE_OWNER_STORAGE_KEY);
    } else {
      localStorage.setItem(DEVICE_OWNER_STORAGE_KEY, owner);
    }
  } catch {
    // ignore storage errors
  }
}

export interface FinanceStorageRepository {
  load(): FinanceState;
  save(state: FinanceState): void;
  clear(): FinanceState;
}

const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

function sanitizeNumber(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : fallback;
}

function sanitizeIso(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? value : undefined;
}

function parseTimestamp(iso?: string): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function pruneDeletedIds(
  deletedIds?: Record<string, string>,
  nowMs = Date.now()
): Record<string, string> {
  if (!deletedIds || typeof deletedIds !== 'object') return {};
  const cutoff = nowMs - TOMBSTONE_TTL_MS;
  const cleaned: Record<string, string> = {};
  for (const [id, iso] of Object.entries(deletedIds)) {
    const validIso = sanitizeIso(iso);
    if (!validIso) continue;
    if (parseTimestamp(validIso) >= cutoff) {
      cleaned[id] = validIso;
    }
  }
  return cleaned;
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
          updatedAt: sanitizeIso(p.updatedAt),
        }))
      : fallback.profiles;

  const categories = Array.isArray(data.categories)
    ? data.categories.map((c) => ({
        id: String(c.id),
        name: String(c.name || 'Categoria'),
        monthlyBudget: sanitizeNumber(c.monthlyBudget, 0),
        color: typeof c.color === 'string' ? c.color : '#64748B',
        updatedAt: sanitizeIso(c.updatedAt),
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
        updatedAt: sanitizeIso(c.updatedAt),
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
        updatedAt: sanitizeIso(t.updatedAt),
      }))
    : [];

  const investments = Array.isArray(data.investments)
    ? data.investments.map((inv) => ({
        ...inv,
        id: String(inv.id),
        amount: sanitizeNumber(inv.amount, 0),
        month: Math.max(0, Math.min(11, Math.round(sanitizeNumber(inv.month, 0)))),
        year: Math.round(sanitizeNumber(inv.year, new Date().getFullYear())),
        updatedAt: sanitizeIso(inv.updatedAt),
      }))
    : [];

  const goals = Array.isArray(data.goals)
    ? data.goals.map((g) => ({
        ...g,
        id: String(g.id),
        targetAmount: sanitizeNumber(g.targetAmount, 0),
        updatedAt: sanitizeIso(g.updatedAt),
        contributions: Array.isArray(g.contributions)
          ? g.contributions.map((c) => ({
              ...c,
              id: String(c.id),
              amount: sanitizeNumber(c.amount, 0),
              month: Math.max(0, Math.min(11, Math.round(sanitizeNumber(c.month, 0)))),
              year: Math.round(sanitizeNumber(c.year, new Date().getFullYear())),
              updatedAt: sanitizeIso(c.updatedAt),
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

  const cardInvoicePaymentsUpdatedAt: Record<string, string> = {};
  if (
    data.cardInvoicePaymentsUpdatedAt &&
    typeof data.cardInvoicePaymentsUpdatedAt === 'object'
  ) {
    for (const [k, v] of Object.entries(data.cardInvoicePaymentsUpdatedAt)) {
      const validIso = sanitizeIso(v);
      if (validIso) {
        cardInvoicePaymentsUpdatedAt[k] = validIso;
      }
    }
  }

  const deletedIds = pruneDeletedIds(data.deletedIds);

  return {
    version: 1,
    profiles,
    categories,
    cards,
    transactions,
    cardInvoicePayments,
    cardInvoicePaymentsUpdatedAt,
    investments,
    goals,
    theme: data.theme === 'dark' ? 'dark' : 'light',
    defaultMonthMode:
      data.defaultMonthMode === 'current_month' ? 'current_month' : 'next_month',
    settingsUpdatedAt: sanitizeIso(data.settingsUpdatedAt),
    deletedIds,
  };
}

interface TimestampedEntity {
  id: string;
  updatedAt?: string;
  createdAt?: string;
}

function getEntityTs(item: TimestampedEntity): number {
  return Math.max(parseTimestamp(item.updatedAt), parseTimestamp(item.createdAt));
}

function mergeCollectionById<T extends TimestampedEntity>(
  localItems: T[],
  remoteItems: T[],
  deletedIds: Record<string, string>,
  mergeExisting?: (localItem: T, remoteItem: T) => T
): T[] {
  const localMap = new Map<string, T>();
  const remoteMap = new Map<string, T>();
  const orderedIds: string[] = [];
  const seen = new Set<string>();

  for (const item of localItems) {
    localMap.set(item.id, item);
    if (!seen.has(item.id)) {
      seen.add(item.id);
      orderedIds.push(item.id);
    }
  }

  for (const item of remoteItems) {
    remoteMap.set(item.id, item);
    if (!seen.has(item.id)) {
      seen.add(item.id);
      orderedIds.push(item.id);
    }
  }

  const merged: T[] = [];

  for (const id of orderedIds) {
    const localItem = localMap.get(id);
    const remoteItem = remoteMap.get(id);
    const deletedTs = parseTimestamp(deletedIds[id]);

    if (localItem && remoteItem) {
      const localTs = getEntityTs(localItem);
      const remoteTs = getEntityTs(remoteItem);
      if (deletedTs > 0 && deletedTs >= Math.max(localTs, remoteTs)) {
        continue;
      }
      if (mergeExisting) {
        merged.push(mergeExisting(localItem, remoteItem));
      } else {
        merged.push(remoteTs > localTs ? remoteItem : localItem);
      }
    } else if (localItem) {
      const localTs = getEntityTs(localItem);
      if (deletedTs > 0 && deletedTs >= localTs) {
        continue;
      }
      merged.push(localItem);
    } else if (remoteItem) {
      const remoteTs = getEntityTs(remoteItem);
      if (deletedTs > 0 && deletedTs >= remoteTs) {
        continue;
      }
      merged.push(remoteItem);
    }
  }

  return merged;
}

export function mergeFinanceStates(local: FinanceState, remote: FinanceState): FinanceState {
  const nowMs = Date.now();

  // 1. Merge tombstones (latest timestamp per ID, pruned to TTL)
  const combinedDeleted: Record<string, string> = {};
  const allDeletedKeys = new Set([
    ...Object.keys(local.deletedIds ?? {}),
    ...Object.keys(remote.deletedIds ?? {}),
  ]);
  for (const id of allDeletedKeys) {
    const lIso = local.deletedIds?.[id];
    const rIso = remote.deletedIds?.[id];
    const lTs = parseTimestamp(lIso);
    const rTs = parseTimestamp(rIso);
    const winner = rTs > lTs ? rIso : lIso;
    if (winner) {
      combinedDeleted[id] = winner;
    }
  }
  const mergedDeletedIds = pruneDeletedIds(combinedDeleted, nowMs);

  // 2. Merge collections by ID
  const transactions = mergeCollectionById(
    local.transactions,
    remote.transactions,
    mergedDeletedIds
  );

  const categories = mergeCollectionById(
    local.categories,
    remote.categories,
    mergedDeletedIds
  );

  const cards = mergeCollectionById(local.cards, remote.cards, mergedDeletedIds);

  const investments = mergeCollectionById(
    local.investments,
    remote.investments,
    mergedDeletedIds
  );

  const goals = mergeCollectionById(
    local.goals,
    remote.goals,
    mergedDeletedIds,
    (localGoal, remoteGoal) => {
      const base = getEntityTs(remoteGoal) > getEntityTs(localGoal) ? remoteGoal : localGoal;
      const mergedContributions = mergeCollectionById(
        localGoal.contributions,
        remoteGoal.contributions,
        mergedDeletedIds
      );
      return {
        ...base,
        contributions: mergedContributions,
      };
    }
  );

  // 3. Merge profiles (keep both 'david' and 'ana', newest updatedAt wins per profile)
  const profiles = (['david', 'ana'] as const).map((profileId, idx) => {
    const lProf = local.profiles.find((p) => p.id === profileId) ?? local.profiles[idx];
    const rProf = remote.profiles.find((p) => p.id === profileId) ?? remote.profiles[idx];
    if (!lProf) return rProf;
    if (!rProf) return lProf;
    return parseTimestamp(rProf.updatedAt) > parseTimestamp(lProf.updatedAt) ? rProf : lProf;
  });

  // 4. Merge cardInvoicePayments per invoiceKey using timestamps
  const mergedInvoicePayments: Record<string, boolean> = {};
  const mergedInvoiceUpdatedAt: Record<string, string> = {};
  const allInvoiceKeys = new Set([
    ...Object.keys(local.cardInvoicePayments ?? {}),
    ...Object.keys(remote.cardInvoicePayments ?? {}),
  ]);

  for (const key of allInvoiceKeys) {
    const hasLocal = key in local.cardInvoicePayments;
    const hasRemote = key in remote.cardInvoicePayments;
    const lIso = local.cardInvoicePaymentsUpdatedAt?.[key];
    const rIso = remote.cardInvoicePaymentsUpdatedAt?.[key];
    const lTs = parseTimestamp(lIso);
    const rTs = parseTimestamp(rIso);

    if (hasLocal && hasRemote) {
      if (rTs > lTs) {
        mergedInvoicePayments[key] = remote.cardInvoicePayments[key];
        if (rIso) mergedInvoiceUpdatedAt[key] = rIso;
      } else {
        mergedInvoicePayments[key] = local.cardInvoicePayments[key];
        if (lIso) mergedInvoiceUpdatedAt[key] = lIso;
      }
    } else if (hasLocal) {
      mergedInvoicePayments[key] = local.cardInvoicePayments[key];
      if (lIso) mergedInvoiceUpdatedAt[key] = lIso;
    } else if (hasRemote) {
      mergedInvoicePayments[key] = remote.cardInvoicePayments[key];
      if (rIso) mergedInvoiceUpdatedAt[key] = rIso;
    }
  }

  // 5. Settings (defaultMonthMode) by settingsUpdatedAt; theme remains device-local
  const localSettingsTs = parseTimestamp(local.settingsUpdatedAt);
  const remoteSettingsTs = parseTimestamp(remote.settingsUpdatedAt);
  const useRemoteSettings = remoteSettingsTs > localSettingsTs;

  return {
    version: 1,
    profiles,
    categories,
    cards,
    transactions,
    cardInvoicePayments: mergedInvoicePayments,
    cardInvoicePaymentsUpdatedAt: mergedInvoiceUpdatedAt,
    investments,
    goals,
    theme: local.theme,
    defaultMonthMode: useRemoteSettings ? remote.defaultMonthMode : local.defaultMonthMode,
    settingsUpdatedAt: useRemoteSettings ? remote.settingsUpdatedAt : local.settingsUpdatedAt,
    deletedIds: mergedDeletedIds,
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
  updatedAt: string | null;
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, state: null, updatedAt: null, error: 'Supabase não configurado' };
  }

  const { data, error } = await supabase
    .from(SUPABASE_TABLE)
    .select('household_id, state, updated_by, updated_at')
    .eq('household_id', HOUSEHOLD_ID)
    .maybeSingle();

  if (error) {
    return { ok: false, state: null, updatedAt: null, error: error.message };
  }

  if (!data || !data.state) {
    return { ok: true, state: null, updatedAt: data?.updated_at ?? null };
  }

  return {
    ok: true,
    state: normalizeFinanceState(data.state),
    updatedAt: typeof data.updated_at === 'string' ? data.updated_at : null,
  };
}

export async function upsertRemoteState(
  state: FinanceState,
  clientId: string
): Promise<{ ok: boolean; serverUpdatedAt: string | null; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, serverUpdatedAt: null, error: 'Supabase não configurado' };
  }

  const { data, error } = await supabase
    .from(SUPABASE_TABLE)
    .upsert(
      {
        household_id: HOUSEHOLD_ID,
        state,
        updated_by: clientId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'household_id' }
    )
    .select('updated_at')
    .single();

  if (error) {
    return { ok: false, serverUpdatedAt: null, error: error.message };
  }

  return {
    ok: true,
    serverUpdatedAt: typeof data?.updated_at === 'string' ? data.updated_at : null,
  };
}

export async function syncRemoteStateWithMerge(
  localState: FinanceState,
  clientId: string,
  lastKnownServerUpdatedAt: string | null
): Promise<{
  ok: boolean;
  state: FinanceState;
  merged: boolean;
  serverUpdatedAt: string | null;
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      state: localState,
      merged: false,
      serverUpdatedAt: lastKnownServerUpdatedAt,
      error: 'Supabase não configurado',
    };
  }

  const { data: currentRow, error: fetchError } = await supabase
    .from(SUPABASE_TABLE)
    .select('household_id, state, updated_by, updated_at')
    .eq('household_id', HOUSEHOLD_ID)
    .maybeSingle();

  if (fetchError) {
    return {
      ok: false,
      state: localState,
      merged: false,
      serverUpdatedAt: lastKnownServerUpdatedAt,
      error: fetchError.message,
    };
  }

  let stateToWrite = localState;
  let merged = false;

  const currentServerUpdatedAt =
    typeof currentRow?.updated_at === 'string' ? currentRow.updated_at : null;

  const hasNewerServerVersion = Boolean(
    currentRow?.state &&
      currentServerUpdatedAt &&
      (!lastKnownServerUpdatedAt || currentServerUpdatedAt !== lastKnownServerUpdatedAt)
  );

  if (hasNewerServerVersion && currentRow?.state) {
    const remoteState = normalizeFinanceState(currentRow.state);
    stateToWrite = mergeFinanceStates(localState, remoteState);
    merged = true;
  }

  const saveResult = await upsertRemoteState(stateToWrite, clientId);
  if (!saveResult.ok) {
    return {
      ok: false,
      state: stateToWrite,
      merged,
      serverUpdatedAt: currentServerUpdatedAt ?? lastKnownServerUpdatedAt,
      error: saveResult.error,
    };
  }

  return {
    ok: true,
    state: stateToWrite,
    merged,
    serverUpdatedAt: saveResult.serverUpdatedAt ?? currentServerUpdatedAt,
  };
}

export interface RemoteSyncHandlers {
  clientId: string;
  onRemoteState: (
    remoteState: FinanceState,
    eventType: 'INSERT' | 'UPDATE',
    serverUpdatedAt: string | null
  ) => void;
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
            handlers.onRemoteState(
              normalizeFinanceState(row.state),
              payload.eventType,
              typeof row.updated_at === 'string' ? row.updated_at : null
            );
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
    loan: 'Empréstimo',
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
          : t.type === 'loan'
            ? 'Empréstimo'
            : 'Débito/Pix';
    const status =
      (t.type === 'fixed' && t.paymentMethod !== 'credit') || t.type === 'loan'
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
