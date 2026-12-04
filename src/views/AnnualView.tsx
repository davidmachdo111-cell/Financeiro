import { useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Radar, Table2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { getAnnualPanorama } from '../utils/financeCalculations';
import { formatBRL, formatBRLCompact } from '../utils/formatters';
import { PersonFilterBar } from '../components/PersonFilterBar';
import { CashReliefRadar } from '../components/CashReliefRadar';
import { CashFlowProjectionTable } from '../components/CashFlowProjectionTable';

type AnnualSubTab = 'cashflow' | 'radar';

export function AnnualView() {
  const {
    state,
    selectedYear,
    personFilter,
    setSelectedMonth,
    setActiveSection,
  } = useFinance();

  const [activeTab, setActiveTab] = useState<AnnualSubTab>('cashflow');

  const panorama = useMemo(
    () => getAnnualPanorama(state, selectedYear, personFilter),
    [state, selectedYear, personFilter]
  );

  const isDark = state.theme === 'dark';
  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const axisTickColor = isDark ? '#94A3B8' : '#64748B';

  const handleOpenMonth = (monthIndex: number) => {
    setSelectedMonth(monthIndex);
    setActiveSection('monthly');
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Panorama Anual · {selectedYear}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Projeção de fluxo de caixa, comprometimento futuro e consolidado mensal
          </p>
        </div>
        <PersonFilterBar />
      </div>

      {/* 2 Clean Internal Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-6" role="tablist" aria-label="Visões anuais">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cashflow'}
            onClick={() => setActiveTab('cashflow')}
            className={`inline-flex items-center gap-2 pb-3 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'cashflow'
                ? 'border-teal-700 dark:border-teal-500 text-teal-800 dark:text-teal-300'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Table2 className="w-4 h-4 shrink-0" />
            <span>Fluxo de Caixa</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'radar'}
            onClick={() => setActiveTab('radar')}
            className={`inline-flex items-center gap-2 pb-3 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'radar'
                ? 'border-teal-700 dark:border-teal-500 text-teal-800 dark:text-teal-300'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Radar className="w-4 h-4 shrink-0" />
            <span>Radar de Alívio</span>
          </button>
        </div>
      </div>

      {/* Tab 1 (Default): Fluxo de Caixa Projetado + Consolidado Anual */}
      {activeTab === 'cashflow' && (
        <div className="space-y-6">
          {/* 12-Month Projected Cash Flow Table */}
          <CashFlowProjectionTable />

          {/* Annual Totals Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Entradas em {selectedYear}
              </div>
              <div className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1.5 sm:mt-2 truncate">
                {formatBRL(panorama.totalIncome)}
              </div>
            </div>
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Gastos em {selectedYear}
              </div>
              <div className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1.5 sm:mt-2 truncate">
                {formatBRL(panorama.totalExpenses)}
              </div>
            </div>
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Investido em {selectedYear}
              </div>
              <div className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400 mt-1.5 sm:mt-2 truncate">
                {formatBRL(panorama.totalInvested)}
              </div>
            </div>
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Saldo Acumulado ({selectedYear})
              </div>
              <div
                className={`text-lg sm:text-2xl font-bold font-mono tabular-nums mt-1.5 sm:mt-2 truncate ${
                  panorama.totalBalance < 0
                    ? 'text-red-600 dark:text-red-400'
                    : panorama.totalBalance > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatBRL(panorama.totalBalance)}
              </div>
            </div>
          </div>

          {/* Evolution Chart */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
            <div className="mb-5">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Evolução Mensal de {selectedYear}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Comparativo entre Entradas, Gastos, Investimentos e Saldo Livre
              </p>
            </div>

            <div className="h-72 sm:h-80">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={panorama.months}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                >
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
                    cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)' }}
                    contentStyle={{
                      backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                      borderColor: isDark ? '#1E293B' : '#E2E8F0',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown, name: unknown) => [
                      formatBRL(Number(value) || 0),
                      String(name),
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }} />
                  <Bar
                    dataKey="income"
                    name="Entradas"
                    fill="#16A34A"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={22}
                  />
                  <Bar
                    dataKey="expenses"
                    name="Gastos"
                    fill="#DC2626"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={22}
                  />
                  <Bar
                    dataKey="invested"
                    name="Investimentos"
                    fill="#0D9488"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={22}
                  />
                  <Line
                    type="monotone"
                    dataKey="balance"
                    name="Saldo Livre"
                    stroke="#2563EB"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Consolidated Table */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Tabela Consolidada ({selectedYear})
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Clique em um mês para abrir detalhes
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                    <th className="py-3 px-5">Mês</th>
                    <th className="py-3 px-4 text-right">Entradas</th>
                    <th className="py-3 px-4 text-right">Gastos</th>
                    <th className="py-3 px-4 text-right">Investimentos</th>
                    <th className="py-3 px-5 text-right">Saldo do Mês</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                  {panorama.months.map((row) => (
                    <tr
                      key={row.monthIndex}
                      onClick={() => handleOpenMonth(row.monthIndex)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">
                        {row.monthFull}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatBRL(row.income)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatBRL(row.expenses)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400">
                        {formatBRL(row.invested)}
                      </td>
                      <td
                        className={`py-3 px-5 text-right font-mono tabular-nums font-semibold ${
                          row.balance < 0
                            ? 'text-red-600 dark:text-red-400'
                            : row.balance > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatBRL(row.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/60 font-semibold text-sm">
                    <td className="py-3.5 px-5 text-slate-900 dark:text-slate-100">Total Anual</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatBRL(panorama.totalIncome)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatBRL(panorama.totalExpenses)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400">
                      {formatBRL(panorama.totalInvested)}
                    </td>
                    <td
                      className={`py-3.5 px-5 text-right font-mono tabular-nums ${
                        panorama.totalBalance < 0
                          ? 'text-red-600 dark:text-red-400'
                          : panorama.totalBalance > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {formatBRL(panorama.totalBalance)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Radar de Alívio */}
      {activeTab === 'radar' && <CashReliefRadar id="cash-relief-radar" />}
    </div>
  );
}
