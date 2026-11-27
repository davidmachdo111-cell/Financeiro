import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActiveSection,
  Category,
  CreditCard,
  DefaultMonthMode,
  EditScope,
  FinanceState,
  FinancialGoal,
  GoalContribution,
  IndividualPersonId,
  Investment,
  InvestmentCategory,
  PersonFilter,
  PersonId,
  SyncStatus,
  ToastMessage,
  Transaction,
  TransactionType,
} from '../types/finance';
import {
  exportBackupJson,
  exportTransactionsCsv,
  fetchRemoteState,
  parseBackupJson,
  storageService,
  subscribeToRemoteState,
  upsertRemoteState,
} from '../services/storageService';
import { isSupabaseConfigured } from '../services/supabaseClient';
import {
  buildCreditTransactions,
  buildDebitTransaction,
  buildFixedTransactions,
  buildIncomeTransactions,
  CreateCreditPayload,
  CreateDebitPayload,
  CreateFixedPayload,
  CreateIncomePayload,
  deleteTransactionsWithScope,
  UpdateTransactionPatch,
  updateTransactionsWithScope,
} from '../utils/installmentEngine';
import {
  createInitialFinanceState,
  generateId,
  getInitialReferenceMonthYear,
  MONTHS_FULL,
} from '../utils/formatters';

interface TransactionModalState {
  isOpen: boolean;
  defaultType: TransactionType;
  editingTransaction: Transaction | null;
}

interface FinanceContextValue {
  state: FinanceState;
  activeSection: ActiveSection;
  setActiveSection: (section: ActiveSection) => void;
  selectedYear: number;
  setSelectedYear: (year: number) => void;
  selectedMonth: number;
  setSelectedMonth: (month: number) => void;
  personFilter: PersonFilter;
  setPersonFilter: (filter: PersonFilter) => void;

  // Sync & Preferences
  syncStatus: SyncStatus;
  isSupabaseEnabled: boolean;
  updateDefaultMonthMode: (mode: DefaultMonthMode) => void;

  // Theme
  toggleTheme: () => void;

  // Modal state
  txModal: TransactionModalState;
  openNewTransactionModal: (defaultType?: TransactionType) => void;
  openEditTransactionModal: (tx: Transaction) => void;
  closeTransactionModal: () => void;

  // Transactions
  addIncome: (payload: CreateIncomePayload) => void;
  addDebit: (payload: CreateDebitPayload) => void;
  addCredit: (payload: CreateCreditPayload) => void;
  addFixed: (payload: CreateFixedPayload) => void;
  updateTransaction: (id: string, patch: UpdateTransactionPatch, scope?: EditScope) => void;
  deleteTransaction: (id: string, scope?: EditScope) => void;
  toggleFixedBillPaid: (transactionId: string) => void;
  toggleCardInvoicePaid: (invoiceKey: string) => void;

  // Categories
  addCategory: (name: string, monthlyBudget: number, color: string) => void;
  updateCategory: (id: string, patch: Partial<Omit<Category, 'id'>>) => void;
  deleteCategory: (id: string) => void;

  // Cards
  addCard: (card: Omit<CreditCard, 'id'>) => void;
  updateCard: (id: string, patch: Partial<Omit<CreditCard, 'id'>>) => void;
  deleteCard: (id: string) => void;

  // Profiles
  updateProfileName: (id: IndividualPersonId, name: string) => void;

  // Investments
  addInvestment: (payload: {
    category: InvestmentCategory;
    description: string;
    amount: number;
    date: string;
    month: number;
    year: number;
    personId: PersonId;
  }) => void;
  updateInvestment: (id: string, patch: Partial<Omit<Investment, 'id' | 'createdAt'>>) => void;
  deleteInvestment: (id: string) => void;

  // Goals
  addGoal: (payload: { name: string; targetAmount: number; targetDate: string }) => void;
  updateGoal: (id: string, patch: Partial<Pick<FinancialGoal, 'name' | 'targetAmount' | 'targetDate'>>) => void;
  deleteGoal: (id: string) => void;
  addGoalContribution: (
    goalId: string,
    contribution: Omit<GoalContribution, 'id'>
  ) => void;
  deleteGoalContribution: (goalId: string, contributionId: string) => void;

  // Backup / Reset
  exportJson: () => void;
  exportCsv: () => void;
  importJson: (jsonText: string) => { ok: boolean; error?: string };
  clearAllData: () => void;

