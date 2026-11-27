import React, { useEffect, useMemo, useState } from 'react';
import { X, ArrowDownLeft, ArrowUpRight, CreditCard as CreditCardIcon, Repeat } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  EditScope,
  FixedPaymentMethod,
  PersonId,
  TransactionType,
} from '../types/finance';
import {
  buildDateISO,
  formatBRL,
  formatNumberToInput,
  MONTHS_FULL,
  MONTHS_SHORT,
  parseMoneyInput,
} from '../utils/formatters';
import {
  isLinkedSeriesTransaction,
  UpdateTransactionPatch,
} from '../utils/installmentEngine';
import { ScopeConfirmModal } from './ScopeConfirmModal';

const TYPE_TABS: Array<{ id: TransactionType; label: string; icon: React.ReactNode }> = [
  { id: 'income', label: 'Entrada', icon: <ArrowDownLeft className="w-4 h-4" /> },
  { id: 'debit', label: 'Débito / Pix', icon: <ArrowUpRight className="w-4 h-4" /> },
  { id: 'credit', label: 'Crédito', icon: <CreditCardIcon className="w-4 h-4" /> },
  { id: 'fixed', label: 'Conta Fixa', icon: <Repeat className="w-4 h-4" /> },
];

export function TransactionModal() {
  const {
    state,
    selectedYear,
    selectedMonth,
    txModal,
    closeTransactionModal,
    addIncome,
    addDebit,
    addCredit,
    addFixed,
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

  // Recurrence flags
  const [isRecurringIncome, setIsRecurringIncome] = useState(false);
  const [repeatFixedMonths, setRepeatFixedMonths] = useState(true);

  const [error, setError] = useState('');
  const [pendingPatch, setPendingPatch] = useState<UpdateTransactionPatch | null>(null);

  const defaultCategoryId = state.categories[0]?.id || '';
  const defaultCardId = state.cards[0]?.id || '';

  useEffect(() => {
    if (!txModal.isOpen) return;
    setError('');
    setPendingPatch(null);

    if (editing) {
      setType(editing.type);
      setDescription(editing.description);
      setAmountInput(formatNumberToInput(editing.amount));
      setDate(editing.date);
      setPersonId(editing.personId);
      setCategoryId(editing.categoryId || defaultCategoryId);
      setCardId(editing.cardId || defaultCardId);
      setPaymentMethod(editing.paymentMethod || 'debit');
      setDueDay(editing.dueDay ?? 10);
      setInstallments(editing.installmentTotal ?? 1);
      setAmountMode('installment');
      setFirstBillingMonth(editing.billingMonth);
      setFirstBillingYear(editing.billingYear);
      setIsRecurringIncome(Boolean(editing.isRecurring));
      setRepeatFixedMonths(Boolean(editing.isRecurring));
    } else {
      const todayDay = new Date().getDate();
      setType(txModal.defaultType);
      setDescription('');
      setAmountInput('');
      setDate(buildDateISO(selectedYear, selectedMonth, todayDay));
      setPersonId('casal');
      setCategoryId(defaultCategoryId);
      setCardId(defaultCardId);
      setPaymentMethod('debit');
      setDueDay(10);
      setInstallments(1);
      setAmountMode('total');
      setFirstBillingMonth(selectedMonth);
      setFirstBillingYear(selectedYear);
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

  const davidName = state.profiles.find((p) => p.id === 'david')?.name || 'David';
  const anaName = state.profiles.find((p) => p.id === 'ana')?.name || 'Ana';

  if (!txModal.isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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

    if (type !== 'income' && !categoryId) {
      setError('Selecione uma categoria.');
      return;
    }

    if ((type === 'credit' || (type === 'fixed' && paymentMethod === 'credit')) && !cardId) {
      setError('Cadastre ou selecione um cartão de crédito.');
      return;
    }

    // Editing path
    if (isEditing && editing) {
      const patch: UpdateTransactionPatch = {
        description: description.trim(),
        amount: numericAmount,
        date,
        personId,
        categoryId: type !== 'income' ? categoryId : undefined,
        cardId:
          type === 'credit' || (type === 'fixed' && paymentMethod === 'credit')
            ? cardId
            : undefined,
        paymentMethod: type === 'fixed' ? paymentMethod : undefined,
        dueDay: type === 'fixed' ? dueDay : undefined,
      };

      if (isLinkedSeriesTransaction(editing, state.transactions)) {
        setPendingPatch(patch);
        return;
      }

      updateTransaction(editing.id, patch, 'single');
      closeTransactionModal();
      return;
    }

    // Create path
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
    }

    closeTransactionModal();
  };

  const handleConfirmScope = (scope: EditScope) => {
    if (!editing || !pendingPatch) return;
    updateTransaction(editing.id, pendingPatch, scope);
    setPendingPatch(null);
    closeTransactionModal();
  };

  const yearOptions = Array.from({ length: 7 }, (_, i) => selectedYear - 2 + i);

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tx-modal-title"
      >
        <div className="w-full sm:max-w-xl max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <div>
              <h2
                id="tx-modal-title"
                className="text-lg font-semibold text-slate-900 dark:text-slate-100"
              >
                {isEditing ? 'Editar lançamento' : 'Novo lançamento'}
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
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Type Selector */}
          {!isEditing && (
            <div className="px-6 pt-4 shrink-0">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                {TYPE_TABS.map((tab) => {
                  const active = type === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setType(tab.id);
                        setError('');
                      }}
                      className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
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
          <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
            {error && (
              <div className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-700 dark:text-red-300">
                {error}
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
                      : type === 'credit'
                        ? 'Ex.: Notebook, Mercado, Farmácia'
                        : 'Ex.: Padaria, Pix Feira, Uber'
                }
                autoFocus
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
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
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-lg text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                  />
                </div>
              </div>

              {type === 'fixed' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Dia de Vencimento
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={dueDay}
                    onChange={(e) =>
                      setDueDay(Math.max(1, Math.min(31, Number(e.target.value) || 1)))
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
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
                    className="w-full px-3.5 py-2.5 rounded-lg text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                  />
                </div>
              )}
            </div>

            {/* Category & Person */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {type !== 'income' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Categoria
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                  >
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
                  Pessoa
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                  {(
                    [
                      { id: 'david', label: davidName },
                      { id: 'ana', label: anaName },
                      { id: 'casal', label: 'Casal' },
                    ] as Array<{ id: PersonId; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPersonId(opt.id)}
                      className={`px-2 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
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
                      className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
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
                        min={1}
                        max={48}
                        value={installments}
                        onChange={(e) =>
                          setInstallments(
                            Math.max(1, Math.min(48, Number(e.target.value) || 1))
                          )
                        }
                        className="w-full px-3.5 py-2.5 rounded-lg text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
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
                          className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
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
                          className="w-full px-3.5 py-2.5 rounded-lg text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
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
                        className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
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

            {/* Footer Actions */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeTransactionModal}
                className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors cursor-pointer"
              >
                {isEditing ? 'Salvar alterações' : 'Salvar lançamento'}
              </button>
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
