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
  ArrowUpRight,
  CreditCard as CreditCardIcon,
  Pencil,
  PieChart as PieChartIcon,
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
    <div className="space-y-6">
      {/* Header Row: Month Label + Person Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {MONTHS_FULL[selectedMonth]} de {selectedYear}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {periodContextLabel}
          </p>
        </div>
        <PersonFilterBar />
      </div>

      {/* 4 KPI Cards */}
      <section aria-label="Indicadores do mês" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Total de Entradas */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total de Entradas
            </span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
            {formatBRL(summary.totalIncome)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            Receitas e recebimentos do mês
          </div>
        </div>

        {/* Total de Gastos */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total de Gastos
            </span>
            <ArrowUpRight className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
            {formatBRL(summary.totalExpenses)}
          </div>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-2">
            <span>Fixos {formatBRLCompact(summary.fixedExpenses)}</span>
            <span aria-hidden="true">·</span>
            <span>Débito {formatBRLCompact(summary.debitExpenses)}</span>
            <span aria-hidden="true">·</span>
            <span>Crédito {formatBRLCompact(summary.creditExpenses)}</span>
          </div>
        </div>

        {/* Total Investido */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Investido
            </span>
            <PieChartIcon className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
            {formatBRL(summary.totalInvested)}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-2">
            {summary.goalContributions > 0
              ? `Aportes ${formatBRLCompact(summary.investmentsDirect)} · Metas ${formatBRLCompact(summary.goalContributions)}`
              : 'Aportes em reservas e metas'}
          </div>
        </div>

        {/* Saldo Livre */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Saldo Livre
            </span>
            <span
              className={`text-xs font-medium ${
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
            className={`text-2xl font-bold font-mono tabular-nums mt-2 ${
              summary.freeBalance < 0
                ? 'text-red-600 dark:text-red-400'
                : summary.freeBalance > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {formatBRL(summary.freeBalance)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            Entradas menos gastos e investimentos
          </div>
        </div>
      </section>

      {/* Internal Month Sub-tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-6 overflow-x-auto no-scrollbar" role="tablist">
          {SUB_TABS.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`pb-3 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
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

      {/* Sub-tab 1: Resumo & Gráficos */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Orçado x Gasto por Categoria */}
          <div className="lg:col-span-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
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
                description="Clique em + Novo Lançamento para registrar suas despesas ou defina tetos mensais por categoria nas Configurações."
                actionLabel="Novo Lançamento"
                onAction={() => openNewTransactionModal('debit')}
              />
            ) : (
              <div className="space-y-6">
                {/* Horizontal Recharts BarChart */}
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
                        width={124}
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
          <div className="lg:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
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
        </div>
      )}

      {/* Sub-tab 2: Contas a Pagar */}
      {subTab === 'bills' && <BillsChecklistPanel compact />}

      {/* Sub-tab 3: Todos os Lançamentos */}
      {subTab === 'transactions' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por descrição, categoria, cartão ou parcela..."
                className="w-full pl-10 pr-4 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
              />
            </div>

            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as 'all' | TransactionType)}
              aria-label="Filtrar por tipo"
              className="px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-600"
            >
              <option value="all">Todos os tipos</option>
              <option value="income">Entradas</option>
              <option value="debit">Débito / Pix</option>
              <option value="credit">Cartão de Crédito</option>
              <option value="fixed">Contas Fixas</option>
            </select>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              aria-label="Filtrar por categoria"
              className="px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-600"
            >
              <option value="all">Todas as categorias</option>
              {state.categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          {/* Transactions Table / List */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            {monthTxs.length === 0 ? (
              <EmptyState
                icon={<Receipt className="w-5 h-5" />}
                title={`Nenhum lançamento em ${MONTHS_FULL[selectedMonth]}`}
                description="Adicione entradas, despesas no débito/Pix, compras parceladas no cartão ou contas fixas."
                actionLabel="Novo Lançamento"
                onAction={() => openNewTransactionModal('debit')}
              />
            ) : filteredTxs.length === 0 ? (
              <div className="py-12 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
                Nenhum lançamento encontrado com os filtros aplicados.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                      <th className="py-3 px-4">Data</th>
                      <th className="py-3 px-4">Descrição</th>
                      <th className="py-3 px-4 hidden md:table-cell">Categoria</th>
                      <th className="py-3 px-4 hidden sm:table-cell">Pagamento / Origem</th>
                      <th className="py-3 px-4 hidden lg:table-cell">Pessoa</th>
                      <th className="py-3 px-4 text-right">Valor</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {filteredTxs.map((tx) => {
                      const isIncome = tx.type === 'income';
                      const catName = tx.categoryId
                        ? categoryMap.get(tx.categoryId) || 'Sem categoria'
                        : 'Receita';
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
                          <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {formatDateBR(tx.date)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                              {tx.type === 'credit' && (
                                <CreditCardIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                              {tx.type === 'fixed' && (
                                <Repeat className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                              <span className="truncate max-w-[220px] sm:max-w-xs">
                                {tx.description}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                              {tx.installmentLabel && (
                                <span className="font-mono text-teal-700 dark:text-teal-400 font-medium">
                                  Parcela {tx.installmentLabel}
                                </span>
                              )}
                              {tx.installmentLabel && <span aria-hidden="true">·</span>}
                              <span className="md:hidden">{catName}</span>
                              <span className="md:hidden" aria-hidden="true">
                                ·
                              </span>
                              <span className="lg:hidden">
                                {getPersonLabel(tx.personId, state.profiles)}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 hidden md:table-cell whitespace-nowrap">
                            {catName}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 hidden sm:table-cell whitespace-nowrap">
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
