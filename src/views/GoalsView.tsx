import React, { useState } from 'react';
import { Pencil, Plus, Target, Trash2, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { FinancialGoal, PersonId } from '../types/finance';
import { getGoalMetrics } from '../utils/financeCalculations';
import {
  buildDateISO,
  formatBRL,
  formatDateBR,
  formatNumberToInput,
  getPersonLabel,
  MONTHS_FULL,
  MONTHS_SHORT,
  parseMoneyInput,
} from '../utils/formatters';
import { EmptyState } from '../components/EmptyState';
import { ConfirmModal } from '../components/ScopeConfirmModal';

export function GoalsView() {
  const {
    state,
    selectedYear,
    selectedMonth,
    deviceOwner,
    syncStatus,
    addGoal,
    updateGoal,
    deleteGoal,
    addGoalContribution,
    deleteGoalContribution,
  } = useFinance();

  // Goal Create/Edit Modal
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<FinancialGoal | null>(null);
  const [goalName, setGoalName] = useState('');
  const [goalTargetInput, setGoalTargetInput] = useState('');
  const [goalTargetDate, setGoalTargetDate] = useState('');
  const [goalError, setGoalError] = useState('');

  // Contribution Modal
  const [contribGoal, setContribGoal] = useState<FinancialGoal | null>(null);
  const [contribAmountInput, setContribAmountInput] = useState('');
  const [contribMonth, setContribMonth] = useState<number>(selectedMonth);
  const [contribYear, setContribYear] = useState<number>(selectedYear);
  const [contribPerson, setContribPerson] = useState<PersonId>('casal');
  const [contribNote, setContribNote] = useState('');
  const [contribError, setContribError] = useState('');

  // Delete Goal Modal
  const [deleteTarget, setDeleteTarget] = useState<FinancialGoal | null>(null);

  const davidName = state.profiles.find((p) => p.id === 'david')?.name || 'David';
  const anaName = state.profiles.find((p) => p.id === 'ana')?.name || 'Ana';

  const openCreateGoal = () => {
    setEditingGoal(null);
    setGoalName('');
    setGoalTargetInput('');
    setGoalTargetDate(`${selectedYear + 1}-12-31`);
    setGoalError('');
    setGoalModalOpen(true);
  };

  const openEditGoal = (goal: FinancialGoal) => {
    setEditingGoal(goal);
    setGoalName(goal.name);
    setGoalTargetInput(formatNumberToInput(goal.targetAmount));
    setGoalTargetDate(goal.targetDate);
    setGoalError('');
    setGoalModalOpen(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (syncStatus === 'syncing') return;
    const targetAmount = parseMoneyInput(goalTargetInput);
    if (!goalName.trim()) {
      setGoalError('Informe o nome da meta.');
      return;
    }
    if (targetAmount <= 0) {
      setGoalError('Informe um valor alvo maior que zero.');
      return;
    }
    if (!goalTargetDate) {
      setGoalError('Informe a data alvo.');
      return;
    }

    if (editingGoal) {
      updateGoal(editingGoal.id, {
        name: goalName.trim(),
        targetAmount,
        targetDate: goalTargetDate,
      });
    } else {
      addGoal({
        name: goalName.trim(),
        targetAmount,
        targetDate: goalTargetDate,
      });
    }
    setGoalModalOpen(false);
  };

  const openContribModal = (goal: FinancialGoal) => {
    setContribGoal(goal);
    setContribAmountInput('');
    setContribMonth(selectedMonth);
    setContribYear(selectedYear);
    setContribPerson(deviceOwner ?? 'casal');
    setContribNote('');
    setContribError('');
  };

  const handleSaveContribution = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribGoal || syncStatus === 'syncing') return;
    const amount = parseMoneyInput(contribAmountInput);
    if (amount <= 0) {
      setContribError('Informe um valor de aporte maior que zero.');
      return;
    }

    addGoalContribution(contribGoal.id, {
      amount,
      date: buildDateISO(contribYear, contribMonth, new Date().getDate()),
      month: contribMonth,
      year: contribYear,
      personId: contribPerson,
      note: contribNote.trim() || undefined,
    });
    setContribGoal(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Metas Financeiras
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Planeje sonhos do casal com cálculo automático de aporte mensal
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateGoal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nova Meta</span>
        </button>
      </div>

      {state.goals.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <EmptyState
            icon={<Target className="w-5 h-5" />}
            title="Nenhuma meta financeira criada"
            description="Crie cofrinhos para viagem, troca de carro, entrada de imóvel ou reserva especial. Aportes vinculados aos meses atualizam automaticamente o saldo mensal."
            actionLabel="Criar Primeira Meta"
            onAction={openCreateGoal}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {state.goals.map((goal) => {
            const metrics = getGoalMetrics(goal);
            const barWidth = Math.min(100, Math.max(0, metrics.progressPercent));
            const sortedContribs = [...goal.contributions].sort(
              (a, b) => b.year - a.year || b.month - a.month
            );

            return (
              <div
                key={goal.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {goal.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <span>Prazo: {formatDateBR(goal.targetDate)}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            metrics.isCompleted
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : metrics.isOverdue
                                ? 'text-red-600 dark:text-red-400 font-medium'
                                : 'text-slate-600 dark:text-slate-300'
                          }
                        >
                          {metrics.isCompleted
                            ? 'Meta concluída'
                            : metrics.isOverdue
                              ? 'Prazo vencido'
                              : `${metrics.monthsRemaining} ${metrics.monthsRemaining === 1 ? 'mês restante' : 'meses restantes'}`}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditGoal(goal)}
                        aria-label={`Editar meta ${goal.name}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(goal)}
                        aria-label={`Excluir meta ${goal.name}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Numbers + Progress Bar */}
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <span className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {formatBRL(metrics.currentAmount)}
                        </span>
                        <span className="text-xs font-mono text-slate-400 ml-2">
                          de {formatBRL(goal.targetAmount)}
                        </span>
                      </div>
                      <span className="text-sm font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                        {metrics.progressPercent.toFixed(1)}%
                      </span>
                    </div>

                    <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          metrics.isCompleted
                            ? 'bg-emerald-600 dark:bg-emerald-500'
                            : 'bg-teal-700 dark:bg-teal-500'
                        }`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>

                  {/* Monthly Suggestion */}
                  {!metrics.isCompleted && (
                    <div className="py-2.5 px-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 text-xs flex items-center justify-between gap-2">
                      <span className="text-slate-600 dark:text-slate-300">
                        {metrics.isOverdue
                          ? 'Valor faltante para concluir:'
                          : 'Guardar por mês para atingir no prazo:'}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatBRL(
                          metrics.isOverdue
                            ? metrics.remainingAmount
                            : metrics.suggestedMonthlyDeposit
                        )}
                      </span>
                    </div>
                  )}

                  {/* Recent Contributions */}
                  {sortedContribs.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Últimos aportes ({sortedContribs.length})
                      </div>
                      <ul className="space-y-1 max-h-32 overflow-y-auto pr-1">
                        {sortedContribs.map((c) => (
                          <li
                            key={c.id}
                            className="flex items-center justify-between gap-2 text-xs py-1"
                          >
                            <span className="text-slate-600 dark:text-slate-300 truncate">
                              <span className="font-mono text-slate-400">
                                {MONTHS_SHORT[c.month]}/{c.year}
                              </span>{' '}
                              · {getPersonLabel(c.personId, state.profiles)}
                              {c.note ? ` · ${c.note}` : ''}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                                +{formatBRL(c.amount)}
                              </span>
                              <button
                                type="button"
                                onClick={() => deleteGoalContribution(goal.id, c.id)}
                                aria-label="Remover aporte"
                                className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Action Button */}
                <button
                  type="button"
                  onClick={() => openContribModal(goal)}
                  className="w-full py-2.5 px-4 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-teal-600 dark:hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-300 transition-colors cursor-pointer"
                >
                  + Adicionar Aporte nesta Meta
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      {goalModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingGoal ? 'Editar Meta' : 'Nova Meta Financeira'}
              </h3>
              <button
                type="button"
                onClick={() => setGoalModalOpen(false)}
                aria-label="Fechar"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGoal} className="p-6 space-y-4">
              {goalError && (
                <div className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-700 dark:text-red-300">
                  {goalError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Nome da Meta
                </label>
                <input
                  type="text"
                  value={goalName}
                  onChange={(e) => setGoalName(e.target.value)}
                  placeholder="Ex.: Viagem Europa, Entrada do Apartamento"
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Valor Alvo (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={goalTargetInput}
                    onChange={(e) => setGoalTargetInput(e.target.value)}
                    placeholder="0,00"
                    className="w-full px-3.5 py-2.5 rounded-lg text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Data Alvo
                  </label>
                  <input
                    type="date"
                    value={goalTargetDate}
                    onChange={(e) => setGoalTargetDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setGoalModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={syncStatus === 'syncing'}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                >
                  {syncStatus === 'syncing'
                    ? 'Salvando...'
                    : editingGoal
                      ? 'Salvar'
                      : 'Criar Meta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Contribution Modal */}
      {contribGoal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Adicionar Aporte
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Meta: {contribGoal.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setContribGoal(null)}
                aria-label="Fechar"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveContribution} className="p-6 space-y-4">
              {contribError && (
                <div className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-700 dark:text-red-300">
                  {contribError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Valor do Aporte (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={contribAmountInput}
                    onChange={(e) => setContribAmountInput(e.target.value)}
                    placeholder="0,00"
                    autoFocus
                    className="w-full px-3.5 py-2.5 rounded-lg text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Pessoa
                  </label>
                  <select
                    value={contribPerson}
                    onChange={(e) => setContribPerson(e.target.value as PersonId)}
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
                    Mês Vinculado
                  </label>
                  <select
                    value={contribMonth}
                    onChange={(e) => setContribMonth(Number(e.target.value))}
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
                    value={contribYear}
                    onChange={(e) => setContribYear(Number(e.target.value) || selectedYear)}
                    className="w-full px-3.5 py-2.5 rounded-lg text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Observação (opcional)
                </label>
                <input
                  type="text"
                  value={contribNote}
                  onChange={(e) => setContribNote(e.target.value)}
                  placeholder="Ex.: 13º salário, economia do mês"
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setContribGoal(null)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={syncStatus === 'syncing'}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                >
                  {syncStatus === 'syncing' ? 'Salvando...' : 'Confirmar Aporte'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Excluir meta"
        description={`Deseja excluir a meta "${deleteTarget?.name}" e todos os seus aportes vinculados?`}
        confirmLabel="Excluir"
        danger
        onConfirm={() => {
          if (deleteTarget) deleteGoal(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
