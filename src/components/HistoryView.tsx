import { Search } from 'lucide-react';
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
import type { FintrackData } from '../types';
import {
  buildUnifiedLedger,
  computeAnnualSummaries,
  formatCompactGNF,
  formatDateFR,
  formatGNF,
  getAvailableYears,
  getDateRangeForPeriod,
  todayISO,
  type PeriodMode,
} from '../utils/finance';

interface HistoryViewProps {
  data: FintrackData;
}

type HistoryTab = 'ledger' | 'archives' | 'compare';

const PERIOD_MODES: { id: PeriodMode; label: string }[] = [
  { id: 'daily', label: 'Journalier' },
  { id: 'weekly', label: 'Hebdomadaire' },
  { id: 'monthly', label: 'Mensuel' },
  { id: 'quarterly', label: 'Trimestriel' },
  { id: 'yearly', label: 'Annuel' },
  { id: 'custom', label: 'Personnalisé' },
];

export function HistoryView({ data }: HistoryViewProps) {
  const availableYears = useMemo(() => getAvailableYears(data), [data]);
  const annualSummaries = useMemo(() => computeAnnualSummaries(data), [data]);

  const [tab, setTab] = useState<HistoryTab>('ledger');
  const [periodMode, setPeriodMode] = useState<PeriodMode>('monthly');
  const [refDate, setRefDate] = useState(todayISO());
  const [refQuarter, setRefQuarter] = useState(Math.floor(new Date().getMonth() / 3) + 1);
  const [refYear, setRefYear] = useState(new Date().getFullYear());
  const [customStart, setCustomStart] = useState(`${new Date().getFullYear()}-01-01`);
  const [customEnd, setCustomEnd] = useState(todayISO());
  const [kindFilter, setKindFilter] = useState<'ALL' | 'income' | 'expense' | 'saving'>('ALL');
  const [search, setSearch] = useState('');

  // Multi-year comparison selection
  const [selectedYears, setSelectedYears] = useState<number[]>(() =>
    availableYears.slice(0, Math.min(3, availableYears.length)),
  );

  const range = useMemo(
    () => getDateRangeForPeriod(periodMode, refDate, refQuarter, refYear, customStart, customEnd),
    [periodMode, refDate, refQuarter, refYear, customStart, customEnd],
  );

  const ledgerRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return buildUnifiedLedger(data).filter((op) => {
      if (op.date < range.start || op.date > range.end) return false;
      if (kindFilter === 'income' && op.kind !== 'income') return false;
      if (kindFilter === 'expense' && op.kind !== 'expense') return false;
      if (kindFilter === 'saving' && op.kind !== 'saving_deposit' && op.kind !== 'saving_withdrawal') {
        return false;
      }
      if (!q) return true;
      return (
        op.title.toLowerCase().includes(q) ||
        op.categoryOrSource.toLowerCase().includes(q) ||
        op.paymentMethodOrGoal.toLowerCase().includes(q)
      );
    });
  }, [data, range, kindFilter, search]);

  const periodTotals = useMemo(() => {
    let revenus = 0;
    let depenses = 0;
    let epargne = 0;
    for (const op of ledgerRows) {
      if (op.kind === 'income') revenus += op.amount;
      else if (op.kind === 'expense') depenses += op.amount;
      else if (op.kind === 'saving_deposit') epargne += op.amount;
      else epargne -= op.amount;
    }
    return { revenus, depenses, epargne, solde: revenus - depenses - epargne };
  }, [ledgerRows]);

  const comparedData = useMemo(() => {
    const effective =
      selectedYears.length > 0 ? selectedYears : availableYears.slice(0, Math.min(2, availableYears.length));
    return [...effective]
      .sort((a, b) => a - b)
      .map((y) => {
        const s = annualSummaries.find((a) => a.year === y);
        return {
          year: String(y),
          revenus: s?.revenus || 0,
          depenses: s?.depenses || 0,
          epargne: s?.epargneNette || 0,
          solde: s?.soldeExercice || 0,
          tauxEpargne: s?.tauxEpargne || 0,
        };
      });
  }, [selectedYears, availableYears, annualSummaries]);

  function toggleYear(year: number) {
    setSelectedYears((prev) =>
      prev.includes(year) ? (prev.length > 1 ? prev.filter((y) => y !== year) : prev) : [...prev, year],
    );
  }

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[#DCE3DF] bg-white p-1">
        <button
          type="button"
          onClick={() => setTab('ledger')}
          className={`min-h-[40px] rounded-lg px-4 text-sm font-medium transition-colors whitespace-nowrap ${
            tab === 'ledger' ? 'bg-[#0B4D2C] text-white' : 'text-[#4B5D53] hover:bg-[#F1F5F2]'
          }`}
        >
          Historique détaillé
        </button>
        <button
          type="button"
          onClick={() => setTab('archives')}
          className={`min-h-[40px] rounded-lg px-4 text-sm font-medium transition-colors whitespace-nowrap ${
            tab === 'archives' ? 'bg-[#0B4D2C] text-white' : 'text-[#4B5D53] hover:bg-[#F1F5F2]'
          }`}
        >
          Archives annuelles ({annualSummaries.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('compare')}
          className={`min-h-[40px] rounded-lg px-4 text-sm font-medium transition-colors whitespace-nowrap ${
            tab === 'compare' ? 'bg-[#0B4D2C] text-white' : 'text-[#4B5D53] hover:bg-[#F1F5F2]'
          }`}
        >
          Comparaison pluriannuelle
        </button>
      </div>

      {tab === 'ledger' ? (
        <div className="space-y-5">
          {/* Period filter bar */}
          <div className="space-y-4 rounded-2xl border border-[#DCE3DF] bg-white p-5">
            <div className="flex flex-wrap gap-1.5">
              {PERIOD_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPeriodMode(m.id)}
                  className={`min-h-[38px] rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                    periodMode === m.id
                      ? 'border-[#0B4D2C] bg-[#0B4D2C] text-white'
                      : 'border-[#DCE3DF] bg-[#F8FAF9] text-[#2A3931] hover:bg-[#EBF2EE]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {periodMode === 'daily' || periodMode === 'weekly' || periodMode === 'monthly' ? (
                <input
                  type={periodMode === 'monthly' ? 'month' : 'date'}
                  value={periodMode === 'monthly' ? refDate.slice(0, 7) : refDate}
                  onChange={(e) => {
                    if (periodMode === 'monthly') {
                      setRefDate(`${e.target.value}-01`);
                    } else {
                      setRefDate(e.target.value);
                    }
                  }}
                  aria-label="Date de référence"
                  className="min-h-[44px] rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16]"
                />
              ) : null}

              {periodMode === 'quarterly' ? (
                <>
                  <select
                    value={refQuarter}
                    onChange={(e) => setRefQuarter(Number(e.target.value))}
                    aria-label="Trimestre"
                    className="min-h-[44px] rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16]"
                  >
                    <option value={1}>Trimestre 1 (Janv. – Mars)</option>
                    <option value={2}>Trimestre 2 (Avr. – Juin)</option>
                    <option value={3}>Trimestre 3 (Juil. – Sept.)</option>
                    <option value={4}>Trimestre 4 (Oct. – Déc.)</option>
                  </select>
                  <select
                    value={refYear}
                    onChange={(e) => setRefYear(Number(e.target.value))}
                    aria-label="Année"
                    className="min-h-[44px] rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16]"
                  >
                    {availableYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </>
              ) : null}

              {periodMode === 'yearly' ? (
                <select
                  value={refYear}
                  onChange={(e) => setRefYear(Number(e.target.value))}
                  aria-label="Année"
                  className="min-h-[44px] rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16]"
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              ) : null}

              {periodMode === 'custom' ? (
                <>
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    aria-label="Date de début"
                    className="min-h-[44px] rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16]"
                  />
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    aria-label="Date de fin"
                    className="min-h-[44px] rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16]"
                  />
                </>
              ) : null}

              <select
                value={kindFilter}
                onChange={(e) => setKindFilter(e.target.value as typeof kindFilter)}
                aria-label="Type d'opération"
                className="min-h-[44px] rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16]"
              >
                <option value="ALL">Toutes les opérations</option>
                <option value="income">Revenus uniquement</option>
                <option value="expense">Dépenses uniquement</option>
                <option value="saving">Épargne uniquement</option>
              </select>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7C72]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher..."
                  className="min-h-[44px] w-full rounded-xl border border-[#CFD8D3] bg-white pl-10 pr-3.5 text-sm text-[#111C16]"
                />
              </div>
            </div>

            <div className="text-xs font-medium text-[#5B6B62]">
              Période affichée : <span className="text-[#111C16]">{range.label}</span> ({ledgerRows.length} opération{ledgerRows.length > 1 ? 's' : ''})
            </div>
          </div>

          {/* Period summary */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#DCE3DF] bg-white p-4">
              <div className="text-xs text-[#5B6B62]">Revenus</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#0F6339] tabular-nums">
                {formatGNF(periodTotals.revenus)}
              </div>
            </div>
            <div className="rounded-2xl border border-[#DCE3DF] bg-white p-4">
              <div className="text-xs text-[#5B6B62]">Dépenses</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#B91C1C] tabular-nums">
                {formatGNF(periodTotals.depenses)}
              </div>
            </div>
            <div className="rounded-2xl border border-[#DCE3DF] bg-white p-4">
              <div className="text-xs text-[#5B6B62]">Épargne nette</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#072E1B] tabular-nums">
                {formatGNF(periodTotals.epargne)}
              </div>
            </div>
            <div className="rounded-2xl border border-[#DCE3DF] bg-white p-4">
              <div className="text-xs text-[#5B6B62]">Solde de la période</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#111C16] tabular-nums">
                {formatGNF(periodTotals.solde, true)}
              </div>
            </div>
          </div>

          {/* Operations list */}
          <div className="overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white">
            {ledgerRows.length === 0 ? (
              <div className="px-5 py-12 text-center text-sm text-[#5B6B62]">
                Aucune opération enregistrée pour cette période.
              </div>
            ) : (
              <div className="divide-y divide-[#EEF2EF]">
                {ledgerRows.map((op) => (
                  <div
                    key={op.id}
                    className="flex min-h-[58px] items-center justify-between gap-3 px-5 py-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[#111C16]">{op.title}</div>
                      <div className="truncate text-xs text-[#5B6B62]">
                        {formatDateFR(op.date)} · {op.categoryOrSource} · {op.paymentMethodOrGoal}
                      </div>
                    </div>
                    <div
                      className={`shrink-0 font-mono text-sm font-semibold tabular-nums ${
                        op.kind === 'income'
                          ? 'text-[#0F6339]'
                          : op.kind === 'expense'
                            ? 'text-[#B91C1C]'
                            : 'text-[#111C16]'
                      }`}
                    >
                      {formatGNF(op.signedAmount, true)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : tab === 'archives' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {annualSummaries.map((s) => (
            <button
              key={s.year}
              type="button"
              onClick={() => {
                setPeriodMode('yearly');
                setRefYear(s.year);
                setTab('ledger');
              }}
              className="rounded-2xl border border-[#DCE3DF] bg-white p-5 text-left transition-colors hover:border-[#0B4D2C]/50 hover:bg-[#FAFBF9]"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xl font-bold text-[#072E1B] tabular-nums">
                  Exercice {s.year}
                </span>
                <span className="text-xs text-[#5B6B62]">
                  {s.nbOperations} op.
                </span>
              </div>
              <div className="mt-4 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#5B6B62]">Revenus</span>
                  <span className="font-mono font-medium text-[#0F6339] tabular-nums">
                    {formatGNF(s.revenus)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B6B62]">Dépenses</span>
                  <span className="font-mono font-medium text-[#B91C1C] tabular-nums">
                    {formatGNF(s.depenses)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B6B62]">Épargne nette</span>
                  <span className="font-mono font-medium text-[#072E1B] tabular-nums">
                    {formatGNF(s.epargneNette)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#EEF2EF] pt-2 font-semibold">
                  <span className="text-[#111C16]">Solde net</span>
                  <span className="font-mono text-[#111C16] tabular-nums">
                    {formatGNF(s.soldeExercice, true)}
                  </span>
                </div>
              </div>
              <p className="mt-3 text-xs text-[#0B4D2C]">
                Taux d’épargne : {s.tauxEpargne.toFixed(1)} % · Ouvrir l’archive
              </p>
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#DCE3DF] bg-white p-5">
            <h2 className="text-base font-semibold text-[#111C16]">
              Comparer deux années ou plusieurs années
            </h2>
            <p className="mt-0.5 text-xs text-[#5B6B62]">
              Sélectionnez les exercices à comparer côte à côte.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {availableYears.map((y) => {
                const active = selectedYears.includes(y);
                return (
                  <button
                    key={y}
                    type="button"
                    onClick={() => toggleYear(y)}
                    className={`min-h-[40px] rounded-xl border px-4 font-mono text-sm font-medium transition-colors tabular-nums ${
                      active
                        ? 'border-[#0B4D2C] bg-[#0B4D2C] text-white'
                        : 'border-[#DCE3DF] bg-[#F8FAF9] text-[#2A3931] hover:bg-[#EBF2EE]'
                    }`}
                  >
                    {y}
                  </button>
                );
              })}
            </div>

            <div className="mt-6 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparedData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE8" vertical={false} />
                  <XAxis dataKey="year" tick={{ fontSize: 12, fill: '#3E4F45' }} />
                  <YAxis
                    tickFormatter={(v) => formatCompactGNF(Number(v))}
                    tick={{ fontSize: 11, fill: '#5B6B62' }}
                    width={52}
                  />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => [
                      formatGNF(Number(val)),
                      String(name),
                    ]}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #DCE3DF',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="revenus" name="Revenus" fill="#0F6339" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="depenses" name="Dépenses" fill="#B91C1C" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="epargne" name="Épargne nette" fill="#4E7A62" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#DCE3DF] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E7ECE9] bg-[#F8FAF9] text-xs font-semibold text-[#4B5D53]">
                <tr>
                  <th className="px-5 py-3.5">Année</th>
                  <th className="px-4 py-3.5 text-right">Revenus</th>
                  <th className="px-4 py-3.5 text-right">Dépenses</th>
                  <th className="px-4 py-3.5 text-right">Épargne nette</th>
                  <th className="px-4 py-3.5 text-right">Solde exercice</th>
                  <th className="px-5 py-3.5 text-right">Taux d’épargne</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF]">
                {comparedData.map((row) => (
                  <tr key={row.year}>
                    <td className="px-5 py-3 font-mono font-semibold text-[#072E1B] tabular-nums">
                      {row.year}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#0F6339] tabular-nums">
                      {formatGNF(row.revenus)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#B91C1C] tabular-nums">
                      {formatGNF(row.depenses)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#072E1B] tabular-nums">
                      {formatGNF(row.epargne)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#111C16] tabular-nums">
                      {formatGNF(row.solde, true)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-[#4C5E54] tabular-nums">
                      {row.tauxEpargne.toFixed(1)} %
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
