import {
  EXPENSE_CATEGORIES,
  type Expense,
  type ExpenseCategory,
  type FintrackData,
  type Income,
  type RecurringItem,
  type SavingTransaction,
} from '../types';

export const FINTRACK_LOGO_PATH = '/assets/aistudio/WhatsApp_Image_2026-12-28_at_11.49.12_93ad873a.jpeg';

const MONTH_NAMES_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

const SHORT_MONTH_NAMES_FR = [
  'Janv.',
  'Févr.',
  'Mars',
  'Avr.',
  'Mai',
  'Juin',
  'Juil.',
  'Août',
  'Sept.',
  'Oct.',
  'Nov.',
  'Déc.',
];

export function formatGNF(amount: number, showSign = false): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const formatted = new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: 0,
  })
    .format(Math.abs(safe))
    .replace(/\u202f|\u00a0/g, ' ');
  if (safe < 0) return `-${formatted} GNF`;
  if (showSign && safe > 0) return `+${formatted} GNF`;
  return `${formatted} GNF`;
}

export function formatCompactGNF(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} Md`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace('.', ',')} M`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)} k`;
  return `${sign}${Math.round(abs)}`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentMonthISO(): string {
  return todayISO().slice(0, 7);
}

export function formatDateFR(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '—';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

export function formatDateLongFR(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${d} ${MONTH_NAMES_FR[m - 1] || ''} ${y}`;
}

export function formatMonthFR(monthStr: string): string {
  if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) return monthStr || '—';
  const [y, m] = monthStr.split('-').map(Number);
  return `${MONTH_NAMES_FR[m - 1] || ''} ${y}`;
}

export function formatShortMonthFR(monthStr: string): string {
  if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) return monthStr || '—';
  const [y, m] = monthStr.split('-').map(Number);
  return `${SHORT_MONTH_NAMES_FR[m - 1] || ''} ${String(y).slice(-2)}`;
}

