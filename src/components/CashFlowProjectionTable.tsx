import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ChevronDown,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  CashFlowTrafficStatus,
  getCashFlowProjection,
} from '../utils/financeCalculations';
import {
  formatBRL,
  formatBRLCompact,
  parseMoneyInput,
} from '../utils/formatters';

const CASHFLOW_PREFS_KEY = 'couple_finance_cashflow_prefs_v1';

interface StoredCashFlowPrefs {
  initialBalanceInput: string;
  estimatedVariableInput: string;
  includeYieldInFreeBalance: boolean;
}

function loadCashFlowPrefs(): StoredCashFlowPrefs {
  try {
    const raw = localStorage.getItem(CASHFLOW_PREFS_KEY);
    if (!raw) {
      return {
        initialBalanceInput: '',
        estimatedVariableInput: '',
        includeYieldInFreeBalance: false,
      };
    }
    const parsed = JSON.parse(raw) as Partial<StoredCashFlowPrefs>;
    return {
      initialBalanceInput:
        typeof parsed.initialBalanceInput === 'string' ? parsed.initialBalanceInput : '',
      estimatedVariableInput:
        typeof parsed.estimatedVariableInput === 'string' ? parsed.estimatedVariableInput : '',
      includeYieldInFreeBalance: Boolean(parsed.includeYieldInFreeBalance),
    };
  } catch {
    return {
      initialBalanceInput: '',
      estimatedVariableInput: '',
      includeYieldInFreeBalance: false,
    };
  }
}

function parseSignedMoneyInput(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const isNegative = trimmed.startsWith('-');
  const unsigned = parseMoneyInput(trimmed.replace(/^-+/, ''));
  return isNegative ? -unsigned : unsigned;
}

function formatSignedBRL(value: number): string {
  if (value > 0) return `+${formatBRL(value)}`;
  if (value < 0) return `-${formatBRL(Math.abs(value))}`;
  return formatBRL(0);
}

function getStatusStyles(status: CashFlowTrafficStatus) {
  if (status === 'danger') {
    return {
      label: 'Negativo',
      rowBg:
        'bg-red-50/80 dark:bg-red-950/30 hover:bg-red-50 dark:hover:bg-red-950/45',
      cardBg: 'bg-red-50/75 dark:bg-red-950/25 border-red-200/90 dark:border-red-900/60',
      badge:
        'inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-100 dark:bg-red-950/80 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/70',
      valueText: 'text-red-700 dark:text-red-400',
    };
  }
  if (status === 'warning') {
    return {
      label: 'Apertado',
      rowBg:
        'bg-amber-50/70 dark:bg-amber-950/20 hover:bg-amber-50 dark:hover:bg-amber-950/35',
      cardBg:
        'bg-amber-50/65 dark:bg-amber-950/20 border-amber-200/90 dark:border-amber-900/50',
      badge:
        'inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70',
      valueText: 'text-amber-700 dark:text-amber-400',
    };
  }
  return {
    label: 'Saudável',
    rowBg: 'hover:bg-slate-50/90 dark:hover:bg-slate-800/40',
    cardBg: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800',
    badge:
      'inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-900/60',
    valueText: 'text-emerald-700 dark:text-emerald-400',
  };
}

