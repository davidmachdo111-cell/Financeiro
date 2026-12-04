import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  CreditCard as CreditCardIcon,
  Landmark,
  Repeat,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  EditScope,
  FixedPaymentMethod,
  PersonId,
  Transaction,
  TransactionType,
} from '../types/finance';
import {
  getLoanRemainingSummary,
  simulatePurchaseImpact,
} from '../utils/financeCalculations';
import {
  buildDateISO,
  formatBRL,
  formatNumberToInput,
  MONTHS_FULL,
  MONTHS_SHORT,
  parseMoneyInput,
} from '../utils/formatters';
import {
  buildCreditTransactions,
  buildDebitTransaction,
  buildFixedTransactions,
  buildLoanTransactions,
  isLinkedSeriesTransaction,
  UpdateTransactionPatch,
} from '../utils/installmentEngine';
import { ScopeConfirmModal } from './ScopeConfirmModal';

const TYPE_TABS: Array<{ id: TransactionType; label: string; icon: React.ReactNode }> = [
  { id: 'income', label: 'Entrada', icon: <ArrowDownLeft className="w-4 h-4" /> },
  { id: 'debit', label: 'Débito/Pix', icon: <ArrowUpRight className="w-4 h-4" /> },
  { id: 'credit', label: 'Crédito', icon: <CreditCardIcon className="w-4 h-4" /> },
  { id: 'fixed', label: 'Conta Fixa', icon: <Repeat className="w-4 h-4" /> },
  { id: 'loan', label: 'Empréstimo', icon: <Landmark className="w-4 h-4" /> },
];

