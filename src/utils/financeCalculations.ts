import {
  BillItem,
  FinanceState,
  FinancialGoal,
  InvestmentCategory,
  PersonFilter,
  PersonId,
  Transaction,
} from '../types/finance';
import { MONTHS_FULL, MONTHS_SHORT } from './formatters';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function matchesPersonFilter(personId: PersonId, filter: PersonFilter): boolean {
  if (filter === 'all') return true;
  return personId === filter;
}

export function getCardInvoiceKey(cardId: string, year: number, month: number): string {
  return `${cardId}_${year}_${month}`;
}

export function getMonthTransactions(
  state: FinanceState,
  year: number,
  month: number,
  personFilter: PersonFilter
): Transaction[] {
  return state.transactions.filter(
    (t) =>
      t.billingYear === year &&
      t.billingMonth === month &&
      matchesPersonFilter(t.personId, personFilter)
  );
}

export interface MonthlySummary {
  totalIncome: number;
  totalExpenses: number;
  fixedExpenses: number;
  debitExpenses: number;
  creditExpenses: number;
  investmentsDirect: number;
  goalContributions: number;
  totalInvested: number;
  freeBalance: number;
}

export function getMonthlySummary(
  state: FinanceState,
  year: number,
  month: number,
  personFilter: PersonFilter
): MonthlySummary {
  const txs = getMonthTransactions(state, year, month, personFilter);

  let totalIncome = 0;
  let fixedExpenses = 0;
  let debitExpenses = 0;
  let creditExpenses = 0;

  for (const t of txs) {
    if (t.type === 'income') {
      totalIncome += t.amount;
    } else if (t.type === 'fixed') {
      fixedExpenses += t.amount;
    } else if (t.type === 'debit') {
      debitExpenses += t.amount;
    } else if (t.type === 'credit') {
      creditExpenses += t.amount;
    }
  }

  let investmentsDirect = 0;
  for (const inv of state.investments) {
    if (inv.year === year && inv.month === month && matchesPersonFilter(inv.personId, personFilter)) {
      investmentsDirect += inv.amount;
    }
  }

  let goalContributions = 0;
  for (const goal of state.goals) {
    for (const c of goal.contributions) {
      if (c.year === year && c.month === month && matchesPersonFilter(c.personId, personFilter)) {
        goalContributions += c.amount;
      }
    }
  }

  const totalExpenses = round2(fixedExpenses + debitExpenses + creditExpenses);
  const totalInvested = round2(investmentsDirect + goalContributions);
  const freeBalance = round2(totalIncome - totalExpenses - totalInvested);

  return {
    totalIncome: round2(totalIncome),
    totalExpenses,
    fixedExpenses: round2(fixedExpenses),
    debitExpenses: round2(debitExpenses),
    creditExpenses: round2(creditExpenses),
    investmentsDirect: round2(investmentsDirect),
    goalContributions: round2(goalContributions),
    totalInvested,
    freeBalance,
  };
}

export type BudgetStatus = 'ok' | 'warning' | 'exceeded' | 'unbudgeted';

export interface CategoryBudgetRow {
  categoryId: string;
  categoryName: string;
  color: string;
  budgeted: number;
  spent: number;
  percentage: number;
  status: BudgetStatus;
}

export function getBudgetVsActualByCategory(
  state: FinanceState,
  year: number,
  month: number,
  personFilter: PersonFilter
): CategoryBudgetRow[] {
  const txs = getMonthTransactions(state, year, month, personFilter).filter(
    (t) => t.type !== 'income'
  );

  const spentByCategory = new Map<string, number>();
  for (const t of txs) {
    const key = t.categoryId || 'uncategorized';
    spentByCategory.set(key, round2((spentByCategory.get(key) || 0) + t.amount));
  }

  const rows: CategoryBudgetRow[] = [];

  for (const cat of state.categories) {
    const spent = spentByCategory.get(cat.id) || 0;
    const budgeted = cat.monthlyBudget || 0;
    if (spent === 0 && budgeted === 0) continue;

    let percentage = 0;
    let status: BudgetStatus = 'unbudgeted';

    if (budgeted > 0) {
      percentage = Math.round((spent / budgeted) * 1000) / 10;
      if (percentage >= 100) {
        status = 'exceeded';
      } else if (percentage >= 80) {
        status = 'warning';
      } else {
        status = 'ok';
      }
    }

    rows.push({
      categoryId: cat.id,
      categoryName: cat.name,
      color: cat.color,
      budgeted: round2(budgeted),
      spent: round2(spent),
      percentage,
      status,
    });
  }

  // Sort by highest spent first, then highest budget
  return rows.sort((a, b) => b.spent - a.spent || b.budgeted - a.budgeted);
}

export interface PaymentMethodSlice {
  name: string;
  key: 'debit' | 'credit';
  value: number;
  percentage: number;
  color: string;
}

