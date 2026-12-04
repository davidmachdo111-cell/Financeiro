export type PersonId = 'david' | 'ana' | 'casal';

export type IndividualPersonId = 'david' | 'ana';

export type PersonFilter = 'all' | IndividualPersonId;

export type TransactionType = 'income' | 'debit' | 'credit' | 'fixed' | 'loan';

export type FixedPaymentMethod = 'debit' | 'credit';

export type EditScope = 'single' | 'future' | 'all';

export type InvestmentCategory = 'emergencia' | 'renda_fixa' | 'renda_variavel';

export type ActiveSection =
  | 'monthly'
  | 'bills'
  | 'annual'
  | 'investments'
  | 'goals'
  | 'settings';

export type MonthlySubTab = 'overview' | 'bills' | 'transactions';

export type ThemeMode = 'light' | 'dark';

export type DefaultMonthMode = 'next_month' | 'current_month';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export interface Profile {
  id: IndividualPersonId;
  name: string;
  color: string;
  updatedAt?: string;
}

export interface Category {
  id: string;
  name: string;
  monthlyBudget: number;
  color: string;
  updatedAt?: string;
}

export interface CreditCard {
  id: string;
  name: string;
  holderId: IndividualPersonId;
  closingDay: number;
  dueDay: number;
  color: string;
  updatedAt?: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  description: string;
  amount: number;
  /** Purchase or reference date in ISO format YYYY-MM-DD */
  date: string;
  /** Target billing month 0..11 (January = 0, December = 11) */
  billingMonth: number;
  /** Target billing year e.g. 2026 */
  billingYear: number;
  personId: PersonId;
  categoryId?: string;
  cardId?: string;
  paymentMethod?: FixedPaymentMethod;
  dueDay?: number;
  isPaid?: boolean;
  /** Installment metadata (plain text label like "1/10", never converted to Date) */
  installmentGroupId?: string;
  installmentIndex?: number;
  installmentTotal?: number;
  installmentLabel?: string;
  /** Recurring bill / income linkage */
  recurringGroupId?: string;
  isRecurring?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface Investment {
  id: string;
  category: InvestmentCategory;
  description: string;
  amount: number;
  date: string;
  month: number;
  year: number;
  personId: PersonId;
  createdAt: string;
  updatedAt?: string;
}

export interface GoalContribution {
  id: string;
  amount: number;
  date: string;
  month: number;
  year: number;
  personId: PersonId;
  note?: string;
  updatedAt?: string;
}

export interface FinancialGoal {
  id: string;
  name: string;
  targetAmount: number;
  /** ISO YYYY-MM-DD */
  targetDate: string;
  contributions: GoalContribution[];
  createdAt: string;
  updatedAt?: string;
}

export interface FinanceState {
  version: number;
  profiles: Profile[];
  categories: Category[];
  cards: CreditCard[];
  transactions: Transaction[];
  /** Key format: `${cardId}_${year}_${month}` -> boolean */
  cardInvoicePayments: Record<string, boolean>;
  /** Last update ISO timestamp per card invoice payment key for smart merge */
  cardInvoicePaymentsUpdatedAt?: Record<string, string>;
  investments: Investment[];
  goals: FinancialGoal[];
  theme: ThemeMode;
  defaultMonthMode: DefaultMonthMode;
  /** Lightweight tombstone map (entity ID -> ISO deletion timestamp) to avoid resurrecting deleted items */
  deletedIds?: Record<string, string>;
  /** Last update ISO timestamp for shared preferences (e.g. defaultMonthMode) */
  settingsUpdatedAt?: string;
}

export interface BillItem {
  id: string;
  kind: 'fixed' | 'loan' | 'card_invoice';
  title: string;
  subtitle: string;
  amount: number;
  dueDay: number;
  isPaid: boolean;
  personId: PersonId;
  categoryName?: string;
  cardId?: string;
  transactionId?: string;
  itemCount?: number;
  invoiceKey?: string;
  transaction?: Transaction;
  installmentLabel?: string;
  remainingInstallments?: number;
  remainingTotalAmount?: number;
}

export interface ToastMessage {
  id: string;
  message: string;
  variant?: 'success' | 'info' | 'error';
}
