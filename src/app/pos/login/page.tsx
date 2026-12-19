"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { demoPassword, homeForRole } from "@/lib/pos/auth";
import { usePos } from "@/components/pos/PosProvider";
import { ErrorState, LoadingState, Logo, PosButton, usePageTitle } from "@/components/pos/ui";

const DEMOS = [
  { username: "owner", label: "Owner" },
  { username: "lb.reception01", label: "Los Baños reception" },
  { username: "mv.reception01", label: "Masapang reception" },
  { username: "bay.reception01", label: "Bay reception" },
  { username: "lb.staff01", label: "Los Baños staff" },
  { username: "lb.reception02", label: "Inactive reception" },
];

export default function LoginPage() {
  usePageTitle("Sign in");
  const router = useRouter();
  const { status, error, account, retry, resetDemo, signIn, demo, live } = usePos();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (status === "ready" && account) router.replace(homeForRole(account.role));
  }, [account, router, status]);

  if (status === "loading" && !account) return <LoadingState label="Loading sign in…" />;
  if (status === "error") {
    return <ErrorState message={error ?? "Demo data could not be read."} onRetry={retry} onReset={resetDemo} />;
  }
  if (account) return <LoadingState label="Opening your workspace…" />;

  const passwordHint = demo ? demoPassword() : null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    const result = await signIn(username, password);
    setPending(false);
    if (!result.ok) setFormError(result.error);
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-soft px-4 py-8">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
        <div className="h-[3px] bg-gold" />
        <div className="flex flex-col gap-5 px-5 py-6 sm:px-7 sm:py-7">
          <div className="flex justify-center">
            <Logo className="h-auto w-full" sizes="(max-width: 640px) 88vw, 456px" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-magenta">Thai Taaras POS</p>
            <h1 className="mt-1 font-display text-2xl font-semibold text-plum">Sign in</h1>
            <p className="mt-1 text-sm text-muted">Your role opens the right workspace. There is no branch picker.</p>
          </div>
          {demo ? (
            <p data-testid="demo-banner" className="rounded-lg bg-magenta px-3 py-2 text-sm font-semibold text-white">
              Demo mode · sample data · Supabase is not connected
            </p>
          ) : live ? (
            <p className="rounded-lg border border-line bg-soft px-3 py-2 text-sm">
              Live accounts. The username is looked up on the server. There is no branch picker.
            </p>
          ) : (
            <p className="rounded-lg border border-line bg-soft px-3 py-2 text-sm">
              Demo sign-in is turned off in this build. Live accounts are not connected yet.
            </p>
          )}
          <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
            <label className="text-sm font-medium" htmlFor="username">
              Username
              <input
                id="username"
                name="username"
                autoComplete="username"
                className="pos-input mt-1"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </label>
            <label className="text-sm font-medium" htmlFor="password">
              Password
              <input
                id="password"
                name="password"
                autoComplete="current-password"
                className="pos-input mt-1"
                type={showPassword ? "text" : "password"}
                value={password}
                aria-invalid={formError ? true : undefined}
                aria-describedby={formError ? "login-error" : undefined}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="min-h-11 self-start px-1 text-sm font-semibold text-violet"
              aria-pressed={showPassword}
              onClick={() => setShowPassword((current) => !current)}
            >
              {showPassword ? "Hide password" : "Show password"}
            </button>
            {formError ? (
              <p id="login-error" role="alert" className="text-sm font-semibold text-magenta">
                {formError}
              </p>
            ) : null}
            <PosButton type="submit" disabled={pending}>
              {pending ? "Signing in…" : "Sign in"}
            </PosButton>
          </form>
          {demo && passwordHint ? (
            <section className="rounded-xl border border-line p-3">
              <p className="text-sm">
                Development password: <span className="font-semibold">{passwordHint}</span>
              </p>
              <p className="mt-1 text-xs text-muted">The password is not saved in demo data. Choose an account, then sign in.</p>
              <div className="mt-3 flex flex-col gap-2">
                {DEMOS.map((item) => (
                  <button
                    key={item.username}
                    type="button"
                    className="min-h-11 rounded-lg border border-line px-3 text-left text-sm font-semibold hover:bg-soft"
                    onClick={() => {
                      setUsername(item.username);
                      setFormError("");
                      document.getElementById("password")?.focus();
                    }}
                  >
                    {item.label}
                    <span className="mt-0.5 block font-normal text-muted">{item.username}</span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </main>
  );
}
