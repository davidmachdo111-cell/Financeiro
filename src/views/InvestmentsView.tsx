import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PiggyBank, Plus, Trash2, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Investment, InvestmentCategory, PersonId } from '../types/finance';
import { getInvestmentsSummary, matchesPersonFilter } from '../utils/financeCalculations';
import {
  buildDateISO,
  formatBRL,
  formatBRLCompact,
  formatDateBR,
  getPersonLabel,
  INVESTMENT_CATEGORY_LABELS,
  MONTHS_FULL,
  MONTHS_SHORT,
  parseMoneyInput,
} from '../utils/formatters';
import { EmptyState } from '../components/EmptyState';
import { PersonFilterBar } from '../components/PersonFilterBar';
import { ConfirmModal } from '../components/ScopeConfirmModal';

export function InvestmentsView() {
  const {
    state,
    selectedYear,
    selectedMonth,
    personFilter,
    deviceOwner,
    syncStatus,
    addInvestment,
    deleteInvestment,
  } = useFinance();

  const [modalOpen, setModalOpen] = useState(false);
  const [category, setCategory] = useState<InvestmentCategory>('emergencia');
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [month, setMonth] = useState<number>(selectedMonth);
  const [year, setYear] = useState<number>(selectedYear);
  const [personId, setPersonId] = useState<PersonId>('casal');
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Investment | null>(null);

  const summary = useMemo(
    () => getInvestmentsSummary(state, selectedYear, personFilter),
    [state, selectedYear, personFilter]
  );

  const yearInvestments = useMemo(
    () =>
      state.investments
        .filter(
          (inv) =>
            inv.year === selectedYear && matchesPersonFilter(inv.personId, personFilter)
        )
        .sort((a, b) => b.month - a.month || b.date.localeCompare(a.date)),
    [state.investments, selectedYear, personFilter]
  );

  const isDark = state.theme === 'dark';
  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const axisTickColor = isDark ? '#94A3B8' : '#64748B';

  const davidName = state.profiles.find((p) => p.id === 'david')?.name || 'David';
  const anaName = state.profiles.find((p) => p.id === 'ana')?.name || 'Ana';

  const openModal = () => {
    setCategory('emergencia');
    setDescription('');
    setAmountInput('');
    setMonth(selectedMonth);
    setYear(selectedYear);
    setPersonId(personFilter === 'all' ? (deviceOwner ?? 'casal') : personFilter);
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (syncStatus === 'syncing') return;
    const numericAmount = parseMoneyInput(amountInput);
    if (!description.trim()) {
      setError('Informe uma descrição para o aporte (ex.: Tesouro Selic, CDB Liquidez).');
      return;
    }
    if (numericAmount <= 0) {
      setError('Informe um valor válido maior que zero.');
      return;
    }

    addInvestment({
      category,
      description: description.trim(),
      amount: numericAmount,
      date: buildDateISO(year, month, new Date().getDate()),
      month,
      year,
      personId,
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Investimentos & Reservas
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Controle de aportes mensais e evolução patrimonial em {selectedYear}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <PersonFilterBar />
          <button
            type="button"
            onClick={openModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Aporte</span>
          </button>
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Acumulado
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400 mt-2">
            {formatBRL(summary.totalAccumulated)}
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1.5">
            Em {selectedYear}: {formatBRL(summary.yearTotal)}
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Reserva de Emergência
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
            {formatBRL(summary.byCategory.emergencia)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Liquidez imediata
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Renda Fixa
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
            {formatBRL(summary.byCategory.renda_fixa)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            CDB, Tesouro, LCI/LCA
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Renda Variável
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-2">
            {formatBRL(summary.byCategory.renda_variavel)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Ações, FIIs, ETFs
          </div>
        </div>
      </div>

      {/* Evolution Chart */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="mb-5">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Evolução Acumulada ({selectedYear})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Crescimento do patrimônio investido ao longo dos meses
          </p>
        </div>

        <div className="h-64 sm:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={summary.monthlyEvolution}
              margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
            >
              <defs>
                <linearGradient id="invGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0D9488" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
              <XAxis
                dataKey="monthShort"
                tick={{ fontSize: 12, fill: axisTickColor }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v) => formatBRLCompact(Number(v))}
                tick={{ fontSize: 11, fill: axisTickColor }}
                axisLine={false}
                tickLine={false}
                width={68}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                  borderColor: isDark ? '#1E293B' : '#E2E8F0',
                  borderRadius: '10px',
                  fontSize: '12px',
                }}
                formatter={(value: unknown, name: unknown) => [
                  formatBRL(Number(value) || 0),
                  name === 'acumulado' ? 'Total Acumulado' : 'Aporte no Mês',
                ]}
              />
              <Area
                type="monotone"
                dataKey="acumulado"
                name="acumulado"
                stroke="#0D9488"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#invGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Contributions Table */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Aportes em {selectedYear}
          </h3>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {yearInvestments.length}{' '}
            {yearInvestments.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        {yearInvestments.length === 0 ? (
          <EmptyState
            icon={<PiggyBank className="w-5 h-5" />}
            title={`Nenhum aporte registrado em ${selectedYear}`}
            description="Registre seus aportes mensais em Reserva de Emergência, Renda Fixa ou Renda Variável para acompanhar a evolução."
            actionLabel="Registrar Primeiro Aporte"
            onAction={openModal}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                  <th className="py-3 px-5">Mês / Data</th>
                  <th className="py-3 px-4">Descrição</th>
                  <th className="py-3 px-4">Classe</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Pessoa</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                  <th className="py-3 px-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {yearInvestments.map((inv) => (
                  <tr
                    key={inv.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-5 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {MONTHS_SHORT[inv.month]}/{inv.year} · {formatDateBR(inv.date)}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {inv.description}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {INVESTMENT_CATEGORY_LABELS[inv.category]}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 hidden sm:table-cell whitespace-nowrap">
                      {getPersonLabel(inv.personId, state.profiles)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400 whitespace-nowrap">
                      {formatBRL(inv.amount)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(inv)}
                        aria-label={`Excluir aporte ${inv.description}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Investment Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Novo Aporte de Investimento
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {error && (
                <div className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Categoria do Investimento
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as InvestmentCategory)}
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                >
                  <option value="emergencia">Reserva de Emergência</option>
                  <option value="renda_fixa">Renda Fixa</option>
                  <option value="renda_variavel">Renda Variável</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Descrição
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex.: Tesouro Selic, CDB 100% CDI, ETF IVVB11"
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Valor (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="0,00"
                    className="w-full px-3.5 py-2.5 rounded-lg text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Pessoa
                  </label>
                  <select
                    value={personId}
                    onChange={(e) => setPersonId(e.target.value as PersonId)}
                    className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                  >
                    <option value="casal">Casal</option>
                    <option value="david">{davidName}</option>
                    <option value="ana">{anaName}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Mês de Referência
                  </label>
                  <select
                    value={month}
                    onChange={(e) => setMonth(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                  >
                    {MONTHS_FULL.map((m, idx) => (
                      <option key={m} value={idx}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Ano
                  </label>
                  <input
                    type="number"
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value) || selectedYear)}
                    className="w-full px-3.5 py-2.5 rounded-lg text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={syncStatus === 'syncing'}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                >
                  {syncStatus === 'syncing' ? 'Salvando...' : 'Salvar Aporte'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Excluir aporte"
        description={`Deseja remover o aporte "${deleteTarget?.description}" de ${formatBRL(deleteTarget?.amount || 0)}?`}
        confirmLabel="Excluir"
        danger
        onConfirm={() => {
          if (deleteTarget) deleteInvestment(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
