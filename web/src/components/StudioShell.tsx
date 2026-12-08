"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  BookOpen,
  FilePlus2,
  Github,
  LogOut,
  Sparkles,
} from "lucide-react";
import CorpusDashboard from "@/components/CorpusDashboard";
import GeneratorStudio from "@/components/GeneratorStudio";
import ManualRssConsole from "@/components/ManualRssConsole";
import PapersModal from "@/components/PapersModal";
import type { PromptEngineConfig } from "@/lib/types";

type TabId = "generator" | "corpus" | "manual-rss";

interface StudioShellProps {
  config: PromptEngineConfig;
}

interface HealthInfo {
  ok: boolean;
  db: string;
  fragmentsCount: number;
  latencyMs?: number;
}

export default function StudioShell({ config }: StudioShellProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabId>("generator");
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [papersOpen, setPapersOpen] = useState(false);
  const [injectedSeed, setInjectedSeed] = useState<{
    text: string;
    languageCode?: string;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab");
    if (tabParam === "corpus" || tabParam === "generator" || tabParam === "manual-rss") {
      setActiveTab(tabParam);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/health", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: HealthInfo) => {
        if (!cancelled) setHealth(data);
      })
      .catch(() => {
        if (!cancelled) setHealth({ ok: false, db: "error", fragmentsCount: 0 });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const switchTab = (tab: TabId) => {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState({}, "", url.toString());
  };

  const handleSeedGenerator = (text: string, languageCode?: string) => {
    setInjectedSeed({ text, languageCode, nonce: Date.now() });
    switchTab("generator");
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Proceed to login screen even if network call fails
    } finally {
      router.replace("/login");
      router.refresh();
    }
  };

  const tabs: Array<{
    id: TabId;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: "generator",
      label: "Stimulus Studio",
      subtitle: "Combinatorial Prompt Matrix",
      icon: Sparkles,
    },
    {
      id: "corpus",
      label: "Corpus Observatory",
      subtitle: "Live Atlas Analytics & Explorer",
      icon: BarChart3,
    },
    {
      id: "manual-rss",
      label: "Manual & Open-License RSS",
      subtitle: "Verified CC Feeds & Ingestion",
      icon: FilePlus2,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#09090b]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/90 bg-[#09090b]/95 backdrop-blur">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo.svg"
              alt="RogueGPT Logo"
              width={36}
              height={36}
              className="h-9 w-9 rounded-lg shrink-0 ring-1 ring-zinc-700/80"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-semibold tracking-tight text-white truncate">
                  RogueGPT
                </h1>
                <span className="rounded-md bg-orange-500/15 border border-orange-500/30 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-orange-300">
                  v2.0
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 truncate hidden sm:block">
                Stimulus Studio &amp; Corpus Observatory · JudgeGPT Research Program
              </p>
            </div>
          </div>

          {/* Center Navigation */}
          <nav className="hidden md:flex items-center gap-1 rounded-xl border border-zinc-800 bg-[#111114] p-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-tab={tab.id}
                  onClick={() => switchTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-orange-500 text-zinc-950 font-semibold shadow-sm"
                      : "text-zinc-300 hover:bg-zinc-900 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Status & Links */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center gap-2 rounded-lg border border-zinc-800 bg-[#111114] px-2.5 py-1.5 text-xs">
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.ok
                    ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]"
                    : health
                      ? "bg-rose-400"
                      : "bg-zinc-500 animate-pulse"
                }`}
              />
              <span className="font-mono text-[11px] text-zinc-300 tabular-nums">
                {health?.ok
                  ? `${health.fragmentsCount.toLocaleString("en-US")} fragments`
                  : health
                    ? "DB offline"
                    : "Connecting…"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setPapersOpen(true)}
              data-action="open-papers-modal"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111114] px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-orange-500/40 hover:bg-orange-500/10 hover:text-white cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-orange-400" />
              <span>Papers &amp; Cite</span>
            </button>

            <a
              href="https://github.com/aloth/RogueGPT"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111114] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-700 hover:text-white"
            >
              <Github className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Repo</span>
            </a>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              title="Sign out of RogueGPT 2.0"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111114] px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-orange-500/40 hover:bg-orange-500/10 hover:text-orange-200 disabled:opacity-50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {signingOut ? "Signing out…" : "Sign Out"}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Nav Row */}
        <div className="md:hidden border-t border-zinc-800/80 px-4 py-2 flex gap-1.5 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-tab={tab.id}
                onClick={() => switchTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs whitespace-nowrap transition ${
                  active
                    ? "bg-orange-500 text-zinc-950 font-semibold"
                    : "bg-[#111114] text-zinc-300 border border-zinc-800"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === "generator" && (
          <GeneratorStudio config={config} injectedSeed={injectedSeed} />
        )}
        {activeTab === "corpus" && (
          <CorpusDashboard onSendToGenerator={handleSeedGenerator} />
        )}
        {activeTab === "manual-rss" && (
          <ManualRssConsole config={config} onSeedGenerator={handleSeedGenerator} />
        )}
      </main>

      {/* Compact Footer */}
      <footer className="border-t border-zinc-900 bg-[#09090b] py-3.5">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 flex flex-col gap-1.5 text-[11px] text-zinc-500">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-3.5 w-3.5 text-orange-400" />
              <span>
                RogueGPT 2.0 Web Studio · Connected to{" "}
                <code className="font-mono text-zinc-400">realorfake.fragments</code>
              </span>
            </div>
            <div className="font-mono">
              {config.GeneratorModel.length} models · EN / DE / FR / ES · Open-License RSS &amp; JudgeGPT Research Corpus
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-900/90 pt-1.5 text-[11px] text-zinc-500">
            <span>
              Copyright &amp; Open-License Notice: Public corpus excerpts use verified Creative Commons / CC0 licenses with attribution; unlabeled legacy human records are restricted to internal research.
            </span>
            <span>
              Rights / Takedown inquiries:{" "}
              <a
                href="mailto:support@alexloth.com"
                className="font-mono text-zinc-400 hover:text-orange-300 underline decoration-zinc-700 underline-offset-2"
              >
                support@alexloth.com
              </a>
            </span>
          </div>
        </div>
      </footer>
      {/* Papers & Cite Modal */}
      <PapersModal open={papersOpen} onClose={() => setPapersOpen(false)} />
    </div>
  );
}
