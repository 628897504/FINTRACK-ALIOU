import type {
  AuthStatus,
  BackupMetadata,
  ExpenseCategory,
  FintrackData,
  IncomeSource,
  PaymentMethod,
  RecurringFrequency,
  RecurringType,
  SavingTransactionType,
} from './types';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  const res = await fetch(path, { ...options, headers });
  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  if (!res.ok) {
    const errMsg =
      json && typeof json === 'object' && 'error' in json && typeof (json as { error: unknown }).error === 'string'
        ? (json as { error: string }).error
        : `Erreur serveur (${res.status})`;
    throw new ApiError(errMsg, res.status);
  }
  return json as T;
}

export const api = {
  // Auth
  getAuthStatus: () => request<AuthStatus>('/api/auth/status'),
  setupOwner: (email: string, password: string) =>
    request<{ token: string; ownerEmail: string; recoveryCode: string; envPasswordActive: boolean }>(
      '/api/auth/setup',
      { method: 'POST', body: JSON.stringify({ email, password }) },
    ),
  login: (email: string, password: string) =>
    request<{ token: string; ownerEmail: string; envPasswordActive: boolean }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  regenerateRecoveryCode: (currentPassword: string) =>
    request<{ recoveryCode: string }>('/api/auth/regenerate-recovery', {
      method: 'POST',
      body: JSON.stringify({ currentPassword }),
    }),
  recoverAccount: (email: string, recoveryCode: string, newPassword: string) =>
    request<{ token: string; ownerEmail: string; recoveryCode?: string }>('/api/auth/recover', {
      method: 'POST',
      body: JSON.stringify({ email, recoveryCode, newPassword }),
    }),

  // Core data
  getData: () => request<FintrackData>('/api/data'),

  // Incomes
  createIncome: (payload: {
    amount: number;
    date: string;
    source: IncomeSource;
    description: string;
    reference?: string;
  }) => request<{ data: FintrackData }>('/api/incomes', { method: 'POST', body: JSON.stringify(payload) }),
  updateIncome: (
    id: string,
    payload: { amount: number; date: string; source: IncomeSource; description: string; reference?: string },
  ) =>
    request<{ data: FintrackData }>(`/api/incomes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteIncome: (id: string) =>
    request<{ data: FintrackData }>(`/api/incomes/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Expenses
  createExpense: (payload: {
    amount: number;
    category: ExpenseCategory;
    date: string;
    paymentMethod: PaymentMethod;
    description: string;
    observation?: string;
  }) => request<{ data: FintrackData }>('/api/expenses', { method: 'POST', body: JSON.stringify(payload) }),
  updateExpense: (
    id: string,
    payload: {
      amount: number;
      category: ExpenseCategory;
      date: string;
      paymentMethod: PaymentMethod;
      description: string;
      observation?: string;
    },
  ) =>
    request<{ data: FintrackData }>(`/api/expenses/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteExpense: (id: string) =>
    request<{ data: FintrackData }>(`/api/expenses/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Budgets
  saveBudgets: (budgetLimits: Partial<Record<ExpenseCategory, number>>, month: string) =>
    request<{ data: FintrackData }>('/api/budgets', {
      method: 'PUT',
      body: JSON.stringify({ budgetLimits, month }),
    }),

  // Savings
  createSavingGoal: (payload: {
    name: string;
    targetAmount: number;
    startDate: string;
    targetDate: string;
    description?: string;
  }) =>
    request<{ data: FintrackData }>('/api/savings/goals', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSavingGoal: (
    id: string,
    payload: { name: string; targetAmount: number; startDate: string; targetDate: string; description?: string },
  ) =>
    request<{ data: FintrackData }>(`/api/savings/goals/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSavingGoal: (id: string) =>
    request<{ data: FintrackData }>(`/api/savings/goals/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  createSavingTransaction: (payload: {
    goalId: string;
    type: SavingTransactionType;
    amount: number;
    date: string;
    description: string;
    reference?: string;
  }) =>
    request<{ data: FintrackData }>('/api/savings/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteSavingTransaction: (id: string) =>
    request<{ data: FintrackData }>(`/api/savings/transactions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Recurring
  createRecurring: (payload: {
    label: string;
    type: RecurringType;
    category: ExpenseCategory;
    amount: number;
    paymentMethod: PaymentMethod;
    dayOfMonth: number;
    frequency: RecurringFrequency;
    startMonth: string;
    observation?: string;
  }) => request<{ data: FintrackData }>('/api/recurring', { method: 'POST', body: JSON.stringify(payload) }),
  updateRecurring: (
    id: string,
    payload: {
      label: string;
      type: RecurringType;
      category: ExpenseCategory;
      amount: number;
      paymentMethod: PaymentMethod;
      dayOfMonth: number;
      frequency: RecurringFrequency;
      startMonth: string;
      active: boolean;
      observation?: string;
    },
  ) =>
    request<{ data: FintrackData }>(`/api/recurring/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteRecurring: (id: string) =>
    request<{ data: FintrackData }>(`/api/recurring/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  confirmRecurring: (
    id: string,
    payload: {
      period: string;
      date: string;
      amount: number;
      paymentMethod: PaymentMethod;
      description: string;
      observation?: string;
    },
  ) =>
    request<{ data: FintrackData }>(`/api/recurring/${encodeURIComponent(id)}/confirm`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  skipRecurring: (id: string, period: string) =>
    request<{ data: FintrackData }>(`/api/recurring/${encodeURIComponent(id)}/skip`, {
      method: 'POST',
      body: JSON.stringify({ period }),
    }),

  // Backups
  listBackups: () => request<{ backups: BackupMetadata[] }>('/api/backups'),
  createManualBackup: () => request<{ filename: string | null }>('/api/backups', { method: 'POST' }),
  restoreBackup: (filename: string) =>
    request<{ data: FintrackData }>(`/api/backups/restore/${encodeURIComponent(filename)}`, {
      method: 'POST',
    }),
  importBackupJson: (payload: unknown) =>
    request<{ data: FintrackData }>('/api/import', { method: 'POST', body: JSON.stringify(payload) }),
  downloadExportJson: async (): Promise<void> => {
    const headers = new Headers();
    if (inMemoryToken) headers.set('Authorization', `Bearer ${inMemoryToken}`);
    const res = await fetch('/api/export', { headers });
    if (!res.ok) throw new ApiError('Impossible d’exporter les données.', res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fintrack-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
