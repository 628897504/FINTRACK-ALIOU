import { ArrowDownLeft, ArrowUpRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { api, ApiError } from '../api';
import type {
  FintrackData,
  SavingGoal,
  SavingTransaction,
  SavingTransactionType,
} from '../types';
import {
  computeGoalBalance,
  formatDateFR,
  formatGNF,
  todayISO,
} from '../utils/finance';
import { ConfirmDialog, Modal } from './ui/Modal';

interface SavingsViewProps {
  data: FintrackData;
  onDataChange: (data: FintrackData) => void;
}

export function SavingsView({ data, onDataChange }: SavingsViewProps) {
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingGoal | null>(null);
  const [goalToDelete, setGoalToDelete] = useState<SavingGoal | null>(null);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txGoalId, setTxGoalId] = useState('');
  const [txType, setTxType] = useState<SavingTransactionType>('deposit');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(todayISO());
  const [txDescription, setTxDescription] = useState('');
  const [txReference, setTxReference] = useState('');
  const [txToDelete, setTxToDelete] = useState<SavingTransaction | null>(null);

  // Goal form
  const [gName, setGName] = useState('');
  const [gTarget, setGTarget] = useState('');
  const [gStart, setGStart] = useState(todayISO());
  const [gEnd, setGEnd] = useState(
    `${new Date().getFullYear() + 1}-${todayISO().slice(5)}`,
  );
  const [gDesc, setGDesc] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const goalMap = useMemo(
    () => new Map(data.savingGoals.map((g) => [g.id, g.name])),
    [data.savingGoals],
  );

  const totals = useMemo(() => {
    const deposits = data.savingTransactions
      .filter((t) => t.type === 'deposit')
      .reduce((acc, t) => acc + t.amount, 0);
    const withdrawals = data.savingTransactions
      .filter((t) => t.type === 'withdrawal')
      .reduce((acc, t) => acc + t.amount, 0);
    const net = deposits - withdrawals;
    const totalTarget = data.savingGoals.reduce((acc, g) => acc + g.targetAmount, 0);
    const overallPct = totalTarget > 0 ? Math.min(100, (net / totalTarget) * 100) : 0;
    return { deposits, withdrawals, net, totalTarget, overallPct };
  }, [data.savingGoals, data.savingTransactions]);

  function openNewGoal() {
    setEditingGoal(null);
    setGName('');
    setGTarget('');
    setGStart(todayISO());
    setGEnd(`${new Date().getFullYear() + 1}-${todayISO().slice(5)}`);
    setGDesc('');
    setError('');
    setGoalModalOpen(true);
  }

  function openEditGoal(goal: SavingGoal) {
    setEditingGoal(goal);
    setGName(goal.name);
    setGTarget(String(goal.targetAmount));
    setGStart(goal.startDate);
    setGEnd(goal.targetDate);
    setGDesc(goal.description || '');
    setError('');
    setGoalModalOpen(true);
  }

  function openTxModal(goalId: string, type: SavingTransactionType) {
    setTxGoalId(goalId);
    setTxType(type);
    setTxAmount('');
    setTxDate(todayISO());
    setTxDescription('');
    setTxReference('');
    setError('');
    setTxModalOpen(true);
  }

  async function handleSaveGoal(e: FormEvent) {
    e.preventDefault();
    setError('');
    const numTarget = Math.round(Number(gTarget));
    if (!Number.isFinite(numTarget) || numTarget <= 0) {
      setError('Veuillez saisir un montant cible supérieur à 0 GNF.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: gName.trim(),
        targetAmount: numTarget,
        startDate: gStart,
        targetDate: gEnd,
        description: gDesc.trim() || undefined,
      };
      const res = editingGoal
        ? await api.updateSavingGoal(editingGoal.id, payload)
        : await api.createSavingGoal(payload);
      onDataChange(res.data);
      setGoalModalOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de l’enregistrement.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveTx(e: FormEvent) {
    e.preventDefault();
    setError('');
    const numAmount = Math.round(Number(txAmount));
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Veuillez saisir un montant valide.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.createSavingTransaction({
        goalId: txGoalId,
        type: txType,
        amount: numAmount,
        date: txDate,
        description:
          txDescription.trim() ||
          (txType === 'deposit' ? 'Versement épargne' : 'Retrait épargne'),
        reference: txReference.trim() || undefined,
      });
      onDataChange(res.data);
      setTxModalOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Opération impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteGoal() {
    if (!goalToDelete) return;
    setBusy(true);
    try {
      const res = await api.deleteSavingGoal(goalToDelete.id);
      onDataChange(res.data);
      setGoalToDelete(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteTx() {
    if (!txToDelete) return;
    setBusy(true);
    try {
      const res = await api.deleteSavingTransaction(txToDelete.id);
      onDataChange(res.data);
      setTxToDelete(null);
    } finally {
      setBusy(false);
    }
  }

  const sortedTx = useMemo(
    () => [...data.savingTransactions].sort((a, b) => b.date.localeCompare(a.date)),
    [data.savingTransactions],
  );

  return (
    <div className="space-y-6">
      {/* Top summary */}
      <div className="rounded-2xl border border-[#DCE3DF] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[#5B6B62]">
              Épargne cumulée nette (Versements − Retraits)
            </p>
            <p className="mt-1 font-mono text-3xl font-semibold text-[#072E1B] tabular-nums">
              {formatGNF(totals.net)}
            </p>
            <p className="mt-1 text-xs text-[#5B6B62]">
              Versements : {formatGNF(totals.deposits)} · Retraits : {formatGNF(totals.withdrawals)}
              {totals.totalTarget > 0
                ? ` · ${totals.overallPct.toFixed(1)} % des objectifs atteints`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={openNewGoal}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0B4D2C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#072E1B]"
          >
            <Plus className="h-4 w-4" />
            Nouvel objectif
          </button>
        </div>
        <p className="mt-4 border-t border-[#EEF2EF] pt-3 text-xs text-[#5B6B62]">
          Les transferts vers l’épargne sont strictement distingués des dépenses de consommation afin d’éviter toute double comptabilisation dans le tableau de bord et les rapports.
        </p>
      </div>

      {/* Goals Grid */}
      {data.savingGoals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CFD8D3] bg-white px-5 py-12 text-center">
          <p className="text-sm font-medium text-[#2A3931]">Aucun objectif d’épargne créé.</p>
          <p className="mt-1 text-xs text-[#64756B]">
            Créez un objectif (fonds d’urgence, projet immobilier, véhicule, études...) et suivez vos versements progressifs.
          </p>
          <button
            type="button"
            onClick={openNewGoal}
            className="mt-4 min-h-[44px] rounded-xl bg-[#0B4D2C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#072E1B]"
          >
            Créer mon premier objectif
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.savingGoals.map((goal) => {
            const saved = computeGoalBalance(data, goal.id);
            const pct = goal.targetAmount > 0 ? (saved / goal.targetAmount) * 100 : 0;
            const remaining = Math.max(0, goal.targetAmount - saved);
            return (
              <div
                key={goal.id}
                className="flex flex-col justify-between rounded-2xl border border-[#DCE3DF] bg-white p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-[#111C16]">
                        {goal.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#5B6B62]">
                        Du {formatDateFR(goal.startDate)} au {formatDateFR(goal.targetDate)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditGoal(goal)}
                        aria-label="Modifier l'objectif"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#4B5D53] hover:bg-[#EBF2EE] hover:text-[#0B4D2C]"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setGoalToDelete(goal)}
                        aria-label="Supprimer l'objectif"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#4B5D53] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {goal.description ? (
                    <p className="mt-2 text-xs text-[#5B6B62]">{goal.description}</p>
                  ) : null}

                  <div className="mt-4 flex items-baseline justify-between gap-2">
                    <span className="font-mono text-xl font-semibold text-[#0F6339] tabular-nums">
                      {formatGNF(saved)}
                    </span>
                    <span className="font-mono text-xs text-[#5B6B62] tabular-nums">
                      Cible : {formatGNF(goal.targetAmount)}
                    </span>
                  </div>

                  <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#E8EDE9]">
                    <div
                      className="h-full rounded-full bg-[#0F6339] transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs text-[#5B6B62]">
                    <span className="font-semibold text-[#0B4D2C] tabular-nums">
                      {pct.toFixed(1)} % réalisé
                    </span>
                    <span className="tabular-nums">
                      {remaining > 0 ? `Reste : ${formatGNF(remaining)}` : 'Objectif atteint'}
                    </span>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 pt-3 border-t border-[#EEF2EF]">
                  <button
                    type="button"
                    onClick={() => openTxModal(goal.id, 'deposit')}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#0B4D2C] px-3 text-xs font-semibold text-white hover:bg-[#072E1B]"
                  >
                    <ArrowUpRight className="h-4 w-4" />
                    Versement
                  </button>
                  <button
                    type="button"
                    onClick={() => openTxModal(goal.id, 'withdrawal')}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#CFD8D3] bg-white px-3 text-xs font-semibold text-[#2A3931] hover:bg-[#F4F6F5]"
                  >
                    <ArrowDownLeft className="h-4 w-4" />
                    Retrait
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Savings Transactions History */}
      <section className="overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white">
        <div className="border-b border-[#E7ECE9] px-5 py-4">
          <h2 className="text-base font-semibold text-[#111C16]">
            Historique des versements et retraits ({sortedTx.length})
          </h2>
        </div>

        {sortedTx.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-[#5B6B62]">
            Aucun mouvement d’épargne enregistré.
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2EF]">
            {sortedTx.map((tx) => (
              <div
                key={tx.id}
                className="flex min-h-[60px] items-center justify-between gap-3 px-5 py-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-[#111C16]">
                    {tx.description}
                  </div>
                  <div className="truncate text-xs text-[#5B6B62]">
                    {formatDateFR(tx.date)} · {goalMap.get(tx.goalId) || 'Objectif'} ·{' '}
                    {tx.type === 'deposit' ? 'Versement' : 'Retrait'}
                    {tx.reference ? ` · Réf. ${tx.reference}` : ''}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      tx.type === 'deposit' ? 'text-[#0F6339]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {tx.type === 'deposit' ? '+' : '-'}
                    {formatGNF(tx.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTxToDelete(tx)}
                    aria-label="Supprimer ce mouvement"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#4B5D53] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Goal Modal */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title={editingGoal ? 'Modifier l’objectif' : 'Nouvel objectif d’épargne'}
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          {error ? (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]">
              {error}
            </div>
          ) : null}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
              Nom de l’objectif *
            </label>
            <input
              type="text"
              value={gName}
              onChange={(e) => setGName(e.target.value)}
              placeholder="Ex. Fonds d’urgence, Achat terrain..."
              maxLength={120}
              required
              className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
              Montant cible (GNF) *
            </label>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              value={gTarget}
              onChange={(e) => setGTarget(e.target.value)}
              placeholder="Ex. 10000000"
              required
              className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 font-mono text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
                Date de début *
              </label>
              <input
                type="date"
                value={gStart}
                onChange={(e) => setGStart(e.target.value)}
                required
                className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
                Date cible *
              </label>
              <input
                type="date"
                value={gEnd}
                onChange={(e) => setGEnd(e.target.value)}
                required
                className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
              Description (facultative)
            </label>
            <textarea
              value={gDesc}
              onChange={(e) => setGDesc(e.target.value)}
              rows={2}
              maxLength={300}
              className="w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 py-2.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setGoalModalOpen(false)}
              className="min-h-[44px] rounded-xl border border-[#DCE3DF] bg-white px-4 py-2 text-sm font-medium text-[#2A3931]"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] rounded-xl bg-[#0B4D2C] px-5 py-2 text-sm font-semibold text-white hover:bg-[#072E1B] disabled:opacity-60"
            >
              {busy ? 'Enregistrement...' : editingGoal ? 'Mettre à jour' : 'Créer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Transaction Modal */}
      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title={txType === 'deposit' ? 'Versement vers l’épargne' : 'Retrait d’épargne'}
        subtitle={goalMap.get(txGoalId) || ''}
      >
        <form onSubmit={handleSaveTx} className="space-y-4">
          {error ? (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]">
              {error}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
                Montant (GNF) *
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                required
                className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 font-mono text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">Date *</label>
              <input
                type="date"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                required
                className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
              Description
            </label>
            <input
              type="text"
              value={txDescription}
              onChange={(e) => setTxDescription(e.target.value)}
              placeholder={
                txType === 'deposit' ? 'Ex. Versement mensuel' : 'Ex. Retrait exceptionnel'
              }
              maxLength={240}
              className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
              Référence (facultative)
            </label>
            <input
              type="text"
              value={txReference}
              onChange={(e) => setTxReference(e.target.value)}
              maxLength={80}
              className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 font-mono text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setTxModalOpen(false)}
              className="min-h-[44px] rounded-xl border border-[#DCE3DF] bg-white px-4 py-2 text-sm font-medium text-[#2A3931]"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] rounded-xl bg-[#0B4D2C] px-5 py-2 text-sm font-semibold text-white hover:bg-[#072E1B] disabled:opacity-60"
            >
              {busy ? 'Enregistrement...' : 'Valider le mouvement'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(goalToDelete)}
        onClose={() => setGoalToDelete(null)}
        onConfirm={handleDeleteGoal}
        title="Supprimer cet objectif ?"
        message={
          goalToDelete
            ? `La suppression de « ${goalToDelete.name} » effacera également les versements et retraits associés à cet objectif.`
            : ''
        }
        confirmLabel="Supprimer"
        busy={busy}
      />

      <ConfirmDialog
        open={Boolean(txToDelete)}
        onClose={() => setTxToDelete(null)}
        onConfirm={handleDeleteTx}
        title="Supprimer ce mouvement d’épargne ?"
        message={
          txToDelete
            ? `Voulez-vous supprimer « ${txToDelete.description} » (${formatGNF(txToDelete.amount)}) ?`
            : ''
        }
        confirmLabel="Supprimer"
        busy={busy}
      />
    </div>
  );
}
