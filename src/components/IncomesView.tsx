import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../api';
import { INCOME_SOURCES, type FintrackData, type Income, type IncomeSource } from '../types';
import { formatDateFR, formatGNF, todayISO } from '../utils/finance';
import { ConfirmDialog, Modal } from './ui/Modal';

interface IncomesViewProps {
  data: FintrackData;
  onDataChange: (data: FintrackData) => void;
  autoOpenCreate?: boolean;
  onAutoOpenConsumed?: () => void;
}

export function IncomesView({
  data,
  onDataChange,
  autoOpenCreate,
  onAutoOpenConsumed,
}: IncomesViewProps) {
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Income | null>(null);
  const [toDelete, setToDelete] = useState<Income | null>(null);

  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [source, setSource] = useState<IncomeSource>('Salaire');
  const [description, setDescription] = useState('');
  const [reference, setReference] = useState('');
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
    setDate(todayISO());
    setSource('Salaire');
    setDescription('');
    setReference('');
    setError('');
    setModalOpen(true);
  }

  function openEdit(income: Income) {
    setEditing(income);
    setAmount(String(income.amount));
    setDate(income.date);
    setSource(income.source);
    setDescription(income.description);
    setReference(income.reference || '');
    setError('');
    setModalOpen(true);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.incomes
      .filter((inc) => {
        if (sourceFilter !== 'ALL' && inc.source !== sourceFilter) return false;
        if (!q) return true;
        return (
          inc.description.toLowerCase().includes(q) ||
          inc.source.toLowerCase().includes(q) ||
          (inc.reference || '').toLowerCase().includes(q) ||
          inc.date.includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.incomes, search, sourceFilter]);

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
        date,
        source,
        description: description.trim() || source,
        reference: reference.trim() || undefined,
      };
      const res = editing
        ? await api.updateIncome(editing.id, payload)
        : await api.createIncome(payload);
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
      const res = await api.deleteIncome(toDelete.id);
      onDataChange(res.data);
      setToDelete(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header summary & filters */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[#DCE3DF] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#5B6B62]">
            Total affiché ({filtered.length} opération{filtered.length > 1 ? 's' : ''})
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#0F6339] tabular-nums">
            {formatGNF(filteredTotal)}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0B4D2C] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#072E1B]"
        >
          <Plus className="h-4 w-4" />
          Nouveau revenu
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="relative sm:col-span-7">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7C72]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher une description, source ou référence..."
            className="min-h-[44px] w-full rounded-xl border border-[#DCE3DF] bg-white pl-10 pr-4 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
          />
        </div>
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          aria-label="Filtrer par source de revenu"
          className="min-h-[44px] rounded-xl border border-[#DCE3DF] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none sm:col-span-5"
        >
          <option value="ALL">Toutes les sources</option>
          {INCOME_SOURCES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Table / Mobile Cards */}
      <div className="overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white">
        {filtered.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium text-[#2A3931]">Aucun revenu trouvé.</p>
            <p className="mt-1 text-xs text-[#64756B]">
              Enregistrez vos salaires, primes, revenus commerciaux ou activités secondaires en GNF.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E7ECE9] bg-[#F8FAF9] text-xs font-semibold text-[#4B5D53]">
                  <tr>
                    <th className="px-5 py-3.5">Date</th>
                    <th className="px-4 py-3.5">Source</th>
                    <th className="px-4 py-3.5">Description</th>
                    <th className="px-4 py-3.5">Référence</th>
                    <th className="px-4 py-3.5 text-right">Montant</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EF]">
                  {filtered.map((inc) => (
                    <tr key={inc.id} className="hover:bg-[#FAFBF9]">
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-[#4C5E54] tabular-nums">
                        {formatDateFR(inc.date)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-[#111C16]">
                        {inc.source}
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-[#3E4F45]">
                        {inc.description}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[#64756B]">
                        {inc.reference || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-[#0F6339] tabular-nums">
                        +{formatGNF(inc.amount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(inc)}
                            aria-label="Modifier ce revenu"
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#4B5D53] hover:bg-[#EBF2EE] hover:text-[#0B4D2C]"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setToDelete(inc)}
                            aria-label="Supprimer ce revenu"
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

            {/* Mobile list */}
            <div className="divide-y divide-[#EEF2EF] md:hidden">
              {filtered.map((inc) => (
                <div key={inc.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#111C16]">
                        {inc.description}
                      </div>
                      <div className="mt-0.5 text-xs text-[#5B6B62]">
                        {formatDateFR(inc.date)} · {inc.source}
                        {inc.reference ? ` · Réf. ${inc.reference}` : ''}
                      </div>
                    </div>
                    <div className="shrink-0 font-mono text-sm font-semibold text-[#0F6339] tabular-nums">
                      +{formatGNF(inc.amount)}
                    </div>
                  </div>
                  <div className="mt-2.5 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(inc)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#DCE3DF] px-3 text-xs font-medium text-[#2A3931]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => setToDelete(inc)}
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
        title={editing ? 'Modifier un revenu' : 'Enregistrer un revenu'}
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
                placeholder="Ex. 2500000"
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

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">Source *</label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value as IncomeSource)}
              className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
            >
              {INCOME_SOURCES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
              Description *
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex. Salaire mensuel décembre"
              maxLength={240}
              required
              className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
              Référence (facultative)
            </label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Ex. VIR-2026-12"
              maxLength={80}
              className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 font-mono text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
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
        title="Supprimer ce revenu ?"
        message={
          toDelete
            ? `Voulez-vous vraiment supprimer « ${toDelete.description} » (${formatGNF(toDelete.amount)}) du ${formatDateFR(toDelete.date)} ? Le solde sera recalculé immédiatement.`
            : ''
        }
        confirmLabel="Supprimer"
        busy={busy}
      />
    </div>
  );
}
