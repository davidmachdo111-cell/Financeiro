import {
  Category,
  CreditCard,
  DefaultMonthMode,
  FinanceState,
  InvestmentCategory,
  PersonId,
  Profile,
} from '../types/finance';

export const MONTHS_SHORT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

export const MONTHS_FULL = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export const INVESTMENT_CATEGORY_LABELS: Record<InvestmentCategory, string> = {
  emergencia: 'Reserva de Emergência',
  renda_fixa: 'Renda Fixa',
  renda_variavel: 'Renda Variável',
};

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const brlCompactFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

export function formatBRL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return brlFormatter.format(safe);
}

export function formatBRLCompact(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (Math.abs(safe) < 1000) return formatBRL(safe);
  return brlCompactFormatter.format(safe);
}

/**
 * Safely converts user numeric text (supporting both pt-BR "1.234,56" and standard "1234.56")
 * into a genuine JavaScript number rounded to 2 decimal places.
 */
export function parseMoneyInput(raw: string | number): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.round(raw * 100) / 100 : 0;
  }
  const trimmed = raw.trim().replace(/[R$\s]/g, '');
  if (!trimmed) return 0;

  let normalized = trimmed;
  if (trimmed.includes(',') && trimmed.includes('.')) {
    // Determine which separator is decimal (whichever comes last)
    if (trimmed.lastIndexOf(',') > trimmed.lastIndexOf('.')) {
      normalized = trimmed.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = trimmed.replace(/,/g, '');
    }
  } else if (trimmed.includes(',')) {
    normalized = trimmed.replace(',', '.');
  }

  const parsed = Number.parseFloat(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100) / 100;
}

export function formatNumberToInput(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '';
  return value.toFixed(2).replace('.', ',');
}

/**
 * Formats ISO date string YYYY-MM-DD as DD/MM/AAAA without timezone drift.
 */
export function formatDateBR(isoDate: string): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildDateISO(year: number, month: number, day: number): string {
  const maxDay = new Date(year, month + 1, 0).getDate();
  const clampedDay = Math.max(1, Math.min(day, maxDay));
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Computes the initial reference month (0..11) and year when opening the app.
 * - 'next_month': adds +1 month to referenceDate, rolling December (11) -> January (0) of year + 1.
 * - 'current_month': returns referenceDate's current month and year.
 */
export function getInitialReferenceMonthYear(
  mode: DefaultMonthMode = 'next_month',
  referenceDate: Date = new Date()
): { month: number; year: number } {
  const currentYear = referenceDate.getFullYear();
  const currentMonth = referenceDate.getMonth();

  if (mode === 'current_month') {
    return { month: currentMonth, year: currentYear };
  }

  if (currentMonth === 11) {
    return { month: 0, year: currentYear + 1 };
  }

  return { month: currentMonth + 1, year: currentYear };
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getPersonLabel(personId: PersonId, profiles: Profile[]): string {
  if (personId === 'casal') return 'Casal';
  const found = profiles.find((p) => p.id === personId);
  if (found) return found.name;
  return personId === 'david' ? 'David' : 'Ana';
}

export const DEFAULT_PROFILES: Profile[] = [
  { id: 'david', name: 'David', color: '#2563EB' },
  { id: 'ana', name: 'Ana', color: '#0D9488' },
];

export const DEFAULT_CARDS: CreditCard[] = [
  {
    id: 'card_david',
    name: 'Crédito David',
    holderId: 'david',
    closingDay: 3,
    dueDay: 10,
    color: '#1E293B',
  },
  {
    id: 'card_ana',
    name: 'Crédito Ana',
    holderId: 'ana',
    closingDay: 5,
    dueDay: 12,
    color: '#0F766E',
  },
];

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_mercado', name: 'Mercado', monthlyBudget: 0, color: '#0D9488' },
  { id: 'cat_necessidades', name: 'Necessidades', monthlyBudget: 0, color: '#2563EB' },
  { id: 'cat_eletronicos', name: 'Eletrônicos', monthlyBudget: 0, color: '#4F46E5' },
  { id: 'cat_assinaturas', name: 'Assinaturas', monthlyBudget: 0, color: '#7C3AED' },
  { id: 'cat_roupas', name: 'Roupas', monthlyBudget: 0, color: '#DB2777' },
  { id: 'cat_beleza', name: 'Beleza', monthlyBudget: 0, color: '#E11D48' },
  { id: 'cat_presentes', name: 'Presentes', monthlyBudget: 0, color: '#EA580C' },
  { id: 'cat_saude', name: 'Saúde', monthlyBudget: 0, color: '#16A34A' },
  { id: 'cat_eventuais', name: 'Despesas Eventuais', monthlyBudget: 0, color: '#64748B' },
  { id: 'cat_desenvolvimento', name: 'Desenvolvimento', monthlyBudget: 0, color: '#0284C7' },
  { id: 'cat_transporte', name: 'Transporte/Uber', monthlyBudget: 0, color: '#CA8A04' },
  { id: 'cat_ifood', name: 'iFood/Restaurante', monthlyBudget: 0, color: '#DC2626' },
  { id: 'cat_lazer', name: 'Lazer', monthlyBudget: 0, color: '#9333EA' },
  { id: 'cat_moradia', name: 'Moradia/Aluguel', monthlyBudget: 0, color: '#0F766E' },
  { id: 'cat_contas_casa', name: 'Contas da Casa', monthlyBudget: 0, color: '#334155' },
];

export function createInitialFinanceState(
  theme: 'light' | 'dark' = 'light',
  defaultMonthMode: DefaultMonthMode = 'next_month'
): FinanceState {
  return {
    version: 1,
    profiles: DEFAULT_PROFILES.map((p) => ({ ...p })),
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    cards: DEFAULT_CARDS.map((c) => ({ ...c })),
    transactions: [],
    cardInvoicePayments: {},
    cardInvoicePaymentsUpdatedAt: {},
    investments: [],
    goals: [],
    theme,
    defaultMonthMode,
    deletedIds: {},
  };
}
