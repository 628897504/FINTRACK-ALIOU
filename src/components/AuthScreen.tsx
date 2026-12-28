import { Check, Copy, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { api, ApiError, setAuthToken } from '../api';
import type { AuthStatus } from '../types';
import { BrandLogo } from './ui/Modal';

interface AuthScreenProps {
  status: AuthStatus;
  onAuthenticated: (ownerEmail: string, envPasswordActive: boolean) => void;
}

type AuthMode = 'login' | 'setup' | 'recover';

export function AuthScreen({ status, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>(status.needsSetup ? 'setup' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // When setup or recovery issues a one-time recovery code, hold the transition until user acknowledges it.
  const [pendingRecovery, setPendingRecovery] = useState<{
    recoveryCode: string;
    ownerEmail: string;
    envPasswordActive: boolean;
    reason: 'setup' | 'recover';
  } | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleCopy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.login(email.trim(), password);
      setAuthToken(res.token);
      onAuthenticated(res.ownerEmail, res.envPasswordActive);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de se connecter.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSetup(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (password.length < 4) {
      setError('Le mot de passe doit contenir au moins 4 caractères.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.setupOwner(email.trim(), password);
      setAuthToken(res.token);
      setPendingRecovery({
        recoveryCode: res.recoveryCode,
        ownerEmail: res.ownerEmail,
        envPasswordActive: res.envPasswordActive,
        reason: 'setup',
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Configuration impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRecover(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (password.length < 4) {
      setError('Le nouveau mot de passe doit contenir au moins 4 caractères.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.recoverAccount(email.trim(), recoveryCodeInput, password);
      setAuthToken(res.token);
      if (res.recoveryCode) {
        setPendingRecovery({
          recoveryCode: res.recoveryCode,
          ownerEmail: res.ownerEmail,
          envPasswordActive: false,
          reason: 'recover',
        });
      } else {
        onAuthenticated(res.ownerEmail, false);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Récupération impossible.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F6F5] lg:grid lg:grid-cols-12">
      {/* Left branding panel */}
      <aside className="relative flex flex-col justify-between bg-[#072E1B] px-6 py-8 text-white lg:col-span-5 lg:px-12 lg:py-12">
        <div>
          <div className="flex items-center gap-3.5">
            <BrandLogo className="h-12 w-12 shrink-0 border border-white/15" />
            <div>
              <div className="text-xl font-bold tracking-tight">FINTRACK</div>
              <div className="text-xs text-[#A8C9B6]">Mon Budget Personnel</div>
            </div>
          </div>

          <div className="mt-8 lg:mt-16">
            <h1 className="max-w-md text-2xl font-bold leading-tight tracking-tight text-white [text-wrap:balance] lg:text-4xl">
              Pilotez vos finances en Franc guinéen sur plusieurs années.
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#C2DACB]">
              Suivi strict des revenus, dépenses, budgets mensuels, objectifs d’épargne et rapports PDF/Excel dans un espace privé réservé au propriétaire du compte.
            </p>
          </div>
        </div>

        <div className="mt-8 hidden overflow-hidden rounded-2xl border border-white/10 bg-[#05140C] lg:block">
          <img
            src="/assets/aistudio/WhatsApp_Image_2026-12-28_at_11.49.12_93ad873a.jpeg"
            alt="FINTRACK – Gérez, Contrôlez, Économisez, Réalisez vos objectifs"
            referrerPolicy="no-referrer"
            className="mx-auto max-h-64 w-full object-contain p-3"
          />
        </div>

        <div className="mt-8 hidden border-t border-white/10 pt-5 text-xs text-[#A8C9B6] lg:flex lg:items-center lg:justify-between">
          <span>Devise : Franc guinéen (GNF)</span>
          <span>Accès propriétaire unique</span>
        </div>
      </aside>

      {/* Right auth card */}
      <main className="flex flex-1 items-center justify-center px-5 py-8 lg:col-span-7 lg:px-12">
        <div className="w-full max-w-md rounded-2xl border border-[#DCE3DF] bg-white p-6 shadow-sm sm:p-8">
          {pendingRecovery ? (
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E3F0E8] text-[#0B4D2C]">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-xl font-bold text-[#111C16]">
                {pendingRecovery.reason === 'setup'
                  ? 'Compte propriétaire configuré'
                  : 'Mot de passe réinitialisé'}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#4C5E54]">
                Conservez ce code de récupération en lieu sûr. Il est affiché une seule fois et vous permettra de récupérer votre compte si vous oubliez votre mot de passe.
              </p>

              <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-[#C6D5CC] bg-[#F4F7F5] px-4 py-3">
                <code className="font-mono text-base font-semibold tracking-wider text-[#072E1B] tabular-nums">
                  {pendingRecovery.recoveryCode}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(pendingRecovery.recoveryCode)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#C6D5CC] bg-white px-3 py-1.5 text-xs font-medium text-[#0B4D2C] transition-colors hover:bg-[#E3F0E8]"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copié' : 'Copier'}
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  onAuthenticated(pendingRecovery.ownerEmail, pendingRecovery.envPasswordActive)
                }
                className="mt-6 min-h-[48px] w-full rounded-xl bg-[#0B4D2C] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#072E1B]"
              >
                J’ai noté ce code · Accéder à FINTRACK
              </button>
            </div>
          ) : mode === 'setup' ? (
            <form onSubmit={handleSetup} className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[#111C16]">Configuration initiale</h2>
                <p className="mt-1.5 text-sm text-[#55665C]">
                  Définissez le mot de passe du propriétaire pour verrouiller votre espace privé FINTRACK.
                </p>
              </div>

              {error ? (
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
                  {error}
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="setup-email"
                  className="mb-1.5 block text-xs font-semibold text-[#33443A]"
                >
                  Adresse e-mail propriétaire
                </label>
                <input
                  id="setup-email"
                  type="email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Saisissez votre adresse e-mail"
                  required
                  className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-password"
                  className="mb-1.5 block text-xs font-semibold text-[#33443A]"
                >
                  Mot de passe (minimum 4 caractères)
                </label>
                <div className="relative">
                  <input
                    id="setup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Choisissez votre mot de passe"
                    required
                    className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 pr-11 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Afficher ou masquer le mot de passe"
                    className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#5B6B62] hover:bg-[#F1F5F2]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {password.length > 0 && password.length < 8 ? (
                  <p className="mt-1 text-xs text-[#92400E]">
                    Conseil : un mot de passe de 8 caractères ou plus offre une meilleure protection.
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="setup-confirm"
                  className="mb-1.5 block text-xs font-semibold text-[#33443A]"
                >
                  Confirmer le mot de passe
                </label>
                <input
                  id="setup-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Répétez le mot de passe"
                  required
                  className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0B4D2C] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#072E1B] disabled:opacity-60"
              >
                <Lock className="h-4 w-4" />
                {busy ? 'Configuration...' : 'Activer et ouvrir FINTRACK'}
              </button>

              <p className="pt-2 text-center text-xs text-[#66776D]">
                Aucune inscription publique n’est autorisée. Un code de récupération sera généré automatiquement.
              </p>
            </form>
          ) : mode === 'recover' ? (
            <form onSubmit={handleRecover} className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[#111C16]">Récupération du compte</h2>
                <p className="mt-1.5 text-sm text-[#55665C]">
                  Saisissez votre code de récupération personnel pour définir un nouveau mot de passe.
                </p>
              </div>

              {error ? (
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
                  {error}
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="rec-email"
                  className="mb-1.5 block text-xs font-semibold text-[#33443A]"
                >
                  Adresse e-mail propriétaire
                </label>
                <input
                  id="rec-email"
                  type="email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Saisissez votre adresse e-mail"
                  required
                  className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="rec-code"
                  className="mb-1.5 block text-xs font-semibold text-[#33443A]"
                >
                  Code de récupération
                </label>
                <input
                  id="rec-code"
                  type="text"
                  value={recoveryCodeInput}
                  onChange={(e) => setRecoveryCodeInput(e.target.value)}
                  placeholder="FTK-XXXX-XXXX-XXXX"
                  required
                  className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 font-mono text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="rec-pass"
                  className="mb-1.5 block text-xs font-semibold text-[#33443A]"
                >
                  Nouveau mot de passe
                </label>
                <input
                  id="rec-pass"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="rec-confirm"
                  className="mb-1.5 block text-xs font-semibold text-[#33443A]"
                >
                  Confirmer le nouveau mot de passe
                </label>
                <input
                  id="rec-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0B4D2C] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#072E1B] disabled:opacity-60"
              >
                <KeyRound className="h-4 w-4" />
                {busy ? 'Vérification...' : 'Réinitialiser le mot de passe'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('login');
                }}
                className="w-full py-2 text-center text-sm font-medium text-[#0B4D2C] hover:underline"
              >
                Retour à la connexion
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[#111C16]">Connexion sécurisée</h2>
                <p className="mt-1.5 text-sm text-[#55665C]">
                  Espace personnel réservé au propriétaire du compte.
                </p>
              </div>

              {error ? (
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
                  {error}
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-xs font-semibold text-[#33443A]"
                >
                  Nom d’utilisateur (e-mail)
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Saisissez votre adresse e-mail"
                  required
                  className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-semibold text-[#33443A]"
                >
                  Mot de passe
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Saisissez votre mot de passe"
                    required
                    className="min-h-[46px] w-full rounded-xl border border-[#CFD8D3] bg-white px-3.5 pr-11 text-sm text-[#111C16] focus:border-[#0B4D2C] focus:outline-none focus:ring-2 focus:ring-[#0B4D2C]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Afficher ou masquer le mot de passe"
                    className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#5B6B62] hover:bg-[#F1F5F2]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0B4D2C] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#072E1B] disabled:opacity-60"
              >
                <Lock className="h-4 w-4" />
                {busy ? 'Connexion...' : 'Se connecter'}
              </button>

              {status.hasRecoveryCode && !status.envPasswordActive ? (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setPassword('');
                    setConfirmPassword('');
                    setMode('recover');
                  }}
                  className="w-full py-2 text-center text-sm font-medium text-[#0B4D2C] hover:underline"
                >
                  Mot de passe oublié ? Récupérer mon compte
                </button>
              ) : null}

              <div className="border-t border-[#E7ECE9] pt-4 text-center text-xs text-[#66776D]">
                Compte privé · Aucune inscription publique autorisée
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
