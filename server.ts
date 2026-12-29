import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response, type NextFunction } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const OWNER_EMAIL = (process.env.FINTRACK_OWNER_EMAIL || 'mamadoualiou8399@gmail.com').trim().toLowerCase();
const DATA_DIR = path.resolve(__dirname, 'data');
const BACKUP_DIR = path.resolve(DATA_DIR, 'backups');
const DB_FILE = path.resolve(DATA_DIR, 'fintrack.json');
const AUTH_FILE = path.resolve(DATA_DIR, 'auth.json');
const MAX_BACKUPS = 30;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const INCOME_SOURCES = new Set([
  'Salaire',
  'Prime',
  'Revenus commerciaux',
  'Activités secondaires',
  'Autres revenus',
]);

const EXPENSE_CATEGORIES = new Set([
  'Transport',
  'Nourriture',
  'Parents et famille',
  'Factures et abonnements',
  'Logement',
  'Sorties et loisirs',
  'Vêtements',
  'Chaussures',
  'Parie sportif',
  'Internet et crédit',
  'Étude et formation',
  'Autre',
]);

function normalizeExpenseCategory(cat: string): string {
  if (cat === 'Internet') return 'Internet et crédit';
  return cat;
}

const PAYMENT_METHODS = new Set([
  'Espèces',
  'Orange Money',
  'MTN Mobile Money',
  'Banque',
  'Carte bancaire',
  'Autre',
]);

const RECURRING_TYPES = new Set([
  'Loyer',
  'Électricité',
  'Eau',
  'Internet',
  'Abonnements',
  'Autres factures régulières',
]);

const RECURRING_FREQUENCIES = new Set(['monthly', 'quarterly', 'yearly']);

interface ScryptHashRecord {
  salt: string;
  hash: string;
}

interface AuthStore {
  ownerEmail: string;
  passwordHash: ScryptHashRecord;
  recoveryHash: ScryptHashRecord;
  updatedAt: string;
}

interface SessionRecord {
  token: string;
  email: string;
  createdAt: number;
  lastActiveAt: number;
}

interface BackupFileEntry {
  version: number;
  createdAt: string;
  reason: string;
  data: FintrackData;
}

interface FintrackIncome {
  id: string;
  amount: number;
  date: string;
  source: string;
  description: string;
  reference?: string;
  createdAt: string;
  updatedAt: string;
}

interface FintrackExpense {
  id: string;
  amount: number;
  category: string;
  date: string;
  paymentMethod: string;
  description: string;
  observation?: string;
  recurringId?: string;
  recurringPeriod?: string;
  createdAt: string;
  updatedAt: string;
}

interface FintrackBudgetHistory {
  month: string;
  limits: Record<string, number>;
}

