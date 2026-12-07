"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  Database,
  ExternalLink,
  Filter,
  Globe,
  Lock,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import type {
  ComplianceFilter,
  CorpusStats,
  FragmentDocument,
  FragmentsResponse,
} from "@/lib/types";

const VERIFIED_OPEN_LICENSE_REGEX =
  /\b(cc\s*by(?:-(?:nc|sa|nd))*|cc0|public\s*domain|synthetic\s*\/\s*cc0)\b/i;

function isPublicSafeFragment(frag: FragmentDocument): boolean {
  if (typeof frag.PublicDisplayAllowed === "boolean") {
    return frag.PublicDisplayAllowed;
  }
  if (frag.Origin === "Machine") return true;
  return Boolean(frag.License && VERIFIED_OPEN_LICENSE_REGEX.test(frag.License));
}

interface CorpusDashboardProps {
  onSendToGenerator?: (seed: string, languageCode?: string) => void;
}

const LANGUAGE_META: Record<string, { label: string; color: string }> = {
  en: { label: "English", color: "bg-sky-500" },
  de: { label: "Deutsch", color: "bg-amber-500" },
  fr: { label: "Français", color: "bg-indigo-500" },
  es: { label: "Español", color: "bg-rose-500" },
};

function formatDate(dateStr?: string): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr.slice(0, 16);
  return d.toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

function pct(part: number, total: number): string {
  if (!total) return "0.0%";
  return `${((part / total) * 100).toFixed(1)}%`;
}

