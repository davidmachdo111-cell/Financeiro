import { EditScope, FixedPaymentMethod, PersonId, Transaction } from '../types/finance';
import { buildDateISO, generateId } from './formatters';

export interface CreateIncomePayload {
  description: string;
  amount: number;
  date: string;
  billingMonth: number;
  billingYear: number;
  personId: PersonId;
  isRecurring: boolean;
  repeatUntilEndOfYear?: boolean;
}

export interface CreateDebitPayload {
  description: string;
  amount: number;
  date: string;
  billingMonth: number;
  billingYear: number;
  categoryId: string;
  personId: PersonId;
}

export interface CreateCreditPayload {
  description: string;
  amount: number;
  amountMode: 'installment' | 'total';
  installments: number;
  date: string;
  firstBillingMonth: number;
  firstBillingYear: number;
  cardId: string;
  categoryId: string;
  personId: PersonId;
}

export interface CreateFixedPayload {
  description: string;
  amount: number;
  dueDay: number;
  startMonth: number;
  startYear: number;
  categoryId: string;
  paymentMethod: FixedPaymentMethod;
  cardId?: string;
  personId: PersonId;
  repeatNextMonths: boolean;
}

export interface CreateLoanPayload {
  description: string;
  amount: number;
  totalInstallments: number;
  startInstallment: number;
  dueDay: number;
  firstBillingMonth: number;
  firstBillingYear: number;
  categoryId?: string;
  personId: PersonId;
}

