import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CreditCard as CreditCardIcon,
  Landmark,
  Pencil,
  PieChart as PieChartIcon,
  Radar,
  Receipt,
  Repeat,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { EditScope, MonthlySubTab, Transaction, TransactionType } from '../types/finance';
import {
  getBudgetVsActualByCategory,
  getCardInvoiceKey,
  getCashReliefRadar,
  getLoanRemainingSummary,
  getMonthlySummary,
  getMonthTransactions,
  getPaymentMethodBreakdown,
} from '../utils/financeCalculations';
import {
  formatBRL,
  formatBRLCompact,
  formatDateBR,
  getInitialReferenceMonthYear,
  getPersonLabel,
  MONTHS_FULL,
} from '../utils/formatters';
import { isLinkedSeriesTransaction } from '../utils/installmentEngine';
import { BillsChecklistPanel } from '../components/BillsChecklistPanel';
import { EmptyState } from '../components/EmptyState';
import { PersonFilterBar } from '../components/PersonFilterBar';
import { ConfirmModal, ScopeConfirmModal } from '../components/ScopeConfirmModal';

const SUB_TABS: Array<{ id: MonthlySubTab; label: string }> = [
  { id: 'overview', label: 'Resumo & Gráficos' },
  { id: 'bills', label: 'Contas a Pagar' },
  { id: 'transactions', label: 'Todos os Lançamentos' },
];

const TYPE_LABEL: Record<TransactionType, string> = {
  income: 'Entrada',
  debit: 'Débito / Pix',
  credit: 'Cartão de Crédito',
  fixed: 'Conta Fixa',
  loan: 'Empréstimo',
};