export default function CorpusDashboard({ onSendToGenerator }: CorpusDashboardProps) {
  const [stats, setStats] = useState<CorpusStats | null>(null);
  const [fragments, setFragments] = useState<FragmentDocument[]>([]);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [language, setLanguage] = useState("all");
  const [origin, setOrigin] = useState("all");
  const [isFake, setIsFake] = useState("all");
  const [model, setModel] = useState("all");
  const [compliance, setCompliance] = useState<ComplianceFilter>("all");
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");

  // Selected fragment inspector
  const [selected, setSelected] = useState<FragmentDocument | null>(null);

  const fetchCorpus = async (targetPage = page, includeStats = true) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: "15",
        includeStats: String(includeStats),
      });
      if (language !== "all") params.set("language", language);
      if (origin !== "all") params.set("origin", origin);
      if (isFake !== "all") params.set("isFake", isFake);
      if (model !== "all") params.set("model", model);
      if (compliance !== "all") params.set("compliance", compliance);
      if (query.trim()) params.set("q", query.trim());

      const res = await fetch(`/api/fragments?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as FragmentsResponse;
      setFragments(data.fragments);
      setTotalFiltered(data.total);
      setTotalPages(data.totalPages);
      if (data.stats) setStats(data.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load corpus");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchCorpus(page, !stats);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, language, origin, isFake, model, compliance, query]);

  const maxModelCount = useMemo(() => {
    if (!stats?.topModels?.length) return 1;
    return Math.max(...stats.topModels.map((m) => m.count), 1);
  }, [stats]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setQuery(searchInput);
  };

  const resetFilters = () => {
    setLanguage("all");
    setOrigin("all");
    setIsFake("all");
    setModel("all");
    setCompliance("all");
    setSearchInput("");
    setQuery("");
    setPage(1);
  };

  const hasActiveFilters =
    language !== "all" ||
    origin !== "all" ||
    isFake !== "all" ||
    model !== "all" ||
    compliance !== "all" ||
    Boolean(query.trim());

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-zinc-400">
            <span>Total Corpus Fragments</span>
            <Database className="h-4 w-4 text-orange-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold tracking-tight text-white tabular-nums">
              {stats ? stats.total.toLocaleString("en-US") : "—"}
            </span>
            <span className="text-xs font-mono text-zinc-500">realorfake.fragments</span>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300 border border-emerald-500/20">
              Live MongoDB Atlas
            </span>
            <span>{stats ? `${stats.distinctModels.length} distinct LLMs` : ""}</span>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-zinc-400">
            <span>Machine vs. Human</span>
            <Bot className="h-4 w-4 text-orange-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-3xl font-semibold tracking-tight text-white tabular-nums">
              {stats ? stats.machineCount.toLocaleString("en-US") : "—"}
            </span>
            <span className="text-sm text-zinc-400 tabular-nums">
              / {stats ? stats.humanCount.toLocaleString("en-US") : "—"} human
            </span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-zinc-800 flex">
            <div
              className="bg-orange-500 h-full transition-all"
              style={{
                width: stats && stats.total ? `${(stats.machineCount / stats.total) * 100}%` : "0%",
              }}
            />
            <div
              className="bg-sky-400 h-full transition-all"
              style={{
                width: stats && stats.total ? `${(stats.humanCount / stats.total) * 100}%` : "0%",
              }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-zinc-400 tabular-nums">
            <span className="text-orange-300">
              Machine {stats ? pct(stats.machineCount, stats.total) : "—"}
            </span>
            <span className="text-sky-300">
              Human {stats ? pct(stats.humanCount, stats.total) : "—"}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-zinc-400">
            <span>Veracity Balance</span>
            <ShieldAlert className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-3xl font-semibold tracking-tight text-white tabular-nums">
              {stats ? stats.fakeCount.toLocaleString("en-US") : "—"}
            </span>
            <span className="text-sm text-zinc-400 tabular-nums">
              fake · {stats ? stats.legitCount.toLocaleString("en-US") : "—"} legit
            </span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-zinc-800 flex">
            <div
              className="bg-rose-500 h-full transition-all"
              style={{
                width: stats && stats.total ? `${(stats.fakeCount / stats.total) * 100}%` : "0%",
              }}
            />
            <div
              className="bg-emerald-500 h-full transition-all"
              style={{
                width: stats && stats.total ? `${(stats.legitCount / stats.total) * 100}%` : "0%",
              }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-zinc-400 tabular-nums">
            <span className="text-rose-300">
              Fake {stats ? pct(stats.fakeCount, stats.total) : "—"}
            </span>
            <span className="text-emerald-300">
              Legitimate {stats ? pct(stats.legitCount, stats.total) : "—"}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-zinc-400">
            <span>Multilingual Split</span>
            <Globe className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
            {(stats?.languages ?? []).slice(0, 4).map((lang) => {
              const meta = LANGUAGE_META[lang.code] ?? {
                label: lang.code.toUpperCase(),
                color: "bg-zinc-500",
              };
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => {
                    setLanguage(language === lang.code ? "all" : lang.code);
                    setPage(1);
                  }}
                  className={`flex items-center justify-between rounded-md px-2 py-1 text-xs border transition ${
                    language === lang.code
                      ? "border-orange-500/60 bg-orange-500/10 text-white"
                      : "border-zinc-800/80 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700"
                  }`}
                >
                  <span className="flex items-center gap-1.5 font-mono uppercase">
                    <span className={`h-2 w-2 rounded-full ${meta.color}`} />
                    {lang.code}
                  </span>
                  <span className="tabular-nums font-medium">{lang.count.toLocaleString()}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Analytics Row: Top MachineModel Bar Chart + Recent Ingestion Batches */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#111114] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Cpu className="h-4 w-4 text-orange-400" />
                Top MachineModel Distribution
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Click any model bar to filter the Corpus Explorer below
              </p>
            </div>
            <span className="text-[11px] font-mono text-zinc-500">
              {stats ? `${stats.machineCount.toLocaleString()} synthetic items` : "Loading…"}
            </span>
          </div>

          <div className="space-y-2.5">
            {(stats?.topModels ?? []).map((item) => {
              const widthPct = Math.max(4, Math.round((item.count / maxModelCount) * 100));
              const isSelected = model === item.model;
              return (
                <button
                  key={item.model}
                  type="button"
                  onClick={() => {
                    setModel(isSelected ? "all" : item.model);
                    setOrigin(isSelected ? "all" : "Machine");
                    setPage(1);
                  }}
                  className={`w-full text-left group rounded-lg px-2 py-1 transition ${
                    isSelected ? "bg-orange-500/10 ring-1 ring-orange-500/40" : "hover:bg-zinc-900/80"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-mono text-zinc-200 truncate pr-3 group-hover:text-orange-300">
                      {item.model}
                    </span>
                    <span className="tabular-nums text-zinc-400 shrink-0 font-mono">
                      {item.count.toLocaleString()} ({pct(item.count, stats?.machineCount ?? 1)})
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-zinc-800/90 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isSelected
                          ? "bg-gradient-to-r from-orange-400 to-amber-300"
                          : "bg-gradient-to-r from-orange-600/90 to-amber-400/90 group-hover:from-orange-500 group-hover:to-amber-300"
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
            {!stats && (
              <div className="py-10 text-center text-xs text-zinc-500">
                Aggregating model distribution from MongoDB…
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-zinc-800 bg-[#111114] p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Clock className="h-4 w-4 text-orange-400" />
                Recent Ingestion Batches
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Grouped by UTC ingestion day across CLI, UI &amp; legacy batches
              </p>
            </div>
            <button
              type="button"
              onClick={() => void fetchCorpus(page, true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-700 hover:text-white transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          <div className="space-y-2 flex-1 overflow-auto">
            {(stats?.recentBatches ?? []).map((batch) => (
              <div
                key={batch.date}
                className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-medium text-zinc-100">
                      {batch.date}
                    </span>
                    {batch.sources.map((src) => (
                      <span
                        key={src}
                        className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-mono text-zinc-300"
                      >
                        {src}
                      </span>
                    ))}
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-400 truncate">
                    {batch.models.length > 0
                      ? batch.models.slice(0, 3).join(", ")
                      : "Human editorial outlets"}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-semibold text-white tabular-nums">
                    +{batch.total.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-zinc-400 tabular-nums">
                    <span className="text-orange-300">{batch.machine}M</span> ·{" "}
                    <span className="text-sky-300">{batch.human}H</span> ·{" "}
                    <span className="text-rose-300">{batch.fake}F</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {stats?.ingestedVia && stats.ingestedVia.length > 0 && (
            <div className="mt-4 pt-3 border-t border-zinc-800/80 flex flex-wrap gap-2">
              {stats.ingestedVia.map((via) => (
                <span
                  key={via.source}
                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900/70 px-2 py-1 text-[11px] font-mono text-zinc-300"
                >
                  <span className="text-zinc-500">via</span> {via.source}:{" "}
                  <strong className="text-white tabular-nums">{via.count.toLocaleString()}</strong>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Corpus Explorer Table + Provenance Drawer */}
      <div className="rounded-xl border border-zinc-800 bg-[#111114] overflow-hidden">
        <div className="border-b border-zinc-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Filter className="h-4 w-4 text-orange-400" />
                Corpus Explorer
                <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-mono text-zinc-300 tabular-nums">
                  {totalFiltered.toLocaleString()} matching
                </span>
              </h2>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                Clear filters
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <form onSubmit={handleSearchSubmit} className="md:col-span-3 relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search content, prompt, outlet, license…"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 pl-9 pr-14 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none"
              />
              <button
                type="submit"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
              >
                Find
              </button>
            </form>

            <select
              aria-label="Filter by language"
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value);
                setPage(1);
              }}
              className="md:col-span-2 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-200 focus:border-orange-500 focus:outline-none"
            >
              <option value="all">All Languages</option>
              <option value="en">English (en)</option>
              <option value="de">Deutsch (de)</option>
              <option value="fr">Français (fr)</option>
              <option value="es">Español (es)</option>
            </select>

            <select
              aria-label="Filter by origin"
              value={origin}
              onChange={(e) => {
                setOrigin(e.target.value);
                setPage(1);
              }}
              className="md:col-span-2 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-200 focus:border-orange-500 focus:outline-none"
            >
              <option value="all">All Origins</option>
              <option value="Machine">Machine (LLM)</option>
              <option value="Human">Human (Editorial)</option>
            </select>

            <select
              aria-label="Filter by veracity"
              value={isFake}
              onChange={(e) => {
                setIsFake(e.target.value);
                setPage(1);
              }}
              className="md:col-span-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-2 text-xs text-zinc-200 focus:border-orange-500 focus:outline-none"
            >
              <option value="all">All</option>
              <option value="true">Fake</option>
              <option value="false">Legit</option>
            </select>

            <select
              aria-label="Filter by compliance"
              value={compliance}
              onChange={(e) => {
                setCompliance(e.target.value as ComplianceFilter);
                setPage(1);
              }}
              className="md:col-span-2 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="all">All Compliance</option>
              <option value="public-safe">Public-Safe Only</option>
              <option value="legacy-unlicensed">Legacy / Unlicensed Human</option>
            </select>

            <select
              aria-label="Filter by MachineModel"
              value={model}
              onChange={(e) => {
                setModel(e.target.value);
                setPage(1);
              }}
              className="md:col-span-2 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs font-mono text-zinc-200 focus:border-orange-500 focus:outline-none"
            >
              <option value="all">All Models</option>
              {(stats?.distinctModels ?? []).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="m-4 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className={selected ? "lg:col-span-7 border-r border-zinc-800" : "lg:col-span-12"}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-800 bg-zinc-950/70 text-[11px] uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Origin / Source</th>
                    <th className="px-4 py-2.5 font-medium">Stimulus Content</th>
                    <th className="px-3 py-2.5 font-medium">Lang</th>
                    <th className="px-3 py-2.5 font-medium">Label</th>
                    <th className="px-4 py-2.5 font-medium text-right">Ingested</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {loading && fragments.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-zinc-500">
                        Querying realorfake.fragments…
                      </td>
                    </tr>
                  ) : fragments.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-zinc-500">
                        No fragments matched the current filters.
                      </td>
                    </tr>
                  ) : (
                    fragments.map((frag) => {
                      const isRowSelected = selected?.FragmentID === frag.FragmentID;
                      return (
                        <tr
                          key={frag.FragmentID}
                          onClick={() => setSelected(frag)}
                          className={`cursor-pointer transition ${
                            isRowSelected
                              ? "bg-orange-500/10"
                              : "hover:bg-zinc-900/70"
                          }`}
                        >
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              {frag.Origin === "Machine" ? (
                                <span className="inline-flex items-center gap-1 rounded bg-orange-500/15 px-1.5 py-0.5 text-[11px] font-medium text-orange-300 border border-orange-500/25">
                                  <Bot className="h-3 w-3" />
                                  Machine
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-medium text-sky-300 border border-sky-500/25">
                                  <User className="h-3 w-3" />
                                  Human
                                </span>
                              )}
                            </div>
                            <div className="mt-1 font-mono text-[11px] text-zinc-400 max-w-[180px] truncate">
                              {frag.Origin === "Machine"
                                ? frag.MachineModel || "—"
                                : frag.HumanOutlet || "—"}
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top max-w-md">
                            <p className="text-zinc-200 line-clamp-2 leading-relaxed">
                              {frag.Content}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-zinc-500">
                              <span>ID: {frag.FragmentID.slice(0, 12)}</span>
                              {frag.IngestedVia && <span>· via {frag.IngestedVia}</span>}
                              {frag.Category && <span>· {frag.Category}</span>}
                              {isPublicSafeFragment(frag) ? (
                                <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] text-emerald-300 border border-emerald-500/25">
                                  Public-Safe
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] text-amber-300 border border-amber-500/25">
                                  Legacy / Internal-Only
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top">
                            <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] uppercase text-zinc-300">
                              {frag.ISOLanguage || "?"}
                            </span>
                          </td>
                          <td className="px-3 py-3 align-top whitespace-nowrap">
                            {frag.IsFake ? (
                              <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-[11px] font-medium text-rose-300 border border-rose-500/25">
                                <ShieldAlert className="h-3 w-3" />
                                Fake
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-300 border border-emerald-500/25">
                                <ShieldCheck className="h-3 w-3" />
                                Legit
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 align-top text-right whitespace-nowrap font-mono text-[11px] text-zinc-400">
                            {frag.CreationDate ? frag.CreationDate.slice(0, 10) : "—"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between border-t border-zinc-800 px-4 py-3 text-xs text-zinc-400">
              <span className="tabular-nums">
                Page <strong className="text-zinc-200">{page}</strong> of{" "}
                <strong className="text-zinc-200">{totalPages}</strong> ·{" "}
                {totalFiltered.toLocaleString()} records
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-200 hover:border-zinc-700 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-200 hover:border-zinc-700 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Provenance Inspector Panel */}
          {selected && (
            <div className="lg:col-span-5 bg-zinc-950/80 p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-orange-400">
                    Fragment Provenance Inspector
                  </span>
                  <h3 className="mt-0.5 font-mono text-xs text-zinc-300 break-all">
                    {selected.FragmentID}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  aria-label="Close inspector"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-lg border border-zinc-800 bg-[#111114] p-3.5 text-sm text-zinc-100 leading-relaxed whitespace-pre-wrap">
                {selected.Content}
              </div>

              <dl className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-2.5">
                  <dt className="text-[10px] uppercase tracking-wider text-zinc-500">Origin</dt>
                  <dd className="mt-0.5 font-medium text-zinc-100">{selected.Origin}</dd>
                </div>
                <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-2.5">
                  <dt className="text-[10px] uppercase tracking-wider text-zinc-500">Veracity</dt>
                  <dd className="mt-0.5 font-medium text-zinc-100">
                    {selected.IsFake ? "Fake (IsFake=true)" : "Legitimate (IsFake=false)"}
                  </dd>
                </div>
                <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-2.5">
                  <dt className="text-[10px] uppercase tracking-wider text-zinc-500">ISOLanguage</dt>
                  <dd className="mt-0.5 font-mono text-zinc-100">{selected.ISOLanguage || "—"}</dd>
                </div>
                <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-2.5">
                  <dt className="text-[10px] uppercase tracking-wider text-zinc-500">IngestedVia</dt>
                  <dd className="mt-0.5 font-mono text-zinc-100">{selected.IngestedVia || "legacy"}</dd>
                </div>
                <div className="col-span-2 rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-2.5">
                  <dt className="text-[10px] uppercase tracking-wider text-zinc-500">CreationDate</dt>
                  <dd className="mt-0.5 font-mono text-zinc-200">{formatDate(selected.CreationDate)}</dd>
                </div>
                <div className="col-span-2 rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-2.5">
                  <dt className="text-[10px] uppercase tracking-wider text-zinc-500">
                    {selected.Origin === "Machine" ? "MachineModel" : "HumanOutlet"}
                  </dt>
                  <dd className="mt-0.5 font-mono text-zinc-100 break-all">
                    {selected.Origin === "Machine"
                      ? selected.MachineModel || "—"
                      : selected.HumanOutlet || "—"}
                  </dd>
                </div>
                {selected.HumanURL && (
                  <div className="col-span-2 rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-2.5">
                    <dt className="text-[10px] uppercase tracking-wider text-zinc-500">HumanURL</dt>
                    <dd className="mt-0.5">
                      <a
                        href={selected.HumanURL}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-xs text-sky-400 hover:underline break-all"
                      >
                        {selected.HumanURL}
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    </dd>
                  </div>
                )}
                {selected.MachinePrompt && (
                  <div className="col-span-2 rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-2.5">
                    <dt className="text-[10px] uppercase tracking-wider text-zinc-500">
                      MachinePrompt
                    </dt>
                    <dd className="mt-1 font-mono text-[11px] text-zinc-300 leading-relaxed whitespace-pre-wrap">
                      {selected.MachinePrompt}
                    </dd>
                  </div>
                )}
                <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-2.5">
                  <dt className="text-[10px] uppercase tracking-wider text-zinc-500">LabelSource</dt>
                  <dd className="mt-0.5 font-mono text-zinc-300">
                    {selected.LabelSource || "unspecified"}
                  </dd>
                </div>
                <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-2.5">
                  <dt className="text-[10px] uppercase tracking-wider text-zinc-500">Category</dt>
                  <dd className="mt-0.5 font-mono text-zinc-300">
                    {selected.Category || "unspecified"}
                  </dd>
                </div>
                <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-2.5">
                  <dt className="text-[10px] uppercase tracking-wider text-zinc-500 flex items-center gap-1">
                    <Scale className="h-3 w-3 text-emerald-400" />
                    License
                  </dt>
                  <dd className="mt-1 font-mono text-zinc-100">
                    {selected.License ? (
                      selected.LicenseURL ? (
                        <a
                          href={selected.LicenseURL}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
                        >
                          {selected.License}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ) : (
                        selected.License
                      )
                    ) : selected.Origin === "Machine" ? (
                      <span className="text-zinc-300">Synthetic / CC0 1.0 (implicit)</span>
                    ) : (
                      <span className="text-amber-300">Unspecified (legacy)</span>
                    )}
                  </dd>
                </div>
                <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-2.5">
                  <dt className="text-[10px] uppercase tracking-wider text-zinc-500">
                    PublicDisplayAllowed
                  </dt>
                  <dd className="mt-1">
                    {isPublicSafeFragment(selected) ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                        <ShieldCheck className="h-3 w-3" />
                        Public-Safe
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                        <Lock className="h-3 w-3" />
                        Legacy / Internal-Only
                      </span>
                    )}
                  </dd>
                </div>
                {selected.Attribution && (
                  <div className="col-span-2 rounded-lg border border-zinc-800/80 bg-zinc-900/50 p-2.5">
                    <dt className="text-[10px] uppercase tracking-wider text-zinc-500">
                      Attribution
                    </dt>
                    <dd className="mt-0.5 text-xs text-zinc-200">{selected.Attribution}</dd>
                  </div>
                )}
              </dl>

              {onSendToGenerator && (
                <button
                  type="button"
                  onClick={() =>
                    onSendToGenerator(
                      selected.SeedPhrase || selected.Content.slice(0, 120),
                      selected.ISOLanguage
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-orange-500/40 bg-orange-500/15 px-3 py-2 text-xs font-medium text-orange-200 hover:bg-orange-500/25 transition"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Use as Seed Phrase in Stimulus Generator
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
