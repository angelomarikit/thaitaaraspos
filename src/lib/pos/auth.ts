import type { PosDatabase, SessionUser } from "@/lib/pos/types";

export const SESSION_KEY = "tt-pos-session";

/**
 * Demo sign-in exists only in development. The password is compared in memory
 * and is never written into the demo database.
 */
export function demoAccessEnabled(nodeEnv: string = process.env.NODE_ENV ?? "development"): boolean {
  return nodeEnv !== "production";
}

export function demoPassword(): string | null {
  if (process.env.NODE_ENV === "production") return null;
  return "DemoOnly-2026";
}

export type AuthResult =
  | { ok: true; session: SessionUser }
  | { ok: false; error: string };

export function authenticate(input: {
  username: string;
  password: string;
  db: PosDatabase;
  demoEnabled: boolean;
  now?: Date;
}): AuthResult {
  if (!input.demoEnabled) {
    return {
      ok: false,
      error: "Demo sign-in is turned off in production. Live accounts are not connected yet.",
    };
  }
  const username = input.username.trim().toLowerCase();
  const password = input.password;
  if (!username || !password) {
    return { ok: false, error: "Enter a username and a password." };
  }
  const expected = demoPassword();
  const account = input.db.accounts.find((item) => item.username === username);
  if (!expected || !account || password !== expected) {
    return { ok: false, error: "Those sign-in details were not recognized." };
  }
  if (!account.active) {
    return { ok: false, error: "This account is inactive. Ask the owner to restore it." };
  }
  return {
    ok: true,
    session: {
      accountId: account.id,
      signedInAt: (input.now ?? new Date()).toISOString(),
    },
  };
}

export function readSession(): SessionUser | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SessionUser;
    if (!parsed.accountId || !parsed.signedInAt) return null;
    return { accountId: parsed.accountId, signedInAt: parsed.signedInAt };
  } catch {
    return null;
  }
}

export function writeSession(session: SessionUser | null) {
  if (typeof window === "undefined") return;
  if (!session) window.sessionStorage.removeItem(SESSION_KEY);
  else window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function homeForRole(role: "owner" | "receptionist" | "staff"): string {
  if (role === "owner") return "/owner";
  if (role === "staff") return "/pos/my-day";
  return "/pos";
}
