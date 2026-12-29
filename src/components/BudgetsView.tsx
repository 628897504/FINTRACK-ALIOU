import { AlertOctagon, AlertTriangle, CheckCircle2, Save } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../api';
import { EXPENSE_CATEGORIES, type ExpenseCategory, type FintrackData } from '../types';
import {
  computeBudgetStatuses,
  currentMonthISO,
  formatGNF,
  formatMonthFR,
  getMonthLimits,
} from '../utils/finance';

const PLACEHOLDER_EXAMPLES: Partial<Record<ExpenseCategory, string>> = {
  Transport: '500000',
  Nourriture: '1000000',
  'Parents et famille': '500000',
  Logement: '1000000',
  'Internet et crédit': '250000',
};

interface BudgetsViewProps {
  data: FintrackData;
  onDataChange: (data: FintrackData) => void;
}

export function BudgetsView({ data, onDataChange }: BudgetsViewProps) {
  const [selectedMonth, setSelectedMonth] = useState(currentMonthISO());
  const [draftLimits, setDraftLimits] = useState<Record<string, string>>({});
  const [editingMode, setEditingMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isCurrentMonth = selectedMonth === currentMonthISO();
  const statuses = useMemo(
    () => computeBudgetStatuses(data, selectedMonth),
    [data, selectedMonth],
  );

  useEffect(() => {
    const limits = getMonthLimits(data, selectedMonth);
    const next: Record<string, string> = {};
    for (const cat of EXPENSE_CATEGORIES) {
      next[cat] = limits[cat] ? String(limits[cat]) : '';
    }
    setDraftLimits(next);
    setEditingMode(false);
  }, [data, selectedMonth]);

  const totals = useMemo(() => {
    const planned = statuses.reduce((acc, s) => acc + s.limit, 0);
    const spentBudgeted = statuses
      .filter((s) => s.limit > 0)
      .reduce((acc, s) => acc + s.spent, 0);
    const spentAll = statuses.reduce((acc, s) => acc + s.spent, 0);
    const remaining = planned - spentBudgeted;
    const pct = planned > 0 ? (spentBudgeted / planned) * 100 : 0;
    return { planned, spentBudgeted, spentAll, remaining, pct };
  }, [statuses]);

  const alertItems = statuses.filter(
    (s) => s.level === 'warning75' || s.level === 'critical90' || s.level === 'exceeded100',
  );

  async function handleSaveLimits(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const payload: Partial<Record<ExpenseCategory, number>> = {};
    for (const cat of EXPENSE_CATEGORIES) {
      const raw = (draftLimits[cat] || '').trim().replace(/\s+/g, '');
      if (!raw) continue;
      const num = Math.round(Number(raw));
      if (!Number.isFinite(num) || num < 0) {
        setFeedback({ type: 'err', text: `Montant invalide pour « ${cat} ».` });
        return;
      }
      if (num > 0) payload[cat] = num;
    }
    setBusy(true);
    try {
      const res = await api.saveBudgets(payload, selectedMonth);
      onDataChange(res.data);
      setEditingMode(false);
      setFeedback({
        type: 'ok',
        text: `Budgets enregistrés pour ${formatMonthFR(selectedMonth)}. Ils seront renouvelés automatiquement les mois suivants.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Erreur lors de la sauvegarde.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[#DCE3DF] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#5B6B62]">
            Exercice mensuel · Renouvellement automatique activé
          </p>
          <p className="mt-1 text-base font-semibold text-[#111C16]">
            {formatMonthFR(selectedMonth)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value || currentMonthISO())}
            aria-label="Choisir le mois"
            className="min-h-[44px] rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
          />
          {!editingMode ? (
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setEditingMode(true);
              }}
              className="min-h-[44px] rounded-xl bg-[#0B4D2C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#072E1B] whitespace-nowrap"
            >
              {isCurrentMonth ? 'Configurer les limites' : 'Ajuster ce mois'}
            </button>
          ) : null}
        </div>
      </div>

      {feedback ? (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#DCE3DF] bg-white p-5">
          <p className="text-xs font-medium text-[#5B6B62]">Budget mensuel prévu</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#111C16] tabular-nums">
            {formatGNF(totals.planned)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#DCE3DF] bg-white p-5">
          <p className="text-xs font-medium text-[#5B6B62]">Dépenses budgétées consommées</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#111C16] tabular-nums">
            {formatGNF(totals.spentBudgeted)}
          </p>
          <p className="mt-1 text-xs text-[#6B7C72]">
            {totals.planned > 0 ? `${totals.pct.toFixed(1)} % du budget prévu` : 'Définissez des limites ci-dessous'}
          </p>
        </div>
        <div className="rounded-2xl border border-[#DCE3DF] bg-white p-5">
          <p className="text-xs font-medium text-[#5B6B62]">Budget restant</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              totals.remaining < 0 ? 'text-[#B91C1C]' : 'text-[#0F6339]'
            }`}
          >
            {formatGNF(totals.remaining)}
          </p>
          <p className="mt-1 text-xs text-[#6B7C72]">
            Total dépenses du mois : {formatGNF(totals.spentAll)}
          </p>
        </div>
      </div>

      {/* Active Alerts Summary */}
      {alertItems.length > 0 && !editingMode ? (
        <div className="rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] p-4 sm:p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#92400E]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Alertes actives sur {formatMonthFR(selectedMonth)} (seuils 75 %, 90 %, 100 %)
          </div>
          <div className="mt-2.5 space-y-1.5">
            {alertItems.map((item) => (
              <div
                key={item.category}
                className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#78350F]"
              >
                <span className="font-medium">{item.category}</span>
                <span className="font-mono tabular-nums">
                  {formatGNF(item.spent)} / {formatGNF(item.limit)} ({item.percentage.toFixed(0)} %) ·{' '}
                  {item.level === 'exceeded100'
                    ? 'Seuil 100 % atteint/dépassé'
                    : item.level === 'critical90'
                      ? 'Seuil critique 90 % atteint'
                      : 'Seuil d’attention 75 % atteint'}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Edit Form OR Progress Bars */}
      {editingMode ? (
        <form
          onSubmit={handleSaveLimits}
          className="rounded-2xl border border-[#DCE3DF] bg-white p-5 sm:p-6"
        >
          <div className="mb-5">
            <h2 className="text-base font-semibold text-[#111C16]">
              Limites mensuelles par catégorie (GNF)
            </h2>
            <p className="mt-1 text-xs text-[#5B6B62]">
              Laissez un champ vide ou à 0 pour ne pas plafonner la catégorie. Les historiques des mois précédents restent conservés.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {EXPENSE_CATEGORIES.map((cat) => (
              <div key={cat}>
                <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">{cat}</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  value={draftLimits[cat] ?? ''}
                  onChange={(e) =>
                    setDraftLimits((prev) => ({ ...prev, [cat]: e.target.value }))
                  }
                  placeholder={
                    PLACEHOLDER_EXAMPLES[cat]
                      ? `Ex. ${PLACEHOLDER_EXAMPLES[cat]}`
                      : 'Aucune limite'
                  }
                  className="min-h-[44px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 font-mono text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
                />
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setEditingMode(false)}
              className="min-h-[44px] rounded-xl border border-[#DCE3DF] bg-white px-4 py-2 text-sm font-medium text-[#2A3931] hover:bg-[#F4F6F5]"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0B4D2C] px-5 py-2 text-sm font-semibold text-white hover:bg-[#072E1B] disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {busy ? 'Sauvegarde...' : 'Enregistrer les budgets'}
            </button>
          </div>
        </form>
      ) : (
        <div className="divide-y divide-[#EEF2EF] overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white">
          {statuses.map((s) => {
            const barWidth = Math.min(100, Math.max(0, s.percentage));
            const barColor =
              s.level === 'exceeded100'
                ? 'bg-[#B91C1C]'
                : s.level === 'critical90'
                  ? 'bg-[#C2410C]'
                  : s.level === 'warning75'
                    ? 'bg-[#D97706]'
                    : 'bg-[#0F6339]';

            return (
              <div key={s.category} className="p-4 sm:p-5">
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#111C16]">{s.category}</span>
                    {s.level === 'exceeded100' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C]">
                        <AlertOctagon className="h-3.5 w-3.5" />
                        100 % dépassé
                      </span>
                    ) : s.level === 'critical90' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        90 % critique
                      </span>
                    ) : s.level === 'warning75' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        75 % atteint
                      </span>
                    ) : s.level === 'ok' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F6339]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Sous contrôle
                      </span>
                    ) : null}
                  </div>

                  <div className="font-mono text-xs text-[#3E4F45] tabular-nums sm:text-sm">
                    {s.limit > 0 ? (
                      <>
                        <span className="font-semibold text-[#111C16]">{formatGNF(s.spent)}</span>
                        <span className="text-[#6B7C72]"> / {formatGNF(s.limit)}</span>
                        <span className="ml-2 text-xs text-[#5B6B62]">({s.percentage.toFixed(0)} %)</span>
                      </>
                    ) : (
                      <span className="text-[#6B7C72]">
                        Dépensé : {formatGNF(s.spent)} · Non plafonné
                      </span>
                    )}
                  </div>
                </div>

                {s.limit > 0 ? (
                  <>
                    <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#E8EDE9]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs text-[#5B6B62]">
                      <span>
                        {s.remaining >= 0
                          ? `Reste disponible : ${formatGNF(s.remaining)}`
                          : `Dépassement : ${formatGNF(Math.abs(s.remaining))}`}
                      </span>
                      <span className="tabular-nums">Seuils : 75 % · 90 % · 100 %</span>
                    </div>
                  </>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {/* Historical Snapshots */}
      {data.budgetHistory.length > 0 ? (
        <div className="rounded-2xl border border-[#DCE3DF] bg-white p-5">
          <h3 className="text-sm font-semibold text-[#111C16]">Historique des exercices budgétaires</h3>
          <p className="mt-0.5 text-xs text-[#5B6B62]">
            Cliquez sur un mois archivé pour consulter ses limites et consommations réelles.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {[...data.budgetHistory]
              .sort((a, b) => b.month.localeCompare(a.month))
              .map((entry) => (
                <button
                  key={entry.month}
                  type="button"
                  onClick={() => setSelectedMonth(entry.month)}
                  className={`min-h-[38px] rounded-xl border px-3.5 text-xs font-medium transition-colors ${
                    selectedMonth === entry.month
                      ? 'border-[#0B4D2C] bg-[#0B4D2C] text-white'
                      : 'border-[#DCE3DF] bg-[#F8FAF9] text-[#2A3931] hover:bg-[#EBF2EE]'
                  }`}
                >
                  {formatMonthFR(entry.month)}
                </button>
              ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
