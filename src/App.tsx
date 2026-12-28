import { Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError, setAuthToken } from './api';
import { AppShell } from './components/AppShell';
import { AuthScreen } from './components/AuthScreen';
import { BudgetsView } from './components/BudgetsView';
import { DashboardView } from './components/DashboardView';
import { ExpensesView } from './components/ExpensesView';
import { HistoryView } from './components/HistoryView';
import { IncomesView } from './components/IncomesView';
import { RecurringView } from './components/RecurringView';
import { ReportsView } from './components/ReportsView';
import { SavingsView } from './components/SavingsView';
import { SettingsView } from './components/SettingsView';
import type { AuthStatus, FintrackData, NavSection } from './types';
import {
  computeBudgetStatuses,
  currentMonthISO,
  getPendingRecurringReminders,
} from './utils/finance';

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState('');
  const [envPasswordActive, setEnvPasswordActive] = useState(false);
  const [bootError, setBootError] = useState('');

  const [data, setData] = useState<FintrackData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [quickOpenIncome, setQuickOpenIncome] = useState(false);
  const [quickOpenExpense, setQuickOpenExpense] = useState(false);

  const loadAuthStatus = useCallback(async () => {
    setBootError('');
    try {
      const status = await api.getAuthStatus();
      setAuthStatus(status);
      setEnvPasswordActive(status.envPasswordActive);
    } catch {
      setBootError('Impossible de joindre le serveur FINTRACK.');
    }
  }, []);

  useEffect(() => {
    void loadAuthStatus();
  }, [loadAuthStatus]);

  const fetchData = useCallback(async () => {
    setLoadingData(true);
    try {
      const db = await api.getData();
      setData(db);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAuthToken(null);
        setAuthenticated(false);
        setData(null);
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  async function handleAuthenticated(email: string, envActive: boolean) {
    setOwnerEmail(email);
    setEnvPasswordActive(envActive);
    setAuthenticated(true);
    setActiveSection('dashboard');
    await fetchData();
  }

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // Clear local session regardless of network outcome
    }
    setAuthToken(null);
    setAuthenticated(false);
    setOwnerEmail('');
    setData(null);
    await loadAuthStatus();
  }

  const pendingRecurringCount = useMemo(
    () => (data ? getPendingRecurringReminders(data, currentMonthISO()).length : 0),
    [data],
  );

  const budgetAlertCount = useMemo(
    () =>
      data
        ? computeBudgetStatuses(data, currentMonthISO()).filter(
            (b) => b.level === 'warning75' || b.level === 'critical90' || b.level === 'exceeded100',
          ).length
        : 0,
    [data],
  );

  if (bootError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F5] p-6">
        <div className="w-full max-w-sm rounded-2xl border border-[#DCE3DF] bg-white p-6 text-center">
          <h1 className="text-lg font-bold text-[#111C16]">FINTRACK</h1>
          <p className="mt-2 text-sm text-[#991B1B]">{bootError}</p>
          <button
            type="button"
            onClick={() => void loadAuthStatus()}
            className="mt-5 min-h-[44px] w-full rounded-xl bg-[#0B4D2C] px-4 text-sm font-semibold text-white hover:bg-[#072E1B]"
          >
            Réessayer
          </button>
        </div>
      </div>
    );
  }

  if (!authStatus) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F5]">
        <div className="text-sm font-medium text-[#4B5D53]">Chargement de FINTRACK...</div>
      </div>
    );
  }

  if (!authenticated) {
    return <AuthScreen status={authStatus} onAuthenticated={handleAuthenticated} />;
  }

  const headerAction =
    activeSection === 'dashboard' || activeSection === 'expenses' ? (
      <button
        type="button"
        onClick={() => {
          setActiveSection('expenses');
          setQuickOpenExpense(true);
        }}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0B4D2C] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#072E1B] whitespace-nowrap"
      >
        <Plus className="h-4 w-4" />
        <span className="hidden sm:inline">Nouvelle dépense</span>
        <span className="sm:hidden">Dépense</span>
      </button>
    ) : activeSection === 'incomes' ? (
      <button
        type="button"
        onClick={() => setQuickOpenIncome(true)}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0B4D2C] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#072E1B] whitespace-nowrap"
      >
        <Plus className="h-4 w-4" />
        <span className="hidden sm:inline">Nouveau revenu</span>
        <span className="sm:hidden">Revenu</span>
      </button>
    ) : null;

  return (
    <AppShell
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      ownerEmail={ownerEmail}
      pendingRecurringCount={pendingRecurringCount}
      budgetAlertCount={budgetAlertCount}
      onLogout={handleLogout}
      headerAction={headerAction}
    >
      {loadingData || !data ? (
        <div className="space-y-4">
          <div className="h-36 animate-pulse rounded-2xl bg-[#E2E8E4]" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="h-28 animate-pulse rounded-2xl bg-[#E2E8E4]" />
            <div className="h-28 animate-pulse rounded-2xl bg-[#E2E8E4]" />
            <div className="h-28 animate-pulse rounded-2xl bg-[#E2E8E4]" />
          </div>
        </div>
      ) : activeSection === 'dashboard' ? (
        <DashboardView
          data={data}
          onNavigate={setActiveSection}
          onQuickAddIncome={() => {
            setActiveSection('incomes');
            setQuickOpenIncome(true);
          }}
          onQuickAddExpense={() => {
            setActiveSection('expenses');
            setQuickOpenExpense(true);
          }}
        />
      ) : activeSection === 'incomes' ? (
        <IncomesView
          data={data}
          onDataChange={setData}
          autoOpenCreate={quickOpenIncome}
          onAutoOpenConsumed={() => setQuickOpenIncome(false)}
        />
      ) : activeSection === 'expenses' ? (
        <ExpensesView
          data={data}
          onDataChange={setData}
          autoOpenCreate={quickOpenExpense}
          onAutoOpenConsumed={() => setQuickOpenExpense(false)}
        />
      ) : activeSection === 'budgets' ? (
        <BudgetsView data={data} onDataChange={setData} />
      ) : activeSection === 'savings' ? (
        <SavingsView data={data} onDataChange={setData} />
      ) : activeSection === 'recurring' ? (
        <RecurringView data={data} onDataChange={setData} />
      ) : activeSection === 'history' ? (
        <HistoryView data={data} />
      ) : activeSection === 'reports' ? (
        <ReportsView data={data} ownerEmail={ownerEmail} />
      ) : (
        <SettingsView
          data={data}
          ownerEmail={ownerEmail}
          envPasswordActive={envPasswordActive}
          onDataChange={setData}
          onLogout={handleLogout}
        />
      )}
    </AppShell>
  );
}
