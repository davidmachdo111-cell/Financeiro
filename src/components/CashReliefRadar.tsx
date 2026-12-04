import { useMemo, useState } from 'react';
import { ArrowRight, CalendarCheck2, Radar, TrendingDown, TrendingUp } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { getCashReliefRadar } from '../utils/financeCalculations';
import { formatBRL, formatBRLCompact } from '../utils/formatters';

interface CashReliefRadarProps {
  id?: string;
}

function getCommitmentTone(percent: number | null): {
  label: string;
  barClass: string;
  textClass: string;
} {
  if (percent === null) {
    return {
      label: 'Sem renda',
      barClass: 'bg-slate-400 dark:bg-slate-600',
      textClass: 'text-slate-500 dark:text-slate-400',
    };
  }
  if (percent >= 70) {
    return {
      label: 'Alto',
      barClass: 'bg-red-600 dark:bg-red-500',
      textClass: 'text-red-600 dark:text-red-400',
    };
  }
  if (percent >= 50) {
    return {
      label: 'Moderado',
      barClass: 'bg-amber-500 dark:bg-amber-400',
      textClass: 'text-amber-700 dark:text-amber-400',
    };
  }
  return {
    label: 'Controlado',
    barClass: 'bg-emerald-600 dark:bg-emerald-500',
    textClass: 'text-emerald-700 dark:text-emerald-400',
  };
}