export function formatDateTimeFR(isoStr: string): string {
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return isoStr;
  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getMonthLimits(data: FintrackData, month: string): Partial<Record<ExpenseCategory, number>> {
  const snapshot = data.budgetHistory.find((entry) => entry.month === month);
  if (snapshot) return snapshot.limits;
  // Auto-renewal: any month without an explicit historical snapshot inherits the latest prior snapshot or active default limits.
  const prior = data.budgetHistory
    .filter((entry) => entry.month < month)
    .sort((a, b) => b.month.localeCompare(a.month))[0];
  if (month < currentMonthISO() && prior) {
    return prior.limits;
  }
  return data.budgetLimits;
}

export interface BudgetCategoryStatus {
  category: ExpenseCategory;
  limit: number;
  spent: number;
  remaining: number;
  percentage: number;
  level: 'ok' | 'warning75' | 'critical90' | 'exceeded100' | 'unbudgeted';
}

export function computeBudgetStatuses(
  data: FintrackData,
  month: string = currentMonthISO(),
): BudgetCategoryStatus[] {
  const limits = getMonthLimits(data, month);
  const spentByCategory = new Map<ExpenseCategory, number>();
  for (const exp of data.expenses) {
    if (exp.date.startsWith(month)) {
      spentByCategory.set(exp.category, (spentByCategory.get(exp.category) || 0) + exp.amount);
    }
  }

  return EXPENSE_CATEGORIES.map((category) => {
    const limit = limits[category] || 0;
    const spent = spentByCategory.get(category) || 0;
    if (limit <= 0) {
      return {
        category,
        limit: 0,
        spent,
        remaining: 0,
        percentage: 0,
        level: 'unbudgeted',
      };
    }
    const remaining = limit - spent;
    const percentage = (spent / limit) * 100;
    let level: BudgetCategoryStatus['level'] = 'ok';
    if (percentage >= 100) level = 'exceeded100';
    else if (percentage >= 90) level = 'critical90';
    else if (percentage >= 75) level = 'warning75';
    return { category, limit, spent, remaining, percentage, level };
  });
}

export interface DashboardMetrics {
  availableBalance: number;
  totalIncomes: number;
  totalExpenses: number;
  totalSavingsDeposits: number;
  totalSavingsWithdrawals: number;
  cumulativeSavings: number;
  monthlyPlannedBudget: number;
  monthlyBudgetedSpent: number;
  monthlyRemainingBudget: number;
  monthlyExpenses: number;
  monthlyIncomes: number;
  monthlyNetSavings: number;
}

export function computeDashboardMetrics(
  data: FintrackData,
  month: string = currentMonthISO(),
): DashboardMetrics {
  const totalIncomes = data.incomes.reduce((acc, item) => acc + item.amount, 0);
  const totalExpenses = data.expenses.reduce((acc, item) => acc + item.amount, 0);
  const totalSavingsDeposits = data.savingTransactions
    .filter((t) => t.type === 'deposit')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalSavingsWithdrawals = data.savingTransactions
    .filter((t) => t.type === 'withdrawal')
    .reduce((acc, t) => acc + t.amount, 0);

  // Rule 13:
  // Épargne cumulée = Total des versements d'épargne - Total des retraits d'épargne.
  const cumulativeSavings = totalSavingsDeposits - totalSavingsWithdrawals;
  // Solde disponible = Total des revenus - Total des dépenses - Épargne transférée (nette).
  const availableBalance = data.initialBalance + totalIncomes - totalExpenses - cumulativeSavings;

  const monthlyExpenses = data.expenses
    .filter((e) => e.date.startsWith(month))
    .reduce((acc, e) => acc + e.amount, 0);
  const monthlyIncomes = data.incomes
    .filter((i) => i.date.startsWith(month))
    .reduce((acc, i) => acc + i.amount, 0);
  const monthlyNetSavings = data.savingTransactions
    .filter((t) => t.date.startsWith(month))
    .reduce((acc, t) => acc + (t.type === 'deposit' ? t.amount : -t.amount), 0);

  const limits = getMonthLimits(data, month);
  let monthlyPlannedBudget = 0;
  let monthlyBudgetedSpent = 0;
  for (const category of EXPENSE_CATEGORIES) {
    const limit = limits[category] || 0;
    if (limit > 0) {
      monthlyPlannedBudget += limit;
      monthlyBudgetedSpent += data.expenses
        .filter((e) => e.date.startsWith(month) && e.category === category)
        .reduce((acc, e) => acc + e.amount, 0);
    }
  }
  const monthlyRemainingBudget = monthlyPlannedBudget - monthlyBudgetedSpent;

  return {
    availableBalance,
    totalIncomes,
    totalExpenses,
    totalSavingsDeposits,
    totalSavingsWithdrawals,
    cumulativeSavings,
    monthlyPlannedBudget,
    monthlyBudgetedSpent,
    monthlyRemainingBudget,
    monthlyExpenses,
    monthlyIncomes,
    monthlyNetSavings,
  };
}

export interface MonthlyPoint {
  month: string;
  label: string;
  revenus: number;
  depenses: number;
  epargne: number;
  soldeCumule: number;
}

export function computeMonthlyEvolution(data: FintrackData, monthsCount = 12): MonthlyPoint[] {
  const now = new Date();
  const months: string[] = [];
  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    months.push(`${y}-${m}`);
  }

  const firstMonth = months[0];
  let runningBalance = data.initialBalance;
  for (const inc of data.incomes) {
    if (inc.date.slice(0, 7) < firstMonth) runningBalance += inc.amount;
  }
  for (const exp of data.expenses) {
    if (exp.date.slice(0, 7) < firstMonth) runningBalance -= exp.amount;
  }
  for (const tx of data.savingTransactions) {
    if (tx.date.slice(0, 7) < firstMonth) {
      runningBalance -= tx.type === 'deposit' ? tx.amount : -tx.amount;
    }
  }

  return months.map((month) => {
    const revenus = data.incomes
      .filter((i) => i.date.startsWith(month))
      .reduce((acc, i) => acc + i.amount, 0);
    const depenses = data.expenses
      .filter((e) => e.date.startsWith(month))
      .reduce((acc, e) => acc + e.amount, 0);
    const epargne = data.savingTransactions
      .filter((t) => t.date.startsWith(month))
      .reduce((acc, t) => acc + (t.type === 'deposit' ? t.amount : -t.amount), 0);
    runningBalance += revenus - depenses - epargne;
    return {
      month,
      label: formatShortMonthFR(month),
      revenus,
      depenses,
      epargne,
      soldeCumule: runningBalance,
    };
  });
}

