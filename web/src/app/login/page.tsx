"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Database,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";

interface AuthStatusResponse {
  authenticated: boolean;
  authConfigured: boolean;
  authDisabled: boolean;
}

function getSafeNextPath(): string {
  if (typeof window === "undefined") return "/";
  const params = new URLSearchParams(window.location.search);
  const next = params.get("next")?.trim();
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/";
  if (next === "/login" || next.startsWith("/login?")) return "/";
  return next;
}

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/status", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: AuthStatusResponse) => {
        if (cancelled) return;
        setStatus(data);
        if (data.authenticated) {
          router.replace(getSafeNextPath());
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus({
            authenticated: false,
            authConfigured: true,
            authDisabled: false,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!password.trim() || submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };

      if (!response.ok || !data.ok) {
        setError(data.error || "Invalid credentials. Access denied.");
        setSubmitting(false);
        return;
      }

      const nextPath = getSafeNextPath();
      router.replace(nextPath);
      router.refresh();
    } catch {
      setError("Network error while verifying credentials.");
      setSubmitting(false);
    }
  };

  const notConfigured = status !== null && !status.authConfigured && !status.authDisabled;

  return (
    <div className="relative min-h-screen flex flex-col justify-between overflow-hidden bg-[#09090b] text-zinc-100">
      {/* Subtle architectural background glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(249,115,22,0.12),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(63,63,70,0.18),transparent_55%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-[0.18]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #27272a 1px, transparent 1px), linear-gradient(to bottom, #27272a 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      {/* Top minimal bar */}
      <header className="relative z-10 border-b border-zinc-800/70 bg-[#09090b]/80 backdrop-blur">
        <div className="mx-auto max-w-5xl px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.svg"
              alt="RogueGPT Logo"
              width={28}
              height={28}
              className="h-7 w-7 rounded-md ring-1 ring-zinc-700/80"
            />
            <span className="text-sm font-semibold tracking-tight text-white">
              RogueGPT
            </span>
            <span className="rounded bg-orange-500/15 border border-orange-500/30 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-orange-300">
              v2.0
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-[#111114] px-2.5 py-1 text-[11px] font-mono text-zinc-400">
            <Lock className="h-3 w-3 text-orange-400" />
            <span>Protected Research Console</span>
          </div>
        </div>
      </header>

      {/* Main centered authentication console */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="rounded-2xl border border-zinc-800/90 bg-[#111114]/95 shadow-[0_24px_80px_rgba(0,0,0,0.65)] backdrop-blur-xl overflow-hidden">
            {/* Top accent bar */}
            <div className="h-1 w-full bg-gradient-to-r from-orange-600 via-orange-400 to-amber-400" />

            <div className="p-7 sm:p-8 space-y-6">
              {/* Brand + Badge */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src="/logo.svg"
                      alt="RogueGPT"
                      width={44}
                      height={44}
                      className="h-11 w-11 rounded-xl ring-1 ring-zinc-700/80 shadow-md"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <h1 className="text-lg font-semibold tracking-tight text-white">
                          RogueGPT 2.0
                        </h1>
                      </div>
                      <p className="text-xs text-zinc-400">
                        Stimulus Studio &amp; Corpus Observatory
                      </p>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-orange-500/30 bg-orange-500/10 px-2.5 py-1.5 text-[11px] font-medium text-orange-300">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Auth Gate</span>
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-[#09090b]/90 px-3.5 py-3 text-xs leading-relaxed text-zinc-300 flex items-start gap-2.5">
                  <Database className="h-4 w-4 text-orange-400 shrink-0 mt-0.5" />
                  <p>
                    <span className="font-medium text-zinc-100">
                      Protected Research Console
                    </span>{" "}
                    — writes to the JudgeGPT corpus (
                    <code className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] text-orange-300 border border-zinc-800">
                      realorfake.fragments
                    </code>
                    ). Sign in with the research console passphrase to continue.
                  </p>
                </div>
              </div>

              {/* Fail-closed configuration warning */}
              {notConfigured ? (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2 text-xs text-amber-200">
                  <div className="flex items-center gap-2 font-semibold text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>Authentication Not Configured (Fail-Closed)</span>
                  </div>
                  <p className="leading-relaxed text-amber-100/90">
                    Access to RogueGPT 2.0 is blocked because neither{" "}
                    <code className="font-mono text-amber-200">ROGUEGPT_ADMIN_PASSWORD</code>{" "}
                    nor{" "}
                    <code className="font-mono text-amber-200">ROGUEGPT_ADMIN_PASSWORD_HASH</code>{" "}
                    is configured on this server. Set an admin secret (or{" "}
                    <code className="font-mono text-amber-200">ROGUEGPT_AUTH_DISABLED=true</code>{" "}
                    for local-only development) and restart the server.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="password"
                      className="block text-xs font-medium text-zinc-300"
                    >
                      Admin Passphrase
                    </label>
                    <div className="relative">
                      <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                        <Lock className="h-4 w-4 text-zinc-500" />
                      </div>
                      <input
                        id="password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        autoFocus
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter console password"
                        className="w-full rounded-xl border border-zinc-800 bg-[#09090b] pl-10 pr-10 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none transition focus:border-orange-500/70 focus:ring-2 focus:ring-orange-500/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute inset-y-0 right-0 flex items-center pr-3 text-zinc-500 hover:text-zinc-300 transition"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2"
                    >
                      <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || !password.trim()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 shadow-sm transition hover:bg-orange-400 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Verifying…</span>
                      </>
                    ) : (
                      <>
                        <span>Sign In</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* Technical note & Contact */}
              <div className="border-t border-zinc-800/90 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-zinc-500">
                <span className="font-mono">HTTP-Only Signed Session · 7d TTL</span>
                <a
                  href="mailto:support@alexloth.com?subject=RogueGPT%202.0%20Access%20%2F%20Support"
                  className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-orange-300 transition"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span className="font-mono">support@alexloth.com</span>
                </a>
              </div>
            </div>
          </div>

          <p className="mt-5 text-center text-[11px] text-zinc-500">
            JudgeGPT Research Program · Non-commercial academic stimulus generation console
          </p>
        </div>
      </main>

      {/* Bottom footer */}
      <footer className="relative z-10 border-t border-zinc-900 bg-[#09090b]/80 py-3">
        <div className="mx-auto max-w-5xl px-6 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
          <span>Protected by RogueGPT Edge Auth Gate</span>
          <span>
            Support &amp; Takedown:{" "}
            <a
              href="mailto:support@alexloth.com"
              className="font-mono text-zinc-400 hover:text-orange-300 underline decoration-zinc-700 underline-offset-2"
            >
              support@alexloth.com
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
