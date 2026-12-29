import { CalendarClock, Check, Pencil, Plus, SkipForward, Trash2 } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { api, ApiError } from '../api';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  RECURRING_TYPES,
  type ExpenseCategory,
  type FintrackData,
  type PaymentMethod,
  type RecurringFrequency,
  type RecurringItem,
  type RecurringType,
} from '../types';
import {
  currentMonthISO,
  formatDateFR,
  formatGNF,
  formatMonthFR,
  getPendingRecurringReminders,
  todayISO,
} from '../utils/finance';
import { ConfirmDialog, Modal } from './ui/Modal';

const TYPE_DEFAULT_CATEGORY: Record<RecurringType, ExpenseCategory> = {
  Loyer: 'Logement',
  Électricité: 'Factures et abonnements',
  Eau: 'Factures et abonnements',
  Internet: 'Internet et crédit',
  Abonnements: 'Factures et abonnements',
  'Autres factures régulières': 'Factures et abonnements',
};

const FREQUENCY_LABEL: Record<RecurringFrequency, string> = {
  monthly: 'Mensuelle',
  quarterly: 'Trimestrielle',
  yearly: 'Annuelle',
};

interface RecurringViewProps {
  data: FintrackData;
  onDataChange: (data: FintrackData) => void;
}

export function RecurringView({ data, onDataChange }: RecurringViewProps) {
  const activeMonth = currentMonthISO();
  const reminders = useMemo(
    () => getPendingRecurringReminders(data, activeMonth),
    [data, activeMonth],
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringItem | null>(null);
  const [toDelete, setToDelete] = useState<RecurringItem | null>(null);

  const [confirmItem, setConfirmItem] = useState<RecurringItem | null>(null);
  const [confirmPeriod, setConfirmPeriod] = useState(activeMonth);
  const [confirmDate, setConfirmDate] = useState(todayISO());
  const [confirmAmount, setConfirmAmount] = useState('');
  const [confirmMethod, setConfirmMethod] = useState<PaymentMethod>('Orange Money');
  const [confirmDesc, setConfirmDesc] = useState('');

  // Recurring template form
  const [label, setLabel] = useState('');
  const [type, setType] = useState<RecurringType>('Loyer');
  const [category, setCategory] = useState<ExpenseCategory>('Logement');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Espèces');
  const [dayOfMonth, setDayOfMonth] = useState('5');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [startMonth, setStartMonth] = useState(activeMonth);
  const [observation, setObservation] = useState('');
  const [active, setActive] = useState(true);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function openCreate() {
    setEditing(null);
    setLabel('');
    setType('Loyer');
    setCategory('Logement');
    setAmount('');
    setPaymentMethod('Espèces');
    setDayOfMonth('5');
    setFrequency('monthly');
    setStartMonth(activeMonth);
    setObservation('');
    setActive(true);
    setError('');
    setModalOpen(true);
  }

  function openEdit(item: RecurringItem) {
    setEditing(item);
    setLabel(item.label);
    setType(item.type);
    setCategory(item.category);
    setAmount(String(item.amount));
    setPaymentMethod(item.paymentMethod);
    setDayOfMonth(String(item.dayOfMonth));
    setFrequency(item.frequency);
    setStartMonth(item.startMonth);
    setObservation(item.observation || '');
    setActive(item.active);
    setError('');
    setModalOpen(true);
  }

  function openConfirm(item: RecurringItem, period: string) {
    setConfirmItem(item);
    setConfirmPeriod(period);
    setConfirmDate(todayISO());
    setConfirmAmount(String(item.amount));
    setConfirmMethod(item.paymentMethod);
    setConfirmDesc(item.label);
    setError('');
  }

  async function handleSaveTemplate(e: FormEvent) {
    e.preventDefault();
    setError('');
    const numAmount = Math.round(Number(amount));
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Veuillez saisir un montant valide supérieur à 0 GNF.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        label: label.trim(),
        type,
        category,
        amount: numAmount,
        paymentMethod,
        dayOfMonth: Math.min(28, Math.max(1, Math.round(Number(dayOfMonth) || 1))),
        frequency,
        startMonth,
        active,
        observation: observation.trim() || undefined,
      };
      const res = editing
        ? await api.updateRecurring(editing.id, payload)
        : await api.createRecurring(payload);
      onDataChange(res.data);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de l’enregistrement.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmPayment(e: FormEvent) {
    e.preventDefault();
    if (!confirmItem) return;
    setError('');
    const numAmount = Math.round(Number(confirmAmount));
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Montant invalide.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.confirmRecurring(confirmItem.id, {
        period: confirmPeriod,
        date: confirmDate,
        amount: numAmount,
        paymentMethod: confirmMethod,
        description: confirmDesc.trim() || confirmItem.label,
      });
      onDataChange(res.data);
      setConfirmItem(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de la confirmation.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSkip(item: RecurringItem, period: string) {
    setBusy(true);
    try {
      const res = await api.skipRecurring(item.id, period);
      onDataChange(res.data);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!toDelete) return;
    setBusy(true);
    try {
      const res = await api.deleteRecurring(toDelete.id);
      onDataChange(res.data);
      setToDelete(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[#DCE3DF] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#5B6B62]">
            Suivi manuel sécurisé · Aucun paiement enregistré sans votre confirmation
          </p>
          <p className="mt-1 text-base font-semibold text-[#111C16]">
            Rappels pour {formatMonthFR(activeMonth)} : {reminders.length} en attente
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0B4D2C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#072E1B]"
        >
          <Plus className="h-4 w-4" />
          Nouvelle récurrente
        </button>
      </div>

      {/* Pending reminders */}
      {reminders.length > 0 ? (
        <section className="rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#92400E]">
            <CalendarClock className="h-4 w-4" />
            Échéances à confirmer ce mois-ci ({reminders.length})
          </h2>
          <div className="mt-3 divide-y divide-[#FDE68A]">
            {reminders.map((r) => (
              <div
                key={`${r.item.id}-${r.period}`}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#111C16]">{r.item.label}</div>
                  <div className="text-xs text-[#78350F]">
                    {r.item.type} · Échéance {formatDateFR(r.dueDate)} · {r.item.paymentMethod} ·{' '}
                    <span className="font-mono font-semibold tabular-nums">
                      {formatGNF(r.item.amount)}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => openConfirm(r.item, r.period)}
                    disabled={busy}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0B4D2C] px-3.5 text-xs font-semibold text-white hover:bg-[#072E1B]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Confirmer paiement
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSkip(r.item, r.period)}
                    disabled={busy}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E5C97B] bg-white px-3 text-xs font-medium text-[#78350F] hover:bg-[#FEF3C7]"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    Ignorer
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Configured Recurring Items */}
      <section className="overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white">
        <div className="border-b border-[#E7ECE9] px-5 py-4">
          <h2 className="text-base font-semibold text-[#111C16]">
            Factures et dépenses répétitives ({data.recurringItems.length})
          </h2>
        </div>
        {data.recurringItems.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium text-[#2A3931]">
              Aucune opération récurrente enregistrée.
            </p>
            <p className="mt-1 text-xs text-[#64756B]">
              Ajoutez votre loyer, électricité, eau, internet ou abonnements pour recevoir des rappels mensuels sans débit automatique.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2EF]">
            {data.recurringItems.map((item) => {
              const paidThisMonth = item.paidPeriods.includes(activeMonth);
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#111C16]">{item.label}</span>
                      <span className="text-xs text-[#5B6B62]">
                        {item.active ? 'Active' : 'En pause'}
                        {paidThisMonth ? ' · Payée ce mois' : ''}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-[#5B6B62]">
                      {item.type} · {item.category} · {FREQUENCY_LABEL[item.frequency]} (le {item.dayOfMonth}) · {item.paymentMethod}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span className="font-mono text-sm font-semibold text-[#111C16] tabular-nums">
                      {formatGNF(item.amount)}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        aria-label="Modifier"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#4B5D53] hover:bg-[#EBF2EE] hover:text-[#0B4D2C]"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setToDelete(item)}
                        aria-label="Supprimer"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#4B5D53] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Template Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Modifier l’opération récurrente' : 'Nouvelle opération récurrente'}
      >
        <form onSubmit={handleSaveTemplate} className="space-y-4">
          {error ? (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]">
              {error}
            </div>
          ) : null}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">Libellé *</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Ex. Loyer appartement, Facture EDG, Forfait internet"
              maxLength={120}
              required
              className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">Type *</label>
              <select
                value={type}
                onChange={(e) => {
                  const t = e.target.value as RecurringType;
                  setType(t);
                  setCategory(TYPE_DEFAULT_CATEGORY[t]);
                }}
                className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
              >
                {RECURRING_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
                Catégorie associée *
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
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
                Montant estimé (GNF) *
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 font-mono text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
                Mode de paiement habituel *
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
                Fréquence
              </label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
                className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
              >
                <option value="monthly">Mensuelle</option>
                <option value="quarterly">Trimestrielle</option>
                <option value="yearly">Annuelle</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
                Jour d’échéance
              </label>
              <input
                type="number"
                min="1"
                max="28"
                value={dayOfMonth}
                onChange={(e) => setDayOfMonth(e.target.value)}
                required
                className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 font-mono text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
                Mois de début
              </label>
              <input
                type="month"
                value={startMonth}
                onChange={(e) => setStartMonth(e.target.value)}
                required
                className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
              />
            </div>
          </div>

          {editing ? (
            <label className="flex items-center gap-2 text-sm text-[#2A3931]">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 accent-[#0B4D2C]"
              />
              Activer les rappels pour cette opération
            </label>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[44px] rounded-xl border border-[#DCE3DF] bg-white px-4 py-2 text-sm font-medium text-[#2A3931]"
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

      {/* Confirm Recurring Payment Modal */}
      <Modal
        open={Boolean(confirmItem)}
        onClose={() => setConfirmItem(null)}
        title="Confirmer et enregistrer le paiement"
        subtitle={confirmItem ? `${confirmItem.label} · Période ${formatMonthFR(confirmPeriod)}` : ''}
      >
        <form onSubmit={handleConfirmPayment} className="space-y-4">
          {error ? (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]">
              {error}
            </div>
          ) : null}
          <p className="text-xs text-[#5B6B62]">
            Ajustez si nécessaire le montant réellement payé ou la date avant de valider l’écriture dans vos dépenses.
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
                Montant réel (GNF) *
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={confirmAmount}
                onChange={(e) => setConfirmAmount(e.target.value)}
                required
                className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 font-mono text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
                Date de paiement *
              </label>
              <input
                type="date"
                value={confirmDate}
                onChange={(e) => setConfirmDate(e.target.value)}
                required
                className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
              Mode de paiement *
            </label>
            <select
              value={confirmMethod}
              onChange={(e) => setConfirmMethod(e.target.value as PaymentMethod)}
              className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
              Description
            </label>
            <input
              type="text"
              value={confirmDesc}
              onChange={(e) => setConfirmDesc(e.target.value)}
              maxLength={240}
              required
              className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setConfirmItem(null)}
              className="min-h-[44px] rounded-xl border border-[#DCE3DF] bg-white px-4 py-2 text-sm font-medium text-[#2A3931]"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] rounded-xl bg-[#0B4D2C] px-5 py-2 text-sm font-semibold text-white hover:bg-[#072E1B] disabled:opacity-60"
            >
              {busy ? 'Enregistrement...' : 'Valider la dépense'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={handleDelete}
        title="Supprimer cette opération récurrente ?"
        message={
          toDelete
            ? `Voulez-vous supprimer « ${toDelete.label} » ? Les dépenses déjà confirmées dans le passé resteront conservées.`
            : ''
        }
        confirmLabel="Supprimer"
        busy={busy}
      />
    </div>
  );
}