export function MonthlyView() {
  const {
    state,
    selectedYear,
    selectedMonth,
    personFilter,
    setActiveSection,
    openNewTransactionModal,
    openEditTransactionModal,
    deleteTransaction,
    toggleTransactionPaid,
    toggleCardInvoicePaid,
  } = useFinance();

  const [subTab, setSubTab] = useState<MonthlySubTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | TransactionType>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);

  const summary = useMemo(
    () => getMonthlySummary(state, selectedYear, selectedMonth, personFilter),
    [state, selectedYear, selectedMonth, personFilter]
  );

  const budgetRows = useMemo(
    () => getBudgetVsActualByCategory(state, selectedYear, selectedMonth, personFilter),
    [state, selectedYear, selectedMonth, personFilter]
  );

  const paymentSlices = useMemo(
    () => getPaymentMethodBreakdown(state, selectedYear, selectedMonth, personFilter),
    [state, selectedYear, selectedMonth, personFilter]
  );

  const monthTxs = useMemo(
    () => getMonthTransactions(state, selectedYear, selectedMonth, personFilter),
    [state, selectedYear, selectedMonth, personFilter]
  );

  const radarPreview = useMemo(
    () => getCashReliefRadar(state, selectedYear, selectedMonth, personFilter, 6),
    [state, selectedYear, selectedMonth, personFilter]
  );

  const categoryMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c.name])),
    [state.categories]
  );
  const cardMap = useMemo(
    () => new Map(state.cards.map((c) => [c.id, c.name])),
    [state.cards]
  );

  const filteredTxs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthTxs
      .filter((t) => {
        if (filterType !== 'all' && t.type !== filterType) return false;
        if (filterCategory !== 'all' && t.categoryId !== filterCategory) return false;
        if (q) {
          const catName = t.categoryId ? categoryMap.get(t.categoryId)?.toLowerCase() || '' : '';
          const cardName = t.cardId ? cardMap.get(t.cardId)?.toLowerCase() || '' : '';
          const match =
            t.description.toLowerCase().includes(q) ||
            catName.includes(q) ||
            cardName.includes(q) ||
            TYPE_LABEL[t.type].toLowerCase().includes(q) ||
            (t.installmentLabel && t.installmentLabel.includes(q));
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [monthTxs, searchQuery, filterType, filterCategory, categoryMap, cardMap]);

  const isDark = state.theme === 'dark';
  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const axisTickColor = isDark ? '#94A3B8' : '#64748B';

  const isDeleteLinked = Boolean(
    deleteTarget && isLinkedSeriesTransaction(deleteTarget, state.transactions)
  );

  const handleConfirmDeleteScope = (scope: EditScope) => {
    if (!deleteTarget) return;
    deleteTransaction(deleteTarget.id, scope);
    setDeleteTarget(null);
  };

  const getTxPaidState = (tx: Transaction): { canToggle: boolean; isPaid: boolean; label: string } => {
    if (tx.type === 'income') {
      return { canToggle: false, isPaid: true, label: 'Recebido' };
    }
    if (tx.type === 'credit' || (tx.type === 'fixed' && tx.paymentMethod === 'credit')) {
      const invoiceKey = tx.cardId
        ? getCardInvoiceKey(tx.cardId, tx.billingYear, tx.billingMonth)
        : '';
      const paid = invoiceKey ? Boolean(state.cardInvoicePayments[invoiceKey]) : false;
      return {
        canToggle: Boolean(invoiceKey),
        isPaid: paid,
        label: paid ? 'Fatura paga' : 'Fatura aberta',
      };
    }
    if (tx.type === 'debit') {
      const paid = tx.isPaid !== false;
      return {
        canToggle: true,
        isPaid: paid,
        label: paid ? 'Pago' : 'Pendente',
      };
    }
    // fixed (debit) & loan
    const paid = Boolean(tx.isPaid);
    return {
      canToggle: true,
      isPaid: paid,
      label: paid ? 'Pago' : 'Pendente',
    };
  };

  const handleQuickTogglePaid = (tx: Transaction) => {
    if (tx.type === 'income') return;
    if (tx.type === 'credit' || (tx.type === 'fixed' && tx.paymentMethod === 'credit')) {
      if (tx.cardId) {
        toggleCardInvoicePaid(getCardInvoiceKey(tx.cardId, tx.billingYear, tx.billingMonth));
      }
      return;
    }
    toggleTransactionPaid(tx.id);
  };

  const statusBarColor = (status: string) => {
    if (status === 'exceeded') return '#DC2626';
    if (status === 'warning') return '#D97706';
    if (status === 'ok') return '#16A34A';
    return '#0D9488';
  };

  const statusTextInfo = (status: string, pct: number) => {
    if (status === 'exceeded') {
      return {
        label: `Acima do teto (${pct.toFixed(0)}%)`,
        className: 'text-red-600 dark:text-red-400',
      };
    }
    if (status === 'warning') {
      return {
        label: `Atenção (${pct.toFixed(0)}%)`,
        className: 'text-amber-600 dark:text-amber-400',
      };
    }
    if (status === 'ok') {
      return {
        label: `Dentro do teto (${pct.toFixed(0)}%)`,
        className: 'text-emerald-600 dark:text-emerald-400',
      };
    }
    return {
      label: 'Sem teto definido',
      className: 'text-slate-500 dark:text-slate-400',
    };
  };

  const nextMonthRef = useMemo(() => getInitialReferenceMonthYear('next_month'), []);
  const currentMonthRef = useMemo(() => getInitialReferenceMonthYear('current_month'), []);

  const periodContextLabel =
    selectedYear === nextMonthRef.year && selectedMonth === nextMonthRef.month
      ? 'Planejamento (próximo mês) · Resumo atualizado em tempo real'
      : selectedYear === currentMonthRef.year && selectedMonth === currentMonthRef.month
        ? 'Mês atual · Resumo atualizado em tempo real'
        : 'Resumo financeiro atualizado em tempo real';

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header Row: Month Label + Person Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <div>
          <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {MONTHS_FULL[selectedMonth]} de {selectedYear}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {periodContextLabel}
          </p>
        </div>
        <PersonFilterBar />
      </div>

      {/* 4 KPI Cards — Compact 2x2 on Mobile, 2-col on Tablet, 4-col on Desktop */}
      <section
        aria-label="Indicadores do mês"
        className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4"
      >
        {/* Total de Entradas */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              Entradas
            </span>
            <ArrowDownLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="text-base sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1.5 sm:mt-2 truncate">
            {formatBRL(summary.totalIncome)}
          </div>
          <div className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-2">
            Receitas e recebimentos do mês
          </div>
        </div>

        {/* Total de Gastos */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              Gastos
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 shrink-0" />
          </div>
          <div className="text-base sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1.5 sm:mt-2 truncate">
            {formatBRL(summary.totalExpenses)}
          </div>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1.5 sm:mt-2">
            <span>Fixos {formatBRLCompact(summary.fixedExpenses)}</span>
            {summary.loanExpenses > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>Emprést. {formatBRLCompact(summary.loanExpenses)}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>Déb. {formatBRLCompact(summary.debitExpenses)}</span>
            <span aria-hidden="true">·</span>
            <span>Créd. {formatBRLCompact(summary.creditExpenses)}</span>
          </div>
        </div>

        {/* Total Investido */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              Investido
            </span>
            <PieChartIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-600 dark:text-teal-400 shrink-0" />
          </div>
          <div className="text-base sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1.5 sm:mt-2 truncate">
            {formatBRL(summary.totalInvested)}
          </div>
          <div className="hidden sm:block text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-2">
            {summary.goalContributions > 0
              ? `Aportes ${formatBRLCompact(summary.investmentsDirect)} · Metas ${formatBRLCompact(summary.goalContributions)}`
              : 'Aportes em reservas e metas'}
          </div>
        </div>

        {/* Saldo Livre */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              Saldo Livre
            </span>
            <span
              className={`text-[11px] sm:text-xs font-medium shrink-0 ${
                summary.freeBalance < 0
                  ? 'text-red-600 dark:text-red-400'
                  : summary.freeBalance > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {summary.freeBalance < 0
                ? 'Negativo'
                : summary.freeBalance > 0
                  ? 'Positivo'
                  : 'Zerado'}
            </span>
          </div>
          <div
            className={`text-base sm:text-2xl font-bold font-mono tabular-nums mt-1.5 sm:mt-2 truncate ${
              summary.freeBalance < 0
                ? 'text-red-600 dark:text-red-400'
                : summary.freeBalance > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {formatBRL(summary.freeBalance)}
          </div>
          <div className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-2">
            Entradas menos gastos e investimentos
          </div>
        </div>
      </section>

      {/* Internal Month Sub-tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar" role="tablist">
          {SUB_TABS.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`pb-2.5 sm:pb-3 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-teal-700 dark:border-teal-500 text-teal-800 dark:text-teal-300'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-tab 1: Resumo & Gráficos (2-col on Tablet, 12-col split on Desktop) */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          {/* Left: Orçado x Gasto por Categoria */}
          <div className="md:col-span-1 lg:col-span-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Orçado × Gasto por Categoria
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Verde até 79% · Amarelo de 80% a 99% · Vermelho a partir de 100%
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('settings')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                Definir tetos mensais
              </button>
            </div>

            {budgetRows.length === 0 ? (
              <EmptyState
                icon={<SlidersHorizontal className="w-5 h-5" />}
                title={`Nenhum gasto lançado em ${MONTHS_FULL[selectedMonth]}`}
                description="Clique no botão + para registrar suas despesas ou defina tetos mensais por categoria nas Configurações."
                actionLabel="Novo Lançamento"
                onAction={() => openNewTransactionModal('debit')}
              />
            ) : (
              <div className="space-y-6">
                <div style={{ height: Math.max(220, budgetRows.length * 46) }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={budgetRows}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                      barGap={4}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        horizontal={false}
                        stroke={gridStroke}
                      />
                      <XAxis
                        type="number"
                        tickFormatter={(v) => formatBRLCompact(Number(v))}
                        tick={{ fontSize: 11, fill: axisTickColor }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="categoryName"
                        width={116}
                        tick={{ fontSize: 12, fill: axisTickColor }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)' }}
                        contentStyle={{
                          backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                          borderColor: isDark ? '#1E293B' : '#E2E8F0',
                          borderRadius: '10px',
                          fontSize: '12px',
                        }}
                        formatter={(value: unknown, name: unknown) => [
                          formatBRL(Number(value) || 0),
                          name === 'budgeted' ? 'Orçado' : 'Gasto',
                        ]}
                      />
                      <Bar
                        dataKey="budgeted"
                        name="budgeted"
                        fill={isDark ? '#334155' : '#CBD5E1'}
                        radius={[0, 4, 4, 0]}
                        barSize={12}
                      />
                      <Bar dataKey="spent" name="spent" radius={[0, 4, 4, 0]} barSize={14}>
                        {budgetRows.map((entry) => (
                          <Cell
                            key={entry.categoryId}
                            fill={statusBarColor(entry.status)}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Detailed Category Status Breakdown */}
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-200 dark:border-slate-800 pt-2">
                  {budgetRows.map((row) => {
                    const st = statusTextInfo(row.status, row.percentage);
                    return (
                      <div
                        key={row.categoryId}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {row.categoryName}
                        </div>
                        <div className="flex items-center gap-3 font-mono tabular-nums">
                          <span className="text-slate-900 dark:text-slate-100 font-semibold">
                            {formatBRL(row.spent)}
                          </span>
                          {row.budgeted > 0 && (
                            <span className="text-slate-400">
                              / {formatBRL(row.budgeted)}
                            </span>
                          )}
                          <span className={`font-sans font-medium ${st.className}`}>
                            {st.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right: Forma de Pagamento (Donut) */}
          <div className="md:col-span-1 lg:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Forma de Pagamento
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-5">
              Débito / Pix vs. Cartão de Crédito
            </p>

            {paymentSlices.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                Sem gastos registrados em {MONTHS_FULL[selectedMonth]}.
              </div>
            ) : (
              <div className="space-y-5">
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={paymentSlices}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={82}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {paymentSlices.map((slice) => (
                          <Cell key={slice.key} fill={slice.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                          borderColor: isDark ? '#1E293B' : '#E2E8F0',
                          borderRadius: '10px',
                          fontSize: '12px',
                        }}
                        formatter={(val: unknown) => formatBRL(Number(val) || 0)}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                  {paymentSlices.map((slice) => (
                    <div
                      key={slice.key}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="text-slate-700 dark:text-slate-300 text-xs font-medium">
                          {slice.name}
                        </span>
                      </div>
                      <div className="text-right font-mono tabular-nums text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatBRL(slice.value)}
                        </span>
                        <span className="text-slate-400 ml-2">
                          {slice.percentage.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Full-Width Compact Card: Radar de Alívio & Comprometimento */}
          {(() => {
            const currentMonthRadar = radarPreview.months[0];
            const pct = currentMonthRadar?.commitmentPercent ?? null;
            const statusLabel =
              pct === null
                ? 'Sem renda cadastrada'
                : pct >= 70
                  ? 'Comprometimento alto'
                  : pct >= 50
                    ? 'Comprometimento moderado'
                    : 'Comprometimento controlado';
            const statusColor =
              pct === null
                ? 'text-slate-500 dark:text-slate-400'
                : pct >= 70
                  ? 'text-red-600 dark:text-red-400'
                  : pct >= 50
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400';

            return (
              <div className="md:col-span-2 lg:col-span-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <Radar className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Radar de Alívio & Comprometimento
                    </h3>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                      ·
                    </span>
                    <span className={`text-xs font-medium ${statusColor}`}>{statusLabel}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <span>
                      Comprometido neste mês:{' '}
                      <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatBRL(currentMonthRadar?.committedAmount ?? 0)}
                      </strong>
                      {pct !== null && (
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {' '}
                          ({pct.toFixed(1)}% da renda)
                        </span>
                      )}
                    </span>

                    {radarPreview.nextReliefEvent ? (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Próximo alívio em{' '}
                          <span className="font-mono">
                            {radarPreview.nextReliefEvent.reliefLabel}
                          </span>
                          : libera{' '}
                          <span className="font-mono tabular-nums">
                            +{formatBRL(radarPreview.nextReliefEvent.monthlyAmount)}/mês
                          </span>{' '}
                          (fim de {radarPreview.nextReliefEvent.description})
                        </span>
                      </>
                    ) : (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          Nenhuma parcela ou empréstimo ativo no momento
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveSection('annual')}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/70 hover:bg-teal-100 dark:hover:bg-teal-950/70 transition-colors shrink-0 cursor-pointer"
                >
                  <span>Ver projeção 6–12 meses</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })()}
        </div>
      )}

      {/* Sub-tab 2: Contas a Pagar */}
      {subTab === 'bills' && <BillsChecklistPanel compact />}

      {/* Sub-tab 3: Todos os Lançamentos */}
      {subTab === 'transactions' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por descrição, categoria, cartão ou parcela..."
                className="w-full pl-10 pr-4 py-2.5 rounded-lg text-base sm:text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
              />
            </div>

            <div className="grid grid-cols-2 sm:flex gap-2.5 sm:gap-3">
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as 'all' | TransactionType)}
                aria-label="Filtrar por tipo"
                className="px-3 py-2.5 rounded-lg text-base sm:text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-600"
              >
                <option value="all">Todos os tipos</option>
                <option value="income">Entradas</option>
                <option value="debit">Débito / Pix</option>
                <option value="credit">Cartão de Crédito</option>
                <option value="fixed">Contas Fixas</option>
                <option value="loan">Empréstimos</option>
              </select>

              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                aria-label="Filtrar por categoria"
                className="px-3 py-2.5 rounded-lg text-base sm:text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-600"
              >
                <option value="all">Todas categorias</option>
                {state.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Transactions List (Mobile Cards + Desktop Table) */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            {monthTxs.length === 0 ? (
              <EmptyState
                icon={<Receipt className="w-5 h-5" />}
                title={`Nenhum lançamento em ${MONTHS_FULL[selectedMonth]}`}
                description="Adicione entradas, despesas no débito/Pix, compras parceladas, contas fixas ou empréstimos."
                actionLabel="Novo Lançamento"
                onAction={() => openNewTransactionModal('debit')}
              />
            ) : filteredTxs.length === 0 ? (
              <div className="py-12 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
                Nenhum lançamento encontrado com os filtros aplicados.
              </div>
            ) : (
              <>
                {/* Mobile Native Touch List (< 768px) */}
                <ul className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredTxs.map((tx) => {
                    const isIncome = tx.type === 'income';
                    const isLoan = tx.type === 'loan';
                    const paidInfo = getTxPaidState(tx);
                    const loanSummary = isLoan ? getLoanRemainingSummary(state, tx) : null;
                    const catName = tx.categoryId
                      ? categoryMap.get(tx.categoryId) || 'Sem categoria'
                      : isIncome
                        ? 'Receita'
                        : isLoan
                          ? 'Empréstimo'
                          : 'Sem categoria';
                    const origin =
                      tx.type === 'credit' ||
                      (tx.type === 'fixed' && tx.paymentMethod === 'credit')
                        ? cardMap.get(tx.cardId || '') || 'Cartão de Crédito'
                        : TYPE_LABEL[tx.type];

                    return (
                      <li
                        key={tx.id}
                        className={`px-3.5 py-3 flex items-center gap-2.5 transition-colors ${
                          paidInfo.canToggle && paidInfo.isPaid && (tx.type === 'fixed' || tx.type === 'loan')
                            ? 'bg-emerald-50/50 dark:bg-emerald-950/15'
                            : ''
                        }`}
                      >
                        {/* 1-Tap Paid Checkbox */}
                        {paidInfo.canToggle ? (
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={paidInfo.isPaid}
                            aria-label={`Alternar pago para ${tx.description}`}
                            onClick={() => handleQuickTogglePaid(tx)}
                            className="w-9 h-9 -ml-1 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <span
                              className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${
                                paidInfo.isPaid
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {paidInfo.isPaid && <Check className="w-3 h-3 stroke-[2.5]" />}
                            </span>
                          </button>
                        ) : (
                          <div className="w-7 h-7 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isLoan && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/70">
                                <Landmark className="w-2.5 h-2.5" />
                                Empréstimo
                              </span>
                            )}
                            <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {tx.description}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            <span className="font-mono">{formatDateBR(tx.date)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{catName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{origin}</span>
                            <span aria-hidden="true">·</span>
                            <span>{getPersonLabel(tx.personId, state.profiles)}</span>
                          </div>

                          {tx.installmentLabel && (
                            <div className="text-[11px] font-mono mt-0.5 text-teal-700 dark:text-teal-400">
                              Parcela {tx.installmentLabel}
                              {loanSummary && loanSummary.remainingInstallments > 0
                                ? ` · Restante ${formatBRL(loanSummary.remainingTotalAmount)}`
                                : ''}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <div
                            className={`text-sm font-mono tabular-nums font-semibold ${
                              isIncome
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {isIncome ? '+ ' : '- '}
                            {formatBRL(tx.amount)}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditTransactionModal(tx)}
                              aria-label={`Editar ${tx.description}`}
                              className="p-1.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(tx)}
                              aria-label={`Excluir ${tx.description}`}
                              className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {/* Tablet & Desktop Table (>= 768px) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                        <th className="py-3 px-4 w-12 text-center">Pago</th>
                        <th className="py-3 px-4">Data</th>
                        <th className="py-3 px-4">Descrição</th>
                        <th className="py-3 px-4">Categoria</th>
                        <th className="py-3 px-4">Pagamento / Origem</th>
                        <th className="py-3 px-4 hidden lg:table-cell">Pessoa</th>
                        <th className="py-3 px-4 text-right">Valor</th>
                        <th className="py-3 px-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                      {filteredTxs.map((tx) => {
                        const isIncome = tx.type === 'income';
                        const isLoan = tx.type === 'loan';
                        const paidInfo = getTxPaidState(tx);
                        const loanSummary = isLoan ? getLoanRemainingSummary(state, tx) : null;
                        const catName = tx.categoryId
                          ? categoryMap.get(tx.categoryId) || 'Sem categoria'
                          : isIncome
                            ? 'Receita'
                            : isLoan
                              ? 'Empréstimo'
                              : 'Sem categoria';
                        const origin =
                          tx.type === 'credit' ||
                          (tx.type === 'fixed' && tx.paymentMethod === 'credit')
                            ? cardMap.get(tx.cardId || '') || 'Cartão de Crédito'
                            : TYPE_LABEL[tx.type];

                        return (
                          <tr
                            key={tx.id}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="py-3 px-4 text-center">
                              {paidInfo.canToggle ? (
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={paidInfo.isPaid}
                                  title={paidInfo.label}
                                  aria-label={`${paidInfo.label}: ${tx.description}`}
                                  onClick={() => handleQuickTogglePaid(tx)}
                                  className="inline-flex items-center justify-center w-6 h-6 cursor-pointer"
                                >
                                  <span
                                    className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${
                                      paidInfo.isPaid
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 hover:border-teal-600'
                                    }`}
                                  >
                                    {paidInfo.isPaid && (
                                      <Check className="w-3 h-3 stroke-[2.5]" />
                                    )}
                                  </span>
                                </button>
                              ) : (
                                <span className="text-xs text-emerald-600 dark:text-emerald-400">
                                  —
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {formatDateBR(tx.date)}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
                                {tx.type === 'credit' && (
                                  <CreditCardIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                )}
                                {tx.type === 'fixed' && (
                                  <Repeat className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                )}
                                {isLoan && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/70 shrink-0">
                                    <Landmark className="w-3 h-3" />
                                    Empréstimo
                                  </span>
                                )}
                                <span className="truncate max-w-[220px] xl:max-w-xs">
                                  {tx.description}
                                </span>
                              </div>
                              {tx.installmentLabel && (
                                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                                  <span
                                    className={`font-mono font-medium ${
                                      isLoan
                                        ? 'text-indigo-700 dark:text-indigo-300'
                                        : 'text-teal-700 dark:text-teal-400'
                                    }`}
                                  >
                                    Parcela {tx.installmentLabel}
                                  </span>
                                  {loanSummary && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono text-[11px]">
                                        {loanSummary.remainingInstallments > 0
                                          ? `Faltam ${loanSummary.remainingInstallments} · Restante ${formatBRL(loanSummary.remainingTotalAmount)}`
                                          : 'Quitado'}
                                      </span>
                                    </>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {catName}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {origin}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 hidden lg:table-cell whitespace-nowrap">
                              {getPersonLabel(tx.personId, state.profiles)}
                            </td>
                            <td
                              className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                                isIncome
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {isIncome ? '+ ' : '- '}
                              {formatBRL(tx.amount)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditTransactionModal(tx)}
                                  aria-label={`Editar ${tx.description}`}
                                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(tx)}
                                  aria-label={`Excluir ${tx.description}`}
                                  className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Delete Modals */}
      <ScopeConfirmModal
        isOpen={Boolean(deleteTarget && isDeleteLinked)}
        mode="delete"
        kind={deleteTarget?.installmentGroupId ? 'installment' : 'recurring'}
        itemTitle={deleteTarget?.description || ''}
        onSelect={handleConfirmDeleteScope}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget && !isDeleteLinked)}
        title="Excluir lançamento"
        description={`Tem certeza que deseja excluir "${deleteTarget?.description}" no valor de ${formatBRL(deleteTarget?.amount || 0)}?`}
        confirmLabel="Excluir"
        danger
        onConfirm={() => {
          if (deleteTarget) deleteTransaction(deleteTarget.id, 'single');
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