export function getPaymentMethodBreakdown(
  state: FinanceState,
  year: number,
  month: number,
  personFilter: PersonFilter
): PaymentMethodSlice[] {
  const txs = getMonthTransactions(state, year, month, personFilter).filter(
    (t) => t.type !== 'income'
  );

  let debitTotal = 0;
  let creditTotal = 0;

  for (const t of txs) {
    if (t.type === 'credit' || (t.type === 'fixed' && t.paymentMethod === 'credit')) {
      creditTotal += t.amount;
    } else {
      debitTotal += t.amount;
    }
  }

  const total = debitTotal + creditTotal;
  if (total === 0) return [];

  const slices: PaymentMethodSlice[] = [];
  if (debitTotal > 0) {
    slices.push({
      name: 'Débito / Pix',
      key: 'debit',
      value: round2(debitTotal),
      percentage: Math.round((debitTotal / total) * 1000) / 10,
      color: '#0D9488',
    });
  }
  if (creditTotal > 0) {
    slices.push({
      name: 'Cartão de Crédito',
      key: 'credit',
      value: round2(creditTotal),
      percentage: Math.round((creditTotal / total) * 1000) / 10,
      color: '#2563EB',
    });
  }
  return slices;
}

export interface BillsSummary {
  items: BillItem[];
  totalToPay: number;
  totalPaid: number;
  totalRemaining: number;
  paidCount: number;
  totalCount: number;
  progressPercent: number;
}

export function getBillsToPay(
  state: FinanceState,
  year: number,
  month: number,
  personFilter: PersonFilter
): BillsSummary {
  const categoryMap = new Map(state.categories.map((c) => [c.id, c.name]));
  const items: BillItem[] = [];

  // 1. Direct Fixed Bills (Debit/Pix)
  const monthTxs = getMonthTransactions(state, year, month, personFilter);
  for (const tx of monthTxs) {
    if (tx.type === 'fixed' && tx.paymentMethod !== 'credit') {
      items.push({
        id: `bill_tx_${tx.id}`,
        kind: 'fixed',
        title: tx.description,
        subtitle: `Conta fixa · Vence dia ${tx.dueDay ?? 10}`,
        amount: round2(tx.amount),
        dueDay: tx.dueDay ?? 10,
        isPaid: Boolean(tx.isPaid),
        personId: tx.personId,
        categoryName: tx.categoryId ? categoryMap.get(tx.categoryId) : undefined,
        transactionId: tx.id,
        transaction: tx,
      });
    }
  }

  // 2. Credit Card Invoices (aggregates credit transactions + credit-paid fixed bills per card)
  for (const card of state.cards) {
    if (personFilter !== 'all' && card.holderId !== personFilter) continue;

    const cardTxs = state.transactions.filter(
      (t) =>
        t.billingYear === year &&
        t.billingMonth === month &&
        t.cardId === card.id &&
        (t.type === 'credit' || (t.type === 'fixed' && t.paymentMethod === 'credit'))
    );

    const invoiceAmount = round2(cardTxs.reduce((acc, t) => acc + t.amount, 0));
    if (invoiceAmount <= 0) continue;

    const invoiceKey = getCardInvoiceKey(card.id, year, month);
    const isPaid = Boolean(state.cardInvoicePayments[invoiceKey]);

    items.push({
      id: `bill_card_${invoiceKey}`,
      kind: 'card_invoice',
      title: `Fatura ${card.name}`,
      subtitle: `${cardTxs.length} ${cardTxs.length === 1 ? 'lançamento' : 'lançamentos'} · Fecha dia ${card.closingDay} · Vence dia ${card.dueDay}`,
      amount: invoiceAmount,
      dueDay: card.dueDay,
      isPaid,
      personId: card.holderId,
      cardId: card.id,
      itemCount: cardTxs.length,
      invoiceKey,
    });
  }

  items.sort((a, b) => a.dueDay - b.dueDay || a.title.localeCompare(b.title));

  let totalToPay = 0;
  let totalPaid = 0;
  let paidCount = 0;

  for (const item of items) {
    totalToPay += item.amount;
    if (item.isPaid) {
      totalPaid += item.amount;
      paidCount++;
    }
  }

  totalToPay = round2(totalToPay);
  totalPaid = round2(totalPaid);
  const totalRemaining = round2(Math.max(0, totalToPay - totalPaid));
  const totalCount = items.length;
  const progressPercent = totalCount > 0 ? Math.round((paidCount / totalCount) * 100) : 0;

  return {
    items,
    totalToPay,
    totalPaid,
    totalRemaining,
    paidCount,
    totalCount,
    progressPercent,
  };
}

export interface AnnualMonthRow {
  monthIndex: number;
  monthShort: string;
  monthFull: string;
  income: number;
  expenses: number;
  invested: number;
  balance: number;
}

