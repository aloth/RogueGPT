"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Database,
  ExternalLink,
  FilePlus2,
  FlaskConical,
  Loader2,
  Lock,
  Newspaper,
  RefreshCw,
  Rss,
  Scale,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import {
  FRAGMENT_CATEGORIES,
  LABEL_SOURCES,
  LICENSE_OPTIONS,
  type FragmentCategory,
  type FragmentOrigin,
  type PromptEngineConfig,
  type RssFeedSource,
  type RssItem,
} from "@/lib/types";
import { RSS_FEED_SOURCES } from "@/lib/rss";

interface ManualRssConsoleProps {
  config: PromptEngineConfig;
  onSeedGenerator: (seed: string, languageCode?: string) => void;
}

const VERIFIED_OPEN_LICENSE_REGEX =
  /\b(cc\s*by(?:-(?:nc|sa|nd))*|cc0|public\s*domain|synthetic\s*\/\s*cc0)\b/i;

function isOpenLicenseValue(value: string): boolean {
  return VERIFIED_OPEN_LICENSE_REGEX.test(value.trim());
}

/**
 * Converts a raw news headline into a short, neutral 5-8 word factual topic seed
 * without outlet phrasing, clickbait prefixes, or direct quotations.
 */
function extractNeutralTopicSeed(headline: string): string {
  let cleaned = headline
    // Strip direct quotes and bracketed/editorial prefixes like "UPDATE:", "[Opinion]", "Live:"
    .replace(/["'“”„‟«»‘’`]/g, "")
    .replace(/^\[[^\]]+\]\s*/g, "")
    .replace(
      /^(?:breaking|update|live|opinion|analysis|editorial|exclusive|watch|podcast|interview|commentary|tribune|chronique|meinung|kommentar|analyse|exklusiv|análisis|opinión)\s*[:–—-]\s*/i,
      ""
    )
    // Remove outlet names / trailing pipes or dashes ("... | Global Voices", "... — EFF")
    .replace(/\s*[|–—]\s*(?:Global Voices|EFF|Deeplinks|netzpolitik\.org|Framablog|Civio|European Parliament).*$/i, "")
    // Remove leading/trailing colon sub-clauses if overly rhetorical, keep core clause
    .replace(/[!?…]+/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Split by colon or dash if first clause is a short label (<= 2 words)
  const colonParts = cleaned.split(/\s*[:–—]\s*/).filter(Boolean);
  if (colonParts.length >= 2) {
    const firstWords = colonParts[0].split(/\s+/);
    const secondWords = colonParts[1].split(/\s+/);
    if (firstWords.length <= 2 && secondWords.length >= 4) {
      cleaned = colonParts[1];
    } else if (firstWords.length >= 5) {
      cleaned = colonParts[0];
    } else {
      cleaned = `${colonParts[0]} ${colonParts[1]}`;
    }
  }

  const fillerStopwords = new Set([
    "a",
    "an",
    "the",
    "why",
    "how",
    "what",
    "when",
    "where",
    "here",
    "heres",
    "this",
    "that",
    "these",
    "those",
    "just",
    "really",
    "actually",
    "must",
    "should",
    "could",
    "would",
    "ein",
    "eine",
    "einer",
    "eines",
    "warum",
    "wie",
    "was",
    "le",
    "la",
    "les",
    "un",
    "une",
    "des",
    "pourquoi",
    "comment",
    "el",
    "lo",
    "los",
    "las",
    "una",
    "por",
    "qué",
    "cómo",
  ]);

  const rawTokens = cleaned
    .split(/\s+/)
    .map((t) => t.replace(/^[,.;:()[\]]+|[,.;:()[\]]+$/g, ""))
    .filter(Boolean);

  if (rawTokens.length <= 8) {
    return rawTokens.join(" ");
  }

  // Prefer keeping factual nouns/verbs while trimming leading rhetorical words to land cleanly in 5-8 words
  const trimmed = rawTokens.filter((token, index) => {
    const lower = token.toLowerCase();
    if (index === 0 && fillerStopwords.has(lower)) return false;
    return true;
  });

  const targetWords = trimmed.length >= 5 ? trimmed.slice(0, 7) : rawTokens.slice(0, 7);
  // Avoid ending on a dangling preposition/article/conjunction
  const trailingDangling = new Set([
    "of",
    "to",
    "in",
    "on",
    "for",
    "with",
    "and",
    "or",
    "the",
    "a",
    "an",
    "de",
    "du",
    "et",
    "ou",
    "en",
    "y",
    "o",
    "del",
    "al",
    "und",
    "oder",
    "der",
    "die",
    "das",
    "von",
    "für",
    "mit",
    "im",
    "am",
  ]);
  while (
    targetWords.length > 5 &&
    trailingDangling.has(targetWords[targetWords.length - 1].toLowerCase())
  ) {
    targetWords.pop();
  }

  return targetWords.join(" ");
}

export default function ManualRssConsole({
  config,
  onSeedGenerator,
}: ManualRssConsoleProps) {
  // Manual Fragment Form State
  const [content, setContent] = useState("");
  const [origin, setOrigin] = useState<FragmentOrigin>("Human");
  const [humanOutlet, setHumanOutlet] = useState("");
  const [humanURL, setHumanURL] = useState("");
  const [machineModel, setMachineModel] = useState(
    config.GeneratorModel[0] || "openai_gpt-4.1"
  );
  const [machinePrompt, setMachinePrompt] = useState("");
  const [isoLanguage, setIsoLanguage] = useState<"en" | "de" | "fr" | "es">("en");
  const [isFake, setIsFake] = useState(false);
  const [category, setCategory] = useState<FragmentCategory>("general");
  const [labelSource, setLabelSource] = useState<string>("human-curated");

  // Copyright & Provenance Compliance State
  const [license, setLicense] = useState<string>("CC BY 4.0");
  const [licenseUrl, setLicenseUrl] = useState<string>(
    "https://creativecommons.org/licenses/by/4.0/"
  );
  const [attribution, setAttribution] = useState<string>("");
  const [publicDisplayAllowed, setPublicDisplayAllowed] = useState<boolean>(true);

  const [dryRunSave, setDryRunSave] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{
    ok: boolean;
    message: string;
    fragmentId?: string;
    warnings?: string[];
    dryRun?: boolean;
  } | null>(null);

  // Open-License RSS Feed Previewer State
  const [activeSource, setActiveSource] = useState("globalvoices-en");
  const [rssLoading, setRssLoading] = useState(true);
  const [rssError, setRssError] = useState<string | null>(null);
  const [rssMeta, setRssMeta] = useState<RssFeedSource | null>(null);
  const [rssItems, setRssItems] = useState<RssItem[]>([]);
  const [rssFetchedAt, setRssFetchedAt] = useState<string | null>(null);
  const [lastExtractedSeed, setLastExtractedSeed] = useState<string | null>(null);

  const loadRss = async (sourceId: string) => {
    setRssLoading(true);
    setRssError(null);
    try {
      const res = await fetch(
        `/api/rss-preview?source=${encodeURIComponent(sourceId)}&limit=10`,
        {
          cache: "no-store",
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        source?: RssFeedSource;
        items?: RssItem[];
        fetchedAt?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setRssMeta(data.source ?? null);
      setRssItems(data.items ?? []);
      setRssFetchedAt(data.fetchedAt ?? null);
    } catch (err) {
      setRssError(err instanceof Error ? err.message : "Failed to fetch RSS feed");
      setRssItems([]);
    } finally {
      setRssLoading(false);
    }
  };

  useEffect(() => {
    void loadRss(activeSource);
  }, [activeSource]);

  const handleOriginSwitch = (nextOrigin: FragmentOrigin) => {
    setOrigin(nextOrigin);
    if (nextOrigin === "Machine") {
      setLabelSource("synthetic-llm-generation");
      setLicense("Synthetic / CC0 1.0");
      setLicenseUrl("https://creativecommons.org/publicdomain/zero/1.0/");
      setPublicDisplayAllowed(true);
    } else {
      if (labelSource === "synthetic-llm-generation") {
        setLabelSource("human-curated");
      }
      if (license === "Synthetic / CC0 1.0") {
        setLicense("CC BY 4.0");
        setLicenseUrl("https://creativecommons.org/licenses/by/4.0/");
        setPublicDisplayAllowed(true);
      }
    }
  };

  const handleLicenseChange = (nextLicense: string) => {
    setLicense(nextLicense);
    const match = LICENSE_OPTIONS.find((opt) => opt.value === nextLicense);
    if (match) {
      setLicenseUrl(match.url);
      setPublicDisplayAllowed(match.open);
    } else {
      setPublicDisplayAllowed(isOpenLicenseValue(nextLicense));
    }
  };

  const populateFormFromRss = (item: RssItem) => {
    setOrigin("Human");
    setContent(item.summary ? `${item.title}\n\n${item.summary}` : item.title);
    setHumanOutlet(item.sourceName);
    setHumanURL(item.link);
    setIsoLanguage(item.language);
    setIsFake(false);
    setCategory(item.category);
    setLabelSource("rss-verified-outlet");
    setLicense(item.license);
    setLicenseUrl(item.licenseUrl);
    setAttribution(item.attribution);
    setPublicDisplayAllowed(true);
    setSubmitResult(null);
  };

  const handleExtractTopicSeed = (item: RssItem) => {
    const neutralSeed = extractNeutralTopicSeed(item.title);
    setLastExtractedSeed(neutralSeed);
    onSeedGenerator(neutralSeed, item.language);
  };

  const handleSubmit = async (e: React.FormEvent, forceDryRun?: boolean) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitResult(null);

    const effectiveDryRun = forceDryRun ?? dryRunSave;

    try {
      const payload = {
        dryRun: effectiveDryRun,
        strictModel: false,
        Content: content,
        Origin: origin,
        HumanOutlet: origin === "Human" ? humanOutlet : "",
        HumanURL: origin === "Human" ? humanURL : "",
        MachineModel: origin === "Machine" ? machineModel : "",
        MachinePrompt: origin === "Machine" ? machinePrompt : "",
        ISOLanguage: isoLanguage,
        IsFake: isFake,
        Category: category,
        LabelSource: labelSource,
        License: license,
        LicenseURL: licenseUrl,
        Attribution: attribution,
        PublicDisplayAllowed: publicDisplayAllowed,
        IngestedVia: "web-v2-manual",
      };

      const res = await fetch("/api/fragments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        dryRun?: boolean;
        fragment_id?: string;
        warnings?: string[];
        error?: string;
      };

      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Validation failed (HTTP ${res.status})`);
      }

      setSubmitResult({
        ok: true,
        dryRun: data.dryRun,
        fragmentId: data.fragment_id,
        warnings: data.warnings,
        message: data.dryRun
          ? "Schema validated successfully (dry-run — not inserted into MongoDB)."
          : "Fragment validated and saved to realorfake.fragments.",
      });

      if (!data.dryRun) {
        setContent("");
        setHumanURL("");
        setMachinePrompt("");
        setAttribution("");
      }
    } catch (err) {
      setSubmitResult({
        ok: false,
        message: err instanceof Error ? err.message : "Submission failed",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const humanWithoutOpenLicense =
    origin === "Human" && !isOpenLicenseValue(license);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 6 Columns: Manual Fragment Entry Form */}
      <section className="lg:col-span-6 rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <FilePlus2 className="h-4 w-4 text-orange-400" />
              Manual Fragment Ingestion
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Mirrors <code className="font-mono text-zinc-300">roguegpt/core.py</code> schema
              validation with license &amp; public-display compliance
            </p>
          </div>
          <span className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-[10px] text-zinc-400">
            IngestedVia: web-v2-manual
          </span>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {/* Origin Switcher */}
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-2">Origin</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleOriginSwitch("Human")}
                className={`flex items-center justify-center gap-2 rounded-lg border py-2.5 text-xs font-medium transition ${
                  origin === "Human"
                    ? "border-sky-500/70 bg-sky-500/15 text-sky-100"
                    : "border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700"
                }`}
              >
                <User className="h-3.5 w-3.5" />
                Human Editorial
              </button>
              <button
                type="button"
                onClick={() => handleOriginSwitch("Machine")}
                className={`flex items-center justify-center gap-2 rounded-lg border py-2.5 text-xs font-medium transition ${
                  origin === "Machine"
                    ? "border-orange-500/70 bg-orange-500/15 text-orange-100"
                    : "border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700"
                }`}
              >
                <Bot className="h-3.5 w-3.5" />
                Machine (LLM)
              </button>
            </div>
          </div>

          {/* Content */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="manual-content" className="text-xs font-medium text-zinc-300">
                Content <span className="text-rose-400">*</span>
              </label>
              <span className="font-mono text-[10px] text-zinc-500">
                {content.trim().length} chars
              </span>
            </div>
            <textarea
              id="manual-content"
              rows={5}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Paste open-licensed excerpt — or click 'Load to Form' on any verified Creative Commons item on the right…"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none leading-relaxed"
            />
          </div>

          {/* Conditional Human vs Machine fields */}
          {origin === "Human" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="human-outlet"
                  className="block text-xs font-medium text-zinc-300 mb-1"
                >
                  HumanOutlet <span className="text-rose-400">*</span>
                </label>
                <input
                  id="human-outlet"
                  type="text"
                  required
                  value={humanOutlet}
                  onChange={(e) => setHumanOutlet(e.target.value)}
                  placeholder="e.g. Global Voices, netzpolitik.org, Civio"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="human-url"
                  className="block text-xs font-medium text-zinc-300 mb-1"
                >
                  HumanURL <span className="text-zinc-500">(recommended)</span>
                </label>
                <input
                  id="human-url"
                  type="url"
                  value={humanURL}
                  onChange={(e) => setHumanURL(e.target.value)}
                  placeholder="https://…"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="machine-model"
                  className="block text-xs font-medium text-zinc-300 mb-1"
                >
                  MachineModel <span className="text-rose-400">*</span>
                </label>
                <select
                  id="machine-model"
                  value={machineModel}
                  onChange={(e) => setMachineModel(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 focus:border-orange-500 focus:outline-none"
                >
                  {config.GeneratorModel.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="machine-prompt"
                  className="block text-xs font-medium text-zinc-300 mb-1"
                >
                  MachinePrompt{" "}
                  <span className="text-zinc-500">(recommended for reproducibility)</span>
                </label>
                <textarea
                  id="machine-prompt"
                  rows={2}
                  value={machinePrompt}
                  onChange={(e) => setMachinePrompt(e.target.value)}
                  placeholder="Exact prompt used to generate this fragment…"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* License, Attribution & PublicDisplayAllowed Box */}
          <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                <Scale className="h-3.5 w-3.5 text-emerald-400" />
                Copyright &amp; Open-License Provenance
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                  publicDisplayAllowed
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border-amber-500/40 bg-amber-500/15 text-amber-200"
                }`}
              >
                {publicDisplayAllowed ? (
                  <>
                    <ShieldCheck className="h-3 w-3" />
                    Public-Safe
                  </>
                ) : (
                  <>
                    <Lock className="h-3 w-3" />
                    Internal Research Only
                  </>
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="fragment-license"
                  className="block text-[11px] font-medium text-zinc-400 mb-1"
                >
                  License
                </label>
                <select
                  id="fragment-license"
                  value={license}
                  onChange={(e) => handleLicenseChange(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
                >
                  {LICENSE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="fragment-license-url"
                  className="block text-[11px] font-medium text-zinc-400 mb-1"
                >
                  LicenseURL
                </label>
                <input
                  id="fragment-license-url"
                  type="url"
                  value={licenseUrl}
                  onChange={(e) => setLicenseUrl(e.target.value)}
                  placeholder="https://creativecommons.org/licenses/by/4.0/"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="fragment-attribution"
                className="block text-[11px] font-medium text-zinc-400 mb-1"
              >
                Attribution <span className="text-zinc-500">(required for CC BY display)</span>
              </label>
              <input
                id="fragment-attribution"
                type="text"
                value={attribution}
                onChange={(e) => setAttribution(e.target.value)}
                placeholder="e.g. Author / Global Voices (CC BY 3.0)"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <label className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800/90 bg-zinc-900/50 px-3 py-2 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-zinc-200">
                  PublicDisplayAllowed (JudgeGPT Public Quiz)
                </div>
                <div className="text-[11px] text-zinc-500">
                  Enabled automatically only for verified CC BY / CC0 / Public Domain or Synthetic items
                </div>
              </div>
              <input
                type="checkbox"
                checked={publicDisplayAllowed}
                onChange={(e) => setPublicDisplayAllowed(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>

            {humanWithoutOpenLicense && (
              <div className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200 flex items-start gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>
                  Human fragment without a verified open license defaults to{" "}
                  <code className="font-mono">PublicDisplayAllowed=false</code> (internal research
                  only, excluded from public JudgeGPT display).
                </span>
              </div>
            )}
          </div>

          {/* Language, Category, LabelSource */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                ISOLanguage
              </label>
              <select
                value={isoLanguage}
                onChange={(e) =>
                  setIsoLanguage(e.target.value as "en" | "de" | "fr" | "es")
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-xs text-zinc-100 focus:border-orange-500 focus:outline-none"
              >
                <option value="en">en (English)</option>
                <option value="de">de (Deutsch)</option>
                <option value="fr">fr (Français)</option>
                <option value="es">es (Español)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FragmentCategory)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100 capitalize focus:border-orange-500 focus:outline-none"
              >
                {FRAGMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                LabelSource
              </label>
              <select
                value={labelSource}
                onChange={(e) => setLabelSource(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-xs text-zinc-100 focus:border-orange-500 focus:outline-none"
              >
                {LABEL_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Veracity & Dry-Run */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2">
              <span className="text-xs text-zinc-300">Veracity (IsFake)</span>
              <button
                type="button"
                onClick={() => setIsFake((v) => !v)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold border ${
                  isFake
                    ? "border-rose-500/60 bg-rose-500/15 text-rose-200"
                    : "border-emerald-500/60 bg-emerald-500/15 text-emerald-200"
                }`}
              >
                {isFake ? "Fake" : "Legitimate"}
              </button>
            </div>

            <label className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2 cursor-pointer">
              <span className="text-xs text-zinc-300 flex items-center gap-1.5">
                <FlaskConical className="h-3.5 w-3.5 text-amber-400" />
                Dry-run validation
              </span>
              <input
                type="checkbox"
                checked={dryRunSave}
                onChange={(e) => setDryRunSave(e.target.checked)}
                className="h-4 w-4 accent-orange-500"
              />
            </label>
          </div>

          {/* Result banner */}
          {submitResult && (
            <div
              className={`rounded-lg border p-3 text-xs space-y-1.5 ${
                submitResult.ok
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-200"
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                {submitResult.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                )}
                <span>{submitResult.message}</span>
              </div>
              {submitResult.fragmentId && (
                <div className="font-mono text-[11px] opacity-80">
                  FragmentID: {submitResult.fragmentId}
                </div>
              )}
              {submitResult.warnings && submitResult.warnings.length > 0 && (
                <ul className="list-disc pl-5 text-amber-200 text-[11px]">
                  {submitResult.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting || !content.trim()}
              onClick={(e) => void handleSubmit(e, true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-600 hover:bg-zinc-800 disabled:opacity-40"
            >
              <FlaskConical className="h-3.5 w-3.5 text-amber-400" />
              Validate Schema (Dry-Run)
            </button>
            <button
              type="submit"
              disabled={submitting || !content.trim()}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-orange-400 disabled:opacity-40 transition"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Database className="h-3.5 w-3.5" />
              )}
              {dryRunSave ? "Validate Only (Dry-Run)" : "Save Fragment to MongoDB"}
            </button>
          </div>
        </form>
      </section>

      {/* Right 6 Columns: Verified Open-License RSS Feed Previewer */}
      <section className="lg:col-span-6 rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Rss className="h-4 w-4 text-emerald-400" />
              Verified Open-License RSS Feeds
              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                100% CC-Licensed
              </span>
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              10 live Creative Commons feeds (EN/DE/FR/ES) — auto-populate Attribution or extract
              factual 5–8 word Topic Seeds
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadRss(activeSource)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-700 hover:text-white shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${rssLoading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {/* Open-License Source Pills */}
        <div className="flex flex-wrap gap-2">
          {RSS_FEED_SOURCES.map((src) => {
            const active = activeSource === src.id;
            return (
              <button
                key={src.id}
                type="button"
                onClick={() => setActiveSource(src.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? "border-emerald-500/80 bg-emerald-500/15 text-white shadow-sm"
                    : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700 hover:text-white"
                }`}
              >
                <Newspaper className="h-3.5 w-3.5 text-emerald-400/90 shrink-0" />
                <span>{src.name}</span>
                <span className="rounded bg-zinc-800 px-1 py-0.5 font-mono text-[10px] uppercase text-zinc-300">
                  {src.language}
                </span>
                <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-emerald-300">
                  {src.license}
                </span>
              </button>
            );
          })}
        </div>

        {/* Feed metadata & license strip */}
        {rssMeta && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 text-[11px] text-zinc-300">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-medium text-white">
                {rssMeta.name}
                {!rssMeta.name.includes(`(${rssMeta.language.toUpperCase()})`)
                  ? ` (${rssMeta.language.toUpperCase()})`
                  : ""}
              </span>
              <a
                href={rssMeta.licenseUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-emerald-500/50 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
              >
                <ShieldCheck className="h-3 w-3" />
                {rssMeta.license}
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
              <span className="font-mono text-zinc-400">· {rssItems.length} items</span>
            </div>
            {rssFetchedAt && (
              <span className="font-mono text-zinc-500">
                Fetched {rssFetchedAt.slice(11, 19)} UTC
              </span>
            )}
          </div>
        )}

        {lastExtractedSeed && (
          <div className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-3 py-2 text-[11px] text-orange-200 flex items-center justify-between gap-2">
            <span>
              Last neutral topic seed sent to Studio:{" "}
              <strong className="font-mono text-white">&ldquo;{lastExtractedSeed}&rdquo;</strong>
            </span>
          </div>
        )}

        {/* RSS Feed Error */}
        {rssError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{rssError}</span>
          </div>
        )}

        {/* RSS Feed List */}
        <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
          {rssLoading ? (
            <div className="py-12 text-center text-xs text-zinc-500 flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
              Fetching verified open-license RSS feed…
            </div>
          ) : rssItems.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-500">
              No feed items available for this source right now.
            </div>
          ) : (
            rssItems.map((item) => {
              const previewSeed = extractNeutralTopicSeed(item.title);
              return (
                <article
                  key={item.id}
                  className="rounded-lg border border-zinc-800/90 bg-zinc-950/70 p-3.5 space-y-2 hover:border-zinc-700 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href={item.licenseUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-500/45 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                        >
                          <ShieldCheck className="h-2.5 w-2.5" />
                          {item.license}
                        </a>
                        {item.author && (
                          <span className="text-[10px] text-zinc-400 truncate max-w-[200px]">
                            by {item.author}
                          </span>
                        )}
                      </div>
                      <h3 className="text-xs font-semibold text-zinc-100 leading-snug">
                        {item.title}
                      </h3>
                    </div>
                    {item.link && (
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noreferrer"
                        className="text-zinc-500 hover:text-sky-400 shrink-0 mt-0.5"
                        title="Open original open-licensed article"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>

                  {item.summary && (
                    <p className="text-[11px] text-zinc-400 leading-relaxed line-clamp-2">
                      {item.summary}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-800/60">
                    <span
                      className="font-mono text-[10px] text-zinc-500 truncate max-w-[220px]"
                      title={`Neutral seed preview: ${previewSeed}`}
                    >
                      Seed: <span className="text-zinc-400">{previewSeed}</span>
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => populateFormFromRss(item)}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20"
                      >
                        Load to Form
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExtractTopicSeed(item)}
                        title={`Send neutral 5–8 word factual topic seed only: "${previewSeed}"`}
                        className="inline-flex items-center gap-1 rounded-md border border-orange-500/40 bg-orange-500/15 px-2 py-1 text-[11px] font-medium text-orange-200 hover:bg-orange-500/25"
                      >
                        <Sparkles className="h-3 w-3" />
                        Extract Topic Seed → Studio
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
