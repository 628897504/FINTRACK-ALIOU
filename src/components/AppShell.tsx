import {
  ArrowDownCircle,
  ArrowUpCircle,
  CalendarClock,
  FileBarChart2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  PiggyBank,
  Settings,
  Target,
  X,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import type { NavSection } from '../types';
import { BrandLogo } from './ui/Modal';

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  ownerEmail: string;
  pendingRecurringCount: number;
  budgetAlertCount: number;
  onLogout: () => void;
  headerAction?: ReactNode;
  children: ReactNode;
}

const NAV_ITEMS: { id: NavSection; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Tableau de bord', shortLabel: 'Accueil', icon: LayoutDashboard },
  { id: 'incomes', label: 'Revenus', shortLabel: 'Revenus', icon: ArrowUpCircle },
  { id: 'expenses', label: 'Dépenses', shortLabel: 'Dépenses', icon: ArrowDownCircle },
  { id: 'budgets', label: 'Budgets', shortLabel: 'Budgets', icon: Target },
  { id: 'savings', label: 'Épargne', shortLabel: 'Épargne', icon: PiggyBank },
  { id: 'recurring', label: 'Récurrentes', shortLabel: 'Récurr.', icon: CalendarClock },
  { id: 'history', label: 'Historique', shortLabel: 'Historique', icon: History },
  { id: 'reports', label: 'Rapports', shortLabel: 'Rapports', icon: FileBarChart2 },
  { id: 'settings', label: 'Paramètres', shortLabel: 'Paramètres', icon: Settings },
];

const MOBILE_PRIMARY_TABS: NavSection[] = ['dashboard', 'incomes', 'expenses', 'savings'];

export function AppShell({
  activeSection,
  onSelectSection,
  ownerEmail,
  pendingRecurringCount,
  budgetAlertCount,
  onLogout,
  headerAction,
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeSection) || NAV_ITEMS[0];

  function handleNav(section: NavSection) {
    onSelectSection(section);
    setDrawerOpen(false);
  }

  return (
    <div className="min-h-screen bg-[#F4F6F5] text-[#111C16] lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:bg-[#072E1B] lg:text-white">
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          <BrandLogo className="h-9 w-9 shrink-0 border border-white/15" />
          <div className="min-w-0">
            <div className="truncate text-base font-bold tracking-tight">FINTRACK</div>
            <div className="truncate text-[11px] text-[#A8C9B6]">Mon Budget Personnel</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Navigation principale">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const count =
              item.id === 'recurring'
                ? pendingRecurringCount
                : item.id === 'budgets'
                  ? budgetAlertCount
                  : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-xl px-3 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0F6339] text-white'
                    : 'text-[#D4E6DC] hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {count > 0 ? (
                  <span className="font-mono text-xs text-[#FCD34D] tabular-nums">{count}</span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="truncate text-xs font-medium text-[#D4E6DC]" title={ownerEmail}>
            {ownerEmail}
          </div>
          <div className="mt-0.5 text-[11px] text-[#92B8A2]">Devise : Franc guinéen (GNF)</div>
          <button
            type="button"
            onClick={onLogout}
            className="mt-3 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/15"
          >
            <LogOut className="h-4 w-4" />
            Déconnexion
          </button>
        </div>
      </aside>

      {/* Content area */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        {/* Top bar (compact on mobile to respect 15% sticky height cap) */}
        <header className="sticky top-0 z-20 flex h-[52px] items-center justify-between gap-3 border-b border-[#DCE3DF] bg-white/95 px-4 backdrop-blur-md lg:h-16 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="lg:hidden">
              <BrandLogo className="h-8 w-8" />
            </div>
            <h1 className="truncate text-base font-bold tracking-tight text-[#111C16] lg:text-xl">
              {currentNav.label}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2">{headerAction}</div>
        </header>

        {/* Main view */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 pb-24 lg:px-8 lg:py-7 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#DCE3DF] bg-white/95 pb-safe backdrop-blur-md lg:hidden"
        aria-label="Navigation mobile"
      >
        <div className="grid h-[60px] grid-cols-5 items-center">
          {MOBILE_PRIMARY_TABS.map((id) => {
            const item = NAV_ITEMS.find((n) => n.id === id)!;
            const Icon = item.icon;
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNav(id)}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  active ? 'text-[#0B4D2C]' : 'text-[#5C6E63]'
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.9} />
                <span className="whitespace-nowrap">{item.shortLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
              !MOBILE_PRIMARY_TABS.includes(activeSection) ? 'text-[#0B4D2C]' : 'text-[#5C6E63]'
            }`}
          >
            <Menu className="h-5 w-5" />
            <span className="whitespace-nowrap">Menu</span>
          </button>
        </div>
      </nav>

      {/* Mobile More Menu Sheet */}
      {drawerOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-[2px] lg:hidden"
          onClick={() => setDrawerOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-h-[85vh] overflow-y-auto rounded-t-2xl border-t border-[#DCE3DF] bg-white pb-safe shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[#CFD8D3]" aria-hidden="true" />
            <div className="flex items-center justify-between border-b border-[#E7ECE9] px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <BrandLogo className="h-8 w-8 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#111C16]">FINTRACK</div>
                  <div className="truncate text-xs text-[#5B6B62]">{ownerEmail}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Fermer le menu"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5B6B62] hover:bg-[#F1F5F2]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 p-4">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                const count =
                  item.id === 'recurring'
                    ? pendingRecurringCount
                    : item.id === 'budgets'
                      ? budgetAlertCount
                      : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`flex min-h-[52px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                      active
                        ? 'border-[#0B4D2C] bg-[#EBF4EE] text-[#072E1B]'
                        : 'border-[#E2E8E4] bg-white text-[#233229] hover:bg-[#F4F6F5]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {count > 0 ? (
                      <span className="font-mono text-xs font-semibold text-[#B45309] tabular-nums">
                        {count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="border-t border-[#E7ECE9] p-4">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onLogout();
                }}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-sm font-semibold text-[#991B1B]"
              >
                <LogOut className="h-4 w-4" />
                Déconnexion sécurisée
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
