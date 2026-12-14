export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: string;
  passwordHash: string;
  pinHash?: string;
  isDemo?: boolean;
  createdAt: number;
}

export interface AuthSession {
  userId: string;
  name: string;
  email: string;
  role: string;
  isDemo: boolean;
  hasPin: boolean;
  locked: boolean;
  signedInAt: number;
}

export interface DemoAccountPreset {
  id: string;
  name: string;
  email: string;
  role: string;
  badge: string;
  pinHint: string;
}

const ACCOUNTS_KEY = 'browser_ai_auth_accounts_v1';
const SESSION_KEY = 'browser_ai_auth_session_v1';
const DEMO_SECTION_KEY = 'browser_ai_show_demo_logins';

export const DEMO_ACCOUNTS: DemoAccountPreset[] = [
  {
    id: 'demo-admin',
    name: 'Alex Rivera (Demo Admin)',
    email: 'admin@demo.local',
    role: 'Administrator',
    badge: 'Full Access',
    pinHint: '1234',
  },
  {
    id: 'demo-manager',
    name: 'Sam Chen (ERP Manager)',
    email: 'warehouse@demo.local',
    role: 'Inventory & ERP',
    badge: 'ERP + KB',
    pinHint: '1234',
  },
  {
    id: 'demo-guest',
    name: 'Jordan Lee (Guest)',
    email: 'guest@demo.local',
    role: 'Standard User',
    badge: 'Chat + GGUF',
    pinHint: '1234',
  },
];

export async function hashSecret(input: string): Promise<string> {
  const normalized = input.trim();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(`browserai:${normalized}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv_${(hash >>> 0).toString(16)}`;
}

export function listAccounts(): UserAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as UserAccount[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAccounts(accounts: UserAccount[]) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function getAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    return parsed && parsed.userId ? parsed : null;
  } catch {
    return null;
  }
}

function saveSession(session: AuthSession | null) {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
  } else {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }
}

export function getShowDemoSection(): boolean {
  try {
    return localStorage.getItem(DEMO_SECTION_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setShowDemoSection(show: boolean) {
  try {
    localStorage.setItem(DEMO_SECTION_KEY, String(show));
  } catch {
    // Ignore storage errors
  }
}

export async function signUpAccount(params: {
  name: string;
  email: string;
  password: string;
  pin?: string;
}): Promise<{ ok: boolean; session?: AuthSession; error?: string }> {
  const name = params.name.trim();
  const email = params.email.trim().toLowerCase();
  const password = params.password;
  const pin = params.pin?.trim() || '';

  if (!name || !email || password.length < 4) {
    return {
      ok: false,
      error: 'Please enter your name, email, and a password of at least 4 characters.',
    };
  }
  if (pin && !/^\d{4,6}$/.test(pin)) {
    return { ok: false, error: 'Quick PIN must be 4 to 6 digits.' };
  }

  const accounts = listAccounts();
  if (accounts.some((a) => a.email.toLowerCase() === email)) {
    return { ok: false, error: 'An account with that email already exists. Please Sign In.' };
  }

  const passwordHash = await hashSecret(password);
  const pinHash = pin ? await hashSecret(pin) : undefined;

  const account: UserAccount = {
    id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    email,
    role: 'Workspace Owner',
    passwordHash,
    pinHash,
    isDemo: false,
    createdAt: Date.now(),
  };

  saveAccounts([...accounts, account]);
  const session: AuthSession = {
    userId: account.id,
    name: account.name,
    email: account.email,
    role: account.role,
    isDemo: false,
    hasPin: Boolean(pinHash),
    locked: false,
    signedInAt: Date.now(),
  };
  saveSession(session);
  return { ok: true, session };
}

export async function signInWithEmail(
  emailInput: string,
  password: string
): Promise<{ ok: boolean; session?: AuthSession; error?: string }> {
  const email = emailInput.trim().toLowerCase();
  const accounts = listAccounts();
  const found = accounts.find((a) => a.email.toLowerCase() === email);
  if (!found) {
    return { ok: false, error: 'No account found with that email. Create one or use a Demo login.' };
  }

  const passHash = await hashSecret(password);
  if (passHash !== found.passwordHash && (!found.pinHash || passHash !== found.pinHash)) {
    return { ok: false, error: 'Incorrect password or PIN.' };
  }

  const session: AuthSession = {
    userId: found.id,
    name: found.name,
    email: found.email,
    role: found.role,
    isDemo: Boolean(found.isDemo),
    hasPin: Boolean(found.pinHash),
    locked: false,
    signedInAt: Date.now(),
  };
  saveSession(session);
  return { ok: true, session };
}

export async function signInAsDemo(demoId: string): Promise<AuthSession> {
  const preset = DEMO_ACCOUNTS.find((d) => d.id === demoId) ?? DEMO_ACCOUNTS[0];
  const pinHash = await hashSecret(preset.pinHint);
  const accounts = listAccounts();
  if (!accounts.some((a) => a.id === preset.id)) {
    saveAccounts([
      ...accounts,
      {
        id: preset.id,
        name: preset.name,
        email: preset.email,
        role: preset.role,
        passwordHash: pinHash,
        pinHash,
        isDemo: true,
        createdAt: Date.now(),
      },
    ]);
  }

  const session: AuthSession = {
    userId: preset.id,
    name: preset.name,
    email: preset.email,
    role: preset.role,
    isDemo: true,
    hasPin: true,
    locked: false,
    signedInAt: Date.now(),
  };
  saveSession(session);
  return session;
}

export function lockCurrentSession(): AuthSession | null {
  const current = getAuthSession();
  if (!current) return null;
  const next: AuthSession = { ...current, locked: true };
  saveSession(next);
  return next;
}

export async function unlockCurrentSession(
  secret: string
): Promise<{ ok: boolean; session?: AuthSession; error?: string }> {
  const current = getAuthSession();
  if (!current) return { ok: false, error: 'No active session.' };

  const trimmed = secret.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter your password or Quick PIN to unlock.' };
  }

  const accounts = listAccounts();
  const account = accounts.find((a) => a.id === current.userId);
  const candidateHash = await hashSecret(trimmed);

  if (account) {
    const matchesPass = candidateHash === account.passwordHash;
    const matchesPin = Boolean(account.pinHash && candidateHash === account.pinHash);
    if (!matchesPass && !matchesPin) {
      return {
        ok: false,
        error: current.isDemo
          ? 'Incorrect PIN. Demo accounts use PIN 1234.'
          : 'Incorrect password or PIN.',
      };
    }
  } else if (current.isDemo && trimmed !== '1234') {
    return { ok: false, error: 'Incorrect PIN. Demo accounts use PIN 1234.' };
  }

  const unlocked: AuthSession = { ...current, locked: false };
  saveSession(unlocked);
  return { ok: true, session: unlocked };
}

export async function updateSessionPin(
  pin: string
): Promise<{ ok: boolean; session?: AuthSession; error?: string }> {
  const trimmed = pin.trim();
  if (!/^\d{4,6}$/.test(trimmed)) {
    return { ok: false, error: 'Quick PIN must be 4 to 6 digits.' };
  }
  const current = getAuthSession();
  if (!current) return { ok: false, error: 'Not signed in.' };

  const pinHash = await hashSecret(trimmed);
  const accounts = listAccounts();
  saveAccounts(
    accounts.map((a) => (a.id === current.userId ? { ...a, pinHash } : a))
  );
  const updated: AuthSession = { ...current, hasPin: true };
  saveSession(updated);
  return { ok: true, session: updated };
}

export function signOutSession() {
  saveSession(null);
}