export interface AnnualPanorama {
  months: AnnualMonthRow[];
  totalIncome: number;
  totalExpenses: number;
  totalInvested: number;
  totalBalance: number;
}

export function getAnnualPanorama(
  state: FinanceState,
  year: number,
  personFilter: PersonFilter
): AnnualPanorama {
  const months: AnnualMonthRow[] = [];
  let totalIncome = 0;
  let totalExpenses = 0;
  let totalInvested = 0;
  let totalBalance = 0;

  for (let m = 0; m < 12; m++) {
    const summary = getMonthlySummary(state, year, m, personFilter);
    months.push({
      monthIndex: m,
      monthShort: MONTHS_SHORT[m],
      monthFull: MONTHS_FULL[m],
      income: summary.totalIncome,
      expenses: summary.totalExpenses,
      invested: summary.totalInvested,
      balance: summary.freeBalance,
    });
    totalIncome += summary.totalIncome;
    totalExpenses += summary.totalExpenses;
    totalInvested += summary.totalInvested;
    totalBalance += summary.freeBalance;
  }

  return {
    months,
    totalIncome: round2(totalIncome),
    totalExpenses: round2(totalExpenses),
    totalInvested: round2(totalInvested),
    totalBalance: round2(totalBalance),
  };
}

export interface InvestmentsSummary {
  byCategory: Record<InvestmentCategory, number>;
  totalAccumulated: number;
  yearTotal: number;
  monthlyEvolution: Array<{
    monthIndex: number;
    monthShort: string;
    aporteMes: number;
    acumulado: number;
  }>;
}

export function getInvestmentsSummary(
  state: FinanceState,
  year: number,
  personFilter: PersonFilter
): InvestmentsSummary {
  const filtered = state.investments.filter((inv) =>
    matchesPersonFilter(inv.personId, personFilter)
  );

  const byCategory: Record<InvestmentCategory, number> = {
    emergencia: 0,
    renda_fixa: 0,
    renda_variavel: 0,
  };

  let totalAccumulated = 0;
  let yearTotal = 0;
  let priorYearsAccumulated = 0;

  for (const inv of filtered) {
    byCategory[inv.category] = round2(byCategory[inv.category] + inv.amount);
    totalAccumulated += inv.amount;
    if (inv.year === year) {
      yearTotal += inv.amount;
    } else if (inv.year < year) {
      priorYearsAccumulated += inv.amount;
    }
  }

  let running = priorYearsAccumulated;
  const monthlyEvolution = MONTHS_SHORT.map((monthShort, m) => {
    const aporteMes = round2(
      filtered
        .filter((inv) => inv.year === year && inv.month === m)
        .reduce((acc, inv) => acc + inv.amount, 0)
    );
    running = round2(running + aporteMes);
    return {
      monthIndex: m,
      monthShort,
      aporteMes,
      acumulado: running,
    };
  });

  return {
    byCategory,
    totalAccumulated: round2(totalAccumulated),
    yearTotal: round2(yearTotal),
    monthlyEvolution,
  };
}

export interface GoalMetrics {
  currentAmount: number;
  remainingAmount: number;
  progressPercent: number;
  monthsRemaining: number;
  suggestedMonthlyDeposit: number;
  isCompleted: boolean;
  isOverdue: boolean;
}

export function getGoalMetrics(goal: FinancialGoal, referenceDate = new Date()): GoalMetrics {
  const currentAmount = round2(
    goal.contributions.reduce((acc, c) => acc + c.amount, 0)
  );
  const remainingAmount = round2(Math.max(0, goal.targetAmount - currentAmount));
  const progressPercent =
    goal.targetAmount > 0
      ? Math.round((currentAmount / goal.targetAmount) * 1000) / 10
      : 0;
  const isCompleted = goal.targetAmount > 0 && currentAmount >= goal.targetAmount;

  let monthsRemaining = 1;
  let isOverdue = false;

  if (goal.targetDate) {
    const [yStr, mStr] = goal.targetDate.split('-');
    const targetY = Number(yStr);
    const targetM = Number(mStr) - 1;
    if (Number.isFinite(targetY) && Number.isFinite(targetM)) {
      const diff =
        (targetY - referenceDate.getFullYear()) * 12 +
        (targetM - referenceDate.getMonth());
      if (diff < 0) {
        monthsRemaining = 0;
        isOverdue = !isCompleted;
      } else {
        monthsRemaining = Math.max(1, diff + 1);
      }
    }
  }

  const suggestedMonthlyDeposit =
    remainingAmount > 0
      ? round2(remainingAmount / Math.max(1, monthsRemaining))
      : 0;

  return {
    currentAmount,
    remainingAmount,
    progressPercent,
    monthsRemaining,
    suggestedMonthlyDeposit,
    isCompleted,
    isOverdue,
  };
}
