export type IncomeSource =
  | 'Salaire'
  | 'Prime'
  | 'Revenus commerciaux'
  | 'Activités secondaires'
  | 'Autres revenus';

export const INCOME_SOURCES: IncomeSource[] = [
  'Salaire',
  'Prime',
  'Revenus commerciaux',
  'Activités secondaires',
  'Autres revenus',
];

export type ExpenseCategory =
  | 'Transport'
  | 'Nourriture'
  | 'Parents et famille'
  | 'Factures et abonnements'
  | 'Logement'
  | 'Sorties et loisirs'
  | 'Vêtements'
  | 'Chaussures'
  | 'Parie sportif'
  | 'Internet et crédit'
  | 'Étude et formation'
  | 'Autre';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Transport',
  'Nourriture',
  'Parents et famille',
  'Factures et abonnements',
  'Logement',
  'Sorties et loisirs',
  'Vêtements',
  'Chaussures',
  'Parie sportif',
  'Internet et crédit',
  'Étude et formation',
  'Autre',
];

export type PaymentMethod =
  | 'Espèces'
  | 'Orange Money'
  | 'MTN Mobile Money'
  | 'Banque'
  | 'Carte bancaire'
  | 'Autre';

export const PAYMENT_METHODS: PaymentMethod[] = [
  'Espèces',
  'Orange Money',
  'MTN Mobile Money',
  'Banque',
  'Carte bancaire',
  'Autre',
];

export type RecurringType =
  | 'Loyer'
  | 'Électricité'
  | 'Eau'
  | 'Internet'
  | 'Abonnements'
  | 'Autres factures régulières';

export const RECURRING_TYPES: RecurringType[] = [
  'Loyer',
  'Électricité',
  'Eau',
  'Internet',
  'Abonnements',
  'Autres factures régulières',
];

export type RecurringFrequency = 'monthly' | 'quarterly' | 'yearly';

export interface Income {
  id: string;
  amount: number;
  date: string; // YYYY-MM-DD
  source: IncomeSource;
  description: string;
  reference?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Expense {
  id: string;
  amount: number;
  category: ExpenseCategory;
  date: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  description: string;
  observation?: string;
  recurringId?: string;
  recurringPeriod?: string; // e.g. YYYY-MM
  createdAt: string;
  updatedAt: string;
}

export interface BudgetHistoryEntry {
  month: string; // YYYY-MM
  limits: Partial<Record<ExpenseCategory, number>>;
}

export interface SavingGoal {
  id: string;
  name: string;
  targetAmount: number;
  startDate: string; // YYYY-MM-DD
  targetDate: string; // YYYY-MM-DD
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export type SavingTransactionType = 'deposit' | 'withdrawal';

export interface SavingTransaction {
  id: string;
  goalId: string;
  type: SavingTransactionType;
  amount: number;
  date: string; // YYYY-MM-DD
  description: string;
  reference?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringItem {
  id: string;
  label: string;
  type: RecurringType;
  category: ExpenseCategory;
  amount: number;
  paymentMethod: PaymentMethod;
  dayOfMonth: number; // 1..28
  frequency: RecurringFrequency;
  startMonth: string; // YYYY-MM
  active: boolean;
  paidPeriods: string[]; // e.g. ['2026-12']
  skippedPeriods: string[]; // e.g. ['2026-11']
  observation?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FintrackData {
  version: number;
  ownerEmail: string;
  currency: 'GNF';
  initialBalance: 0;
  incomes: Income[];
  expenses: Expense[];
  /** Current default monthly limits per category (auto-renewed each month). */
  budgetLimits: Partial<Record<ExpenseCategory, number>>;
  /** Historical monthly snapshots of limits so past months keep their exact limits. */
  budgetHistory: BudgetHistoryEntry[];
  savingGoals: SavingGoal[];
  savingTransactions: SavingTransaction[];
  recurringItems: RecurringItem[];
  lastUpdated: string;
}

export interface AuthStatus {
  needsSetup: boolean;
  envPasswordActive: boolean;
  envRecoveryActive: boolean;
  hasRecoveryCode: boolean;
}

export interface BackupMetadata {
  filename: string;
  createdAt: string;
  sizeBytes: number;
  reason: string;
  counts: {
    incomes: number;
    expenses: number;
    savingGoals: number;
    savingTransactions: number;
    recurringItems: number;
  };
}

export type NavSection =
  | 'dashboard'
  | 'incomes'
  | 'expenses'
  | 'budgets'
  | 'savings'
  | 'recurring'
  | 'history'
  | 'reports'
  | 'settings';