interface FintrackSavingGoal {
  id: string;
  name: string;
  targetAmount: number;
  startDate: string;
  targetDate: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

interface FintrackSavingTransaction {
  id: string;
  goalId: string;
  type: 'deposit' | 'withdrawal';
  amount: number;
  date: string;
  description: string;
  reference?: string;
  createdAt: string;
  updatedAt: string;
}

interface FintrackRecurringItem {
  id: string;
  label: string;
  type: string;
  category: string;
  amount: number;
  paymentMethod: string;
  dayOfMonth: number;
  frequency: 'monthly' | 'quarterly' | 'yearly';
  startMonth: string;
  active: boolean;
  paidPeriods: string[];
  skippedPeriods: string[];
  observation?: string;
  createdAt: string;
  updatedAt: string;
}

interface FintrackData {
  version: number;
  ownerEmail: string;
  currency: 'GNF';
  initialBalance: 0;
  incomes: FintrackIncome[];
  expenses: FintrackExpense[];
  budgetLimits: Record<string, number>;
  budgetHistory: FintrackBudgetHistory[];
  savingGoals: FintrackSavingGoal[];
  savingTransactions: FintrackSavingTransaction[];
  recurringItems: FintrackRecurringItem[];
  lastUpdated: string;
}

// ---------- Filesystem Initialization ----------

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

function atomicWriteJson(filePath: string, payload: unknown): void {
  ensureDirs();
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

function createEmptyData(): FintrackData {
  return {
    version: 1,
    ownerEmail: OWNER_EMAIL,
    currency: 'GNF',
    initialBalance: 0,
    incomes: [],
    expenses: [],
    budgetLimits: {},
    budgetHistory: [],
    savingGoals: [],
    savingTransactions: [],
    recurringItems: [],
    lastUpdated: new Date().toISOString(),
  };
}

function readDb(): FintrackData {
  ensureDirs();
  if (!fs.existsSync(DB_FILE)) {
    const empty = createEmptyData();
    atomicWriteJson(DB_FILE, empty);
    return empty;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as unknown;
    return sanitizeDataPayload(parsed);
  } catch {
    return createEmptyData();
  }
}

function saveDb(data: FintrackData, backupReason?: string): FintrackData {
  data.lastUpdated = new Date().toISOString();
  data.ownerEmail = OWNER_EMAIL;
  data.currency = 'GNF';
  data.initialBalance = 0;
  if (backupReason) {
    createBackupSnapshot(readDbSafeForBackup(), backupReason);
  }
  atomicWriteJson(DB_FILE, data);
  return data;
}

function readDbSafeForBackup(): FintrackData {
  if (!fs.existsSync(DB_FILE)) {
    return createEmptyData();
  }
  try {
    return sanitizeDataPayload(JSON.parse(fs.readFileSync(DB_FILE, 'utf-8')));
  } catch {
    return createEmptyData();
  }
}

let lastAutoBackupAt = 0;
const AUTO_BACKUP_MIN_INTERVAL_MS = 60 * 1000;

function createBackupSnapshot(data: FintrackData, reason: string, force = false): string | null {
  ensureDirs();
  const now = Date.now();
  if (!force && now - lastAutoBackupAt < AUTO_BACKUP_MIN_INTERVAL_MS) {
    return null;
  }
  lastAutoBackupAt = now;
  const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
  const suffix = crypto.randomBytes(3).toString('hex');
  const filename = `backup-${stamp}-${suffix}.json`;
  const targetPath = path.resolve(BACKUP_DIR, filename);
  if (!targetPath.startsWith(BACKUP_DIR + path.sep)) {
    return null;
  }
  const entry: BackupFileEntry = {
    version: 1,
    createdAt: new Date(now).toISOString(),
    reason: reason.slice(0, 80),
    data,
  };
  atomicWriteJson(targetPath, entry);
  rotateBackups();
  return filename;
}

function rotateBackups(): void {
  try {
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => /^backup-[\w-]+\.json$/.test(f))
      .map((f) => {
        const full = path.resolve(BACKUP_DIR, f);
        return { name: f, mtime: fs.statSync(full).mtimeMs };
      })
      .sort((a, b) => b.mtime - a.mtime);

    for (const stale of files.slice(MAX_BACKUPS)) {
      const target = path.resolve(BACKUP_DIR, stale.name);
      if (target.startsWith(BACKUP_DIR + path.sep)) {
        fs.unlinkSync(target);
      }
    }
  } catch {
    // Ignore rotation errors to avoid interrupting user saves
  }
}

function resolveBackupFile(filename: string): string | null {
  if (!/^backup-[\w-]+\.json$/.test(filename)) {
    return null;
  }
  const resolved = path.resolve(BACKUP_DIR, filename);
  if (!resolved.startsWith(BACKUP_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

// ---------- Cryptography & Auth ----------

function hashSecret(secret: string): ScryptHashRecord {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifySecret(secret: string, record: ScryptHashRecord): boolean {
  try {
    const derived = crypto.scryptSync(secret, record.salt, 64);
    const stored = Buffer.from(record.hash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf-8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf-8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(12);
  let out = '';
  for (let i = 0; i < 12; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return `FTK-${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
}

function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, '');
}

function getEnvPassword(): string {
  return (process.env.FINTRACK_OWNER_PASSWORD || '').trim();
}

function getEnvRecoveryCode(): string {
  return (process.env.FINTRACK_RECOVERY_CODE || '').trim();
}

function readAuthStore(): AuthStore | null {
  ensureDirs();
  if (!fs.existsSync(AUTH_FILE)) {
    return null;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf-8')) as AuthStore;
    if (!parsed?.passwordHash?.salt || !parsed?.passwordHash?.hash) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeAuthStore(store: AuthStore): void {
  atomicWriteJson(AUTH_FILE, store);
}

function verifyOwnerPassword(password: string): boolean {
  const envPass = getEnvPassword();
  if (envPass.length > 0) {
    return timingSafeStringEqual(password, envPass);
  }
  const authStore = readAuthStore();
  if (!authStore) return false;
  return verifySecret(password, authStore.passwordHash);
}

function verifyRecoveryCode(code: string): boolean {
  const normalized = normalizeRecoveryCode(code);
  if (!normalized) return false;
  const envRecovery = getEnvRecoveryCode();
  if (envRecovery.length > 0) {
    return timingSafeStringEqual(normalized, normalizeRecoveryCode(envRecovery));
  }
  const authStore = readAuthStore();
  if (!authStore?.recoveryHash?.hash) return false;
  return verifySecret(normalized, authStore.recoveryHash);
}

const sessions = new Map<string, SessionRecord>();

function issueSession(email: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  sessions.set(token, { token, email, createdAt: now, lastActiveAt: now });
  return token;
}

function validateSessionToken(authHeader: string | undefined): SessionRecord | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const record = sessions.get(token);
  if (!record) return null;
  const now = Date.now();
  if (now - record.lastActiveAt > SESSION_TTL_MS || now - record.createdAt > SESSION_MAX_AGE_MS) {
    sessions.delete(token);
    return null;
  }
  record.lastActiveAt = now;
  return record;
}

// Simple in-memory rate limiter for auth routes
const attemptLog = new Map<string, number[]>();
const MAX_ATTEMPTS = 8;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

function checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const recent = (attemptLog.get(key) || []).filter((ts) => now - ts < ATTEMPT_WINDOW_MS);
  if (recent.length >= MAX_ATTEMPTS) {
    const oldest = recent[0];
    return { allowed: false, retryAfterSec: Math.ceil((ATTEMPT_WINDOW_MS - (now - oldest)) / 1000) };
  }
  attemptLog.set(key, recent);
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const recent = (attemptLog.get(key) || []).filter((ts) => now - ts < ATTEMPT_WINDOW_MS);
  recent.push(now);
  attemptLog.set(key, recent);
}

function clearAttempts(key: string): void {
  attemptLog.delete(key);
}

// ---------- Validation & Sanitization ----------

function cleanString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function cleanOptionalString(value: unknown, maxLen: number): string | undefined {
  const s = cleanString(value, maxLen);
  return s.length > 0 ? s : undefined;
}

function cleanAmount(value: unknown): number | null {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0 || num > 1_000_000_000_000) {
    return null;
  }
  return Math.round(num);
}

function cleanDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [y, m, d] = trimmed.split('-').map(Number);
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return trimmed;
}

function cleanMonth(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}$/.test(trimmed)) return null;
  const [y, m] = trimmed.split('-').map(Number);
  if (y < 2000 || y > 2100 || m < 1 || m > 12) return null;
  return trimmed;
}

function cleanId(value: unknown): string {
  if (typeof value === 'string' && /^[\w-]{6,64}$/.test(value.trim())) {
    return value.trim();
  }
  return crypto.randomUUID();
}

function sanitizeBudgetLimits(raw: unknown): Record<string, number> {
  const limits: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return limits;
  for (const [rawKey, v] of Object.entries(raw as Record<string, unknown>)) {
    const k = normalizeExpenseCategory(rawKey);
    if (!EXPENSE_CATEGORIES.has(k)) continue;
    const num = Number(v);
    if (Number.isFinite(num) && num >= 0 && num <= 1_000_000_000_000) {
      if (num > 0) {
        limits[k] = Math.round(num);
      }
    }
  }
  return limits;
}

function sanitizeDataPayload(raw: unknown): FintrackData {
  const base = createEmptyData();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Record<string, unknown>;
  const nowIso = new Date().toISOString();

  if (Array.isArray(src.incomes)) {
    for (const item of src.incomes.slice(0, 50_000)) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const amount = cleanAmount(o.amount);
      const date = cleanDate(o.date);
      const source = cleanString(o.source, 60);
      if (!amount || !date || !INCOME_SOURCES.has(source)) continue;
      base.incomes.push({
        id: cleanId(o.id),
        amount,
        date,
        source,
        description: cleanString(o.description, 240) || source,
        reference: cleanOptionalString(o.reference, 80),
        createdAt: cleanString(o.createdAt, 40) || nowIso,
        updatedAt: cleanString(o.updatedAt, 40) || nowIso,
      });
    }
  }

  if (Array.isArray(src.expenses)) {
    for (const item of src.expenses.slice(0, 100_000)) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const amount = cleanAmount(o.amount);
      const date = cleanDate(o.date);
      const category = normalizeExpenseCategory(cleanString(o.category, 60));
      const paymentMethod = cleanString(o.paymentMethod, 60);
      if (!amount || !date || !EXPENSE_CATEGORIES.has(category) || !PAYMENT_METHODS.has(paymentMethod)) {
        continue;
      }
      base.expenses.push({
        id: cleanId(o.id),
        amount,
        category,
        date,
        paymentMethod,
        description: cleanString(o.description, 240) || category,
        observation: cleanOptionalString(o.observation, 300),
        recurringId: cleanOptionalString(o.recurringId, 64),
        recurringPeriod: cleanOptionalString(o.recurringPeriod, 12),
        createdAt: cleanString(o.createdAt, 40) || nowIso,
        updatedAt: cleanString(o.updatedAt, 40) || nowIso,
      });
    }
  }

  base.budgetLimits = sanitizeBudgetLimits(src.budgetLimits);

  if (Array.isArray(src.budgetHistory)) {
    for (const entry of src.budgetHistory.slice(0, 600)) {
      if (!entry || typeof entry !== 'object') continue;
      const o = entry as Record<string, unknown>;
      const month = cleanMonth(o.month);
      if (!month) continue;
      base.budgetHistory.push({
        month,
        limits: sanitizeBudgetLimits(o.limits),
      });
    }
  }

  const validGoalIds = new Set<string>();
  if (Array.isArray(src.savingGoals)) {
    for (const item of src.savingGoals.slice(0, 500)) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const name = cleanString(o.name, 120);
      const targetAmount = cleanAmount(o.targetAmount);
      const startDate = cleanDate(o.startDate);
      const targetDate = cleanDate(o.targetDate);
      if (!name || !targetAmount || !startDate || !targetDate) continue;
      const id = cleanId(o.id);
      validGoalIds.add(id);
      base.savingGoals.push({
        id,
        name,
        targetAmount,
        startDate,
        targetDate,
        description: cleanOptionalString(o.description, 300),
        createdAt: cleanString(o.createdAt, 40) || nowIso,
        updatedAt: cleanString(o.updatedAt, 40) || nowIso,
      });
    }
  }

  if (Array.isArray(src.savingTransactions)) {
    for (const item of src.savingTransactions.slice(0, 50_000)) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const goalId = cleanString(o.goalId, 64);
      const type = o.type === 'withdrawal' ? 'withdrawal' : o.type === 'deposit' ? 'deposit' : null;
      const amount = cleanAmount(o.amount);
      const date = cleanDate(o.date);
      if (!goalId || !validGoalIds.has(goalId) || !type || !amount || !date) continue;
      base.savingTransactions.push({
        id: cleanId(o.id),
        goalId,
        type,
        amount,
        date,
        description: cleanString(o.description, 240) || (type === 'deposit' ? 'Versement épargne' : 'Retrait épargne'),
        reference: cleanOptionalString(o.reference, 80),
        createdAt: cleanString(o.createdAt, 40) || nowIso,
        updatedAt: cleanString(o.updatedAt, 40) || nowIso,
      });
    }
  }

  if (Array.isArray(src.recurringItems)) {
    for (const item of src.recurringItems.slice(0, 500)) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const label = cleanString(o.label, 120);
      const type = cleanString(o.type, 60);
      const category = normalizeExpenseCategory(cleanString(o.category, 60));
      const paymentMethod = cleanString(o.paymentMethod, 60);
      const amount = cleanAmount(o.amount);
      const startMonth = cleanMonth(o.startMonth);
      const freq = cleanString(o.frequency, 20);
      const day = Math.min(28, Math.max(1, Math.round(Number(o.dayOfMonth) || 1)));
      if (
        !label ||
        !RECURRING_TYPES.has(type) ||
        !EXPENSE_CATEGORIES.has(category) ||
        !PAYMENT_METHODS.has(paymentMethod) ||
        !amount ||
        !startMonth ||
        !RECURRING_FREQUENCIES.has(freq)
      ) {
        continue;
      }
      base.recurringItems.push({
        id: cleanId(o.id),
        label,
        type,
        category,
        amount,
        paymentMethod,
        dayOfMonth: day,
        frequency: freq as 'monthly' | 'quarterly' | 'yearly',
        startMonth,
        active: typeof o.active === 'boolean' ? o.active : true,
        paidPeriods: Array.isArray(o.paidPeriods)
          ? o.paidPeriods.filter((p): p is string => typeof p === 'string' && /^\d{4}-\d{2}$/.test(p)).slice(0, 600)
          : [],
        skippedPeriods: Array.isArray(o.skippedPeriods)
          ? o.skippedPeriods.filter((p): p is string => typeof p === 'string' && /^\d{4}-\d{2}$/.test(p)).slice(0, 600)
          : [],
        observation: cleanOptionalString(o.observation, 300),
        createdAt: cleanString(o.createdAt, 40) || nowIso,
        updatedAt: cleanString(o.updatedAt, 40) || nowIso,
      });
    }
  }

  return base;
}

function upsertBudgetHistoryMonth(data: FintrackData, month: string): void {
  const existing = data.budgetHistory.find((entry) => entry.month === month);
  if (existing) {
    existing.limits = { ...data.budgetLimits };
  } else {
    data.budgetHistory.push({ month, limits: { ...data.budgetLimits } });
    data.budgetHistory.sort((a, b) => a.month.localeCompare(b.month));
  }
}

// ---------- Express Setup ----------

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));

app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
  }
  next();
});

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const session = validateSessionToken(req.headers.authorization);
  if (!session) {
    res.status(401).json({ error: 'Session expirée ou accès non autorisé.' });
    return;
  }
  next();
}

function clientIp(req: Request): string {
  return (req.ip || req.socket.remoteAddress || 'unknown').toString();
}

// ---------- Auth Endpoints ----------

app.get('/api/auth/status', (_req: Request, res: Response) => {
  const envPassActive = getEnvPassword().length > 0;
  const envRecoveryActive = getEnvRecoveryCode().length > 0;
  const authStore = readAuthStore();
  res.json({
    needsSetup: !envPassActive && !authStore,
    envPasswordActive: envPassActive,
    envRecoveryActive,
    hasRecoveryCode: envRecoveryActive || Boolean(authStore?.recoveryHash?.hash),
  });
});

app.post('/api/auth/setup', (req: Request, res: Response) => {
  const envPassActive = getEnvPassword().length > 0;
  if (envPassActive || readAuthStore()) {
    res.status(409).json({ error: 'Le compte propriétaire est déjà configuré.' });
    return;
  }
  const email = cleanString(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (email !== OWNER_EMAIL) {
    res.status(403).json({ error: 'Adresse e-mail non autorisée pour ce compte unique.' });
    return;
  }
  if (password.length < 4 || password.length > 128) {
    res.status(400).json({ error: 'Le mot de passe doit contenir entre 4 et 128 caractères.' });
    return;
  }

  const recoveryCode = generateRecoveryCode();
  const authStore: AuthStore = {
    ownerEmail: OWNER_EMAIL,
    passwordHash: hashSecret(password),
    recoveryHash: hashSecret(normalizeRecoveryCode(recoveryCode)),
    updatedAt: new Date().toISOString(),
  };
  writeAuthStore(authStore);
  // Ensure DB file exists
  readDb();
  const token = issueSession(OWNER_EMAIL);
  res.status(201).json({
    token,
    ownerEmail: OWNER_EMAIL,
    recoveryCode,
    envPasswordActive: false,
  });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const ipKey = `login:${clientIp(req)}`;
  const limit = checkRateLimit(ipKey);
  if (!limit.allowed) {
    res.status(429).json({
      error: `Trop de tentatives. Réessayez dans ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
    });
    return;
  }

  const envPassActive = getEnvPassword().length > 0;
  if (!envPassActive && !readAuthStore()) {
    res.status(409).json({ error: 'Configuration initiale requise.' });
    return;
  }

  const email = cleanString(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (email !== OWNER_EMAIL || !password || !verifyOwnerPassword(password)) {
    recordFailedAttempt(ipKey);
    res.status(401).json({ error: 'Identifiant ou mot de passe incorrect.' });
    return;
  }

  clearAttempts(ipKey);
  const token = issueSession(OWNER_EMAIL);
  res.json({
    token,
    ownerEmail: OWNER_EMAIL,
    envPasswordActive: envPassActive,
  });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    sessions.delete(header.slice(7).trim());
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (_req: Request, res: Response) => {
  res.json({
    ownerEmail: OWNER_EMAIL,
    envPasswordActive: getEnvPassword().length > 0,
  });
});

app.post('/api/auth/change-password', requireAuth, (req: Request, res: Response) => {
  if (getEnvPassword().length > 0) {
    res.status(400).json({
      error:
        'Le mot de passe est actuellement piloté par la variable serveur FINTRACK_OWNER_PASSWORD. Modifiez-le dans les paramètres Secrets de votre hébergement.',
    });
    return;
  }
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (!verifyOwnerPassword(currentPassword)) {
    res.status(401).json({ error: 'Le mot de passe actuel est incorrect.' });
    return;
  }
  if (newPassword.length < 4 || newPassword.length > 128) {
    res.status(400).json({ error: 'Le nouveau mot de passe doit contenir entre 4 et 128 caractères.' });
    return;
  }
  const authStore = readAuthStore();
  if (!authStore) {
    res.status(409).json({ error: 'Compte non initialisé.' });
    return;
  }
  authStore.passwordHash = hashSecret(newPassword);
  authStore.updatedAt = new Date().toISOString();
  writeAuthStore(authStore);

  // Revoke all other active sessions except current one
  const currentToken = req.headers.authorization?.slice(7).trim();
  for (const token of sessions.keys()) {
    if (token !== currentToken) sessions.delete(token);
  }
  res.json({ ok: true });
});

app.post('/api/auth/regenerate-recovery', requireAuth, (req: Request, res: Response) => {
  if (getEnvRecoveryCode().length > 0) {
    res.status(400).json({
      error: 'Le code de récupération est défini par FINTRACK_RECOVERY_CODE.',
    });
    return;
  }
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  if (!verifyOwnerPassword(currentPassword)) {
    res.status(401).json({ error: 'Mot de passe incorrect.' });
    return;
  }
  const authStore = readAuthStore();
  if (!authStore) {
    res.status(409).json({ error: 'Compte non initialisé.' });
    return;
  }
  const recoveryCode = generateRecoveryCode();
  authStore.recoveryHash = hashSecret(normalizeRecoveryCode(recoveryCode));
  authStore.updatedAt = new Date().toISOString();
  writeAuthStore(authStore);
  res.json({ recoveryCode });
});

app.post('/api/auth/recover', (req: Request, res: Response) => {
  const ipKey = `recover:${clientIp(req)}`;
  const limit = checkRateLimit(ipKey);
  if (!limit.allowed) {
    res.status(429).json({
      error: `Trop de tentatives. Réessayez dans ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
    });
    return;
  }
  if (getEnvPassword().length > 0) {
    res.status(400).json({
      error:
        'Le mot de passe est défini par FINTRACK_OWNER_PASSWORD. Mettez-le à jour dans les Secrets de votre environnement.',
    });
    return;
  }
  const email = cleanString(req.body?.email, 120).toLowerCase();
  const recoveryCode = typeof req.body?.recoveryCode === 'string' ? req.body.recoveryCode : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (email !== OWNER_EMAIL || !verifyRecoveryCode(recoveryCode)) {
    recordFailedAttempt(ipKey);
    res.status(401).json({ error: 'Adresse e-mail ou code de récupération invalide.' });
    return;
  }
  if (newPassword.length < 4 || newPassword.length > 128) {
    res.status(400).json({ error: 'Le nouveau mot de passe doit contenir entre 4 et 128 caractères.' });
    return;
  }
  clearAttempts(ipKey);
  const newRecoveryCode = generateRecoveryCode();
  const existing = readAuthStore();
  const updated: AuthStore = {
    ownerEmail: OWNER_EMAIL,
    passwordHash: hashSecret(newPassword),
    recoveryHash:
      getEnvRecoveryCode().length > 0 && existing?.recoveryHash
        ? existing.recoveryHash
        : hashSecret(normalizeRecoveryCode(newRecoveryCode)),
    updatedAt: new Date().toISOString(),
  };
  writeAuthStore(updated);
  sessions.clear();
  const token = issueSession(OWNER_EMAIL);
  res.json({
    token,
    ownerEmail: OWNER_EMAIL,
    recoveryCode: getEnvRecoveryCode().length > 0 ? undefined : newRecoveryCode,
  });
});

// ---------- Data Endpoints (Protected) ----------

app.get('/api/data', requireAuth, (_req: Request, res: Response) => {
  res.json(readDb());
});

// Incomes CRUD
app.post('/api/incomes', requireAuth, (req: Request, res: Response) => {
  const amount = cleanAmount(req.body?.amount);
  const date = cleanDate(req.body?.date);
  const source = cleanString(req.body?.source, 60);
  if (!amount || !date || !INCOME_SOURCES.has(source)) {
    res.status(400).json({ error: 'Veuillez vérifier le montant, la date et la source du revenu.' });
    return;
  }
  const now = new Date().toISOString();
  const income: FintrackIncome = {
    id: crypto.randomUUID(),
    amount,
    date,
    source,
    description: cleanString(req.body?.description, 240) || source,
    reference: cleanOptionalString(req.body?.reference, 80),
    createdAt: now,
    updatedAt: now,
  };
  const db = readDb();
  db.incomes.unshift(income);
  saveDb(db, 'Ajout revenu');
  res.status(201).json({ income, data: db });
});

app.put('/api/incomes/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanString(req.params.id, 64);
  const amount = cleanAmount(req.body?.amount);
  const date = cleanDate(req.body?.date);
  const source = cleanString(req.body?.source, 60);
  if (!amount || !date || !INCOME_SOURCES.has(source)) {
    res.status(400).json({ error: 'Données de revenu invalides.' });
    return;
  }
  const db = readDb();
  const target = db.incomes.find((item) => item.id === id);
  if (!target) {
    res.status(404).json({ error: 'Revenu introuvable.' });
    return;
  }
  target.amount = amount;
  target.date = date;
  target.source = source;
  target.description = cleanString(req.body?.description, 240) || source;
  target.reference = cleanOptionalString(req.body?.reference, 80);
  target.updatedAt = new Date().toISOString();
  saveDb(db, 'Modification revenu');
  res.json({ income: target, data: db });
});

app.delete('/api/incomes/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanString(req.params.id, 64);
  const db = readDb();
  const before = db.incomes.length;
  db.incomes = db.incomes.filter((item) => item.id !== id);
  if (db.incomes.length === before) {
    res.status(404).json({ error: 'Revenu introuvable.' });
    return;
  }
  saveDb(db, 'Suppression revenu');
  res.json({ data: db });
});

// Expenses CRUD
app.post('/api/expenses', requireAuth, (req: Request, res: Response) => {
  const amount = cleanAmount(req.body?.amount);
  const date = cleanDate(req.body?.date);
  const category = cleanString(req.body?.category, 60);
  const paymentMethod = cleanString(req.body?.paymentMethod, 60);
  if (!amount || !date || !EXPENSE_CATEGORIES.has(category) || !PAYMENT_METHODS.has(paymentMethod)) {
    res.status(400).json({ error: 'Veuillez vérifier le montant, la catégorie, la date et le mode de paiement.' });
    return;
  }
  const now = new Date().toISOString();
  const expense: FintrackExpense = {
    id: crypto.randomUUID(),
    amount,
    category,
    date,
    paymentMethod,
    description: cleanString(req.body?.description, 240) || category,
    observation: cleanOptionalString(req.body?.observation, 300),
    createdAt: now,
    updatedAt: now,
  };
  const db = readDb();
  db.expenses.unshift(expense);
  saveDb(db, 'Ajout dépense');
  res.status(201).json({ expense, data: db });
});

app.put('/api/expenses/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanString(req.params.id, 64);
  const amount = cleanAmount(req.body?.amount);
  const date = cleanDate(req.body?.date);
  const category = cleanString(req.body?.category, 60);
  const paymentMethod = cleanString(req.body?.paymentMethod, 60);
  if (!amount || !date || !EXPENSE_CATEGORIES.has(category) || !PAYMENT_METHODS.has(paymentMethod)) {
    res.status(400).json({ error: 'Données de dépense invalides.' });
    return;
  }
  const db = readDb();
  const target = db.expenses.find((item) => item.id === id);
  if (!target) {
    res.status(404).json({ error: 'Dépense introuvable.' });
    return;
  }
  target.amount = amount;
  target.date = date;
  target.category = category;
  target.paymentMethod = paymentMethod;
  target.description = cleanString(req.body?.description, 240) || category;
  target.observation = cleanOptionalString(req.body?.observation, 300);
  target.updatedAt = new Date().toISOString();
  saveDb(db, 'Modification dépense');
  res.json({ expense: target, data: db });
});

app.delete('/api/expenses/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanString(req.params.id, 64);
  const db = readDb();
  const before = db.expenses.length;
  db.expenses = db.expenses.filter((item) => item.id !== id);
  if (db.expenses.length === before) {
    res.status(404).json({ error: 'Dépense introuvable.' });
    return;
  }
  saveDb(db, 'Suppression dépense');
  res.json({ data: db });
});

// Budgets
app.put('/api/budgets', requireAuth, (req: Request, res: Response) => {
  const db = readDb();
  const month = cleanMonth(req.body?.month) || new Date().toISOString().slice(0, 7);
  db.budgetLimits = sanitizeBudgetLimits(req.body?.budgetLimits);
  upsertBudgetHistoryMonth(db, month);
  saveDb(db, 'Mise à jour budgets');
  res.json({ data: db });
});

// Saving Goals CRUD
app.post('/api/savings/goals', requireAuth, (req: Request, res: Response) => {
  const name = cleanString(req.body?.name, 120);
  const targetAmount = cleanAmount(req.body?.targetAmount);
  const startDate = cleanDate(req.body?.startDate);
  const targetDate = cleanDate(req.body?.targetDate);
  if (!name || !targetAmount || !startDate || !targetDate) {
    res.status(400).json({ error: 'Veuillez renseigner tous les champs obligatoires de l’objectif.' });
    return;
  }
  const now = new Date().toISOString();
  const goal: FintrackSavingGoal = {
    id: crypto.randomUUID(),
    name,
    targetAmount,
    startDate,
    targetDate,
    description: cleanOptionalString(req.body?.description, 300),
    createdAt: now,
    updatedAt: now,
  };
  const db = readDb();
  db.savingGoals.push(goal);
  saveDb(db, 'Création objectif épargne');
  res.status(201).json({ goal, data: db });
});

app.put('/api/savings/goals/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanString(req.params.id, 64);
  const name = cleanString(req.body?.name, 120);
  const targetAmount = cleanAmount(req.body?.targetAmount);
  const startDate = cleanDate(req.body?.startDate);
  const targetDate = cleanDate(req.body?.targetDate);
  if (!name || !targetAmount || !startDate || !targetDate) {
    res.status(400).json({ error: 'Données de l’objectif invalides.' });
    return;
  }
  const db = readDb();
  const target = db.savingGoals.find((g) => g.id === id);
  if (!target) {
    res.status(404).json({ error: 'Objectif introuvable.' });
    return;
  }
  target.name = name;
  target.targetAmount = targetAmount;
  target.startDate = startDate;
  target.targetDate = targetDate;
  target.description = cleanOptionalString(req.body?.description, 300);
  target.updatedAt = new Date().toISOString();
  saveDb(db, 'Modification objectif épargne');
  res.json({ goal: target, data: db });
});

app.delete('/api/savings/goals/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanString(req.params.id, 64);
  const db = readDb();
  const before = db.savingGoals.length;
  db.savingGoals = db.savingGoals.filter((g) => g.id !== id);
  if (db.savingGoals.length === before) {
    res.status(404).json({ error: 'Objectif introuvable.' });
    return;
  }
  db.savingTransactions = db.savingTransactions.filter((t) => t.goalId !== id);
  saveDb(db, 'Suppression objectif épargne');
  res.json({ data: db });
});

// Saving Transactions CRUD
app.post('/api/savings/transactions', requireAuth, (req: Request, res: Response) => {
  const goalId = cleanString(req.body?.goalId, 64);
  const type = req.body?.type === 'withdrawal' ? 'withdrawal' : req.body?.type === 'deposit' ? 'deposit' : null;
  const amount = cleanAmount(req.body?.amount);
  const date = cleanDate(req.body?.date);
  if (!goalId || !type || !amount || !date) {
    res.status(400).json({ error: 'Données du mouvement d’épargne invalides.' });
    return;
  }
  const db = readDb();
  if (!db.savingGoals.some((g) => g.id === goalId)) {
    res.status(404).json({ error: 'Objectif d’épargne introuvable.' });
    return;
  }
  if (type === 'withdrawal') {
    const goalBalance = db.savingTransactions
      .filter((t) => t.goalId === goalId)
      .reduce((acc, t) => acc + (t.type === 'deposit' ? t.amount : -t.amount), 0);
    if (amount > goalBalance) {
      res.status(400).json({
        error: `Montant supérieur à l’épargne disponible sur cet objectif (${goalBalance.toLocaleString('fr-FR')} GNF).`,
      });
      return;
    }
  }
  const now = new Date().toISOString();
  const tx: FintrackSavingTransaction = {
    id: crypto.randomUUID(),
    goalId,
    type,
    amount,
    date,
    description:
      cleanString(req.body?.description, 240) ||
      (type === 'deposit' ? 'Versement épargne' : 'Retrait épargne'),
    reference: cleanOptionalString(req.body?.reference, 80),
    createdAt: now,
    updatedAt: now,
  };
  db.savingTransactions.unshift(tx);
  saveDb(db, type === 'deposit' ? 'Versement épargne' : 'Retrait épargne');
  res.status(201).json({ transaction: tx, data: db });
});

app.delete('/api/savings/transactions/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanString(req.params.id, 64);
  const db = readDb();
  const before = db.savingTransactions.length;
  db.savingTransactions = db.savingTransactions.filter((t) => t.id !== id);
  if (db.savingTransactions.length === before) {
    res.status(404).json({ error: 'Mouvement introuvable.' });
    return;
  }
  saveDb(db, 'Suppression mouvement épargne');
  res.json({ data: db });
});

// Recurring Items CRUD & Confirmation
app.post('/api/recurring', requireAuth, (req: Request, res: Response) => {
  const label = cleanString(req.body?.label, 120);
  const type = cleanString(req.body?.type, 60);
  const category = cleanString(req.body?.category, 60);
  const paymentMethod = cleanString(req.body?.paymentMethod, 60);
  const amount = cleanAmount(req.body?.amount);
  const startMonth = cleanMonth(req.body?.startMonth) || new Date().toISOString().slice(0, 7);
  const freq = cleanString(req.body?.frequency, 20) || 'monthly';
  const dayOfMonth = Math.min(28, Math.max(1, Math.round(Number(req.body?.dayOfMonth) || 1)));
  if (
    !label ||
    !RECURRING_TYPES.has(type) ||
    !EXPENSE_CATEGORIES.has(category) ||
    !PAYMENT_METHODS.has(paymentMethod) ||
    !amount ||
    !RECURRING_FREQUENCIES.has(freq)
  ) {
    res.status(400).json({ error: 'Veuillez vérifier les informations de la dépense récurrente.' });
    return;
  }
  const now = new Date().toISOString();
  const item: FintrackRecurringItem = {
    id: crypto.randomUUID(),
    label,
    type,
    category,
    amount,
    paymentMethod,
    dayOfMonth,
    frequency: freq as 'monthly' | 'quarterly' | 'yearly',
    startMonth,
    active: true,
    paidPeriods: [],
    skippedPeriods: [],
    observation: cleanOptionalString(req.body?.observation, 300),
    createdAt: now,
    updatedAt: now,
  };
  const db = readDb();
  db.recurringItems.push(item);
  saveDb(db, 'Ajout dépense récurrente');
  res.status(201).json({ item, data: db });
});

app.put('/api/recurring/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanString(req.params.id, 64);
  const db = readDb();
  const target = db.recurringItems.find((i) => i.id === id);
  if (!target) {
    res.status(404).json({ error: 'Opération récurrente introuvable.' });
    return;
  }
  const label = cleanString(req.body?.label, 120);
  const type = cleanString(req.body?.type, 60);
  const category = cleanString(req.body?.category, 60);
  const paymentMethod = cleanString(req.body?.paymentMethod, 60);
  const amount = cleanAmount(req.body?.amount);
  const startMonth = cleanMonth(req.body?.startMonth) || target.startMonth;
  const freq = cleanString(req.body?.frequency, 20) || target.frequency;
  const dayOfMonth = Math.min(28, Math.max(1, Math.round(Number(req.body?.dayOfMonth) || target.dayOfMonth)));
  if (
    !label ||
    !RECURRING_TYPES.has(type) ||
    !EXPENSE_CATEGORIES.has(category) ||
    !PAYMENT_METHODS.has(paymentMethod) ||
    !amount ||
    !RECURRING_FREQUENCIES.has(freq)
  ) {
    res.status(400).json({ error: 'Données invalides.' });
    return;
  }
  target.label = label;
  target.type = type;
  target.category = category;
  target.paymentMethod = paymentMethod;
  target.amount = amount;
  target.dayOfMonth = dayOfMonth;
  target.frequency = freq as 'monthly' | 'quarterly' | 'yearly';
  target.startMonth = startMonth;
  if (typeof req.body?.active === 'boolean') target.active = req.body.active;
  target.observation = cleanOptionalString(req.body?.observation, 300);
  target.updatedAt = new Date().toISOString();
  saveDb(db, 'Modification dépense récurrente');
  res.json({ item: target, data: db });
});

app.delete('/api/recurring/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanString(req.params.id, 64);
  const db = readDb();
  const before = db.recurringItems.length;
  db.recurringItems = db.recurringItems.filter((i) => i.id !== id);
  if (db.recurringItems.length === before) {
    res.status(404).json({ error: 'Opération récurrente introuvable.' });
    return;
  }
  saveDb(db, 'Suppression dépense récurrente');
  res.json({ data: db });
});

app.post('/api/recurring/:id/confirm', requireAuth, (req: Request, res: Response) => {
  const id = cleanString(req.params.id, 64);
  const period = cleanMonth(req.body?.period);
  const date = cleanDate(req.body?.date);
  const amount = cleanAmount(req.body?.amount);
  const paymentMethod = cleanString(req.body?.paymentMethod, 60);
  if (!period || !date || !amount || !PAYMENT_METHODS.has(paymentMethod)) {
    res.status(400).json({ error: 'Veuillez vérifier la date, le montant et le mode de paiement.' });
    return;
  }
  const db = readDb();
  const target = db.recurringItems.find((i) => i.id === id);
  if (!target) {
    res.status(404).json({ error: 'Opération récurrente introuvable.' });
    return;
  }
  const now = new Date().toISOString();
  const expense: FintrackExpense = {
    id: crypto.randomUUID(),
    amount,
    category: target.category,
    date,
    paymentMethod,
    description: cleanString(req.body?.description, 240) || target.label,
    observation: cleanOptionalString(req.body?.observation, 300) || `Échéance récurrente (${period})`,
    recurringId: target.id,
    recurringPeriod: period,
    createdAt: now,
    updatedAt: now,
  };
  db.expenses.unshift(expense);
  if (!target.paidPeriods.includes(period)) target.paidPeriods.push(period);
  target.skippedPeriods = target.skippedPeriods.filter((p) => p !== period);
  target.updatedAt = now;
  saveDb(db, 'Confirmation dépense récurrente');
  res.status(201).json({ expense, data: db });
});

app.post('/api/recurring/:id/skip', requireAuth, (req: Request, res: Response) => {
  const id = cleanString(req.params.id, 64);
  const period = cleanMonth(req.body?.period);
  if (!period) {
    res.status(400).json({ error: 'Période invalide.' });
    return;
  }
  const db = readDb();
  const target = db.recurringItems.find((i) => i.id === id);
  if (!target) {
    res.status(404).json({ error: 'Opération récurrente introuvable.' });
    return;
  }
  if (!target.skippedPeriods.includes(period)) target.skippedPeriods.push(period);
  target.updatedAt = new Date().toISOString();
  saveDb(db, 'Ignorer échéance récurrente');
  res.json({ data: db });
});

// Backups & Restore
app.get('/api/backups', requireAuth, (_req: Request, res: Response) => {
  ensureDirs();
  const files = fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => /^backup-[\w-]+\.json$/.test(f))
    .map((filename) => {
      const full = resolveBackupFile(filename);
      if (!full) return null;
      try {
        const stat = fs.statSync(full);
        const parsed = JSON.parse(fs.readFileSync(full, 'utf-8')) as BackupFileEntry;
        const d = parsed?.data || createEmptyData();
        return {
          filename,
          createdAt: parsed?.createdAt || stat.mtime.toISOString(),
          sizeBytes: stat.size,
          reason: parsed?.reason || 'Sauvegarde automatique',
          counts: {
            incomes: Array.isArray(d.incomes) ? d.incomes.length : 0,
            expenses: Array.isArray(d.expenses) ? d.expenses.length : 0,
            savingGoals: Array.isArray(d.savingGoals) ? d.savingGoals.length : 0,
            savingTransactions: Array.isArray(d.savingTransactions) ? d.savingTransactions.length : 0,
            recurringItems: Array.isArray(d.recurringItems) ? d.recurringItems.length : 0,
          },
        };
      } catch {
        return null;
      }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  res.json({ backups: files });
});

app.post('/api/backups', requireAuth, (_req: Request, res: Response) => {
  const filename = createBackupSnapshot(readDb(), 'Sauvegarde manuelle', true);
  res.status(201).json({ filename });
});

app.post('/api/backups/restore/:filename', requireAuth, (req: Request, res: Response) => {
  const filename = cleanString(req.params.filename, 120);
  const resolved = resolveBackupFile(filename);
  if (!resolved || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Sauvegarde introuvable.' });
    return;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(resolved, 'utf-8')) as BackupFileEntry | FintrackData;
    const rawData =
      parsed && typeof parsed === 'object' && 'data' in parsed && parsed.data
        ? parsed.data
        : parsed;
    const sanitized = sanitizeDataPayload(rawData);
    createBackupSnapshot(readDb(), 'Avant restauration', true);
    saveDb(sanitized);
    res.json({ data: sanitized });
  } catch {
    res.status(400).json({ error: 'Impossible de restaurer ce fichier de sauvegarde.' });
  }
});

app.get('/api/export', requireAuth, (_req: Request, res: Response) => {
  const db = readDb();
  const payload = {
    app: 'FINTRACK – Mon Budget Personnel',
    exportedAt: new Date().toISOString(),
    version: 1,
    data: db,
  };
  const datePart = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="fintrack-sauvegarde-${datePart}.json"`);
  res.send(JSON.stringify(payload, null, 2));
});

app.post('/api/import', requireAuth, (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const rawData = body && typeof body === 'object' && 'data' in body && body.data ? body.data : body;
    if (!rawData || typeof rawData !== 'object') {
      res.status(400).json({ error: 'Format de fichier invalide.' });
      return;
    }
    const sanitized = sanitizeDataPayload(rawData);
    createBackupSnapshot(readDb(), 'Avant import complet', true);
    saveDb(sanitized);
    res.json({ data: sanitized });
  } catch {
    res.status(400).json({ error: 'Le fichier importé est corrompu ou invalide.' });
  }
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Point de terminaison introuvable.' });
});

// ---------- Frontend Hosting (Vite Dev / Static Dist) ----------

async function startServer(): Promise<void> {
  ensureDirs();
  // Create an initial boot backup snapshot if data file exists and has records
  if (fs.existsSync(DB_FILE)) {
    const current = readDbSafeForBackup();
    if (
      current.incomes.length > 0 ||
      current.expenses.length > 0 ||
      current.savingGoals.length > 0
    ) {
      createBackupSnapshot(current, 'Sauvegarde au démarrage', true);
    }
  }

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FINTRACK server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FINTRACK server:', err);
  process.exit(1);
});
