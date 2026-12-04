import { useMemo, useState } from 'react';
import {
  Check,
  CreditCard,
  Landmark,
  Pencil,
  Receipt,
  Trash2,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { BillItem, EditScope } from '../types/finance';
import { getBillsToPay } from '../utils/financeCalculations';
import { formatBRL, getPersonLabel, MONTHS_FULL } from '../utils/formatters';
import { isLinkedSeriesTransaction } from '../utils/installmentEngine';
import { EmptyState } from './EmptyState';
import { ConfirmModal, ScopeConfirmModal } from './ScopeConfirmModal';

type BillFilter = 'all' | 'pending' | 'paid';

interface BillsChecklistPanelProps {
  compact?: boolean;
}

export function BillsChecklistPanel({ compact = false }: BillsChecklistPanelProps) {
  const {
    state,
    selectedYear,
    selectedMonth,
    personFilter,
    toggleTransactionPaid,
    toggleCardInvoicePaid,
    openNewTransactionModal,
    openEditTransactionModal,
    deleteTransaction,
  } = useFinance();

  const [statusFilter, setStatusFilter] = useState<BillFilter>('all');
  const [deleteTarget, setDeleteTarget] = useState<BillItem | null>(null);

  const summary = useMemo(
    () => getBillsToPay(state, selectedYear, selectedMonth, personFilter),
    [state, selectedYear, selectedMonth, personFilter]
  );

  const filteredItems = useMemo(() => {
    if (statusFilter === 'pending') return summary.items.filter((i) => !i.isPaid);
    if (statusFilter === 'paid') return summary.items.filter((i) => i.isPaid);
    return summary.items;
  }, [summary.items, statusFilter]);

  const handleToggle = (item: BillItem) => {
    if ((item.kind === 'fixed' || item.kind === 'loan') && item.transactionId) {
      toggleTransactionPaid(item.transactionId);
    } else if (item.kind === 'card_invoice' && item.invoiceKey) {
      toggleCardInvoicePaid(item.invoiceKey);
    }
  };

  const isDeleteTargetLinked = Boolean(
    deleteTarget?.transaction &&
      isLinkedSeriesTransaction(deleteTarget.transaction, state.transactions)
  );

  const handleConfirmDeleteScope = (scope: EditScope) => {
    if (!deleteTarget?.transactionId) return;
    deleteTransaction(deleteTarget.transactionId, scope);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Top Progress & Summary Strip */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
        <div className="grid grid-cols-3 gap-3 sm:gap-5 pb-4 sm:pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Total a Pagar
            </div>
            <div className="text-sm sm:text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {formatBRL(summary.totalToPay)}
            </div>
          </div>
          <div>
            <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Já Pago
            </div>
            <div className="text-sm sm:text-xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
              {formatBRL(summary.totalPaid)}
            </div>
          </div>
          <div>
            <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Falta Pagar
            </div>
            <div className="text-sm sm:text-xl font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
              {formatBRL(summary.totalRemaining)}
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="pt-3.5 sm:pt-4">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {summary.paidCount} de {summary.totalCount}{' '}
              {summary.totalCount === 1 ? 'conta paga' : 'contas pagas'}
            </span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {summary.progressPercent}%
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
              style={{ width: `${summary.progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
          {(
            [
              { id: 'all', label: `Todas (${summary.totalCount})` },
              { id: 'pending', label: `Pendentes (${summary.totalCount - summary.paidCount})` },
              { id: 'paid', label: `Pagas (${summary.paidCount})` },
            ] as Array<{ id: BillFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {!compact && (
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => openNewTransactionModal('loan')}
              className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              + Novo empréstimo
            </button>
            <button
              type="button"
              onClick={() => openNewTransactionModal('fixed')}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              + Adicionar conta fixa
            </button>
          </div>
        )}
      </div>

      {/* Checklist List */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        {summary.items.length === 0 ? (
          <EmptyState
            icon={<Receipt className="w-5 h-5" />}
            title={`Nenhuma conta a pagar em ${MONTHS_FULL[selectedMonth]}`}
            description="Contas fixas, empréstimos com prazo definido e faturas de cartão de crédito lançadas para este mês aparecerão automaticamente aqui."
            actionLabel="Nova Conta Fixa"
            onAction={() => openNewTransactionModal('fixed')}
          />
        ) : filteredItems.length === 0 ? (
          <div className="py-10 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {statusFilter === 'pending'
              ? 'Todas as contas deste mês já foram marcadas como pagas.'
              : 'Nenhuma conta foi marcada como paga ainda.'}
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredItems.map((item) => (
              <li
                key={item.id}
                className={`flex items-center gap-2.5 sm:gap-4 px-3.5 sm:px-5 py-3 transition-colors ${
                  item.isPaid
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/20'
                    : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                }`}
              >
                {/* 1-Tap Generous Touch Target Checkbox */}
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={item.isPaid}
                  aria-label={`Marcar ${item.title} como ${item.isPaid ? 'pendente' : 'paga'}`}
                  onClick={() => handleToggle(item)}
                  className="w-10 h-10 -ml-1.5 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <span
                    className={`w-6 h-6 rounded-md border flex items-center justify-center transition-colors ${
                      item.isPaid
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 hover:border-teal-600'
                    }`}
                  >
                    {item.isPaid && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                  </span>
                </button>

                {/* Main Content */}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.kind === 'card_invoice' && (
                      <CreditCard className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    {item.kind === 'loan' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/70 shrink-0">
                        <Landmark className="w-3 h-3" />
                        <span>Empréstimo</span>
                      </span>
                    )}
                    <span
                      className={`text-sm font-medium truncate ${
                        item.isPaid
                          ? 'line-through text-slate-500 dark:text-slate-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {item.title}
                    </span>
                    {item.kind === 'loan' && item.installmentLabel && (
                      <span className="text-xs font-mono font-medium text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                        Parcela {item.installmentLabel}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    <span>{item.subtitle}</span>
                    {item.categoryName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{item.categoryName}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{getPersonLabel(item.personId, state.profiles)}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        item.isPaid
                          ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                          : 'text-amber-700 dark:text-amber-400 font-medium'
                      }
                    >
                      {item.isPaid ? 'Pago' : 'Pendente'}
                    </span>
                  </div>

                  {item.kind === 'loan' && item.remainingInstallments !== undefined && (
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.remainingInstallments > 0
                        ? `Faltam ${item.remainingInstallments} ${item.remainingInstallments === 1 ? 'parcela' : 'parcelas'} · Saldo restante ${formatBRL(item.remainingTotalAmount || 0)}`
                        : 'Empréstimo quitado'}
                    </div>
                  )}
                </div>

                {/* Amount + Actions */}
                <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                  <div
                    className={`text-sm sm:text-base font-semibold font-mono tabular-nums ${
                      item.isPaid
                        ? 'line-through text-emerald-700/80 dark:text-emerald-400/80'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {formatBRL(item.amount)}
                  </div>

                  {(item.kind === 'fixed' || item.kind === 'loan') && item.transaction && (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => openEditTransactionModal(item.transaction!)}
                        aria-label={`Editar ${item.title}`}
                        className="p-2 sm:p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        aria-label={`Excluir ${item.title}`}
                        className="p-2 sm:p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Delete confirmation */}
      <ScopeConfirmModal
        isOpen={Boolean(deleteTarget && isDeleteTargetLinked)}
        mode="delete"
        kind={deleteTarget?.kind === 'loan' ? 'installment' : 'recurring'}
        itemTitle={deleteTarget?.title || ''}
        onSelect={handleConfirmDeleteScope}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget && !isDeleteTargetLinked)}
        title={deleteTarget?.kind === 'loan' ? 'Excluir empréstimo' : 'Excluir conta fixa'}
        description={`Deseja excluir "${deleteTarget?.title}" de ${MONTHS_FULL[selectedMonth]}?`}
        confirmLabel="Excluir"
        danger
        onConfirm={() => {
          if (deleteTarget?.transactionId) {
            deleteTransaction(deleteTarget.transactionId, 'single');
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