export function getAvailableYears(data: FintrackData): number[] {
  const years = new Set<number>([new Date().getFullYear()]);
  for (const i of data.incomes) years.add(Number(i.date.slice(0, 4)));
  for (const e of data.expenses) years.add(Number(e.date.slice(0, 4)));
  for (const t of data.savingTransactions) years.add(Number(t.date.slice(0, 4)));
  return Array.from(years)
    .filter((y) => Number.isFinite(y) && y >= 2000)
    .sort((a, b) => b - a);
}

export interface AnnualSummary {
  year: number;
  revenus: number;
  depenses: number;
  epargneNette: number;
  soldeExercice: number;
  tauxEpargne: number;
  nbOperations: number;
}

export function computeAnnualSummaries(data: FintrackData): AnnualSummary[] {
  const years = getAvailableYears(data);
  return years.map((year) => {
    const prefix = `${year}-`;
    const incomes = data.incomes.filter((i) => i.date.startsWith(prefix));
    const expenses = data.expenses.filter((e) => e.date.startsWith(prefix));
    const savings = data.savingTransactions.filter((t) => t.date.startsWith(prefix));
    const revenus = incomes.reduce((a, b) => a + b.amount, 0);
    const depenses = expenses.reduce((a, b) => a + b.amount, 0);
    const epargneNette = savings.reduce((a, b) => a + (b.type === 'deposit' ? b.amount : -b.amount), 0);
    const soldeExercice = revenus - depenses - epargneNette;
    const tauxEpargne = revenus > 0 ? (epargneNette / revenus) * 100 : 0;
    return {
      year,
      revenus,
      depenses,
      epargneNette,
      soldeExercice,
      tauxEpargne,
      nbOperations: incomes.length + expenses.length + savings.length,
    };
  });
}

export type PeriodMode = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom';

