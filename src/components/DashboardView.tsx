import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowRight,
  ArrowUpCircle,
  CalendarClock,
  PiggyBank,
  Plus,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { FintrackData, NavSection } from '../types';
import {
  buildUnifiedLedger,
  computeBudgetStatuses,
  computeDashboardMetrics,
  computeMonthlyEvolution,
  currentMonthISO,
  formatCompactGNF,
  formatDateFR,
  formatGNF,
  formatMonthFR,
  getPendingRecurringReminders,
} from '../utils/finance';

interface DashboardViewProps {
  data: FintrackData;
  onNavigate: (section: NavSection) => void;
  onQuickAddIncome: () => void;
  onQuickAddExpense: () => void;
}

export function DashboardView({
  data,
  onNavigate,
  onQuickAddIncome,
  onQuickAddExpense,
}: DashboardViewProps) {
  const [rangeMonths, setRangeMonths] = useState<6 | 12>(6);
  const currentMonth = currentMonthISO();

  const metrics = useMemo(() => computeDashboardMetrics(data, currentMonth), [data, currentMonth]);
  const evolution = useMemo(
    () => computeMonthlyEvolution(data, rangeMonths),
    [data, rangeMonths],
  );
  const budgetAlerts = useMemo(
    () =>
      computeBudgetStatuses(data, currentMonth).filter(
        (b) => b.level === 'warning75' || b.level === 'critical90' || b.level === 'exceeded100',
      ),
    [data, currentMonth],
  );
  const pendingReminders = useMemo(
    () => getPendingRecurringReminders(data, currentMonth),
    [data, currentMonth],
  );
  const recentOps = useMemo(() => buildUnifiedLedger(data).slice(0, 7), [data]);

  const budgetConsumptionPct =
    metrics.monthlyPlannedBudget > 0
      ? Math.min(100, (metrics.monthlyBudgetedSpent / metrics.monthlyPlannedBudget) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Focal Balance Card + Quick Actions */}
      <section className="rounded-2xl bg-[#072E1B] p-5 text-white sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-medium text-[#A8C9B6]">
              Solde disponible · {formatMonthFR(currentMonth)}
            </p>
            <div className="mt-2 font-mono text-3xl font-semibold tracking-tight text-white tabular-nums sm:text-4xl">
              {formatGNF(metrics.availableBalance)}
            </div>
            <p className="mt-2 text-xs text-[#C2DACB]">
              Calcul vérifié : Revenus ({formatGNF(metrics.totalIncomes)}) − Dépenses ({formatGNF(metrics.totalExpenses)}) − Épargne nette ({formatGNF(metrics.cumulativeSavings)})
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onQuickAddIncome}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#072E1B] transition-colors hover:bg-[#E3F0E8] whitespace-nowrap sm:flex-none"
            >
              <Plus className="h-4 w-4" />
              Ajouter revenu
            </button>
            <button
              type="button"
              onClick={onQuickAddExpense}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/20 whitespace-nowrap sm:flex-none"
            >
              <Plus className="h-4 w-4" />
              Ajouter dépense
            </button>
          </div>
        </div>
      </section>

      {/* Primary KPI Grid (remaining 6 required indicators) */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="Total des revenus"
          value={formatGNF(metrics.totalIncomes)}
          sub={`Ce mois : ${formatGNF(metrics.monthlyIncomes)}`}
          tone="positive"
          onClick={() => onNavigate('incomes')}
        />
        <MetricCard
          label="Total des dépenses"
          value={formatGNF(metrics.totalExpenses)}
          sub={`Cumul toutes périodes`}
          tone="negative"
          onClick={() => onNavigate('expenses')}
        />
        <MetricCard
          label="Épargne cumulée"
          value={formatGNF(metrics.cumulativeSavings)}
          sub={`Versements : ${formatGNF(metrics.totalSavingsDeposits)} · Retraits : ${formatGNF(metrics.totalSavingsWithdrawals)}`}
          tone="forest"
          onClick={() => onNavigate('savings')}
        />
        <MetricCard
          label="Budget mensuel prévu"
          value={formatGNF(metrics.monthlyPlannedBudget)}
          sub={
            metrics.monthlyPlannedBudget > 0
              ? `${budgetConsumptionPct.toFixed(0)} % consommé sur catégories budgétées`
              : 'Aucune limite mensuelle configurée'
          }
          tone="neutral"
          onClick={() => onNavigate('budgets')}
        />
        <MetricCard
          label="Budget restant"
          value={formatGNF(metrics.monthlyRemainingBudget)}
          sub={
            metrics.monthlyRemainingBudget < 0
              ? 'Budget mensuel dépassé'
              : `Prévu − Dépenses budgétées (${formatGNF(metrics.monthlyBudgetedSpent)})`
          }
          tone={metrics.monthlyRemainingBudget < 0 ? 'negative' : 'neutral'}
          onClick={() => onNavigate('budgets')}
        />
        <MetricCard
          label="Dépenses du mois"
          value={formatGNF(metrics.monthlyExpenses)}
          sub={`${formatMonthFR(currentMonth)} · Épargne nette : ${formatGNF(metrics.monthlyNetSavings)}`}
          tone="neutral"
          onClick={() => onNavigate('expenses')}
        />
      </section>

      {/* Alerts & Reminders row (only rendered when actionable) */}
      {budgetAlerts.length > 0 || pendingReminders.length > 0 ? (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {budgetAlerts.length > 0 ? (
            <div className="rounded-2xl border border-[#DCE3DF] bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#111C16]">
                  <AlertTriangle className="h-4 w-4 text-[#B45309]" />
                  Alertes de budget ({budgetAlerts.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('budgets')}
                  className="text-xs font-medium text-[#0B4D2C] hover:underline whitespace-nowrap"
                >
                  Voir les budgets
                </button>
              </div>
              <div className="mt-3 divide-y divide-[#EEF2EF]">
                {budgetAlerts.slice(0, 4).map((b) => (
                  <div key={b.category} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-[#111C16]">{b.category}</div>
                      <div className="text-xs text-[#5B6B62] tabular-nums">
                        {formatGNF(b.spent)} / {formatGNF(b.limit)}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${
                        b.level === 'exceeded100'
                          ? 'text-[#B91C1C]'
                          : b.level === 'critical90'
                            ? 'text-[#C2410C]'
                            : 'text-[#B45309]'
                      }`}
                    >
                      {b.percentage.toFixed(0)} % ·{' '}
                      {b.level === 'exceeded100'
                        ? 'Dépassé'
                        : b.level === 'critical90'
                          ? 'Critique'
                          : 'Attention'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {pendingReminders.length > 0 ? (
            <div className="rounded-2xl border border-[#DCE3DF] bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#111C16]">
                  <CalendarClock className="h-4 w-4 text-[#0B4D2C]" />
                  Rappels récurrents à confirmer ({pendingReminders.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('recurring')}
                  className="text-xs font-medium text-[#0B4D2C] hover:underline whitespace-nowrap"
                >
                  Confirmer
                </button>
              </div>
              <div className="mt-3 divide-y divide-[#EEF2EF]">
                {pendingReminders.slice(0, 4).map((r) => (
                  <div
                    key={`${r.item.id}-${r.period}`}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-[#111C16]">{r.item.label}</div>
                      <div className="text-xs text-[#5B6B62]">
                        Échéance {formatDateFR(r.dueDate)} · {r.item.paymentMethod}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold text-[#111C16] tabular-nums">
                      {formatGNF(r.item.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Financial Evolution Chart */}
      <section className="rounded-2xl border border-[#DCE3DF] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#111C16]">Évolution financière</h2>
            <p className="mt-0.5 text-xs text-[#5B6B62]">
              Revenus, dépenses et épargne nette transférée en GNF
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-[#DCE3DF] bg-[#F4F6F5] p-1 self-start">
            <button
              type="button"
              onClick={() => setRangeMonths(6)}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                rangeMonths === 6 ? 'bg-white text-[#072E1B] shadow-xs' : 'text-[#55665C]'
              }`}
            >
              6 mois
            </button>
            <button
              type="button"
              onClick={() => setRangeMonths(12)}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                rangeMonths === 12 ? 'bg-white text-[#072E1B] shadow-xs' : 'text-[#55665C]'
              }`}
            >
              12 mois
            </button>
          </div>
        </div>

        <div className="mt-5 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={evolution} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE8" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#5B6B62' }}
                axisLine={{ stroke: '#DCE3DF' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v) => formatCompactGNF(Number(v))}
                tick={{ fontSize: 11, fill: '#5B6B62' }}
                axisLine={false}
                tickLine={false}
                width={52}
              />
              <Tooltip
                formatter={(value: unknown, name: unknown) => [
                  formatGNF(Number(value)),
                  String(name),
                ]}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #DCE3DF',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
              <Bar dataKey="revenus" name="Revenus" fill="#0F6339" radius={[4, 4, 0, 0]} />
              <Bar dataKey="depenses" name="Dépenses" fill="#B91C1C" radius={[4, 4, 0, 0]} />
              <Bar dataKey="epargne" name="Épargne nette" fill="#4E7A62" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Recent Operations */}
      <section className="rounded-2xl border border-[#DCE3DF] bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#111C16]">Dernières opérations</h2>
            <p className="mt-0.5 text-xs text-[#5B6B62]">
              Revenus, dépenses et mouvements d’épargne récents
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="inline-flex min-h-[38px] items-center gap-1 text-xs font-semibold text-[#0B4D2C] hover:underline whitespace-nowrap"
          >
            Tout voir
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {recentOps.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-[#CFD8D3] bg-[#F8FAF9] px-4 py-10 text-center">
            <p className="text-sm font-medium text-[#2A3931]">
              Aucune opération enregistrée pour le moment.
            </p>
            <p className="mt-1 text-xs text-[#64756B]">
              Votre solde initial est fixé à 0 GNF. Ajoutez votre premier revenu ou votre première dépense pour démarrer le suivi.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={onQuickAddIncome}
                className="min-h-[42px] rounded-xl bg-[#0B4D2C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#072E1B]"
              >
                Enregistrer un revenu
              </button>
              <button
                type="button"
                onClick={onQuickAddExpense}
                className="min-h-[42px] rounded-xl border border-[#CFD8D3] bg-white px-4 py-2 text-xs font-semibold text-[#1F2E25] hover:bg-[#F1F5F2]"
              >
                Enregistrer une dépense
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[#EEF2EF]">
            {recentOps.map((op) => {
              const Icon =
                op.kind === 'income'
                  ? ArrowUpCircle
                  : op.kind === 'expense'
                    ? ArrowDownCircle
                    : PiggyBank;
              const iconColor =
                op.kind === 'income'
                  ? 'text-[#0F6339]'
                  : op.kind === 'expense'
                    ? 'text-[#B91C1C]'
                    : 'text-[#1D5E3C]';
              const amountColor =
                op.kind === 'income'
                  ? 'text-[#0F6339]'
                  : op.kind === 'expense'
                    ? 'text-[#B91C1C]'
                    : 'text-[#111C16]';
              return (
                <div
                  key={op.id}
                  className="flex min-h-[58px] items-center justify-between gap-3 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Icon className={`h-5 w-5 shrink-0 ${iconColor}`} />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[#111C16]">{op.title}</div>
                      <div className="truncate text-xs text-[#5B6B62]">
                        {formatDateFR(op.date)} · {op.categoryOrSource} · {op.paymentMethodOrGoal}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`shrink-0 font-mono text-sm font-semibold tabular-nums ${amountColor}`}
                  >
                    {formatGNF(op.signedAmount, true)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function MetricCard({
  label,
  value,
  sub,
  tone,
  onClick,
}: {
  label: string;
  value: string;
  sub: string;
  tone: 'positive' | 'negative' | 'forest' | 'neutral';
  onClick: () => void;
}) {
  const valueClass =
    tone === 'positive'
      ? 'text-[#0F6339]'
      : tone === 'negative'
        ? 'text-[#B91C1C]'
        : tone === 'forest'
          ? 'text-[#072E1B]'
          : 'text-[#111C16]';

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col rounded-2xl border border-[#DCE3DF] bg-white p-5 text-left transition-colors hover:border-[#0B4D2C]/40 hover:bg-[#FAFBF9]"
    >
      <span className="text-xs font-medium text-[#5B6B62]">{label}</span>
      <span className={`mt-2 font-mono text-xl font-semibold tabular-nums sm:text-2xl ${valueClass}`}>
        {value}
      </span>
      <span className="mt-1.5 text-xs text-[#6B7C72]">{sub}</span>
    </button>
  );
}
