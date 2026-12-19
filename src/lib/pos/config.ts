/** Runtime backend choice. Sample data is never an automatic fallback. */

export function supabasePublicConfigured(
  url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
): boolean {
  return Boolean(url && anon);
}

export function clientDemoEnabled(
  nodeEnv = process.env.NODE_ENV ?? "development",
  flag = process.env.NEXT_PUBLIC_POS_DEMO,
): boolean {
  if (nodeEnv === "production") return false;
  if (supabasePublicConfigured()) return false;
  return flag === "1";
}

export function missingBackendMessage(): string {
  return "POS is not configured. Connect Supabase, or set NEXT_PUBLIC_POS_DEMO=1 for the local demo. Sample data is not loaded automatically.";
}

export const GENERIC_LOGIN_ERROR = "That username or password is not valid.";
