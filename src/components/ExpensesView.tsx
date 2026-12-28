import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../api';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  type Expense,
  type ExpenseCategory,
  type FintrackData,
  type PaymentMethod,
} from '../types';
import { formatDateFR, formatGNF, todayISO } from '../utils/finance';
import { ConfirmDialog, Modal } from './ui/Modal';

interface ExpensesViewProps {
  data: FintrackData;
  onDataChange: (data: FintrackData) => void;
  autoOpenCreate?: boolean;
  onAutoOpenConsumed?: () => void;
}

export function ExpensesView({
  data,
  onDataChange,
  autoOpenCreate,
  onAutoOpenConsumed,
}: ExpensesViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [methodFilter, setMethodFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [toDelete, setToDelete] = useState<Expense | null>(null);

  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Nourriture');
  const [date, setDate] = useState(todayISO());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Espèces');
  const [description, setDescription] = useState('');
  const [observation, setObservation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (autoOpenCreate) {
      openCreate();
      onAutoOpenConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenCreate]);

  function openCreate() {
    setEditing(null);
    setAmount('');
    setCategory('Nourriture');
    setDate(todayISO());
    setPaymentMethod('Espèces');
    setDescription('');
    setObservation('');
    setError('');
    setModalOpen(true);
  }

  function openEdit(exp: Expense) {
    setEditing(exp);
    setAmount(String(exp.amount));
    setCategory(exp.category);
    setDate(exp.date);
    setPaymentMethod(exp.paymentMethod);
    setDescription(exp.description);
    setObservation(exp.observation || '');
    setError('');
    setModalOpen(true);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.expenses
      .filter((exp) => {
        if (categoryFilter !== 'ALL' && exp.category !== categoryFilter) return false;
        if (methodFilter !== 'ALL' && exp.paymentMethod !== methodFilter) return false;
        if (!q) return true;
        return (
          exp.description.toLowerCase().includes(q) ||
          exp.category.toLowerCase().includes(q) ||
          exp.paymentMethod.toLowerCase().includes(q) ||
          (exp.observation || '').toLowerCase().includes(q) ||
          exp.date.includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.expenses, search, categoryFilter, methodFilter]);

  const filteredTotal = useMemo(
    () => filtered.reduce((acc, item) => acc + item.amount, 0),
    [filtered],
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const numAmount = Math.round(Number(amount.replace(/\s+/g, '')));
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Veuillez saisir un montant valide supérieur à 0 GNF.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        amount: numAmount,
        category,
        date,
        paymentMethod,
        description: description.trim() || category,
        observation: observation.trim() || undefined,
      };
      const res = editing
        ? await api.updateExpense(editing.id, payload)
        : await api.createExpense(payload);
      onDataChange(res.data);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de l’enregistrement.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!toDelete) return;
    setBusy(true);
    try {
      const res = await api.deleteExpense(toDelete.id);
      onDataChange(res.data);
      setToDelete(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header summary */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[#DCE3DF] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#5B6B62]">
            Total affiché ({filtered.length} dépense{filtered.length > 1 ? 's' : ''})
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#B91C1C] tabular-nums">
            {formatGNF(filteredTotal)}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0B4D2C] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#072E1B]"
        >
          <Plus className="h-4 w-4" />
          Nouvelle dépense
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="relative sm:col-span-5">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7C72]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher une dépense ou observation..."
            className="min-h-[44px] w-full rounded-xl border border-[#DCE3DF] bg-white pl-10 pr-4 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filtrer par catégorie"
          className="min-h-[44px] rounded-xl border border-[#DCE3DF] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none sm:col-span-4"
        >
          <option value="ALL">Toutes les catégories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          aria-label="Filtrer par mode de paiement"
          className="min-h-[44px] rounded-xl border border-[#DCE3DF] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none sm:col-span-3"
        >
          <option value="ALL">Tous paiements</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      {/* Data table / Mobile list */}
      <div className="overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white">
        {filtered.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium text-[#2A3931]">Aucune dépense trouvée.</p>
            <p className="mt-1 text-xs text-[#64756B]">
              Suivez toutes vos dépenses de consommation. Les versements d’épargne sont gérés séparément dans l’onglet Épargne.
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E7ECE9] bg-[#F8FAF9] text-xs font-semibold text-[#4B5D53]">
                  <tr>
                    <th className="px-5 py-3.5">Date</th>
                    <th className="px-4 py-3.5">Catégorie</th>
                    <th className="px-4 py-3.5">Description</th>
                    <th className="px-4 py-3.5">Mode de paiement</th>
                    <th className="px-4 py-3.5 text-right">Montant</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EF]">
                  {filtered.map((exp) => (
                    <tr key={exp.id} className="hover:bg-[#FAFBF9]">
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-[#4C5E54] tabular-nums">
                        {formatDateFR(exp.date)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-[#111C16]">
                        {exp.category}
                      </td>
                      <td className="max-w-xs px-4 py-3 text-[#3E4F45]">
                        <div className="truncate">{exp.description}</div>
                        {exp.observation ? (
                          <div className="truncate text-xs text-[#6B7C72]">{exp.observation}</div>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[#4C5E54]">
                        {exp.paymentMethod}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-[#B91C1C] tabular-nums">
                        -{formatGNF(exp.amount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(exp)}
                            aria-label="Modifier cette dépense"
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#4B5D53] hover:bg-[#EBF2EE] hover:text-[#0B4D2C]"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setToDelete(exp)}
                            aria-label="Supprimer cette dépense"
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#4B5D53] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-[#EEF2EF] md:hidden">
              {filtered.map((exp) => (
                <div key={exp.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#111C16]">
                        {exp.description}
                      </div>
                      <div className="mt-0.5 text-xs text-[#5B6B62]">
                        {formatDateFR(exp.date)} · {exp.category} · {exp.paymentMethod}
                      </div>
                      {exp.observation ? (
                        <div className="mt-1 text-xs text-[#6B7C72]">{exp.observation}</div>
                      ) : null}
                    </div>
                    <div className="shrink-0 font-mono text-sm font-semibold text-[#B91C1C] tabular-nums">
                      -{formatGNF(exp.amount)}
                    </div>
                  </div>
                  <div className="mt-2.5 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(exp)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#DCE3DF] px-3 text-xs font-medium text-[#2A3931]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => setToDelete(exp)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#FECACA] px-3 text-xs font-medium text-[#991B1B]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Supprimer
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Modifier une dépense' : 'Enregistrer une dépense'}
        subtitle="Montant en Franc guinéen (GNF)"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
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
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Ex. 150000"
                required
                className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 font-mono text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">Date *</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
                Catégorie *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
                Mode de paiement *
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
              Description *
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex. Courses alimentaires du marché"
              maxLength={240}
              required
              className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
              Observation (facultative)
            </label>
            <textarea
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
              placeholder="Note ou précision complémentaire..."
              rows={2}
              maxLength={300}
              className="w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 py-2.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[44px] rounded-xl border border-[#DCE3DF] bg-white px-4 py-2 text-sm font-medium text-[#2A3931] hover:bg-[#F4F6F5]"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] rounded-xl bg-[#0B4D2C] px-5 py-2 text-sm font-semibold text-white hover:bg-[#072E1B] disabled:opacity-60"
            >
              {busy ? 'Enregistrement...' : editing ? 'Mettre à jour' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={handleDelete}
        title="Supprimer cette dépense ?"
        message={
          toDelete
            ? `Voulez-vous vraiment supprimer « ${toDelete.description} » (${formatGNF(toDelete.amount)}) du ${formatDateFR(toDelete.date)} ? Le budget et le solde seront recalculés immédiatement.`
            : ''
        }
        confirmLabel="Supprimer"
        busy={busy}
      />
    </div>
  );
}
