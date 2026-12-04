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
  loadDeviceOwner,
  mergeFinanceStates,
  parseBackupJson,
  pruneDeletedIds,
  saveDeviceOwner,
  storageService,
  subscribeToRemoteState,
  syncRemoteStateWithMerge,
} from '../services/storageService';
import { isSupabaseConfigured } from '../services/supabaseClient';
import {
  buildCreditTransactions,
  buildDebitTransaction,
  buildFixedTransactions,
  buildIncomeTransactions,
  buildLoanTransactions,
  CreateCreditPayload,
  CreateDebitPayload,
  CreateFixedPayload,
  CreateIncomePayload,
  CreateLoanPayload,
  deleteTransactionsWithScope,
  getDeletedTransactionIdsWithScope,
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
  deviceOwner: IndividualPersonId | null;
  setDeviceOwner: (owner: IndividualPersonId | null) => void;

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
  addLoan: (payload: CreateLoanPayload) => void;
  updateTransaction: (id: string, patch: UpdateTransactionPatch, scope?: EditScope) => void;
  deleteTransaction: (id: string, scope?: EditScope) => void;
  toggleFixedBillPaid: (transactionId: string) => void;
  toggleTransactionPaid: (transactionId: string) => void;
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
  const [deviceOwner, setDeviceOwnerState] = useState<IndividualPersonId | null>(() =>
    loadDeviceOwner()
  );

  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isSupabaseConfigured ? 'syncing' : 'local'
  );

  // Refs to prevent echo loops, detect remote version conflicts, and serialize pushes
  const clientIdRef = useRef<string>(generateId('client'));
  const isHydratedRef = useRef<boolean>(!isSupabaseConfigured);
  const skipNextPushRef = useRef<boolean>(false);
  const userChangedMonthRef = useRef<boolean>(false);
  const pushTimerRef = useRef<number | null>(null);
  const lastKnownServerUpdatedAtRef = useRef<string | null>(null);
  const hasPendingLocalChangesRef = useRef<boolean>(false);
  const syncSeqRef = useRef<number>(0);
  const latestStateRef = useRef<FinanceState>(state);
  latestStateRef.current = state;

  const withDeletedIds = useCallback(
    (
      prevDeleted: Record<string, string> | undefined,
      idsToDelete: string[],
      nowIso: string
    ): Record<string, string> => {
      const next = pruneDeletedIds(prevDeleted);
      for (const delId of idsToDelete) {
        if (delId) {
          next[delId] = nowIso;
        }
      }
      return next;
    },
    []
  );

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

      lastKnownServerUpdatedAtRef.current = result.updatedAt;

      if (result.state) {
        const localSnapshot = latestStateRef.current;
        const hasLocalOfflineData =
          localSnapshot.transactions.length > 0 ||
          localSnapshot.investments.length > 0 ||
          localSnapshot.goals.length > 0 ||
          Object.keys(localSnapshot.deletedIds ?? {}).length > 0 ||
          Object.keys(localSnapshot.cardInvoicePayments ?? {}).length > 0;

        const mergedRemote = hasLocalOfflineData
          ? mergeFinanceStates(localSnapshot, result.state)
          : { ...result.state, theme: localSnapshot.theme };

        const remoteComparable = JSON.stringify({
          ...result.state,
          theme: 'light',
        });
        const mergedComparable = JSON.stringify({
          ...mergedRemote,
          theme: 'light',
        });

        const hasLocalAdditionsToPush = mergedComparable !== remoteComparable;
        if (!hasLocalAdditionsToPush) {
          skipNextPushRef.current = true;
        }

        setState((prev) => {
          const next = { ...mergedRemote, theme: prev.theme };
          storageService.save(next);
          return next;
        });

        if (!userChangedMonthRef.current) {
          const remotePeriod = getInitialReferenceMonthYear(mergedRemote.defaultMonthMode);
          setSelectedYear(remotePeriod.year);
          setSelectedMonth(remotePeriod.month);
        }
        isHydratedRef.current = true;
        setSyncStatus(hasLocalAdditionsToPush ? 'syncing' : 'synced');
      } else {
        // First time initializing household row in Supabase
        const seedResult = await syncRemoteStateWithMerge(
          latestStateRef.current,
          clientId,
          null
        );
        if (!isMounted) return;
        lastKnownServerUpdatedAtRef.current = seedResult.serverUpdatedAt;
        if (seedResult.ok && seedResult.merged) {
          skipNextPushRef.current = true;
          setState((prev) => {
            const next = { ...seedResult.state, theme: prev.theme };
            storageService.save(next);
            return next;
          });
        }
        isHydratedRef.current = true;
        setSyncStatus(seedResult.ok ? 'synced' : 'error');
      }
    };

    void bootstrapRemote();

    const unsubscribe = subscribeToRemoteState({
      clientId,
      onRemoteState: (remoteState, _eventType, serverUpdatedAt) => {
        if (!isMounted) return;
        if (serverUpdatedAt) {
          lastKnownServerUpdatedAtRef.current = serverUpdatedAt;
        }
        const pendingLocal = hasPendingLocalChangesRef.current;
        if (!pendingLocal) {
          skipNextPushRef.current = true;
        }
        setState((prev) => {
          const merged = mergeFinanceStates(prev, remoteState);
          const next: FinanceState = {
            ...merged,
            theme: prev.theme,
          };
          storageService.save(next);
          return next;
        });
        if (!pendingLocal) {
          setSyncStatus('synced');
        }
      },
      onRemoteDelete: () => {
        if (!isMounted) return;
        lastKnownServerUpdatedAtRef.current = null;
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
        if (status === 'SUBSCRIBED' && isHydratedRef.current && !hasPendingLocalChangesRef.current) {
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

  // Persist to localStorage immediately and sync local changes with smart conflict merge
  useEffect(() => {
    storageService.save(state);

    if (!isSupabaseConfigured || !isHydratedRef.current) {
      return;
    }

    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }

    const seq = ++syncSeqRef.current;
    hasPendingLocalChangesRef.current = true;
    setSyncStatus('syncing');

    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current);
    }

    pushTimerRef.current = window.setTimeout(() => {
      const stateSnapshot = latestStateRef.current;
      void syncRemoteStateWithMerge(
        stateSnapshot,
        clientIdRef.current,
        lastKnownServerUpdatedAtRef.current
      ).then((res) => {
        // If newer local edits arrived while this sync was in-flight, keep the older
        // server timestamp so the upcoming sync merges any concurrent remote changes.
        if (seq !== syncSeqRef.current) {
          return;
        }

        hasPendingLocalChangesRef.current = false;

        if (!res.ok) {
          setSyncStatus('error');
          return;
        }

        if (res.serverUpdatedAt) {
          lastKnownServerUpdatedAtRef.current = res.serverUpdatedAt;
        }

        if (res.merged) {
          skipNextPushRef.current = true;
          setState((prev) => {
            const next: FinanceState = {
              ...res.state,
              theme: prev.theme,
            };
            storageService.save(next);
            return next;
          });
        }

        setSyncStatus('synced');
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
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        defaultMonthMode: mode,
        settingsUpdatedAt: nowIso,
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

  const setDeviceOwner = useCallback(
    (owner: IndividualPersonId | null) => {
      setDeviceOwnerState(owner);
      saveDeviceOwner(owner);
      const label =
        owner === null
          ? 'Casal (sem padrão individual)'
          : state.profiles.find((p) => p.id === owner)?.name ||
            (owner === 'david' ? 'David' : 'Ana');
      notify(`Este aparelho foi definido para ${label}.`, 'info');
    },
    [notify, state.profiles]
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

  const addLoan = useCallback(
    (payload: CreateLoanPayload) => {
      const created = buildLoanTransactions(payload);
      setState((prev) => ({
        ...prev,
        transactions: [...prev.transactions, ...created],
      }));
      notify(
        created.length > 1
          ? `Empréstimo cadastrado (${created.length} parcelas: ${created[0].installmentLabel} até ${created[created.length - 1].installmentLabel}).`
          : 'Parcela de empréstimo cadastrada.'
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
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const deletedIds = getDeletedTransactionIdsWithScope(prev.transactions, id, scope);
        return {
          ...prev,
          transactions: deleteTransactionsWithScope(prev.transactions, id, scope),
          deletedIds: withDeletedIds(prev.deletedIds, deletedIds, nowIso),
        };
      });
      notify(
        scope === 'single'
          ? 'Lançamento excluído.'
          : scope === 'future'
            ? 'Este e os lançamentos futuros foram excluídos.'
            : 'Toda a série foi excluída.'
      );
    },
    [notify, withDeletedIds]
  );

  const toggleTransactionPaid = useCallback(
    (transactionId: string) => {
      let nextStatus = false;
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) => {
          if (t.id !== transactionId) return t;
          const currentPaid = t.type === 'debit' ? t.isPaid !== false : Boolean(t.isPaid);
          nextStatus = !currentPaid;
          return { ...t, isPaid: nextStatus, updatedAt: nowIso };
        }),
      }));
      notify(nextStatus ? 'Marcado como pago.' : 'Marcado como pendente.', 'info');
    },
    [notify]
  );

  const toggleFixedBillPaid = toggleTransactionPaid;

  const toggleCardInvoicePaid = useCallback(
    (invoiceKey: string) => {
      let nextStatus = false;
      const nowIso = new Date().toISOString();
      setState((prev) => {
        nextStatus = !prev.cardInvoicePayments[invoiceKey];
        return {
          ...prev,
          cardInvoicePayments: {
            ...prev.cardInvoicePayments,
            [invoiceKey]: nextStatus,
          },
          cardInvoicePaymentsUpdatedAt: {
            ...(prev.cardInvoicePaymentsUpdatedAt ?? {}),
            [invoiceKey]: nowIso,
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
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, categories: [...prev.categories, newCat] }));
      notify(`Categoria "${trimmed}" criada.`);
    },
    [notify]
  );

  const updateCategory = useCallback(
    (id: string, patch: Partial<Omit<Category, 'id'>>) => {
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: nowIso } : c
        ),
      }));
      notify('Categoria atualizada.');
    },
    [notify]
  );

  const deleteCategory = useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c.id !== id),
        deletedIds: withDeletedIds(prev.deletedIds, [id], nowIso),
      }));
      notify('Categoria removida.', 'info');
    },
    [notify, withDeletedIds]
  );

  // --- Cards ---
  const addCard = useCallback(
    (card: Omit<CreditCard, 'id'>) => {
      const created: CreditCard = {
        ...card,
        id: generateId('card'),
        name: card.name.trim(),
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, cards: [...prev.cards, created] }));
      notify(`Cartão "${created.name}" adicionado.`);
    },
    [notify]
  );

  const updateCard = useCallback(
    (id: string, patch: Partial<Omit<CreditCard, 'id'>>) => {
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        cards: prev.cards.map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: nowIso } : c
        ),
      }));
      notify('Cartão atualizado.');
    },
    [notify]
  );

  const deleteCard = useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        cards: prev.cards.filter((c) => c.id !== id),
        deletedIds: withDeletedIds(prev.deletedIds, [id], nowIso),
      }));
      notify('Cartão removido.', 'info');
    },
    [notify, withDeletedIds]
  );

  // --- Profiles ---
  const updateProfileName = useCallback(
    (id: IndividualPersonId, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) =>
          p.id === id ? { ...p, name: trimmed, updatedAt: nowIso } : p
        ),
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
      const nowIso = new Date().toISOString();
      const created: Investment = {
        id: generateId('inv'),
        ...payload,
        description: payload.description.trim(),
        amount: Math.round(payload.amount * 100) / 100,
        createdAt: nowIso,
        updatedAt: nowIso,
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
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        investments: prev.investments.map((inv) =>
          inv.id === id ? { ...inv, ...patch, updatedAt: nowIso } : inv
        ),
      }));
      notify('Aporte atualizado.');
    },
    [notify]
  );

  const deleteInvestment = useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        investments: prev.investments.filter((inv) => inv.id !== id),
        deletedIds: withDeletedIds(prev.deletedIds, [id], nowIso),
      }));
      notify('Aporte removido.', 'info');
    },
    [notify, withDeletedIds]
  );

  // --- Goals ---
  const addGoal = useCallback(
    (payload: { name: string; targetAmount: number; targetDate: string }) => {
      const nowIso = new Date().toISOString();
      const created: FinancialGoal = {
        id: generateId('goal'),
        name: payload.name.trim(),
        targetAmount: Math.round(payload.targetAmount * 100) / 100,
        targetDate: payload.targetDate,
        contributions: [],
        createdAt: nowIso,
        updatedAt: nowIso,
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
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) =>
          g.id === id ? { ...g, ...patch, updatedAt: nowIso } : g
        ),
      }));
      notify('Meta atualizada.');
    },
    [notify]
  );

  const deleteGoal = useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const target = prev.goals.find((g) => g.id === id);
        const idsToTombstone = [
          id,
          ...(target ? target.contributions.map((c) => c.id) : []),
        ];
        return {
          ...prev,
          goals: prev.goals.filter((g) => g.id !== id),
          deletedIds: withDeletedIds(prev.deletedIds, idsToTombstone, nowIso),
        };
      });
      notify('Meta excluída.', 'info');
    },
    [notify, withDeletedIds]
  );

  const addGoalContribution = useCallback(
    (goalId: string, contribution: Omit<GoalContribution, 'id'>) => {
      const nowIso = new Date().toISOString();
      const created: GoalContribution = {
        ...contribution,
        id: generateId('contrib'),
        amount: Math.round(contribution.amount * 100) / 100,
        updatedAt: nowIso,
      };
      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) =>
          g.id === goalId
            ? { ...g, updatedAt: nowIso, contributions: [...g.contributions, created] }
            : g
        ),
      }));
      notify('Aporte adicionado à meta.');
    },
    [notify]
  );

  const deleteGoalContribution = useCallback(
    (goalId: string, contributionId: string) => {
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) =>
          g.id === goalId
            ? {
                ...g,
                updatedAt: nowIso,
                contributions: g.contributions.filter((c) => c.id !== contributionId),
              }
            : g
        ),
        deletedIds: withDeletedIds(prev.deletedIds, [contributionId], nowIso),
      }));
      notify('Aporte removido da meta.', 'info');
    },
    [notify, withDeletedIds]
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
    const nowIso = new Date().toISOString();
    const fresh = storageService.clear();
    setState((prev) => {
      const freshCategoryIds = new Set(fresh.categories.map((c) => c.id));
      const freshCardIds = new Set(fresh.cards.map((c) => c.id));
      const idsToTombstone: string[] = [
        ...prev.transactions.map((t) => t.id),
        ...prev.investments.map((inv) => inv.id),
        ...prev.goals.flatMap((g) => [g.id, ...g.contributions.map((c) => c.id)]),
        ...prev.categories.filter((c) => !freshCategoryIds.has(c.id)).map((c) => c.id),
        ...prev.cards.filter((c) => !freshCardIds.has(c.id)).map((c) => c.id),
      ];
      return {
        ...fresh,
        theme: prev.theme,
        defaultMonthMode: prev.defaultMonthMode,
        settingsUpdatedAt: nowIso,
        deletedIds: withDeletedIds(prev.deletedIds, idsToTombstone, nowIso),
      };
    });
    notify('Todos os dados foram limpos e o aplicativo foi zerado.', 'info');
  }, [notify, withDeletedIds]);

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
      deviceOwner,
      setDeviceOwner,
      toggleTheme,
      txModal,
      openNewTransactionModal,
      openEditTransactionModal,
      closeTransactionModal,
      addIncome,
      addDebit,
      addCredit,
      addFixed,
      addLoan,
      updateTransaction,
      deleteTransaction,
      toggleFixedBillPaid,
      toggleTransactionPaid,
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
      deviceOwner,
      setDeviceOwner,
      toggleTheme,
      txModal,
      openNewTransactionModal,
      openEditTransactionModal,
      closeTransactionModal,
      addIncome,
      addDebit,
      addCredit,
      addFixed,
      addLoan,
      updateTransaction,
      deleteTransaction,
      toggleFixedBillPaid,
      toggleTransactionPaid,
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