export function CashReliefRadar({ id }: CashReliefRadarProps) {
  const {
    state,
    selectedYear,
    selectedMonth,
    personFilter,
    setSelectedYear,
    setSelectedMonth,
    setActiveSection,
  } = useFinance();

  const [horizon, setHorizon] = useState<6 | 12>(6);

  const radar = useMemo(
    () => getCashReliefRadar(state, selectedYear, selectedMonth, personFilter, horizon),
    [state, selectedYear, selectedMonth, personFilter, horizon]
  );

  const firstMonth = radar.months[0];
  const lastMonth = radar.months[radar.months.length - 1];

  const handleJumpToPeriod = (year: number, month: number) => {
    setSelectedYear(year);
    setSelectedMonth(month);
    setActiveSection('monthly');
  };

  return (
    <section
      id={id}
      aria-label="Radar de Alívio de Caixa e Comprometimento Futuro"
      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
    >
      {/* Header */}
      <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Radar className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Radar de Alívio de Caixa e Comprometimento Futuro
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Projeção de {firstMonth?.label} até {lastMonth?.label} · Contas fixas, compras
            parceladas e empréstimos
          </p>
        </div>

        {/* Horizon Toggle (6m / 12m) */}
        <div
          className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start sm:self-auto"
          role="group"
          aria-label="Horizonte de projeção"
        >
          {([6, 12] as const).map((monthsOption) => {
            const active = horizon === monthsOption;
            return (
              <button
                key={monthsOption}
                type="button"
                onClick={() => setHorizon(monthsOption)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {monthsOption} meses
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty State */}
      {!radar.hasAnyCommitments && !radar.nextReliefEvent ? (
        <div className="px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Nenhum compromisso futuro encontrado neste horizonte
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Assim que vocês cadastrarem contas fixas, compras parceladas no cartão ou
            empréstimos, o radar mostrará automaticamente o comprometimento mensal e as datas
            em que cada parcela termina.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {/* 3-Column Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 bg-slate-50/60 dark:bg-slate-900/40">
            <div className="p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Comprometimento Médio ({horizon}m)
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {radar.averageCommitmentPercent !== null
                    ? `${radar.averageCommitmentPercent.toFixed(1)}%`
                    : '—'}
                </span>
                <span
                  className={`text-xs font-medium ${getCommitmentTone(radar.averageCommitmentPercent).textClass}`}
                >
                  {getCommitmentTone(radar.averageCommitmentPercent).label}
                </span>
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                {firstMonth?.label}: {formatBRL(firstMonth?.committedAmount ?? 0)} comprometidos
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Alívio Previsto nos Próximos {horizon} Meses
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span
                  className={`text-xl font-bold font-mono tabular-nums ${
                    radar.totalHorizonRelief > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {radar.totalHorizonRelief > 0
                    ? `+${formatBRL(radar.totalHorizonRelief)}/mês`
                    : formatBRL(0)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {radar.upcomingReliefEvents.length === 0
                  ? 'Nenhuma parcela encerra neste intervalo'
                  : `${radar.upcomingReliefEvents.length} ${
                      radar.upcomingReliefEvents.length === 1
                        ? 'compromisso encerra'
                        : 'compromissos encerram'
                    } no período`}
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Próxima Data de Alívio
              </div>
              {radar.nextReliefEvent ? (
                <>
                  <div className="mt-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                    {radar.nextReliefEvent.reliefLabel}: libera +
                    {formatBRL(radar.nextReliefEvent.monthlyAmount)}/mês
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 truncate">
                    Fim de {radar.nextReliefEvent.description} (última em{' '}
                    {radar.nextReliefEvent.lastPaymentLabel})
                  </div>
                </>
              ) : (
                <div className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                  Sem parcelas ou empréstimos em aberto
                </div>
              )}
            </div>
          </div>

          {/* Relief Dates Timeline */}
          {radar.upcomingReliefEvents.length > 0 && (
            <div className="p-5 sm:p-6 bg-emerald-50/40 dark:bg-emerald-950/15">
              <div className="flex items-center gap-2 mb-3">
                <CalendarCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <h4 className="text-xs font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                  Datas de Alívio de Caixa no Horizonte
                </h4>
              </div>
              <ul className="space-y-2">
                {radar.upcomingReliefEvents.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs py-2 px-3 rounded-lg bg-white/90 dark:bg-slate-900/80 border border-emerald-200/80 dark:border-emerald-900/50"
                  >
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-800 dark:text-slate-200">
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {ev.reliefLabel}:
                      </span>
                      <span>
                        libera{' '}
                        <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                          +{formatBRL(ev.monthlyAmount)}/mês
                        </strong>
                      </span>
                      <span aria-hidden="true" className="text-slate-400">
                        —
                      </span>
                      <span>
                        fim de <strong>{ev.description}</strong>
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                      {ev.kind === 'loan' ? 'Empréstimo' : 'Parcelado'} · última parcela em{' '}
                      {ev.lastPaymentLabel}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Month-by-Month Projection: Mobile Stacked Cards (< md) */}
          <ul className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
            {radar.months.map((row) => {
              const tone = getCommitmentTone(row.commitmentPercent);
              const clampedWidth = Math.min(100, Math.max(0, row.commitmentPercent ?? 0));
              return (
                <li key={`${row.year}-${row.month}`}>
                  <button
                    type="button"
                    onClick={() => handleJumpToPeriod(row.year, row.month)}
                    className="w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <span>{row.label}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Saldo livre projetado
                        </div>
                        <div
                          className={`text-sm font-mono tabular-nums font-bold ${
                            row.projectedFreeBalance < 0
                              ? 'text-red-600 dark:text-red-400'
                              : row.projectedFreeBalance > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {formatBRL(row.projectedFreeBalance)}
                        </div>
                      </div>
                    </div>

                    {/* Commitment Progress Bar */}
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-slate-600 dark:text-slate-300">
                          Comprometido:{' '}
                          <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {formatBRL(row.committedAmount)}
                          </strong>
                        </span>
                        <span className={`font-mono font-medium ${tone.textClass}`}>
                          {row.commitmentPercent !== null
                            ? `${row.commitmentPercent.toFixed(0)}% · ${tone.label}`
                            : tone.label}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${tone.barClass}`}
                          style={{ width: `${clampedWidth}%` }}
                        />
                      </div>
                    </div>

                    {/* Breakdown */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span>Fixas {formatBRLCompact(row.fixedAmount)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Parcelas {formatBRLCompact(row.installmentsAmount)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Emprést. {formatBRLCompact(row.loansAmount)}</span>
                    </div>

                    {/* Inline Relief Callout */}
                    {row.reliefEvents.length > 0 && (
                      <div className="pt-1.5 border-t border-emerald-200/70 dark:border-emerald-900/50 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                        Libera +{formatBRL(row.reliefTotalMonthly)}/mês — fim de{' '}
                        {row.reliefEvents.map((e) => e.description).join(', ')}
                      </div>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Month-by-Month Projection: Tablet & Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                  <th className="py-3 px-5">Mês</th>
                  <th className="py-3 px-4">Comprometimento Fixo</th>
                  <th className="py-3 px-4">Composição (Fixas · Parcelas · Emprést.)</th>
                  <th className="py-3 px-4 text-right">Saldo Livre Projetado</th>
                  <th className="py-3 px-5">Alívio no Mês</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {radar.months.map((row) => {
                  const tone = getCommitmentTone(row.commitmentPercent);
                  const clampedWidth = Math.min(100, Math.max(0, row.commitmentPercent ?? 0));
                  const hasRelief = row.reliefEvents.length > 0;

                  return (
                    <tr
                      key={`${row.year}-${row.month}`}
                      onClick={() => handleJumpToPeriod(row.year, row.month)}
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer ${
                        hasRelief ? 'bg-emerald-50/30 dark:bg-emerald-950/10' : ''
                      }`}
                    >
                      <td className="py-3.5 px-5 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        <div>{row.label}</div>
                        {row.isIncomeEstimated && row.projectedIncome > 0 && (
                          <div className="text-[11px] font-normal text-slate-400">
                            Renda est. {formatBRLCompact(row.projectedIncome)}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 min-w-[200px]">
                        <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                            {formatBRL(row.committedAmount)}
                          </span>
                          <span className={`font-mono font-medium ${tone.textClass}`}>
                            {row.commitmentPercent !== null
                              ? `${row.commitmentPercent.toFixed(1)}% · ${tone.label}`
                              : tone.label}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${tone.barClass}`}
                            style={{ width: `${clampedWidth}%` }}
                          />
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <span>{formatBRLCompact(row.fixedAmount)}</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span>{formatBRLCompact(row.installmentsAmount)}</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span>{formatBRLCompact(row.loansAmount)}</span>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div
                          className={`inline-flex items-center gap-1 font-mono tabular-nums font-semibold ${
                            row.projectedFreeBalance < 0
                              ? 'text-red-600 dark:text-red-400'
                              : row.projectedFreeBalance > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {row.projectedFreeBalance < 0 ? (
                            <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                          ) : row.projectedFreeBalance > 0 ? (
                            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                          ) : null}
                          <span>{formatBRL(row.projectedFreeBalance)}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-5 text-xs">
                        {hasRelief ? (
                          <div className="space-y-0.5">
                            <div className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                              +{formatBRL(row.reliefTotalMonthly)}/mês
                            </div>
                            <div className="text-slate-600 dark:text-slate-300 truncate max-w-[240px]">
                              Fim de {row.reliefEvents.map((e) => e.description).join(', ')}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Transparent footnote when future income was estimated */}
          {radar.hasEstimatedIncome && (
            <div className="px-5 py-3 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50/50 dark:bg-slate-900/30">
              Para meses futuros sem receitas cadastradas, o cálculo projeta a renda mensal
              mais recente como base de referência. Clique em qualquer mês para abrir os
              detalhes.
            </div>
          )}
        </div>
      )}
    </section>
  );
}