export function getDateRangeForPeriod(
  mode: PeriodMode,
  refDate: string,
  refQuarter: number,
  refYear: number,
  customStart: string,
  customEnd: string,
): { start: string; end: string; label: string } {
  const today = refDate || todayISO();
  if (mode === 'daily') {
    return { start: today, end: today, label: formatDateLongFR(today) };
  }
  if (mode === 'weekly') {
    const [y, m, d] = today.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const dayOfWeek = (dt.getDay() + 6) % 7; // Monday = 0
    const monday = new Date(dt);
    monday.setDate(dt.getDate() - dayOfWeek);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const fmt = (x: Date) =>
      `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    const start = fmt(monday);
    const end = fmt(sunday);
    return { start, end, label: `Semaine du ${formatDateFR(start)} au ${formatDateFR(end)}` };
  }
  if (mode === 'monthly') {
    const ym = today.slice(0, 7);
    const [y, m] = ym.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    return {
      start: `${ym}-01`,
      end: `${ym}-${String(lastDay).padStart(2, '0')}`,
      label: formatMonthFR(ym),
    };
  }
  if (mode === 'quarterly') {
    const q = Math.min(4, Math.max(1, refQuarter));
    const startMonth = (q - 1) * 3 + 1;
    const endMonth = q * 3;
    const lastDay = new Date(refYear, endMonth, 0).getDate();
    return {
      start: `${refYear}-${String(startMonth).padStart(2, '0')}-01`,
      end: `${refYear}-${String(endMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
      label: `Trimestre ${q} – ${refYear}`,
    };
  }
  if (mode === 'yearly') {
    return {
      start: `${refYear}-01-01`,
      end: `${refYear}-12-31`,
      label: `Année ${refYear}`,
    };
  }
  const s = customStart || `${refYear}-01-01`;
  const e = customEnd || todayISO();
  return {
    start: s <= e ? s : e,
    end: s <= e ? e : s,
    label: `Du ${formatDateFR(s <= e ? s : e)} au ${formatDateFR(s <= e ? e : s)}`,
  };
}

export function isRecurringDueInMonth(item: RecurringItem, month: string): boolean {
  if (!item.active) return false;
  if (month < item.startMonth) return false;
  const [sy, sm] = item.startMonth.split('-').map(Number);
  const [my, mm] = month.split('-').map(Number);
  const diffMonths = (my - sy) * 12 + (mm - sm);
  if (diffMonths < 0) return false;
  if (item.frequency === 'monthly') return true;
  if (item.frequency === 'quarterly') return diffMonths % 3 === 0;
  return diffMonths % 12 === 0;
}

export interface PendingRecurringReminder {
  item: RecurringItem;
  period: string;
  dueDate: string;
  isOverdue: boolean;
}

export function getPendingRecurringReminders(
  data: FintrackData,
  month: string = currentMonthISO(),
): PendingRecurringReminder[] {
  const today = todayISO();
  const list: PendingRecurringReminder[] = [];
  for (const item of data.recurringItems) {
    if (!isRecurringDueInMonth(item, month)) continue;
    if (item.paidPeriods.includes(month) || item.skippedPeriods.includes(month)) continue;
    const dueDate = `${month}-${String(item.dayOfMonth).padStart(2, '0')}`;
    list.push({
      item,
      period: month,
      dueDate,
      isOverdue: dueDate <= today,
    });
  }
  return list.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export interface UnifiedOperation {
  id: string;
  kind: 'income' | 'expense' | 'saving_deposit' | 'saving_withdrawal';
  date: string;
  title: string;
  categoryOrSource: string;
  paymentMethodOrGoal: string;
  amount: number;
  signedAmount: number;
  note?: string;
}

export function buildUnifiedLedger(
  data: FintrackData,
  incomes?: Income[],
  expenses?: Expense[],
  savingTransactions?: SavingTransaction[],
): UnifiedOperation[] {
  const goalMap = new Map(data.savingGoals.map((g) => [g.id, g.name]));
  const rows: UnifiedOperation[] = [];

  for (const inc of incomes ?? data.incomes) {
    rows.push({
      id: `inc-${inc.id}`,
      kind: 'income',
      date: inc.date,
      title: inc.description,
      categoryOrSource: inc.source,
      paymentMethodOrGoal: inc.reference ? `Réf. ${inc.reference}` : 'Revenu',
      amount: inc.amount,
      signedAmount: inc.amount,
      note: inc.reference,
    });
  }

  for (const exp of expenses ?? data.expenses) {
    rows.push({
      id: `exp-${exp.id}`,
      kind: 'expense',
      date: exp.date,
      title: exp.description,
      categoryOrSource: exp.category,
      paymentMethodOrGoal: exp.paymentMethod,
      amount: exp.amount,
      signedAmount: -exp.amount,
      note: exp.observation,
    });
  }

  for (const tx of savingTransactions ?? data.savingTransactions) {
    const goalName = goalMap.get(tx.goalId) || 'Épargne';
    rows.push({
      id: `sav-${tx.id}`,
      kind: tx.type === 'deposit' ? 'saving_deposit' : 'saving_withdrawal',
      date: tx.date,
      title: tx.description,
      categoryOrSource: tx.type === 'deposit' ? 'Versement épargne' : 'Retrait épargne',
      paymentMethodOrGoal: goalName,
      amount: tx.amount,
      signedAmount: tx.type === 'deposit' ? -tx.amount : tx.amount,
      note: tx.reference,
    });
  }

  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

export function computeGoalBalance(data: FintrackData, goalId: string): number {
  return data.savingTransactions
    .filter((t) => t.goalId === goalId)
    .reduce((acc, t) => acc + (t.type === 'deposit' ? t.amount : -t.amount), 0);
}