export function CashFlowProjectionTable() {
  const {
    state,
    selectedYear,
    selectedMonth,
    personFilter,
    setSelectedYear,
    setSelectedMonth,
    setActiveSection,
  } = useFinance();

  const [prefs, setPrefs] = useState<StoredCashFlowPrefs>(() => loadCashFlowPrefs());
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      localStorage.setItem(CASHFLOW_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage quota errors
    }
  }, [prefs]);

  const initialBalance = useMemo(
    () => parseSignedMoneyInput(prefs.initialBalanceInput),
    [prefs.initialBalanceInput]
  );

  const estimatedVariableExpense = useMemo(
    () => parseMoneyInput(prefs.estimatedVariableInput),
    [prefs.estimatedVariableInput]
  );

  const projection = useMemo(
    () =>
      getCashFlowProjection(state, selectedYear, selectedMonth, personFilter, {
        initialBalance,
        estimatedVariableExpense,
        includeYieldInFreeBalance: prefs.includeYieldInFreeBalance,
        horizonMonths: 12,
      }),
    [
      state,
      selectedYear,
      selectedMonth,
      personFilter,
      initialBalance,
      estimatedVariableExpense,
      prefs.includeYieldInFreeBalance,
    ]
  );

  const firstMonth = projection.months[0];
  const lastMonth = projection.months[projection.months.length - 1];

  const toggleExpandMonth = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleOpenMonth = (year: number, month: number) => {
    setSelectedYear(year);
    setSelectedMonth(month);
    setActiveSection('monthly');
  };

  return (
    <div className="space-y-5">
      {/* 3 Compact Top Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        {/* Menor Saldo Projetado */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Menor Saldo Projetado
            </span>
            {projection.lowestBalance.amount < 0 ? (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-100 dark:bg-red-950/80 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/70">
                Negativo
              </span>
            ) : (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Positivo
              </span>
            )}
          </div>
          <div
            className={`text-xl sm:text-2xl font-bold font-mono tabular-nums mt-2 ${
              projection.lowestBalance.amount < 0
                ? 'text-red-600 dark:text-red-400'
                : projection.lowestBalance.amount > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {formatBRL(projection.lowestBalance.amount)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Ocorre em{' '}
            <strong className="font-mono text-slate-700 dark:text-slate-300">
              {projection.lowestBalance.label}
            </strong>
            {projection.negativeMonthsCount > 0 && (
              <span className="text-red-600 dark:text-red-400">
                {' '}
                · {projection.negativeMonthsCount}{' '}
                {projection.negativeMonthsCount === 1 ? 'mês no vermelho' : 'meses no vermelho'}
              </span>
            )}
          </div>
        </div>

        {/* Saldo ao Final de 12 Meses */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Saldo ao Final de 12 Meses
            </span>
            {projection.finalBalance12m.amount < 0 ? (
              <TrendingDown className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            ) : (
              <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            )}
          </div>
          <div
            className={`text-xl sm:text-2xl font-bold font-mono tabular-nums mt-2 ${
              projection.finalBalance12m.amount < 0
                ? 'text-red-600 dark:text-red-400'
                : projection.finalBalance12m.amount > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {formatBRL(projection.finalBalance12m.amount)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Acumulado projetado em{' '}
            <strong className="font-mono text-slate-700 dark:text-slate-300">
              {projection.finalBalance12m.label}
            </strong>
          </div>
        </div>

        {/* Total de Rendimentos Estimados */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Rendimentos Estimados (12m)
            </span>
            <span className="text-xs font-medium text-sky-700 dark:text-sky-400">
              Investimentos
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400 mt-2">
            +{formatBRL(projection.totalEstimatedYield)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {prefs.includeYieldInFreeBalance
              ? 'Somados ao saldo final livre'
              : 'Exibidos à parte (reinvestidos)'}
          </div>
        </div>
      </div>

      {/* Main Projection Container (Controls + Table / Mobile Expandable Cards) */}
      <section
        aria-label="Fluxo de Caixa Projetado de 12 meses"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
      >
        {/* Header + Quick Controls */}
        <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Fluxo de Caixa Projetado · 12 Meses
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                De {firstMonth?.label} até {lastMonth?.label} · Saldo final alimenta o mês
                seguinte automaticamente
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="text-red-600 dark:text-red-400 font-medium">Negativo (&lt; R$ 0)</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700 dark:text-amber-400 font-medium">
                Apertado (&lt; 10%)
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-medium">Saudável</span>
            </div>
          </div>

          {/* 3 Quick Controls (persisted locally in localStorage) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 pt-1">
            {/* Saldo Inicial em Conta */}
            <div>
              <label
                htmlFor="cf-initial-balance"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Saldo Inicial em Conta (R$)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                  R$
                </span>
                <input
                  id="cf-initial-balance"
                  type="text"
                  inputMode="decimal"
                  value={prefs.initialBalanceInput}
                  onChange={(e) =>
                    setPrefs((prev) => ({ ...prev, initialBalanceInput: e.target.value }))
                  }
                  placeholder="0,00"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg text-base font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Ponto de partida do caixa em {firstMonth?.label}
              </p>
            </div>

            {/* Gasto Variável Estimado */}
            <div>
              <label
                htmlFor="cf-estimated-variable"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Gasto Variável Estimado (R$/mês)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                  R$
                </span>
                <input
                  id="cf-estimated-variable"
                  type="text"
                  inputMode="decimal"
                  value={prefs.estimatedVariableInput}
                  onChange={(e) =>
                    setPrefs((prev) => ({
                      ...prev,
                      estimatedVariableInput: e.target.value,
                    }))
                  }
                  placeholder="Ex.: 1.200,00"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg text-base font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Aplicado aos meses sem gastos avulsos lançados
              </p>
            </div>

            {/* Switch: Somar rendimentos no saldo livre */}
            <div className="flex flex-col justify-between rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    Somar rendimentos no saldo livre
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {prefs.includeYieldInFreeBalance
                      ? 'Ligado: soma rendimentos mensais ao Saldo Final.'
                      : 'Desligado: Saldo Final reflete só caixa livre para contas.'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.includeYieldInFreeBalance}
                  aria-label="Somar rendimentos no saldo livre"
                  onClick={() =>
                    setPrefs((prev) => ({
                      ...prev,
                      includeYieldInFreeBalance: !prev.includeYieldInFreeBalance,
                    }))
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 ${
                    prefs.includeYieldInFreeBalance
                      ? 'bg-sky-600 dark:bg-sky-500'
                      : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                      prefs.includeYieldInFreeBalance ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* MOBILE VIEW (< 768px): Compact Expandable Monthly Cards */}
        <div className="md:hidden p-3 space-y-2.5 bg-slate-50/50 dark:bg-slate-950/30">
          {projection.months.map((row) => {
            const key = `${row.year}-${row.month}`;
            const expanded = Boolean(expandedKeys[key]);
            const styles = getStatusStyles(row.status);
            const balanceColor =
              row.monthlyBalance < 0
                ? 'text-red-700 dark:text-red-400'
                : row.status === 'warning'
                  ? 'text-amber-700 dark:text-amber-400'
                  : row.monthlyBalance > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-slate-300';

            return (
              <div
                key={key}
                className={`rounded-xl border overflow-hidden transition-colors ${styles.cardBg}`}
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => toggleExpandMonth(key)}
                  className="w-full text-left p-3.5 flex items-center justify-between gap-2.5 cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {row.label}
                      </span>
                      <span className={styles.badge}>{styles.label}</span>
                    </div>

                    {row.endingCommitments.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {row.endingCommitments.map((item) => (
                          <span
                            key={item.id}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/60 max-w-full truncate"
                          >
                            <ArrowDownRight className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate">Fim {item.description}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className={`text-[11px] font-mono tabular-nums font-medium ${balanceColor}`}>
                        Balanço {formatSignedBRL(row.monthlyBalance)}
                      </div>
                      <div
                        className={`text-sm font-mono tabular-nums font-bold ${
                          row.endingBalance < 0
                            ? 'text-red-700 dark:text-red-400'
                            : row.status === 'warning'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatBRL(row.endingBalance)}
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                        expanded ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>

                {expanded && (
                  <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/70 space-y-3">
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Saldo Inicial
                        </div>
                        <div className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                          {formatBRL(row.openingBalance)}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Entradas {row.isIncomeEstimated ? '(est.)' : ''}
                        </div>
                        <div className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                          +{formatBRL(row.income)}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Saídas Totais
                        </div>
                        <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          -{formatBRL(row.totalOutflows)}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Rendimentos
                        </div>
                        <div className="font-mono tabular-nums font-semibold text-sky-700 dark:text-sky-400 mt-0.5">
                          {row.estimatedYield > 0
                            ? `+${formatBRL(row.estimatedYield)}`
                            : '—'}
                        </div>
                      </div>
                    </div>

                    {/* Outflows Breakdown */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <span>Fixas {formatBRLCompact(row.fixedAmount)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Parc. {formatBRLCompact(row.installmentsAmount)}</span>
                      {row.loansAmount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Emprést. {formatBRLCompact(row.loansAmount)}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>
                        {row.isVariableEstimated
                          ? `Var. est. ${formatBRLCompact(row.estimatedVariableApplied)}`
                          : `Avulsos ${formatBRLCompact(row.recordedVariableAmount)}`}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenMonth(row.year, row.month)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      <span>Abrir {row.label} no Controle Mensal</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* DESKTOP & TABLET VIEW (>= 768px): Full Sticky-Header Table */}
        <div className="hidden md:block max-h-[580px] overflow-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
              <tr className="text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-5 whitespace-nowrap">Mês</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Saldo Inicial</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Entradas</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Saídas</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Rendimentos</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Balanço do Mês</th>
                <th className="py-3 px-5 text-right whitespace-nowrap">Saldo Final</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              {projection.months.map((row) => {
                const styles = getStatusStyles(row.status);
                const monthlyBalanceClass =
                  row.monthlyBalance < 0
                    ? 'text-red-700 dark:text-red-400'
                    : row.status === 'warning'
                      ? 'text-amber-700 dark:text-amber-400'
                      : row.monthlyBalance > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400';

                const endingBalanceClass =
                  row.endingBalance < 0
                    ? 'text-red-700 dark:text-red-400'
                    : row.status === 'warning'
                      ? 'text-amber-700 dark:text-amber-400'
                      : row.endingBalance > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-700 dark:text-slate-300';

                return (
                  <tr
                    key={`${row.year}-${row.month}`}
                    onClick={() => handleOpenMonth(row.year, row.month)}
                    className={`transition-colors cursor-pointer ${styles.rowBg}`}
                  >
                    {/* Mês + Semáforo + Etiquetas de Quitação */}
                    <td className="py-3.5 px-5 align-top">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {row.label}
                        </span>
                        <span className={styles.badge}>{styles.label}</span>
                      </div>

                      {row.endingCommitments.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {row.endingCommitments.map((item) => (
                            <span
                              key={item.id}
                              title={`Última parcela de ${item.description} (${formatBRL(item.monthlyAmount)}/mês)`}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/60 max-w-[200px] truncate"
                            >
                              <ArrowDownRight className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">Fim {item.description}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* Saldo Inicial */}
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap align-top">
                      {formatBRL(row.openingBalance)}
                    </td>

                    {/* Entradas */}
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap align-top">
                      <div className="text-slate-800 dark:text-slate-200">
                        {formatBRL(row.income)}
                      </div>
                      {row.isIncomeEstimated && row.income > 0 && (
                        <div className="text-[10px] font-sans text-slate-400">Estimada</div>
                      )}
                    </td>

                    {/* Saídas (com composição discreta) */}
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap align-top">
                      <div className="text-slate-800 dark:text-slate-200">
                        {formatBRL(row.totalOutflows)}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {row.isVariableEstimated
                          ? `Inclui ${formatBRLCompact(row.estimatedVariableApplied)} var.`
                          : row.fixedAmount + row.installmentsAmount + row.loansAmount > 0
                            ? `Comp. ${formatBRLCompact(
                                row.fixedAmount + row.installmentsAmount + row.loansAmount
                              )}`
                            : 'Sem saídas'}
                      </div>
                    </td>

                    {/* Rendimentos (Azul / Ciano) */}
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap align-top">
                      {row.estimatedYield > 0 ? (
                        <span className="font-medium text-sky-700 dark:text-sky-400">
                          +{formatBRL(row.estimatedYield)}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    {/* Balanço do Mês */}
                    <td
                      className={`py-3.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap align-top ${monthlyBalanceClass}`}
                    >
                      {formatSignedBRL(row.monthlyBalance)}
                    </td>

                    {/* Saldo Final (Acumulado) */}
                    <td
                      className={`py-3.5 px-5 text-right font-mono tabular-nums font-bold whitespace-nowrap align-top ${endingBalanceClass}`}
                    >
                      {formatBRL(row.endingBalance)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/60 font-semibold text-xs sm:text-sm">
                <td className="py-3.5 px-5 text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  Consolidado (12m)
                </td>
                <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {formatBRL(initialBalance)}
                </td>
                <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  {formatBRL(projection.totalIncome)}
                </td>
                <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  {formatBRL(projection.totalOutflows)}
                </td>
                <td className="py-3.5 px-3 text-right font-mono tabular-nums text-sky-700 dark:text-sky-400 whitespace-nowrap">
                  +{formatBRL(projection.totalEstimatedYield)}
                </td>
                <td
                  className={`py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                    projection.totalMonthlyBalance < 0
                      ? 'text-red-700 dark:text-red-400'
                      : projection.totalMonthlyBalance > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {formatSignedBRL(projection.totalMonthlyBalance)}
                </td>
                <td
                  className={`py-3.5 px-5 text-right font-mono tabular-nums whitespace-nowrap ${
                    projection.finalBalance12m.amount < 0
                      ? 'text-red-700 dark:text-red-400'
                      : projection.finalBalance12m.amount > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {formatBRL(projection.finalBalance12m.amount)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Footnotes */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
          <div>
            Rendimentos estimados sobre os aportes cadastrados em Investimentos (Emergência
            0,80%/mês · Renda Fixa 0,85%/mês · Renda Variável 0,70%/mês).
          </div>
          {projection.hasEstimatedIncome && (
            <div>
              Meses futuros sem receitas cadastradas utilizam a renda mensal mais recente como
              estimativa. Clique em qualquer mês para abrir o detalhe mensal.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