  // Toasts
  toasts: ToastMessage[];
  notify: (message: string, variant?: ToastMessage['variant']) => void;
  dismissToast: (id: string) => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const initialStateRef = useRef<FinanceState | null>(null);
  if (!initialStateRef.current) {
    initialStateRef.current = storageService.load();
  }

  const [state, setState] = useState<FinanceState>(initialStateRef.current);
  const [activeSection, setActiveSection] = useState<ActiveSection>('monthly');

  const initialPeriod = useMemo(
    () => getInitialReferenceMonthYear(initialStateRef.current?.defaultMonthMode ?? 'next_month'),
    []
  );
  const [selectedYear, setSelectedYear] = useState<number>(initialPeriod.year);
  const [selectedMonth, setSelectedMonth] = useState<number>(initialPeriod.month);
  const [personFilter, setPersonFilter] = useState<PersonFilter>('all');

  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isSupabaseConfigured ? 'syncing' : 'local'
  );

  // Refs to prevent echo loops and track manual navigation before remote hydration
  const clientIdRef = useRef<string>(generateId('client'));
  const isHydratedRef = useRef<boolean>(!isSupabaseConfigured);
  const skipNextPushRef = useRef<boolean>(false);
  const userChangedMonthRef = useRef<boolean>(false);
  const pushTimerRef = useRef<number | null>(null);

  const handleSetSelectedYear = useCallback((year: number) => {
    userChangedMonthRef.current = true;
    setSelectedYear(year);
  }, []);

  const handleSetSelectedMonth = useCallback((month: number) => {
    userChangedMonthRef.current = true;
    setSelectedMonth(month);
  }, []);

  const [txModal, setTxModal] = useState<TransactionModalState>({
    isOpen: false,
    defaultType: 'debit',
    editingTransaction: null,
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, variant: ToastMessage['variant'] = 'success') => {
      const id = generateId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  // Initial Supabase hydration + Realtime subscription
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setSyncStatus('local');
      isHydratedRef.current = true;
      return;
    }

    let isMounted = true;
    const clientId = clientIdRef.current;

    const bootstrapRemote = async () => {
      setSyncStatus('syncing');
      const result = await fetchRemoteState();
      if (!isMounted) return;

      if (!result.ok) {
        setSyncStatus('error');
        isHydratedRef.current = true;
        return;
      }

      if (result.state) {
        skipNextPushRef.current = true;
        setState((prev) => ({
          ...result.state!,
          // Keep device-local visual theme preference
          theme: prev.theme,
        }));
        storageService.save({
          ...result.state,
          theme: initialStateRef.current?.theme ?? result.state.theme,
        });
        if (!userChangedMonthRef.current) {
          const remotePeriod = getInitialReferenceMonthYear(result.state.defaultMonthMode);
          setSelectedYear(remotePeriod.year);
          setSelectedMonth(remotePeriod.month);
        }
        isHydratedRef.current = true;
        setSyncStatus('synced');
      } else {
        // First time initializing household row in Supabase
        const seedResult = await upsertRemoteState(
          initialStateRef.current ?? storageService.load(),
          clientId
        );
        if (!isMounted) return;
        isHydratedRef.current = true;
        setSyncStatus(seedResult.ok ? 'synced' : 'error');
      }
    };

    void bootstrapRemote();

    const unsubscribe = subscribeToRemoteState({
      clientId,
      onRemoteState: (remoteState) => {
        if (!isMounted) return;
        skipNextPushRef.current = true;
        setState((prev) => {
          const merged: FinanceState = {
            ...remoteState,
            theme: prev.theme,
          };
          storageService.save(merged);
          return merged;
        });
        setSyncStatus('synced');
      },
      onRemoteDelete: () => {
        if (!isMounted) return;
        skipNextPushRef.current = true;
        setState((prev) => {
          const fresh = createInitialFinanceState(prev.theme, prev.defaultMonthMode);
          storageService.save(fresh);
          return fresh;
        });
        setSyncStatus('synced');
      },
      onStatusChange: (status) => {
        if (!isMounted) return;
        if (status === 'SUBSCRIBED' && isHydratedRef.current) {
          setSyncStatus('synced');
        } else if (status === 'ERROR') {
          setSyncStatus('error');
        }
      },
    });

    return () => {
      isMounted = false;
      unsubscribe?.();
      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current);
      }
    };
  }, []);

  // Persist to localStorage immediately and sync local changes to Supabase
  useEffect(() => {
    storageService.save(state);

    if (!isSupabaseConfigured || !isHydratedRef.current) {
      return;
    }

    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }

    setSyncStatus('syncing');
    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current);
    }

    pushTimerRef.current = window.setTimeout(() => {
      void upsertRemoteState(state, clientIdRef.current).then((res) => {
        setSyncStatus(res.ok ? 'synced' : 'error');
      });
    }, 250);
  }, [state]);

  // Sync Tailwind dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  const toggleTheme = useCallback(() => {
    skipNextPushRef.current = true;
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const updateDefaultMonthMode = useCallback(
    (mode: DefaultMonthMode) => {
      setState((prev) => ({
        ...prev,
        defaultMonthMode: mode,
      }));
      const target = getInitialReferenceMonthYear(mode);
      notify(
        mode === 'next_month'
          ? `Abertura padrão definida para o próximo mês (${MONTHS_FULL[target.month]}/${target.year}).`
          : `Abertura padrão definida para o mês atual (${MONTHS_FULL[target.month]}/${target.year}).`
      );
    },
    [notify]
  );

  const openNewTransactionModal = useCallback((defaultType: TransactionType = 'debit') => {
    setTxModal({
      isOpen: true,
      defaultType,
      editingTransaction: null,
    });
  }, []);

  const openEditTransactionModal = useCallback((tx: Transaction) => {
    setTxModal({
      isOpen: true,
      defaultType: tx.type,
      editingTransaction: tx,
    });
  }, []);

  const closeTransactionModal = useCallback(() => {
    setTxModal((prev) => ({ ...prev, isOpen: false, editingTransaction: null }));
  }, []);

  // --- Transactions ---
  const addIncome = useCallback(
    (payload: CreateIncomePayload) => {
      const created = buildIncomeTransactions(payload);
      setState((prev) => ({
        ...prev,
        transactions: [...prev.transactions, ...created],
      }));
      notify(
        created.length > 1
          ? `Entrada recorrente criada em ${created.length} meses.`
          : 'Entrada lançada com sucesso.'
      );
    },
    [notify]
  );

  const addDebit = useCallback(
    (payload: CreateDebitPayload) => {
      const created = buildDebitTransaction(payload);
      setState((prev) => ({
        ...prev,
        transactions: [...prev.transactions, created],
      }));
      notify('Gasto no Débito/Pix salvo.');
    },
    [notify]
  );

  const addCredit = useCallback(
    (payload: CreateCreditPayload) => {
      const created = buildCreditTransactions(payload);
      setState((prev) => ({
        ...prev,
        transactions: [...prev.transactions, ...created],
      }));
      notify(
        created.length > 1
          ? `Compra parcelada em ${created.length}x lançada nas faturas.`
          : 'Gasto no cartão de crédito salvo.'
      );
    },
    [notify]
  );

  const addFixed = useCallback(
    (payload: CreateFixedPayload) => {
      const created = buildFixedTransactions(payload);
      setState((prev) => ({
        ...prev,
        transactions: [...prev.transactions, ...created],
      }));
      notify(
        created.length > 1
          ? `Conta fixa replicada em ${created.length} meses.`
          : 'Conta fixa adicionada ao mês.'
      );
    },
    [notify]
  );

  const updateTransaction = useCallback(
    (id: string, patch: UpdateTransactionPatch, scope: EditScope = 'single') => {
      setState((prev) => ({
        ...prev,
        transactions: updateTransactionsWithScope(prev.transactions, id, patch, scope),
      }));
      notify(
        scope === 'single'
          ? 'Lançamento atualizado.'
          : scope === 'future'
            ? 'Este e os lançamentos futuros foram atualizados.'
            : 'Todos os lançamentos da série foram atualizados.'
      );
    },
    [notify]
  );

  const deleteTransaction = useCallback(
    (id: string, scope: EditScope = 'single') => {
      setState((prev) => ({
        ...prev,
        transactions: deleteTransactionsWithScope(prev.transactions, id, scope),
      }));
      notify(
        scope === 'single'
          ? 'Lançamento excluído.'
          : scope === 'future'
            ? 'Este e os lançamentos futuros foram excluídos.'
            : 'Toda a série foi excluída.'
      );
    },
    [notify]
  );

  const toggleFixedBillPaid = useCallback(
    (transactionId: string) => {
      let nextStatus = false;
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) => {
          if (t.id !== transactionId) return t;
          nextStatus = !t.isPaid;
          return { ...t, isPaid: nextStatus };
        }),
      }));
      notify(nextStatus ? 'Conta marcada como paga.' : 'Conta marcada como pendente.', 'info');
    },
    [notify]
  );

  const toggleCardInvoicePaid = useCallback(
    (invoiceKey: string) => {
      let nextStatus = false;
      setState((prev) => {
        nextStatus = !prev.cardInvoicePayments[invoiceKey];
        return {
          ...prev,
          cardInvoicePayments: {
            ...prev.cardInvoicePayments,
            [invoiceKey]: nextStatus,
          },
        };
      });
      notify(nextStatus ? 'Fatura marcada como paga.' : 'Fatura reaberta como pendente.', 'info');
    },
    [notify]
  );

  // --- Categories ---
  const addCategory = useCallback(
    (name: string, monthlyBudget: number, color: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const newCat: Category = {
        id: generateId('cat'),
        name: trimmed,
        monthlyBudget: Math.max(0, Math.round(monthlyBudget * 100) / 100),
        color,
      };
      setState((prev) => ({ ...prev, categories: [...prev.categories, newCat] }));
      notify(`Categoria "${trimmed}" criada.`);
    },
    [notify]
  );

  const updateCategory = useCallback(
    (id: string, patch: Partial<Omit<Category, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        categories: prev.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }));
      notify('Categoria atualizada.');
    },
    [notify]
  );

  const deleteCategory = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c.id !== id),
      }));
      notify('Categoria removida.', 'info');
    },
    [notify]
  );

  // --- Cards ---
  const addCard = useCallback(
    (card: Omit<CreditCard, 'id'>) => {
      const created: CreditCard = {
        ...card,
        id: generateId('card'),
        name: card.name.trim(),
      };
      setState((prev) => ({ ...prev, cards: [...prev.cards, created] }));
      notify(`Cartão "${created.name}" adicionado.`);
    },
    [notify]
  );

  const updateCard = useCallback(
    (id: string, patch: Partial<Omit<CreditCard, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        cards: prev.cards.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }));
      notify('Cartão atualizado.');
    },
    [notify]
  );

  const deleteCard = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        cards: prev.cards.filter((c) => c.id !== id),
      }));
      notify('Cartão removido.', 'info');
    },
    [notify]
  );

  // --- Profiles ---
  const updateProfileName = useCallback(
    (id: IndividualPersonId, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      setState((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) => (p.id === id ? { ...p, name: trimmed } : p)),
      }));
      notify('Perfil atualizado.');
    },
    [notify]
  );

  // --- Investments ---
  const addInvestment = useCallback(
    (payload: {
      category: InvestmentCategory;
      description: string;
      amount: number;
      date: string;
      month: number;
      year: number;
      personId: PersonId;
    }) => {
      const created: Investment = {
        id: generateId('inv'),
        ...payload,
        description: payload.description.trim(),
        amount: Math.round(payload.amount * 100) / 100,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        investments: [...prev.investments, created],
      }));
      notify('Aporte registrado em Investimentos.');
    },
    [notify]
  );

  const updateInvestment = useCallback(
    (id: string, patch: Partial<Omit<Investment, 'id' | 'createdAt'>>) => {
      setState((prev) => ({
        ...prev,
        investments: prev.investments.map((inv) =>
          inv.id === id ? { ...inv, ...patch } : inv
        ),
      }));
      notify('Aporte atualizado.');
    },
    [notify]
  );

  const deleteInvestment = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        investments: prev.investments.filter((inv) => inv.id !== id),
      }));
      notify('Aporte removido.', 'info');
    },
    [notify]
  );

  // --- Goals ---
  const addGoal = useCallback(
    (payload: { name: string; targetAmount: number; targetDate: string }) => {
      const created: FinancialGoal = {
        id: generateId('goal'),
        name: payload.name.trim(),
        targetAmount: Math.round(payload.targetAmount * 100) / 100,
        targetDate: payload.targetDate,
        contributions: [],
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, goals: [...prev.goals, created] }));
      notify(`Meta "${created.name}" criada.`);
    },
    [notify]
  );

  const updateGoal = useCallback(
    (
      id: string,
      patch: Partial<Pick<FinancialGoal, 'name' | 'targetAmount' | 'targetDate'>>
    ) => {
      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)),
      }));
      notify('Meta atualizada.');
    },
    [notify]
  );

  const deleteGoal = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== id),
      }));
      notify('Meta excluída.', 'info');
    },
    [notify]
  );

  const addGoalContribution = useCallback(
    (goalId: string, contribution: Omit<GoalContribution, 'id'>) => {
      const created: GoalContribution = {
        ...contribution,
        id: generateId('contrib'),
        amount: Math.round(contribution.amount * 100) / 100,
      };
      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) =>
          g.id === goalId
            ? { ...g, contributions: [...g.contributions, created] }
            : g
        ),
      }));
      notify('Aporte adicionado à meta.');
    },
    [notify]
  );

  const deleteGoalContribution = useCallback(
    (goalId: string, contributionId: string) => {
      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) =>
          g.id === goalId
            ? {
                ...g,
                contributions: g.contributions.filter((c) => c.id !== contributionId),
              }
            : g
        ),
      }));
      notify('Aporte removido da meta.', 'info');
    },
    [notify]
  );

  // --- Backup / Reset ---
  const exportJson = useCallback(() => {
    exportBackupJson(state);
    notify('Backup JSON exportado.');
  }, [state, notify]);

  const exportCsv = useCallback(() => {
    exportTransactionsCsv(state);
    notify('Relatório CSV exportado.');
  }, [state, notify]);

  const importJson = useCallback(
    (jsonText: string) => {
      const result = parseBackupJson(jsonText);
      if (!result.ok) {
        notify(result.error, 'error');
        return { ok: false, error: result.error };
      }
      setState(result.state);
      notify('Backup restaurado com sucesso.');
      return { ok: true };
    },
    [notify]
  );

  const clearAllData = useCallback(() => {
    const fresh = storageService.clear();
    setState((prev) => ({
      ...fresh,
      theme: prev.theme,
      defaultMonthMode: prev.defaultMonthMode,
    }));
    notify('Todos os dados foram limpos e o aplicativo foi zerado.', 'info');
  }, [notify]);

  const value: FinanceContextValue = useMemo(
    () => ({
      state,
      activeSection,
      setActiveSection,
      selectedYear,
      setSelectedYear: handleSetSelectedYear,
      selectedMonth,
      setSelectedMonth: handleSetSelectedMonth,
      personFilter,
      setPersonFilter,
      syncStatus,
      isSupabaseEnabled: isSupabaseConfigured,
      updateDefaultMonthMode,
      toggleTheme,
      txModal,
      openNewTransactionModal,
      openEditTransactionModal,
      closeTransactionModal,
      addIncome,
      addDebit,
      addCredit,
      addFixed,
      updateTransaction,
      deleteTransaction,
      toggleFixedBillPaid,
      toggleCardInvoicePaid,
      addCategory,
      updateCategory,
      deleteCategory,
      addCard,
      updateCard,
      deleteCard,
      updateProfileName,
      addInvestment,
      updateInvestment,
      deleteInvestment,
      addGoal,
      updateGoal,
      deleteGoal,
      addGoalContribution,
      deleteGoalContribution,
      exportJson,
      exportCsv,
      importJson,
      clearAllData,
      toasts,
      notify,
      dismissToast,
    }),
    [
      state,
      activeSection,
      selectedYear,
      handleSetSelectedYear,
      selectedMonth,
      handleSetSelectedMonth,
      personFilter,
      syncStatus,
      updateDefaultMonthMode,
      toggleTheme,
      txModal,
      openNewTransactionModal,
      openEditTransactionModal,
      closeTransactionModal,
      addIncome,
      addDebit,
      addCredit,
      addFixed,
      updateTransaction,
      deleteTransaction,
      toggleFixedBillPaid,
      toggleCardInvoicePaid,
      addCategory,
      updateCategory,
      deleteCategory,
      addCard,
      updateCard,
      deleteCard,
      updateProfileName,
      addInvestment,
      updateInvestment,
      deleteInvestment,
      addGoal,
      updateGoal,
      deleteGoal,
      addGoalContribution,
      deleteGoalContribution,
      exportJson,
      exportCsv,
      importJson,
      clearAllData,
      toasts,
      notify,
      dismissToast,
    ]
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) {
    throw new Error('useFinance deve ser usado dentro de FinanceProvider');
  }
  return ctx;
}