export function TransactionModal() {
  const {
    state,
    selectedYear,
    selectedMonth,
    syncStatus,
    deviceOwner,
    txModal,
    closeTransactionModal,
    addIncome,
    addDebit,
    addCredit,
    addFixed,
    addLoan,
    updateTransaction,
  } = useFinance();

  const editing = txModal.editingTransaction;
  const isEditing = Boolean(editing);

  const [type, setType] = useState<TransactionType>('debit');
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [date, setDate] = useState('');
  const [personId, setPersonId] = useState<PersonId>('casal');
  const [categoryId, setCategoryId] = useState('');
  const [cardId, setCardId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<FixedPaymentMethod>('debit');
  const [dueDay, setDueDay] = useState<number>(10);

  // Credit specific
  const [installments, setInstallments] = useState<number>(1);
  const [amountMode, setAmountMode] = useState<'total' | 'installment'>('total');
  const [firstBillingMonth, setFirstBillingMonth] = useState<number>(selectedMonth);
  const [firstBillingYear, setFirstBillingYear] = useState<number>(selectedYear);

  // Loan specific
  const [loanTotalInstallments, setLoanTotalInstallments] = useState<number>(12);
  const [loanStartInstallment, setLoanStartInstallment] = useState<number>(1);

  // Recurrence flags
  const [isRecurringIncome, setIsRecurringIncome] = useState(false);
  const [repeatFixedMonths, setRepeatFixedMonths] = useState(true);

  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingPatch, setPendingPatch] = useState<UpdateTransactionPatch | null>(null);
  const [showSimulator, setShowSimulator] = useState(false);

  const defaultCategoryId = state.categories[0]?.id || '';
  const defaultCardId = useMemo(() => {
    if (deviceOwner) {
      const ownerCard = state.cards.find((c) => c.holderId === deviceOwner);
      if (ownerCard) return ownerCard.id;
    }
    return state.cards[0]?.id || '';
  }, [state.cards, deviceOwner]);

  useEffect(() => {
    if (!txModal.isOpen) return;
    setError('');
    setPendingPatch(null);
    setIsSubmitting(false);
    setShowSimulator(false);

    if (editing) {
      setType(editing.type);
      setDescription(editing.description);
      setAmountInput(formatNumberToInput(editing.amount));
      setDate(editing.date);
      setPersonId(editing.personId);
      setCategoryId(editing.categoryId || '');
      setCardId(editing.cardId || defaultCardId);
      setPaymentMethod(editing.paymentMethod || 'debit');
      setDueDay(editing.dueDay ?? 10);
      setInstallments(editing.installmentTotal ?? 1);
      setAmountMode('installment');
      setFirstBillingMonth(editing.billingMonth);
      setFirstBillingYear(editing.billingYear);
      setLoanTotalInstallments(editing.installmentTotal ?? 12);
      setLoanStartInstallment(editing.installmentIndex ?? 1);
      setIsRecurringIncome(Boolean(editing.isRecurring));
      setRepeatFixedMonths(Boolean(editing.isRecurring));
    } else {
      const todayDay = new Date().getDate();
      setType(txModal.defaultType);
      setDescription('');
      setAmountInput('');
      setDate(buildDateISO(selectedYear, selectedMonth, todayDay));
      setPersonId(deviceOwner ?? 'casal');
      setCategoryId(defaultCategoryId);
      setCardId(defaultCardId);
      setPaymentMethod('debit');
      setDueDay(10);
      setInstallments(1);
      setAmountMode('total');
      setFirstBillingMonth(selectedMonth);
      setFirstBillingYear(selectedYear);
      setLoanTotalInstallments(12);
      setLoanStartInstallment(1);
      setIsRecurringIncome(false);
      setRepeatFixedMonths(true);
    }
  }, [
    txModal.isOpen,
    txModal.defaultType,
    editing,
    selectedMonth,
    selectedYear,
    defaultCategoryId,
    defaultCardId,
    deviceOwner,
  ]);

  // When switching credit card on a new credit purchase, sync default person to card holder
  const handleCardChange = (nextCardId: string) => {
    setCardId(nextCardId);
    const card = state.cards.find((c) => c.id === nextCardId);
    if (card && !isEditing) {
      setPersonId(card.holderId);
    }
  };

  const parsedAmount = useMemo(() => parseMoneyInput(amountInput), [amountInput]);

  const installmentPreview = useMemo(() => {
    if (type !== 'credit' || isEditing || parsedAmount <= 0) return null;
    const count = Math.max(1, Math.min(48, installments || 1));
    const perInstallment =
      amountMode === 'total' ? Math.round((parsedAmount / count) * 100) / 100 : parsedAmount;
    const total =
      amountMode === 'total' ? parsedAmount : Math.round(parsedAmount * count * 100) / 100;

    const endTotalMonths = firstBillingYear * 12 + firstBillingMonth + (count - 1);
    const endYear = Math.floor(endTotalMonths / 12);
    const endMonth = endTotalMonths % 12;

    return {
      count,
      perInstallment,
      total,
      startLabel: `${MONTHS_SHORT[firstBillingMonth]}/${firstBillingYear}`,
      endLabel: `${MONTHS_SHORT[endMonth]}/${endYear}`,
    };
  }, [type, isEditing, parsedAmount, installments, amountMode, firstBillingMonth, firstBillingYear]);

  const loanPreview = useMemo(() => {
    if (type !== 'loan' || isEditing || parsedAmount <= 0) return null;
    const total = Math.max(1, Math.min(360, loanTotalInstallments || 1));
    const start = Math.max(1, Math.min(total, loanStartInstallment || 1));
    const remainingCount = total - start + 1;
    const remainingTotal = Math.round(parsedAmount * remainingCount * 100) / 100;

    const endTotalMonths = firstBillingYear * 12 + firstBillingMonth + (remainingCount - 1);
    const endYear = Math.floor(endTotalMonths / 12);
    const endMonth = endTotalMonths % 12;

    return {
      start,
      total,
      remainingCount,
      remainingTotal,
      startLabel: `${MONTHS_SHORT[firstBillingMonth]}/${firstBillingYear}`,
      endLabel: `${MONTHS_SHORT[endMonth]}/${endYear}`,
    };
  }, [
    type,
    isEditing,
    parsedAmount,
    loanTotalInstallments,
    loanStartInstallment,
    firstBillingMonth,
    firstBillingYear,
  ]);

  const editingLoanSummary = useMemo(() => {
    if (!editing || editing.type !== 'loan') return null;
    return getLoanRemainingSummary(state, editing);
  }, [editing, state]);

  // 100% in-memory purchase impact simulation (never touches FinanceContext or Supabase)
  const purchaseSimulation = useMemo(() => {
    if (!showSimulator || isEditing || type === 'income' || parsedAmount <= 0) {
      return null;
    }

    const dateParts = date.split('-').map(Number);
    const txYear = dateParts[0] || selectedYear;
    const txMonth = dateParts[1] ? dateParts[1] - 1 : selectedMonth;
    const safeDesc = description.trim() || 'Simulação';
    const safeDate = date || buildDateISO(txYear, txMonth, 1);

    let candidates: Transaction[] = [];

    if (type === 'debit') {
      candidates = [
        buildDebitTransaction({
          description: safeDesc,
          amount: parsedAmount,
          date: safeDate,
          billingMonth: txMonth,
          billingYear: txYear,
          categoryId: categoryId || defaultCategoryId,
          personId,
        }),
      ];
    } else if (type === 'credit') {
      candidates = buildCreditTransactions({
        description: safeDesc,
        amount: parsedAmount,
        amountMode: installments > 1 ? amountMode : 'total',
        installments: Math.max(1, Math.min(48, installments || 1)),
        date: safeDate,
        firstBillingMonth,
        firstBillingYear,
        cardId: cardId || defaultCardId,
        categoryId: categoryId || defaultCategoryId,
        personId,
      });
    } else if (type === 'fixed') {
      candidates = buildFixedTransactions({
        description: safeDesc,
        amount: parsedAmount,
        dueDay,
        startMonth: selectedMonth,
        startYear: selectedYear,
        categoryId: categoryId || defaultCategoryId,
        paymentMethod,
        cardId: paymentMethod === 'credit' ? cardId || defaultCardId : undefined,
        personId,
        repeatNextMonths: repeatFixedMonths,
      });
    } else if (type === 'loan') {
      const safeTotal = Math.max(1, Math.min(360, loanTotalInstallments || 1));
      const safeStart = Math.max(1, Math.min(safeTotal, loanStartInstallment || 1));
      candidates = buildLoanTransactions({
        description: safeDesc,
        amount: parsedAmount,
        totalInstallments: safeTotal,
        startInstallment: safeStart,
        dueDay,
        firstBillingMonth,
        firstBillingYear,
        categoryId: categoryId || undefined,
        personId,
      });
    }

    return simulatePurchaseImpact(state, candidates, 'all');
  }, [
    showSimulator,
    isEditing,
    type,
    parsedAmount,
    date,
    selectedYear,
    selectedMonth,
    description,
    categoryId,
    defaultCategoryId,
    personId,
    installments,
    amountMode,
    firstBillingMonth,
    firstBillingYear,
    cardId,
    defaultCardId,
    dueDay,
    paymentMethod,
    repeatFixedMonths,
    loanTotalInstallments,
    loanStartInstallment,
    state,
  ]);

  const davidName = state.profiles.find((p) => p.id === 'david')?.name || 'David';
  const anaName = state.profiles.find((p) => p.id === 'ana')?.name || 'Ana';
  const isBusy = isSubmitting || syncStatus === 'syncing';

  if (!txModal.isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setError('');

    if (!description.trim()) {
      setError('Informe uma descrição para o lançamento.');
      return;
    }

    const numericAmount = parseMoneyInput(amountInput);
    if (numericAmount <= 0) {
      setError('Informe um valor válido maior que zero.');
      return;
    }

    if (type !== 'income' && type !== 'loan' && !categoryId) {
      setError('Selecione uma categoria.');
      return;
    }

    if ((type === 'credit' || (type === 'fixed' && paymentMethod === 'credit')) && !cardId) {
      setError('Cadastre ou selecione um cartão de crédito.');
      return;
    }

    if (type === 'loan' && !isEditing) {
      const total = Math.max(1, Math.min(360, Math.round(loanTotalInstallments || 0)));
      const start = Math.max(1, Math.round(loanStartInstallment || 1));
      if (start > total) {
        setError('A parcela inicial não pode ser maior que a quantidade total de parcelas.');
        return;
      }
    }

    // Editing path
    if (isEditing && editing) {
      const patch: UpdateTransactionPatch = {
        description: description.trim(),
        amount: numericAmount,
        date,
        personId,
        categoryId: type !== 'income' ? categoryId || undefined : undefined,
        cardId:
          type === 'credit' || (type === 'fixed' && paymentMethod === 'credit')
            ? cardId
            : undefined,
        paymentMethod: type === 'fixed' ? paymentMethod : undefined,
        dueDay: type === 'fixed' || type === 'loan' ? dueDay : undefined,
      };

      if (isLinkedSeriesTransaction(editing, state.transactions)) {
        setPendingPatch(patch);
        return;
      }

      setIsSubmitting(true);
      updateTransaction(editing.id, patch, 'single');
      closeTransactionModal();
      return;
    }

    // Create path
    setIsSubmitting(true);
    const dateParts = date.split('-').map(Number);
    const txYear = dateParts[0] || selectedYear;
    const txMonth = dateParts[1] ? dateParts[1] - 1 : selectedMonth;

    if (type === 'income') {
      addIncome({
        description: description.trim(),
        amount: numericAmount,
        date,
        billingMonth: txMonth,
        billingYear: txYear,
        personId,
        isRecurring: isRecurringIncome,
      });
    } else if (type === 'debit') {
      addDebit({
        description: description.trim(),
        amount: numericAmount,
        date,
        billingMonth: txMonth,
        billingYear: txYear,
        categoryId,
        personId,
      });
    } else if (type === 'credit') {
      addCredit({
        description: description.trim(),
        amount: numericAmount,
        amountMode: installments > 1 ? amountMode : 'total',
        installments: Math.max(1, Math.min(48, installments || 1)),
        date,
        firstBillingMonth,
        firstBillingYear,
        cardId,
        categoryId,
        personId,
      });
    } else if (type === 'fixed') {
      addFixed({
        description: description.trim(),
        amount: numericAmount,
        dueDay,
        startMonth: selectedMonth,
        startYear: selectedYear,
        categoryId,
        paymentMethod,
        cardId: paymentMethod === 'credit' ? cardId : undefined,
        personId,
        repeatNextMonths: repeatFixedMonths,
      });
    } else if (type === 'loan') {
      addLoan({
        description: description.trim(),
        amount: numericAmount,
        totalInstallments: Math.max(1, Math.min(360, loanTotalInstallments || 1)),
        startInstallment: Math.max(
          1,
          Math.min(loanTotalInstallments || 1, loanStartInstallment || 1)
        ),
        dueDay,
        firstBillingMonth,
        firstBillingYear,
        categoryId: categoryId || undefined,
        personId,
      });
    }

    closeTransactionModal();
  };

  const handleConfirmScope = (scope: EditScope) => {
    if (!editing || !pendingPatch) return;
    setIsSubmitting(true);
    updateTransaction(editing.id, pendingPatch, scope);
    setPendingPatch(null);
    closeTransactionModal();
  };

  const yearOptions = Array.from({ length: 10 }, (_, i) => selectedYear - 2 + i);

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-4 bg-slate-950/60 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tx-modal-title"
      >
        <div className="w-full md:max-w-xl max-h-[92vh] flex flex-col rounded-t-2xl md:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <div>
              <h2
                id="tx-modal-title"
                className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100"
              >
                {isEditing
                  ? editing?.type === 'loan'
                    ? 'Editar empréstimo'
                    : 'Editar lançamento'
                  : 'Novo lançamento'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isEditing && editing?.installmentLabel
                  ? `Parcela ${editing.installmentLabel} · ${MONTHS_FULL[editing.billingMonth]} ${editing.billingYear}`
                  : `Referência atual: ${MONTHS_FULL[selectedMonth]} de ${selectedYear}`}
              </p>
            </div>
            <button
              type="button"
              onClick={closeTransactionModal}
              aria-label="Fechar modal"
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Type Selector (5 types) */}
          {!isEditing && (
            <div className="px-5 sm:px-6 pt-4 shrink-0">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                {TYPE_TABS.map((tab) => {
                  const active = type === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setType(tab.id);
                        setError('');
                        if (tab.id === 'income') {
                          setShowSimulator(false);
                        }
                      }}
                      className={`flex items-center justify-center gap-1.5 px-2.5 py-2.5 sm:py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Form Body */}
          <form onSubmit={handleSubmit} className="overflow-y-auto px-5 sm:px-6 py-5 space-y-4">
            {error && (
              <div className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            {/* Loan Remaining Summary Banner when editing */}
            {isEditing && editingLoanSummary && (
              <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/60 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-indigo-800 dark:text-indigo-300">
                  <span>
                    Empréstimo · Parcela {editingLoanSummary.currentInstallment}/
                    {editingLoanSummary.totalInstallments}
                  </span>
                  <span className="font-mono tabular-nums">
                    {editingLoanSummary.remainingInstallments}{' '}
                    {editingLoanSummary.remainingInstallments === 1
                      ? 'parcela restante'
                      : 'parcelas restantes'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span>Saldo restante total a pagar:</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatBRL(editingLoanSummary.remainingTotalAmount)}
                  </span>
                </div>
              </div>
            )}

            {/* Description */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Descrição
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  type === 'income'
                    ? 'Ex.: Salário, Freelance, Reembolso'
                    : type === 'fixed'
                      ? 'Ex.: Luz, Internet, Aluguel, Faculdade'
                      : type === 'loan'
                        ? 'Ex.: Empréstimo Nubank, Financiamento Carro'
                        : type === 'credit'
                          ? 'Ex.: Notebook, Mercado, Farmácia'
                          : 'Ex.: Padaria, Pix Feira, Uber'
                }
                autoFocus
                className="w-full px-3.5 py-2.5 rounded-lg text-base sm:text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
              />
            </div>

            {/* Amount & Date / Due Day */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {type === 'credit' && !isEditing && installments > 1
                    ? amountMode === 'total'
                      ? 'Valor Total da Compra (R$)'
                      : 'Valor de Cada Parcela (R$)'
                    : type === 'loan'
                      ? 'Valor da Parcela Mensal (R$)'
                      : type === 'fixed'
                        ? 'Valor Base (R$)'
                        : 'Valor (R$)'}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                    R$
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="0,00"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-lg text-base sm:text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                  />
                </div>
              </div>

              {type === 'fixed' || type === 'loan' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Dia de Vencimento
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={31}
                    value={dueDay}
                    onChange={(e) =>
                      setDueDay(Math.max(1, Math.min(31, Number(e.target.value) || 1)))
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg text-base sm:text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {type === 'credit' ? 'Data da Compra' : 'Data'}
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg text-base sm:text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                  />
                </div>
              )}
            </div>

            {/* Loan Specific Fields (when creating) */}
            {type === 'loan' && !isEditing && (
              <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Total de Parcelas
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={360}
                      value={loanTotalInstallments}
                      onChange={(e) => {
                        const nextTotal = Math.max(
                          1,
                          Math.min(360, Number(e.target.value) || 1)
                        );
                        setLoanTotalInstallments(nextTotal);
                        if (loanStartInstallment > nextTotal) {
                          setLoanStartInstallment(nextTotal);
                        }
                      }}
                      className="w-full px-3.5 py-2.5 rounded-lg text-base sm:text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Parcela Inicial
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={loanTotalInstallments}
                      value={loanStartInstallment}
                      onChange={(e) =>
                        setLoanStartInstallment(
                          Math.max(
                            1,
                            Math.min(loanTotalInstallments, Number(e.target.value) || 1)
                          )
                        )
                      }
                      className="w-full px-3.5 py-2.5 rounded-lg text-base sm:text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Mês da 1ª Parcela
                    </label>
                    <select
                      value={firstBillingMonth}
                      onChange={(e) => setFirstBillingMonth(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-lg text-base sm:text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                    >
                      {MONTHS_FULL.map((name, idx) => (
                        <option key={name} value={idx}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Ano
                    </label>
                    <select
                      value={firstBillingYear}
                      onChange={(e) => setFirstBillingYear(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-lg text-base sm:text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                    >
                      {yearOptions.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {loanPreview && (
                  <div className="px-3.5 py-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/60 text-xs text-slate-700 dark:text-slate-200 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Serão lançadas{' '}
                        <strong className="font-mono text-indigo-800 dark:text-indigo-300">
                          {loanPreview.remainingCount} parcelas ({loanPreview.start}/
                          {loanPreview.total} até {loanPreview.total}/{loanPreview.total})
                        </strong>
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        {loanPreview.startLabel} → {loanPreview.endLabel}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                      <span>Saldo restante total a pagar:</span>
                      <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatBRL(loanPreview.remainingTotal)}
                      </strong>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Category & Person */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {type !== 'income' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {type === 'loan' ? 'Categoria (opcional)' : 'Categoria'}
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg text-base sm:text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                  >
                    {type === 'loan' && <option value="">Sem categoria (Empréstimo)</option>}
                    {state.categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className={type === 'income' ? 'sm:col-span-2' : ''}>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Responsável
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                  {(
                    [
                      { id: 'david', label: davidName },
                      { id: 'ana', label: anaName },
                      { id: 'casal', label: type === 'loan' ? 'Ambos' : 'Casal' },
                    ] as Array<{ id: PersonId; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPersonId(opt.id)}
                      className={`px-2 py-2.5 sm:py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        personId === opt.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Credit Card Fields */}
            {type === 'credit' && (
              <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Cartão de Crédito
                    </label>
                    <select
                      value={cardId}
                      onChange={(e) => handleCardChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg text-base sm:text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                    >
                      {state.cards.map((card) => (
                        <option key={card.id} value={card.id}>
                          {card.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {!isEditing && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Número de Parcelas (1 a 48)
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={48}
                        value={installments}
                        onChange={(e) =>
                          setInstallments(
                            Math.max(1, Math.min(48, Number(e.target.value) || 1))
                          )
                        }
                        className="w-full px-3.5 py-2.5 rounded-lg text-base sm:text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                      />
                    </div>
                  )}
                </div>

                {!isEditing && (
                  <>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Mês da 1ª Fatura
                        </label>
                        <select
                          value={firstBillingMonth}
                          onChange={(e) => setFirstBillingMonth(Number(e.target.value))}
                          className="w-full px-3.5 py-2.5 rounded-lg text-base sm:text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                        >
                          {MONTHS_FULL.map((name, idx) => (
                            <option key={name} value={idx}>
                              {name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Ano da 1ª Fatura
                        </label>
                        <select
                          value={firstBillingYear}
                          onChange={(e) => setFirstBillingYear(Number(e.target.value))}
                          className="w-full px-3.5 py-2.5 rounded-lg text-base sm:text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                        >
                          {yearOptions.map((yr) => (
                            <option key={yr} value={yr}>
                              {yr}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {installments > 1 && (
                      <div className="space-y-2.5">
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                          O valor digitado acima corresponde ao:
                        </label>
                        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                          <button
                            type="button"
                            onClick={() => setAmountMode('total')}
                            className={`px-3 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                              amountMode === 'total'
                                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            Valor Total (dividir em {installments}x)
                          </button>
                          <button
                            type="button"
                            onClick={() => setAmountMode('installment')}
                            className={`px-3 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                              amountMode === 'installment'
                                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            Valor da Parcela
                          </button>
                        </div>

                        {installmentPreview && (
                          <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
                            <span>
                              Serão geradas{' '}
                              <strong className="font-mono text-slate-900 dark:text-slate-100">
                                {installmentPreview.count}x de{' '}
                                {formatBRL(installmentPreview.perInstallment)}
                              </strong>{' '}
                              (Total {formatBRL(installmentPreview.total)})
                            </span>
                            <span className="font-mono text-slate-500 dark:text-slate-400">
                              {installmentPreview.startLabel} → {installmentPreview.endLabel}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Fixed Bill Fields */}
            {type === 'fixed' && (
              <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Forma de Pagamento
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('debit')}
                        className={`px-3 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          paymentMethod === 'debit'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Débito / Pix
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('credit')}
                        className={`px-3 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          paymentMethod === 'credit'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Crédito
                      </button>
                    </div>
                  </div>

                  {paymentMethod === 'credit' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Cartão Vinculado
                      </label>
                      <select
                        value={cardId}
                        onChange={(e) => setCardId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg text-base sm:text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                      >
                        {state.cards.map((card) => (
                          <option key={card.id} value={card.id}>
                            {card.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {!isEditing && (
                  <label className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={repeatFixedMonths}
                      onChange={(e) => setRepeatFixedMonths(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded accent-teal-700"
                    />
                    <div className="text-xs">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        Repetir automaticamente nos meses seguintes?
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                        {repeatFixedMonths
                          ? `Gera lançamentos vinculados de ${MONTHS_SHORT[selectedMonth]}/${selectedYear} até Dez/${selectedYear}. Você poderá ajustar meses individuais depois.`
                          : `Cria apenas para ${MONTHS_FULL[selectedMonth]} de ${selectedYear}.`}
                      </div>
                    </div>
                  </label>
                )}
              </div>
            )}

            {/* Recurring Income Option */}
            {type === 'income' && !isEditing && (
              <label className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isRecurringIncome}
                  onChange={(e) => setIsRecurringIncome(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-teal-700"
                />
                <div className="text-xs">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    Entrada recorrente (repetir nos próximos meses)?
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Replica automaticamente até Dezembro do ano selecionado.
                  </div>
                </div>
              </label>
            )}

            {/* In-Memory Purchase Impact Simulator ("Posso Comprar Isso?") */}
            {!isEditing && type !== 'income' && showSimulator && purchaseSimulation && (
              <div
                className={`rounded-xl border p-4 space-y-3 ${
                  purchaseSimulation.verdict === 'negative'
                    ? 'bg-red-50/70 dark:bg-red-950/25 border-red-200 dark:border-red-900/60'
                    : purchaseSimulation.verdict === 'tight'
                      ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900/60'
                      : 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50'
                }`}
              >
                {/* Verdict Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    {purchaseSimulation.verdict === 'negative' ? (
                      <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    ) : purchaseSimulation.verdict === 'tight' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-semibold ${
                          purchaseSimulation.verdict === 'negative'
                            ? 'text-red-800 dark:text-red-300'
                            : purchaseSimulation.verdict === 'tight'
                              ? 'text-amber-800 dark:text-amber-300'
                              : 'text-emerald-800 dark:text-emerald-300'
                        }`}
                      >
                        {purchaseSimulation.verdict === 'negative'
                          ? `Alerta: saldo negativo projetado em ${purchaseSimulation.negativeCount} ${
                              purchaseSimulation.negativeCount === 1 ? 'mês' : 'meses'
                            }`
                          : purchaseSimulation.verdict === 'tight'
                            ? 'Atenção: orçamento apertado nos meses simulados'
                            : 'Dentro do orçamento previsto do casal'}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        Simulação em memória (nada foi salvo) · Menor saldo projetado:{' '}
                        <strong className="font-mono tabular-nums">
                          {formatBRL(purchaseSimulation.lowestAfterBalance)}
                        </strong>{' '}
                        em {purchaseSimulation.lowestMonthLabel}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSimulator(false)}
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 shrink-0 cursor-pointer"
                  >
                    Ocultar
                  </button>
                </div>

                {/* Month-by-Month Before vs After Table */}
                <div className="rounded-lg bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                  <div className="grid grid-cols-12 gap-1 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/40">
                    <div className="col-span-3">Mês</div>
                    <div className="col-span-3 text-right">Antes</div>
                    <div className="col-span-3 text-right">Novo</div>
                    <div className="col-span-3 text-right">Depois</div>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {purchaseSimulation.displayedMonths.map((row) => (
                      <div
                        key={`${row.year}-${row.month}`}
                        className="grid grid-cols-12 gap-1 px-3 py-2 text-xs font-mono tabular-nums items-center"
                      >
                        <div className="col-span-3 font-sans font-medium text-slate-800 dark:text-slate-200 truncate">
                          {row.label}
                        </div>
                        <div className="col-span-3 text-right text-slate-500 dark:text-slate-400">
                          {formatBRL(row.beforeBalance)}
                        </div>
                        <div className="col-span-3 text-right text-slate-700 dark:text-slate-300">
                          -{formatBRL(row.addedAmount)}
                        </div>
                        <div
                          className={`col-span-3 text-right font-semibold ${
                            row.status === 'negative'
                              ? 'text-red-600 dark:text-red-400'
                              : row.status === 'tight'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {formatBRL(row.afterBalance)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {(purchaseSimulation.hiddenMonthsCount > 0 ||
                  purchaseSimulation.hasEstimatedIncome) && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 space-y-0.5">
                    {purchaseSimulation.hiddenMonthsCount > 0 && (
                      <div>
                        Mostrando os 6 primeiros meses de {purchaseSimulation.totalAffectedMonths}{' '}
                        meses impactados (total simulado:{' '}
                        <span className="font-mono tabular-nums font-medium">
                          {formatBRL(purchaseSimulation.totalAddedAmount)}
                        </span>
                        ).
                      </div>
                    )}
                    {purchaseSimulation.hasEstimatedIncome && (
                      <div>
                        Meses futuros sem receita lançada usam a renda mensal mais recente como
                        base.
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Footer Actions */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              {!isEditing && type !== 'income' ? (
                <button
                  type="button"
                  disabled={parsedAmount <= 0}
                  onClick={() => setShowSimulator((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-medium border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    showSimulator
                      ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-300'
                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Calculator className="w-4 h-4 shrink-0" />
                  <span>{showSimulator ? 'Atualizando simulação' : 'Simular impacto'}</span>
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={closeTransactionModal}
                  className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="px-5 py-2.5 rounded-lg text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {isBusy
                    ? 'Salvando...'
                    : isEditing
                      ? 'Salvar alterações'
                      : 'Salvar lançamento'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <ScopeConfirmModal
        isOpen={Boolean(pendingPatch)}
        mode="edit"
        kind={editing?.installmentGroupId ? 'installment' : 'recurring'}
        itemTitle={editing?.description || ''}
        onSelect={handleConfirmScope}
        onCancel={() => setPendingPatch(null)}
      />
    </>
  );
}
