import {
  Check,
  Copy,
  DatabaseBackup,
  Download,
  KeyRound,
  Lock,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../api';
import type { BackupMetadata, FintrackData } from '../types';
import { formatDateTimeFR } from '../utils/finance';
import { ConfirmDialog } from './ui/Modal';

interface SettingsViewProps {
  data: FintrackData;
  ownerEmail: string;
  envPasswordActive: boolean;
  onDataChange: (data: FintrackData) => void;
  onLogout: () => void;
}

export function SettingsView({
  data,
  ownerEmail,
  envPasswordActive,
  onDataChange,
  onLogout,
}: SettingsViewProps) {
  // Password change
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [passMsg, setPassMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [passBusy, setPassBusy] = useState(false);

  // Recovery code regeneration
  const [regenPass, setRegenPass] = useState('');
  const [newRecoveryCode, setNewRecoveryCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [regenError, setRegenError] = useState('');

  // Backups
  const [backups, setBackups] = useState<BackupMetadata[]>([]);
  const [backupMsg, setBackupMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<BackupMetadata | null>(null);

  // JSON import restore
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    payload: unknown;
    filename: string;
    counts: { incomes: number; expenses: number; goals: number };
  } | null>(null);

  async function refreshBackups() {
    try {
      const res = await api.listBackups();
      setBackups(res.backups);
    } catch {
      setBackups([]);
    }
  }

  useEffect(() => {
    void refreshBackups();
  }, [data.lastUpdated]);

  async function handlePasswordChange(e: FormEvent) {
    e.preventDefault();
    setPassMsg(null);
    if (newPass.length < 4) {
      setPassMsg({ type: 'err', text: 'Le nouveau mot de passe doit contenir au moins 4 caractères.' });
      return;
    }
    if (newPass !== confirmPass) {
      setPassMsg({ type: 'err', text: 'Les deux nouveaux mots de passe ne correspondent pas.' });
      return;
    }
    setPassBusy(true);
    try {
      await api.changePassword(currentPass, newPass);
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      setPassMsg({
        type: 'ok',
        text: 'Mot de passe mis à jour avec succès. Les autres sessions éventuelles ont été déconnectées.',
      });
    } catch (err) {
      setPassMsg({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Erreur lors du changement de mot de passe.',
      });
    } finally {
      setPassBusy(false);
    }
  }

  async function handleRegenerateRecovery(e: FormEvent) {
    e.preventDefault();
    setRegenError('');
    setNewRecoveryCode('');
    try {
      const res = await api.regenerateRecoveryCode(regenPass);
      setNewRecoveryCode(res.recoveryCode);
      setRegenPass('');
    } catch (err) {
      setRegenError(err instanceof ApiError ? err.message : 'Action impossible.');
    }
  }

  async function handleManualBackup() {
    setBackupMsg(null);
    setBackupBusy(true);
    try {
      await api.createManualBackup();
      await refreshBackups();
      setBackupMsg({ type: 'ok', text: 'Sauvegarde manuelle créée avec succès.' });
    } catch (err) {
      setBackupMsg({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Impossible de créer la sauvegarde.',
      });
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleExportJson() {
    setBackupMsg(null);
    try {
      await api.downloadExportJson();
      setBackupMsg({ type: 'ok', text: 'Export complet téléchargé au format JSON.' });
    } catch (err) {
      setBackupMsg({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Export impossible.',
      });
    }
  }

  async function handleRestoreSnapshot() {
    if (!restoreTarget) return;
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      const res = await api.restoreBackup(restoreTarget.filename);
      onDataChange(res.data);
      setRestoreTarget(null);
      await refreshBackups();
      setBackupMsg({
        type: 'ok',
        text: 'Sauvegarde restaurée. Une copie de sécurité de l’état précédent a été conservée.',
      });
    } catch (err) {
      setBackupMsg({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Restauration impossible.',
      });
    } finally {
      setBackupBusy(false);
    }
  }

  function handleFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupMsg(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Record<string, unknown>;
        const inner = (parsed && typeof parsed === 'object' && 'data' in parsed && parsed.data
          ? parsed.data
          : parsed) as Record<string, unknown>;
        if (!inner || typeof inner !== 'object') {
          setBackupMsg({ type: 'err', text: 'Le fichier sélectionné n’est pas une sauvegarde FINTRACK valide.' });
          return;
        }
        setPendingImport({
          payload: parsed,
          filename: file.name,
          counts: {
            incomes: Array.isArray(inner.incomes) ? inner.incomes.length : 0,
            expenses: Array.isArray(inner.expenses) ? inner.expenses.length : 0,
            goals: Array.isArray(inner.savingGoals) ? inner.savingGoals.length : 0,
          },
        });
      } catch {
        setBackupMsg({ type: 'err', text: 'Fichier JSON invalide ou corrompu.' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  async function handleConfirmImport() {
    if (!pendingImport) return;
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      const res = await api.importBackupJson(pendingImport.payload);
      onDataChange(res.data);
      setPendingImport(null);
      await refreshBackups();
      setBackupMsg({
        type: 'ok',
        text: 'Sauvegarde externe restaurée avec succès.',
      });
    } catch (err) {
      setBackupMsg({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Échec de l’importation.',
      });
    } finally {
      setBackupBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Account Summary */}
      <section className="rounded-2xl border border-[#DCE3DF] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#111C16]">
              <ShieldCheck className="h-5 w-5 text-[#0F6339]" />
              Compte propriétaire unique
            </h2>
            <p className="mt-1 text-sm text-[#4C5E54]">{ownerEmail}</p>
            <p className="mt-0.5 text-xs text-[#6B7C72]">
              Devise : Franc guinéen (GNF) · Inscriptions publiques désactivées
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[44px] rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2 text-sm font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
          >
            Se déconnecter
          </button>
        </div>
      </section>

      {/* Password & Recovery */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <form
          onSubmit={handlePasswordChange}
          className="space-y-4 rounded-2xl border border-[#DCE3DF] bg-white p-5 sm:p-6"
        >
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#111C16]">
              <Lock className="h-4 w-4 text-[#0B4D2C]" />
              Changer le mot de passe
            </h2>
            {envPasswordActive ? (
              <p className="mt-1.5 text-xs text-[#92400E]">
                Le mot de passe est actuellement piloté par la variable serveur FINTRACK_OWNER_PASSWORD. Modifiez-la dans les Secrets de votre hébergement.
              </p>
            ) : (
              <p className="mt-1 text-xs text-[#5B6B62]">
                Les mots de passe sont chiffrés côté serveur et ne sont jamais conservés en clair.
              </p>
            )}
          </div>

          {passMsg ? (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-sm ${
                passMsg.type === 'ok'
                  ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                  : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              }`}
            >
              {passMsg.text}
            </div>
          ) : null}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
              Mot de passe actuel
            </label>
            <input
              type="password"
              value={currentPass}
              onChange={(e) => setCurrentPass(e.target.value)}
              disabled={envPasswordActive}
              required
              className="min-h-[44px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] disabled:bg-[#F4F6F5]"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
              Nouveau mot de passe
            </label>
            <input
              type="password"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              disabled={envPasswordActive}
              required
              className="min-h-[44px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] disabled:bg-[#F4F6F5]"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
              Confirmer le nouveau mot de passe
            </label>
            <input
              type="password"
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
              disabled={envPasswordActive}
              required
              className="min-h-[44px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] disabled:bg-[#F4F6F5]"
            />
          </div>
          <button
            type="submit"
            disabled={passBusy || envPasswordActive}
            className="min-h-[44px] rounded-xl bg-[#0B4D2C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#072E1B] disabled:opacity-50"
          >
            {passBusy ? 'Mise à jour...' : 'Mettre à jour le mot de passe'}
          </button>
        </form>

        <form
          onSubmit={handleRegenerateRecovery}
          className="space-y-4 rounded-2xl border border-[#DCE3DF] bg-white p-5 sm:p-6"
        >
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#111C16]">
              <KeyRound className="h-4 w-4 text-[#0B4D2C]" />
              Code de récupération du compte
            </h2>
            <p className="mt-1 text-xs text-[#5B6B62]">
              Générez un nouveau code de récupération si vous avez égaré le précédent. L’ancien code sera immédiatement invalidé.
            </p>
          </div>

          {regenError ? (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]">
              {regenError}
            </div>
          ) : null}

          {newRecoveryCode ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3">
              <code className="font-mono text-sm font-semibold text-[#072E1B] tabular-nums">
                {newRecoveryCode}
              </code>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(newRecoveryCode);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  } catch {
                    setCopied(false);
                  }
                }}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#BBF7D0] bg-white px-2.5 text-xs font-medium text-[#166534]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copié' : 'Copier'}
              </button>
            </div>
          ) : null}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#33443A]">
              Confirmez votre mot de passe actuel
            </label>
            <input
              type="password"
              value={regenPass}
              onChange={(e) => setRegenPass(e.target.value)}
              disabled={envPasswordActive}
              required
              className="min-h-[44px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] disabled:bg-[#F4F6F5]"
            />
          </div>
          <button
            type="submit"
            disabled={envPasswordActive}
            className="min-h-[44px] rounded-xl border border-[#0B4D2C] bg-white px-4 py-2 text-sm font-semibold text-[#0B4D2C] hover:bg-[#EBF4EE] disabled:opacity-50"
          >
            Régénérer un code de récupération
          </button>
        </form>
      </section>

      {/* Backups & Restore */}
      <section className="rounded-2xl border border-[#DCE3DF] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#111C16]">
              <DatabaseBackup className="h-5 w-5 text-[#0B4D2C]" />
              Sauvegarde et restauration
            </h2>
            <p className="mt-1 text-xs text-[#5B6B62]">
              Des instantanés automatiques sont enregistrés sur le serveur (30 dernières versions). Exportez aussi régulièrement une copie JSON sur votre téléphone ou ordinateur.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleManualBackup}
              disabled={backupBusy}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0B4D2C] px-3.5 text-xs font-semibold text-white hover:bg-[#072E1B]"
            >
              <DatabaseBackup className="h-4 w-4" />
              Sauvegarder maintenant
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#0B4D2C] bg-white px-3.5 text-xs font-semibold text-[#0B4D2C] hover:bg-[#EBF4EE]"
            >
              <Download className="h-4 w-4" />
              Export complet (.json)
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-xs font-semibold text-[#2A3931] hover:bg-[#F4F6F5]"
            >
              <Upload className="h-4 w-4" />
              Restaurer un fichier
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileSelected}
              className="hidden"
            />
          </div>
        </div>

        {backupMsg ? (
          <div
            className={`mt-4 rounded-xl border px-4 py-3 text-sm ${
              backupMsg.type === 'ok'
                ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
            }`}
          >
            {backupMsg.text}
          </div>
        ) : null}

        <div className="mt-5 divide-y divide-[#EEF2EF] overflow-hidden rounded-xl border border-[#E7ECE9]">
          {backups.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#5B6B62]">
              Aucun instantané serveur disponible pour le moment. Les sauvegardes automatiques démarrent dès votre première opération.
            </div>
          ) : (
            backups.map((b) => (
              <div
                key={b.filename}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#111C16]">
                    {b.reason} · {formatDateTimeFR(b.createdAt)}
                  </div>
                  <div className="text-xs text-[#5B6B62]">
                    {b.counts.incomes} revenu(s) · {b.counts.expenses} dépense(s) · {b.counts.savingGoals} objectif(s) · {(b.sizeBytes / 1024).toFixed(1)} Ko
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRestoreTarget(b)}
                  className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#CFD8D3] bg-white px-3 text-xs font-medium text-[#2A3931] hover:bg-[#F4F6F5]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restaurer
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        onConfirm={handleRestoreSnapshot}
        title="Restaurer cet instantané ?"
        message={
          restoreTarget
            ? `Les données actuelles seront remplacées par la sauvegarde du ${formatDateTimeFR(restoreTarget.createdAt)}. Une copie de sécurité de l’état actuel sera créée automatiquement avant l’opération.`
            : ''
        }
        confirmLabel="Restaurer cette sauvegarde"
        destructive={false}
        busy={backupBusy}
      />

      <ConfirmDialog
        open={Boolean(pendingImport)}
        onClose={() => setPendingImport(null)}
        onConfirm={handleConfirmImport}
        title="Confirmer la restauration du fichier"
        message={
          pendingImport
            ? `Le fichier « ${pendingImport.filename} » contient ${pendingImport.counts.incomes} revenu(s), ${pendingImport.counts.expenses} dépense(s) et ${pendingImport.counts.goals} objectif(s) d’épargne. Une copie de sécurité sera sauvegardée avant remplacement.`
            : ''
        }
        confirmLabel="Restaurer ces données"
        destructive={false}
        busy={backupBusy}
      />
    </div>
  );
}
