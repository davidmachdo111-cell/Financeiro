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
import { addMonthsToPeriod } from './installmentEngine';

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
  loanExpenses: number;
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
  let loanExpenses = 0;
  let debitExpenses = 0;
  let creditExpenses = 0;

  for (const t of txs) {
    if (t.type === 'income') {
      totalIncome += t.amount;
    } else if (t.type === 'fixed') {
      fixedExpenses += t.amount;
    } else if (t.type === 'loan') {
      loanExpenses += t.amount;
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

  const totalExpenses = round2(fixedExpenses + loanExpenses + debitExpenses + creditExpenses);
  const totalInvested = round2(investmentsDirect + goalContributions);
  const freeBalance = round2(totalIncome - totalExpenses - totalInvested);

  return {
    totalIncome: round2(totalIncome),
    totalExpenses,
    fixedExpenses: round2(fixedExpenses),
    loanExpenses: round2(loanExpenses),
    debitExpenses: round2(debitExpenses),
    creditExpenses: round2(creditExpenses),
    investmentsDirect: round2(investmentsDirect),
    goalContributions: round2(goalContributions),
    totalInvested,
    freeBalance,
  };
}

export interface LoanRemainingSummary {
  currentInstallment: number;
  totalInstallments: number;
  remainingInstallments: number;
  remainingTotalAmount: number;
  paidCount: number;
}

export function getLoanRemainingSummary(
  state: FinanceState,
  tx: Transaction
): LoanRemainingSummary {
  const series = tx.installmentGroupId
    ? state.transactions.filter(
        (item) => item.type === 'loan' && item.installmentGroupId === tx.installmentGroupId
      )
    : [tx];

  const unpaid = series.filter((item) => !item.isPaid);
  const remainingTotalAmount = round2(unpaid.reduce((acc, item) => acc + item.amount, 0));
  const paidCount = series.length - unpaid.length;

  return {
    currentInstallment: tx.installmentIndex ?? 1,
    totalInstallments: tx.installmentTotal ?? series.length,
    remainingInstallments: unpaid.length,
    remainingTotalAmount,
    paidCount,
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

  // 1. Direct Fixed Bills (Debit/Pix) & Loans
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
    } else if (tx.type === 'loan') {
      const loanSummary = getLoanRemainingSummary(state, tx);
      items.push({
        id: `bill_loan_${tx.id}`,
        kind: 'loan',
        title: tx.description,
        subtitle: `Vence dia ${tx.dueDay ?? 10}`,
        amount: round2(tx.amount),
        dueDay: tx.dueDay ?? 10,
        isPaid: Boolean(tx.isPaid),
        personId: tx.personId,
        categoryName: tx.categoryId ? categoryMap.get(tx.categoryId) : undefined,
        transactionId: tx.id,
        transaction: tx,
        installmentLabel: tx.installmentLabel ?? `${loanSummary.currentInstallment}/${loanSummary.totalInstallments}`,
        remainingInstallments: loanSummary.remainingInstallments,
        remainingTotalAmount: loanSummary.remainingTotalAmount,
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

// ============================================================================
// Cash Relief Radar & Future Commitment Projection
// ============================================================================

export interface ReliefEvent {
  id: string;
  description: string;
  kind: 'loan' | 'installment';
  monthlyAmount: number;
  reliefYear: number;
  reliefMonth: number;
  reliefLabel: string;
  lastPaymentLabel: string;
}

export interface CashReliefMonth {
  year: number;
  month: number;
  label: string;
  monthFull: string;
  fixedAmount: number;
  installmentsAmount: number;
  loansAmount: number;
  committedAmount: number;
  totalProjectedExpenses: number;
  totalInvested: number;
  projectedIncome: number;
  isIncomeEstimated: boolean;
  commitmentPercent: number | null;
  projectedFreeBalance: number;
  reliefEvents: ReliefEvent[];
  reliefTotalMonthly: number;
}

export interface CashReliefRadarResult {
  months: CashReliefMonth[];
  upcomingReliefEvents: ReliefEvent[];
  nextReliefEvent: ReliefEvent | null;
  totalHorizonRelief: number;
  averageCommitmentPercent: number | null;
  hasAnyCommitments: boolean;
  hasEstimatedIncome: boolean;
}

function buildIncomeByPeriodMap(
  state: FinanceState,
  personFilter: PersonFilter
): Array<{ periodIndex: number; amount: number }> {
  const map = new Map<number, number>();
  for (const tx of state.transactions) {
    if (tx.type !== 'income') continue;
    if (!matchesPersonFilter(tx.personId, personFilter)) continue;
    const idx = tx.billingYear * 12 + tx.billingMonth;
    map.set(idx, round2((map.get(idx) ?? 0) + tx.amount));
  }
  return Array.from(map.entries())
    .filter(([, amount]) => amount > 0)
    .map(([periodIndex, amount]) => ({ periodIndex, amount }))
    .sort((a, b) => a.periodIndex - b.periodIndex);
}

function resolveProjectedIncome(
  incomeTimeline: Array<{ periodIndex: number; amount: number }>,
  year: number,
  month: number
): { amount: number; isEstimated: boolean } {
  if (incomeTimeline.length === 0) {
    return { amount: 0, isEstimated: false };
  }
  const targetIdx = year * 12 + month;
  const exact = incomeTimeline.find((item) => item.periodIndex === targetIdx);
  if (exact) {
    return { amount: exact.amount, isEstimated: false };
  }

  // Use the most recent month with recorded income at or before target, else earliest known
  let prior: { periodIndex: number; amount: number } | null = null;
  for (const item of incomeTimeline) {
    if (item.periodIndex <= targetIdx) {
      prior = item;
    } else {
      break;
    }
  }
  const reference = prior ?? incomeTimeline[0];
  return { amount: reference.amount, isEstimated: true };
}

function isInstallmentCredit(tx: Transaction): boolean {
  return (
    tx.type === 'credit' &&
    ((tx.installmentTotal ?? 1) > 1 || Boolean(tx.installmentGroupId))
  );
}

function extractAllReliefEvents(
  state: FinanceState,
  personFilter: PersonFilter
): ReliefEvent[] {
  const groups = new Map<string, Transaction[]>();

  for (const tx of state.transactions) {
    if (!matchesPersonFilter(tx.personId, personFilter)) continue;
    if (tx.type !== 'loan' && !isInstallmentCredit(tx)) continue;

    const groupKey = tx.installmentGroupId || tx.id;
    const list = groups.get(groupKey);
    if (list) {
      list.push(tx);
    } else {
      groups.set(groupKey, [tx]);
    }
  }

  const events: ReliefEvent[] = [];

  for (const [groupKey, items] of groups.entries()) {
    if (items.length === 0) continue;

    // Final installment is the one with the latest billing period (tie-break: highest installmentIndex)
    let lastTx = items[0];
    for (const item of items) {
      const itemPeriod = item.billingYear * 12 + item.billingMonth;
      const lastPeriod = lastTx.billingYear * 12 + lastTx.billingMonth;
      if (
        itemPeriod > lastPeriod ||
        (itemPeriod === lastPeriod &&
          (item.installmentIndex ?? 1) > (lastTx.installmentIndex ?? 1))
      ) {
        lastTx = item;
      }
    }

    const reliefPeriod = addMonthsToPeriod(lastTx.billingYear, lastTx.billingMonth, 1);
    events.push({
      id: `relief_${groupKey}`,
      description: lastTx.description,
      kind: lastTx.type === 'loan' ? 'loan' : 'installment',
      monthlyAmount: round2(lastTx.amount),
      reliefYear: reliefPeriod.year,
      reliefMonth: reliefPeriod.month,
      reliefLabel: `${MONTHS_SHORT[reliefPeriod.month]}/${reliefPeriod.year}`,
      lastPaymentLabel: `${MONTHS_SHORT[lastTx.billingMonth]}/${lastTx.billingYear}`,
    });
  }

  return events.sort((a, b) => {
    const aIdx = a.reliefYear * 12 + a.reliefMonth;
    const bIdx = b.reliefYear * 12 + b.reliefMonth;
    if (aIdx !== bIdx) return aIdx - bIdx;
    return b.monthlyAmount - a.monthlyAmount;
  });
}

export function getCashReliefRadar(
  state: FinanceState,
  startYear: number,
  startMonth: number,
  personFilter: PersonFilter,
  horizonMonths: 6 | 12 = 12
): CashReliefRadarResult {
  const incomeTimeline = buildIncomeByPeriodMap(state, personFilter);
  const allReliefEvents = extractAllReliefEvents(state, personFilter);

  const reliefByPeriod = new Map<number, ReliefEvent[]>();
  for (const ev of allReliefEvents) {
    const idx = ev.reliefYear * 12 + ev.reliefMonth;
    const list = reliefByPeriod.get(idx);
    if (list) {
      list.push(ev);
    } else {
      reliefByPeriod.set(idx, [ev]);
    }
  }

  const startPeriodIdx = startYear * 12 + startMonth;
  const endPeriodIdx = startPeriodIdx + horizonMonths - 1;

  const months: CashReliefMonth[] = [];
  let hasAnyCommitments = false;
  let hasEstimatedIncome = false;
  let pctSum = 0;
  let pctCount = 0;

  for (let offset = 0; offset < horizonMonths; offset++) {
    const { year, month } = addMonthsToPeriod(startYear, startMonth, offset);
    const periodIdx = year * 12 + month;
    const monthTxs = getMonthTransactions(state, year, month, personFilter);
    const summary = getMonthlySummary(state, year, month, personFilter);

    let fixedAmount = 0;
    let installmentsAmount = 0;
    let loansAmount = 0;

    for (const tx of monthTxs) {
      if (tx.type === 'fixed') {
        fixedAmount += tx.amount;
      } else if (tx.type === 'loan') {
        loansAmount += tx.amount;
      } else if (isInstallmentCredit(tx)) {
        installmentsAmount += tx.amount;
      }
    }

    fixedAmount = round2(fixedAmount);
    installmentsAmount = round2(installmentsAmount);
    loansAmount = round2(loansAmount);
    const committedAmount = round2(fixedAmount + installmentsAmount + loansAmount);

    if (committedAmount > 0) {
      hasAnyCommitments = true;
    }

    const incomeInfo = resolveProjectedIncome(incomeTimeline, year, month);
    if (incomeInfo.isEstimated) {
      hasEstimatedIncome = true;
    }

    const commitmentPercent =
      incomeInfo.amount > 0
        ? Math.round((committedAmount / incomeInfo.amount) * 1000) / 10
        : null;

    if (commitmentPercent !== null) {
      pctSum += commitmentPercent;
      pctCount++;
    }

    const projectedFreeBalance = round2(
      incomeInfo.amount - summary.totalExpenses - summary.totalInvested
    );

    const reliefEvents = reliefByPeriod.get(periodIdx) ?? [];
    const reliefTotalMonthly = round2(
      reliefEvents.reduce((acc, ev) => acc + ev.monthlyAmount, 0)
    );

    months.push({
      year,
      month,
      label: `${MONTHS_SHORT[month]}/${year}`,
      monthFull: MONTHS_FULL[month],
      fixedAmount,
      installmentsAmount,
      loansAmount,
      committedAmount,
      totalProjectedExpenses: summary.totalExpenses,
      totalInvested: summary.totalInvested,
      projectedIncome: incomeInfo.amount,
      isIncomeEstimated: incomeInfo.isEstimated,
      commitmentPercent,
      projectedFreeBalance,
      reliefEvents,
      reliefTotalMonthly,
    });
  }

  const upcomingReliefEvents = allReliefEvents.filter((ev) => {
    const idx = ev.reliefYear * 12 + ev.reliefMonth;
    return idx >= startPeriodIdx && idx <= endPeriodIdx;
  });

  const nextReliefEvent =
    allReliefEvents.find((ev) => ev.reliefYear * 12 + ev.reliefMonth >= startPeriodIdx) ??
    null;

  const totalHorizonRelief = round2(
    upcomingReliefEvents.reduce((acc, ev) => acc + ev.monthlyAmount, 0)
  );

  const averageCommitmentPercent =
    pctCount > 0 ? Math.round((pctSum / pctCount) * 10) / 10 : null;

  return {
    months,
    upcomingReliefEvents,
    nextReliefEvent,
    totalHorizonRelief,
    averageCommitmentPercent,
    hasAnyCommitments,
    hasEstimatedIncome,
  };
}

// ============================================================================
// Purchase Impact Simulator ("Posso Comprar Isso?") — 100% In-Memory
// ============================================================================

export type PurchaseImpactStatus = 'safe' | 'tight' | 'negative';

export interface SimulatedMonthImpact {
  year: number;
  month: number;
  label: string;
  projectedIncome: number;
  isIncomeEstimated: boolean;
  beforeBalance: number;
  addedAmount: number;
  afterBalance: number;
  status: PurchaseImpactStatus;
}

export interface PurchaseSimulationResult {
  verdict: PurchaseImpactStatus;
  displayedMonths: SimulatedMonthImpact[];
  totalAffectedMonths: number;
  hiddenMonthsCount: number;
  negativeCount: number;
  tightCount: number;
  lowestAfterBalance: number;
  lowestMonthLabel: string;
  totalAddedAmount: number;
  hasEstimatedIncome: boolean;
}

export function simulatePurchaseImpact(
  state: FinanceState,
  candidateTransactions: Transaction[],
  personFilter: PersonFilter = 'all'
): PurchaseSimulationResult | null {
  const relevantCandidates = candidateTransactions.filter(
    (tx) => tx.type !== 'income' && tx.amount > 0 && matchesPersonFilter(tx.personId, personFilter)
  );

  if (relevantCandidates.length === 0) return null;

  const incomeTimeline = buildIncomeByPeriodMap(state, personFilter);
  const addedByPeriod = new Map<number, { year: number; month: number; amount: number }>();

  for (const tx of relevantCandidates) {
    const idx = tx.billingYear * 12 + tx.billingMonth;
    const existing = addedByPeriod.get(idx);
    if (existing) {
      existing.amount = round2(existing.amount + tx.amount);
    } else {
      addedByPeriod.set(idx, {
        year: tx.billingYear,
        month: tx.billingMonth,
        amount: round2(tx.amount),
      });
    }
  }

  const sortedPeriods = Array.from(addedByPeriod.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, val]) => val);

  const affected: SimulatedMonthImpact[] = [];
  let negativeCount = 0;
  let tightCount = 0;
  let totalAddedAmount = 0;
  let hasEstimatedIncome = false;

  for (const period of sortedPeriods) {
    const summary = getMonthlySummary(state, period.year, period.month, personFilter);
    const incomeInfo = resolveProjectedIncome(incomeTimeline, period.year, period.month);
    if (incomeInfo.isEstimated) {
      hasEstimatedIncome = true;
    }

    const beforeBalance = round2(
      incomeInfo.amount - summary.totalExpenses - summary.totalInvested
    );
    const afterBalance = round2(beforeBalance - period.amount);
    totalAddedAmount = round2(totalAddedAmount + period.amount);

    const tightThreshold = incomeInfo.amount > 0 ? incomeInfo.amount * 0.1 : 200;
    let status: PurchaseImpactStatus = 'safe';
    if (afterBalance < 0) {
      status = 'negative';
      negativeCount++;
    } else if (afterBalance < tightThreshold) {
      status = 'tight';
      tightCount++;
    }

    affected.push({
      year: period.year,
      month: period.month,
      label: `${MONTHS_SHORT[period.month]}/${period.year}`,
      projectedIncome: incomeInfo.amount,
      isIncomeEstimated: incomeInfo.isEstimated,
      beforeBalance,
      addedAmount: period.amount,
      afterBalance,
      status,
    });
  }

  let lowest = affected[0];
  for (const row of affected) {
    if (row.afterBalance < lowest.afterBalance) {
      lowest = row;
    }
  }

  const verdict: PurchaseImpactStatus =
    negativeCount > 0 ? 'negative' : tightCount > 0 ? 'tight' : 'safe';

  return {
    verdict,
    displayedMonths: affected.slice(0, 6),
    totalAffectedMonths: affected.length,
    hiddenMonthsCount: Math.max(0, affected.length - 6),
    negativeCount,
    tightCount,
    lowestAfterBalance: lowest.afterBalance,
    lowestMonthLabel: lowest.label,
    totalAddedAmount,
    hasEstimatedIncome,
  };
}

// ============================================================================
// 12-Month Projected Cash Flow Table (with Investment Yields & Payoff Tags)
// ============================================================================

export type CashFlowTrafficStatus = 'danger' | 'warning' | 'healthy';

export interface CashFlowEndingCommitment {
  id: string;
  description: string;
  kind: 'loan' | 'installment';
  monthlyAmount: number;
}

export interface CashFlowProjectionMonth {
  year: number;
  month: number;
  label: string;
  monthFull: string;
  openingBalance: number;
  income: number;
  isIncomeEstimated: boolean;
  fixedAmount: number;
  installmentsAmount: number;
  loansAmount: number;
  recordedVariableAmount: number;
  estimatedVariableApplied: number;
  isVariableEstimated: boolean;
  totalOutflows: number;
  estimatedYield: number;
  investedPortfolioBase: number;
  monthlyBalance: number;
  endingBalance: number;
  status: CashFlowTrafficStatus;
  endingCommitments: CashFlowEndingCommitment[];
}

export interface CashFlowProjectionOptions {
  initialBalance: number;
  estimatedVariableExpense: number;
  includeYieldInFreeBalance: boolean;
  horizonMonths?: number;
}

export interface CashFlowProjectionResult {
  months: CashFlowProjectionMonth[];
  lowestBalance: {
    amount: number;
    label: string;
    year: number;
    month: number;
  };
  finalBalance12m: {
    amount: number;
    label: string;
  };
  totalEstimatedYield: number;
  totalIncome: number;
  totalOutflows: number;
  totalMonthlyBalance: number;
  hasEstimatedIncome: boolean;
  hasInvestments: boolean;
  negativeMonthsCount: number;
  tightMonthsCount: number;
}

/** Conservative monthly yield benchmarks by investment class (net estimates) */
const MONTHLY_YIELD_RATES: Record<InvestmentCategory, number> = {
  emergencia: 0.008, // ~0.80%/mês (Tesouro Selic / CDB liquidez diária)
  renda_fixa: 0.0085, // ~0.85%/mês (CDB / Tesouro / LCI-LCA)
  renda_variavel: 0.007, // ~0.70%/mês (dividendos/retorno conservador)
};

function extractFinalPaymentByPeriod(
  state: FinanceState,
  personFilter: PersonFilter
): Map<number, CashFlowEndingCommitment[]> {
  const groups = new Map<string, Transaction[]>();

  for (const tx of state.transactions) {
    if (!matchesPersonFilter(tx.personId, personFilter)) continue;
    if (tx.type !== 'loan' && !isInstallmentCredit(tx)) continue;

    const groupKey = tx.installmentGroupId || tx.id;
    const list = groups.get(groupKey);
    if (list) {
      list.push(tx);
    } else {
      groups.set(groupKey, [tx]);
    }
  }

  const endingByPeriod = new Map<number, CashFlowEndingCommitment[]>();

  for (const [groupKey, items] of groups.entries()) {
    if (items.length === 0) continue;

    let lastTx = items[0];
    for (const item of items) {
      const itemPeriod = item.billingYear * 12 + item.billingMonth;
      const lastPeriod = lastTx.billingYear * 12 + lastTx.billingMonth;
      if (
        itemPeriod > lastPeriod ||
        (itemPeriod === lastPeriod &&
          (item.installmentIndex ?? 1) > (lastTx.installmentIndex ?? 1))
      ) {
        lastTx = item;
      }
    }

    const periodIdx = lastTx.billingYear * 12 + lastTx.billingMonth;
    const entry: CashFlowEndingCommitment = {
      id: `end_${groupKey}`,
      description: lastTx.description,
      kind: lastTx.type === 'loan' ? 'loan' : 'installment',
      monthlyAmount: round2(lastTx.amount),
    };

    const existing = endingByPeriod.get(periodIdx);
    if (existing) {
      existing.push(entry);
    } else {
      endingByPeriod.set(periodIdx, [entry]);
    }
  }

  for (const list of endingByPeriod.values()) {
    list.sort((a, b) => b.monthlyAmount - a.monthlyAmount);
  }

  return endingByPeriod;
}

export function getCashFlowProjection(
  state: FinanceState,
  startYear: number,
  startMonth: number,
  personFilter: PersonFilter,
  options: CashFlowProjectionOptions
): CashFlowProjectionResult {
  const horizonMonths = options.horizonMonths ?? 12;
  const startPeriodIdx = startYear * 12 + startMonth;
  const incomeTimeline = buildIncomeByPeriodMap(state, personFilter);
  const endingByPeriod = extractFinalPaymentByPeriod(state, personFilter);

  // Build running investment capital by class up to startPeriodIdx
  const filteredInvestments = state.investments.filter((inv) =>
    matchesPersonFilter(inv.personId, personFilter)
  );
  const hasInvestments = filteredInvestments.length > 0;

  const portfolioByClass: Record<InvestmentCategory, number> = {
    emergencia: 0,
    renda_fixa: 0,
    renda_variavel: 0,
  };

  for (const inv of filteredInvestments) {
    const invPeriod = inv.year * 12 + inv.month;
    if (invPeriod < startPeriodIdx) {
      portfolioByClass[inv.category] = round2(portfolioByClass[inv.category] + inv.amount);
    }
  }

  const safeInitialBalance = Number.isFinite(options.initialBalance)
    ? round2(options.initialBalance)
    : 0;
  const safeEstimatedVariable =
    Number.isFinite(options.estimatedVariableExpense) && options.estimatedVariableExpense > 0
      ? round2(options.estimatedVariableExpense)
      : 0;

  let runningBalance = safeInitialBalance;
  const months: CashFlowProjectionMonth[] = [];
  let totalEstimatedYield = 0;
  let totalIncome = 0;
  let totalOutflows = 0;
  let totalMonthlyBalance = 0;
  let hasEstimatedIncome = false;
  let negativeMonthsCount = 0;
  let tightMonthsCount = 0;

  for (let offset = 0; offset < horizonMonths; offset++) {
    const { year, month } = addMonthsToPeriod(startYear, startMonth, offset);
    const periodIdx = year * 12 + month;
    const openingBalance = runningBalance;

    // 1. Projected or recorded income
    const incomeInfo = resolveProjectedIncome(incomeTimeline, year, month);
    const income = round2(incomeInfo.amount);
    if (incomeInfo.isEstimated) {
      hasEstimatedIncome = true;
    }

    // 2. Outflows from transactions engine (fixed + installments + loans + ad-hoc/variable)
    const monthTxs = getMonthTransactions(state, year, month, personFilter);
    let fixedAmount = 0;
    let installmentsAmount = 0;
    let loansAmount = 0;
    let recordedVariableAmount = 0;

    for (const tx of monthTxs) {
      if (tx.type === 'income') continue;
      if (tx.type === 'fixed') {
        fixedAmount += tx.amount;
      } else if (tx.type === 'loan') {
        loansAmount += tx.amount;
      } else if (isInstallmentCredit(tx)) {
        installmentsAmount += tx.amount;
      } else {
        // debit or single-installment credit
        recordedVariableAmount += tx.amount;
      }
    }

    fixedAmount = round2(fixedAmount);
    installmentsAmount = round2(installmentsAmount);
    loansAmount = round2(loansAmount);
    recordedVariableAmount = round2(recordedVariableAmount);

    const isVariableEstimated = recordedVariableAmount === 0 && safeEstimatedVariable > 0;
    const estimatedVariableApplied = isVariableEstimated ? safeEstimatedVariable : 0;

    const monthOutflows = round2(
      fixedAmount +
        installmentsAmount +
        loansAmount +
        recordedVariableAmount +
        estimatedVariableApplied
    );

    // 3. Add any new investment contributions recorded for this month, then calculate yield
    for (const inv of filteredInvestments) {
      if (inv.year === year && inv.month === month) {
        portfolioByClass[inv.category] = round2(portfolioByClass[inv.category] + inv.amount);
      }
    }

    const investedPortfolioBase = round2(
      portfolioByClass.emergencia +
        portfolioByClass.renda_fixa +
        portfolioByClass.renda_variavel
    );

    const yieldEmergencia = round2(portfolioByClass.emergencia * MONTHLY_YIELD_RATES.emergencia);
    const yieldRendaFixa = round2(portfolioByClass.renda_fixa * MONTHLY_YIELD_RATES.renda_fixa);
    const yieldRendaVariavel = round2(
      portfolioByClass.renda_variavel * MONTHLY_YIELD_RATES.renda_variavel
    );
    const estimatedYield = round2(yieldEmergencia + yieldRendaFixa + yieldRendaVariavel);

    // Reinvest yields inside portfolio when they are NOT added to free cash balance
    if (!options.includeYieldInFreeBalance && estimatedYield > 0) {
      portfolioByClass.emergencia = round2(portfolioByClass.emergencia + yieldEmergencia);
      portfolioByClass.renda_fixa = round2(portfolioByClass.renda_fixa + yieldRendaFixa);
      portfolioByClass.renda_variavel = round2(
        portfolioByClass.renda_variavel + yieldRendaVariavel
      );
    }

    // 4. Monthly balance & cumulative ending balance
    const monthlyBalance = options.includeYieldInFreeBalance
      ? round2(income + estimatedYield - monthOutflows)
      : round2(income - monthOutflows);

    const endingBalance = round2(openingBalance + monthlyBalance);
    runningBalance = endingBalance;

    // 5. Traffic-light financial status
    let status: CashFlowTrafficStatus = 'healthy';
    if (endingBalance < 0 || monthlyBalance < 0) {
      status = 'danger';
      negativeMonthsCount++;
    } else if (income > 0 && monthlyBalance < income * 0.1) {
      status = 'warning';
      tightMonthsCount++;
    } else if (income === 0 && monthOutflows > 0 && monthlyBalance < 200) {
      status = 'warning';
      tightMonthsCount++;
    }

    const endingCommitments = endingByPeriod.get(periodIdx) ?? [];

    totalEstimatedYield = round2(totalEstimatedYield + estimatedYield);
    totalIncome = round2(totalIncome + income);
    totalOutflows = round2(totalOutflows + monthOutflows);
    totalMonthlyBalance = round2(totalMonthlyBalance + monthlyBalance);

    months.push({
      year,
      month,
      label: `${MONTHS_SHORT[month]}/${year}`,
      monthFull: MONTHS_FULL[month],
      openingBalance,
      income,
      isIncomeEstimated: incomeInfo.isEstimated,
      fixedAmount,
      installmentsAmount,
      loansAmount,
      recordedVariableAmount,
      estimatedVariableApplied,
      isVariableEstimated,
      totalOutflows: monthOutflows,
      estimatedYield,
      investedPortfolioBase,
      monthlyBalance,
      endingBalance,
      status,
      endingCommitments,
    });
  }

  let lowest = months[0];
  for (const row of months) {
    if (row.endingBalance < lowest.endingBalance) {
      lowest = row;
    }
  }

  const lastRow = months[months.length - 1];

  return {
    months,
    lowestBalance: {
      amount: lowest?.endingBalance ?? safeInitialBalance,
      label: lowest?.label ?? '',
      year: lowest?.year ?? startYear,
      month: lowest?.month ?? startMonth,
    },
    finalBalance12m: {
      amount: lastRow?.endingBalance ?? safeInitialBalance,
      label: lastRow?.label ?? '',
    },
    totalEstimatedYield,
    totalIncome,
    totalOutflows,
    totalMonthlyBalance,
    hasEstimatedIncome,
    hasInvestments,
    negativeMonthsCount,
    tightMonthsCount,
  };
}