export interface UpdateTransactionPatch {
  description?: string;
  amount?: number;
  date?: string;
  categoryId?: string;
  cardId?: string;
  paymentMethod?: FixedPaymentMethod;
  dueDay?: number;
  personId?: PersonId;
  isPaid?: boolean;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function addMonthsToPeriod(
  year: number,
  month: number,
  offset: number
): { year: number; month: number } {
  const totalMonths = year * 12 + month + offset;
  return {
    year: Math.floor(totalMonths / 12),
    month: ((totalMonths % 12) + 12) % 12,
  };
}

/**
 * Generates income transaction(s). If recurring, replicates monthly until December of the same year.
 */
export function buildIncomeTransactions(payload: CreateIncomePayload): Transaction[] {
  const nowIso = new Date().toISOString();
  const baseDay = Number(payload.date.split('-')[2]) || 1;
  const amount = roundMoney(payload.amount);

  if (!payload.isRecurring) {
    return [
      {
        id: generateId('tx'),
        type: 'income',
        description: payload.description.trim(),
        amount,
        date: payload.date,
        billingMonth: payload.billingMonth,
        billingYear: payload.billingYear,
        personId: payload.personId,
        isRecurring: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ];
  }

  const groupId = generateId('rec_inc');
  const results: Transaction[] = [];
  for (let m = payload.billingMonth; m <= 11; m++) {
    results.push({
      id: generateId('tx'),
      type: 'income',
      description: payload.description.trim(),
      amount,
      date: m === payload.billingMonth ? payload.date : buildDateISO(payload.billingYear, m, baseDay),
      billingMonth: m,
      billingYear: payload.billingYear,
      personId: payload.personId,
      recurringGroupId: groupId,
      isRecurring: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }
  return results;
}

/**
 * Generates a single debit / Pix expense transaction.
 */
export function buildDebitTransaction(payload: CreateDebitPayload): Transaction {
  const nowIso = new Date().toISOString();
  return {
    id: generateId('tx'),
    type: 'debit',
    description: payload.description.trim(),
    amount: roundMoney(payload.amount),
    date: payload.date,
    billingMonth: payload.billingMonth,
    billingYear: payload.billingYear,
    categoryId: payload.categoryId,
    personId: payload.personId,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Generates 1 to 48 credit card installment transactions with exact cent distribution
 * and seamless year rollover (e.g., Nov/2026 -> Dez/2026 -> Jan/2027).
 * Labels are strictly plain strings like "1/10", "2/10", never Date values.
 */
export function buildCreditTransactions(payload: CreateCreditPayload): Transaction[] {
  const nowIso = new Date().toISOString();
  const count = Math.max(1, Math.min(48, Math.round(payload.installments || 1)));
  const groupId = count > 1 ? generateId('inst') : undefined;

  // Calculate exact per-installment amounts so sum matches total when amountMode === 'total'
  const amounts: number[] = [];
  if (count === 1 || payload.amountMode === 'installment') {
    const unit = roundMoney(payload.amount);
    for (let i = 0; i < count; i++) {
      amounts.push(unit);
    }
  } else {
    const totalCents = Math.round(payload.amount * 100);
    const baseCents = Math.floor(totalCents / count);
    const remainder = totalCents - baseCents * count;
    for (let i = 0; i < count; i++) {
      const cents = i === 0 ? baseCents + remainder : baseCents;
      amounts.push(cents / 100);
    }
  }

  const results: Transaction[] = [];
  for (let i = 0; i < count; i++) {
    const target = addMonthsToPeriod(payload.firstBillingYear, payload.firstBillingMonth, i);
    const index = i + 1;
    results.push({
      id: generateId('tx'),
      type: 'credit',
      description: payload.description.trim(),
      amount: amounts[i],
      date: payload.date,
      billingMonth: target.month,
      billingYear: target.year,
      cardId: payload.cardId,
      categoryId: payload.categoryId,
      personId: payload.personId,
      installmentGroupId: groupId,
      installmentIndex: count > 1 ? index : 1,
      installmentTotal: count,
      installmentLabel: count > 1 ? `${index}/${count}` : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return results;
}

/**
 * Generates fixed / recurring bills. When repeatNextMonths is enabled, links them across
 * the remaining months of the selected year (startMonth..December).
 */
export function buildFixedTransactions(payload: CreateFixedPayload): Transaction[] {
  const nowIso = new Date().toISOString();
  const amount = roundMoney(payload.amount);
  const dueDay = Math.max(1, Math.min(31, Math.round(payload.dueDay || 10)));
  const endMonth = payload.repeatNextMonths ? 11 : payload.startMonth;
  const groupId = payload.repeatNextMonths ? generateId('rec_fix') : undefined;

  const results: Transaction[] = [];
  for (let m = payload.startMonth; m <= endMonth; m++) {
    results.push({
      id: generateId('tx'),
      type: 'fixed',
      description: payload.description.trim(),
      amount,
      date: buildDateISO(payload.startYear, m, dueDay),
      billingMonth: m,
      billingYear: payload.startYear,
      categoryId: payload.categoryId,
      paymentMethod: payload.paymentMethod,
      cardId: payload.paymentMethod === 'credit' ? payload.cardId : undefined,
      dueDay,
      isPaid: false,
      personId: payload.personId,
      recurringGroupId: groupId,
      isRecurring: payload.repeatNextMonths,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return results;
}

/**
 * Generates fixed-term Loan installments from `startInstallment` up to `totalInstallments`,
 * rolling cleanly across year boundaries and stopping automatically after the final installment.
 */
export function buildLoanTransactions(payload: CreateLoanPayload): Transaction[] {
  const nowIso = new Date().toISOString();
  const amount = roundMoney(payload.amount);
  const total = Math.max(1, Math.min(360, Math.round(payload.totalInstallments || 1)));
  const start = Math.max(1, Math.min(total, Math.round(payload.startInstallment || 1)));
  const dueDay = Math.max(1, Math.min(31, Math.round(payload.dueDay || 10)));
  const groupId = generateId('loan');

  const results: Transaction[] = [];
  for (let index = start; index <= total; index++) {
    const offset = index - start;
    const target = addMonthsToPeriod(payload.firstBillingYear, payload.firstBillingMonth, offset);
    results.push({
      id: generateId('tx'),
      type: 'loan',
      description: payload.description.trim(),
      amount,
      date: buildDateISO(target.year, target.month, dueDay),
      billingMonth: target.month,
      billingYear: target.year,
      categoryId: payload.categoryId || undefined,
      paymentMethod: 'debit',
      dueDay,
      isPaid: false,
      personId: payload.personId,
      installmentGroupId: groupId,
      installmentIndex: index,
      installmentTotal: total,
      installmentLabel: `${index}/${total}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return results;
}

function isSameSeries(candidate: Transaction, target: Transaction): boolean {
  if (target.installmentGroupId && candidate.installmentGroupId === target.installmentGroupId) {
    return true;
  }
  if (target.recurringGroupId && candidate.recurringGroupId === target.recurringGroupId) {
    return true;
  }
  return false;
}

function isTargetOrFuture(candidate: Transaction, target: Transaction): boolean {
  if (target.installmentGroupId && candidate.installmentGroupId === target.installmentGroupId) {
    return (candidate.installmentIndex ?? 1) >= (target.installmentIndex ?? 1);
  }
  const candOrder = candidate.billingYear * 12 + candidate.billingMonth;
  const targetOrder = target.billingYear * 12 + target.billingMonth;
  return candOrder >= targetOrder;
}

export function isLinkedSeriesTransaction(tx: Transaction, allTransactions: Transaction[]): boolean {
  if (!tx.installmentGroupId && !tx.recurringGroupId) return false;
  let matches = 0;
  for (const item of allTransactions) {
    if (isSameSeries(item, tx)) {
      matches++;
      if (matches > 1) return true;
    }
  }
  return false;
}

/**
 * Applies an update patch to a single transaction, this & future occurrences, or all linked occurrences.
 */
export function updateTransactionsWithScope(
  transactions: Transaction[],
  targetId: string,
  patch: UpdateTransactionPatch,
  scope: EditScope
): Transaction[] {
  const target = transactions.find((t) => t.id === targetId);
  if (!target) return transactions;

  const nowIso = new Date().toISOString();

  return transactions.map((tx) => {
    const shouldUpdate =
      tx.id === targetId ||
      (scope === 'all' && isSameSeries(tx, target)) ||
      (scope === 'future' && isSameSeries(tx, target) && isTargetOrFuture(tx, target));

    if (!shouldUpdate) return tx;

    const updatedDueDay = patch.dueDay !== undefined ? patch.dueDay : tx.dueDay;
    const updatedDate =
      tx.id === targetId
        ? patch.date ?? tx.date
        : (tx.type === 'fixed' || tx.type === 'loan') && patch.dueDay !== undefined
          ? buildDateISO(tx.billingYear, tx.billingMonth, updatedDueDay ?? 10)
          : tx.date;

    const nextPaymentMethod = patch.paymentMethod ?? tx.paymentMethod;

    return {
      ...tx,
      description: patch.description !== undefined ? patch.description.trim() : tx.description,
      amount: patch.amount !== undefined ? roundMoney(patch.amount) : tx.amount,
      categoryId: patch.categoryId !== undefined ? patch.categoryId : tx.categoryId,
      paymentMethod: nextPaymentMethod,
      cardId:
        tx.type === 'fixed' && nextPaymentMethod === 'debit'
          ? undefined
          : patch.cardId !== undefined
            ? patch.cardId
            : tx.cardId,
      dueDay: updatedDueDay,
      date: updatedDate,
      personId: patch.personId !== undefined ? patch.personId : tx.personId,
      isPaid: tx.id === targetId && patch.isPaid !== undefined ? patch.isPaid : tx.isPaid,
      updatedAt: nowIso,
    };
  });
}

/**
 * Returns the IDs that will be removed by a scoped delete so tombstones can be recorded for sync.
 */
export function getDeletedTransactionIdsWithScope(
  transactions: Transaction[],
  targetId: string,
  scope: EditScope
): string[] {
  const target = transactions.find((t) => t.id === targetId);
  if (!target) return [];

  const ids: string[] = [];
  for (const tx of transactions) {
    if (
      tx.id === targetId ||
      (scope === 'all' && isSameSeries(tx, target)) ||
      (scope === 'future' && isSameSeries(tx, target) && isTargetOrFuture(tx, target))
    ) {
      ids.push(tx.id);
    }
  }
  return ids;
}

/**
 * Deletes a single transaction, this & future occurrences, or all linked occurrences.
 */
export function deleteTransactionsWithScope(
  transactions: Transaction[],
  targetId: string,
  scope: EditScope
): Transaction[] {
  const removedIds = new Set(getDeletedTransactionIdsWithScope(transactions, targetId, scope));
  if (removedIds.size === 0) return transactions;
  return transactions.filter((tx) => !removedIds.has(tx.id));
}
