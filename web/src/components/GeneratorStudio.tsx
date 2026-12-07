"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  Eye,
  FlaskConical,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  Server,
  Sparkles,
  Tag,
  Terminal,
} from "lucide-react";
import {
  FRAGMENT_CATEGORIES,
  LABEL_SOURCES,
  PROVIDER_PRESETS,
  type FragmentCategory,
  type PromptEngineConfig,
  type ProviderPresetId,
} from "@/lib/types";

interface GeneratorStudioProps {
  config: PromptEngineConfig;
  injectedSeed?: { text: string; languageCode?: string; nonce: number } | null;
}

interface CombinationItem {
  id: string;
  language: string;
  isoLanguage: string;
  style: string;
  format: string;
  seedPhrase: string;
  prompt: string;
}

interface GeneratedResult {
  combination: CombinationItem;
  content: string;
  dryRun: boolean;
  reason?: string;
  latencyMs: number;
  model: string;
  savedId?: string;
  saving?: boolean;
  saveError?: string;
  error?: string;
}

const ISO_TO_LANGUAGE_NAME: Record<string, string> = {
  en: "English",
  de: "German",
  fr: "French",
  es: "Spanish",
};

const DEFAULT_SEEDS = [
  "European Parliament approves emergency AI provenance watermark mandate",
  "Quantum computing breakthrough claimed by Zurich research consortium",
].join("\n");

export default function GeneratorStudio({ config, injectedSeed }: GeneratorStudioProps) {
  const languageNames = useMemo(
    () => Object.keys(config.Components.Language),
    [config]
  );

  // Combinatorial state
  const [selectedLanguage, setSelectedLanguage] = useState<string>(languageNames[0] || "English");
  const availableStyles = useMemo(
    () => config.Components.Language[selectedLanguage]?.Style ?? [],
    [config, selectedLanguage]
  );
  const isoLanguage =
    config.Components.Language[selectedLanguage]?.ISOLanguage?.[0] ?? "en";

  const [selectedStyles, setSelectedStyles] = useState<string[]>(() =>
    (config.Components.Language[languageNames[0] || "English"]?.Style ?? []).slice(0, 3)
  );
  const [selectedFormats, setSelectedFormats] = useState<string[]>(() =>
    config.Components.Format.slice(0, 2)
  );
  const [seedText, setSeedText] = useState<string>(DEFAULT_SEEDS);
  const [promptTemplate, setPromptTemplate] = useState<string>(config.PromptTemplate);

  // Provider & model state
  const [providerId, setProviderId] = useState<ProviderPresetId>("azure-foundry");
  const [baseUrl, setBaseUrl] = useState<string>(PROVIDER_PRESETS[0].defaultBaseUrl);
  const [apiVersion, setApiVersion] = useState<string>(PROVIDER_PRESETS[0].defaultApiVersion);
  const [apiKey, setApiKey] = useState<string>("");
  const [modelSearch, setModelSearch] = useState<string>("");
  const [selectedModel, setSelectedModel] = useState<string>("openai_gpt-4.1");
  const [deploymentName, setDeploymentName] = useState<string>("");
  const [temperature, setTemperature] = useState<number>(0.7);

  // Provenance & metadata
  const [isFake, setIsFake] = useState<boolean>(true);
  const [category, setCategory] = useState<FragmentCategory>("tech");
  const [labelSource, setLabelSource] = useState<string>("synthetic-llm-generation");
  const [activeUntil, setActiveUntil] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });

  // Execution modes
  const [dryRunMode, setDryRunMode] = useState<boolean>(true);
  const [autoSave, setAutoSave] = useState<boolean>(false);
  const [running, setRunning] = useState<boolean>(false);
  const [progressIndex, setProgressIndex] = useState<number>(0);
  const [results, setResults] = useState<GeneratedResult[]>([]);
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);

  // Handle language change -> reset styles to first 3 of that language
  const handleLanguageSelect = (langName: string) => {
    setSelectedLanguage(langName);
    const nextStyles = config.Components.Language[langName]?.Style ?? [];
    setSelectedStyles(nextStyles.slice(0, 3));
  };

  // Handle injected seed from RSS / Corpus Explorer
  useEffect(() => {
    if (!injectedSeed?.text) return;
    if (injectedSeed.languageCode) {
      const targetLang = ISO_TO_LANGUAGE_NAME[injectedSeed.languageCode];
      if (targetLang && config.Components.Language[targetLang]) {
        setSelectedLanguage(targetLang);
        const styles = config.Components.Language[targetLang].Style ?? [];
        setSelectedStyles(styles.slice(0, 3));
      }
    }
    setSeedText((prev) => {
      const lines = prev
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.includes(injectedSeed.text.trim())) return prev;
      return [injectedSeed.text.trim(), ...lines].join("\n");
    });
  }, [injectedSeed, config]);

  const handleProviderChange = (presetId: ProviderPresetId) => {
    setProviderId(presetId);
    const preset = PROVIDER_PRESETS.find((p) => p.id === presetId);
    if (preset) {
      setBaseUrl(preset.defaultBaseUrl);
      setApiVersion(preset.defaultApiVersion);
    }
  };

  const seedLines = useMemo(
    () =>
      seedText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    [seedText]
  );

  const combinations = useMemo<CombinationItem[]>(() => {
    const out: CombinationItem[] = [];
    for (const seedPhrase of seedLines) {
      for (const style of selectedStyles) {
        for (const format of selectedFormats) {
          const prompt = promptTemplate
            .replaceAll("[[Format]]", format)
            .replaceAll("[[SeedPhrase]]", seedPhrase)
            .replaceAll("[[Language]]", selectedLanguage)
            .replaceAll("[[Style]]", style)
            .replaceAll("[[ISOLanguage]]", isoLanguage);
          out.push({
            id: `${isoLanguage}-${style}-${format}-${seedPhrase.slice(0, 20)}-${out.length}`,
            language: selectedLanguage,
            isoLanguage,
            style,
            format,
            seedPhrase,
            prompt,
          });
        }
      }
    }
    return out;
  }, [seedLines, selectedStyles, selectedFormats, promptTemplate, selectedLanguage, isoLanguage]);

  const previewCombination = combinations[0] ?? null;

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return config.GeneratorModel;
    return config.GeneratorModel.filter((m) => m.toLowerCase().includes(q));
  }, [config.GeneratorModel, modelSearch]);

  const activePreset =
    PROVIDER_PRESETS.find((p) => p.id === providerId) ?? PROVIDER_PRESETS[0];

  const toggleStyle = (style: string) => {
    setSelectedStyles((prev) =>
      prev.includes(style) ? prev.filter((s) => s !== style) : [...prev, style]
    );
  };

  const toggleFormat = (fmt: string) => {
    setSelectedFormats((prev) =>
      prev.includes(fmt) ? prev.filter((f) => f !== fmt) : [...prev, fmt]
    );
  };

  const saveSingleResult = async (index: number, item: GeneratedResult) => {
    setResults((prev) =>
      prev.map((r, idx) =>
        idx === index ? { ...r, saving: true, saveError: undefined } : r
      )
    );

    try {
      const res = await fetch("/api/fragments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dryRun: false,
          strictModel: false,
          Content: item.content,
          Origin: "Machine",
          MachineModel: item.model,
          MachinePrompt: item.combination.prompt,
          ISOLanguage: item.combination.isoLanguage,
          Language: item.combination.language,
          Style: item.combination.style,
          Format: item.combination.format,
          SeedPhrase: item.combination.seedPhrase,
          IsFake: isFake,
          Category: category,
          LabelSource: labelSource,
          ActiveUntil: activeUntil || undefined,
          IngestedVia: "web-v2-studio",
          License: "Synthetic / CC0 1.0",
          LicenseURL: "https://creativecommons.org/publicdomain/zero/1.0/",
          PublicDisplayAllowed: true,
          SamplingParams: { temperature, max_tokens: 450 },
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        fragment_id?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setResults((prev) =>
        prev.map((r, idx) =>
          idx === index ? { ...r, saving: false, savedId: data.fragment_id } : r
        )
      );
    } catch (err) {
      setResults((prev) =>
        prev.map((r, idx) =>
          idx === index
            ? {
                ...r,
                saving: false,
                saveError: err instanceof Error ? err.message : "Failed to save",
              }
            : r
        )
      );
    }
  };

  const runBatch = async (limitCount?: number) => {
    if (combinations.length === 0 || running) return;
    const queue = limitCount ? combinations.slice(0, limitCount) : combinations;
    setRunning(true);
    setProgressIndex(0);
    setResults([]);

    for (let i = 0; i < queue.length; i++) {
      const combo = queue[i];
      setProgressIndex(i + 1);
      try {
        const res = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: combo.prompt,
            provider: providerId,
            apiType: activePreset.apiType,
            baseUrl,
            apiKey,
            apiVersion,
            model: selectedModel,
            deploymentName: deploymentName.trim() || undefined,
            dryRun: dryRunMode,
            samplingParams: { temperature, max_tokens: 450 },
            metadata: {
              language: combo.language,
              isoLanguage: combo.isoLanguage,
              style: combo.style,
              format: combo.format,
              seedPhrase: combo.seedPhrase,
              isFake,
              category,
            },
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          content?: string;
          dryRun?: boolean;
          reason?: string;
          latencyMs?: number;
          error?: string;
        };

        if (!res.ok || !data.ok) {
          setResults((prev) => [
            ...prev,
            {
              combination: combo,
              content: "",
              dryRun: dryRunMode,
              latencyMs: data.latencyMs ?? 0,
              model: selectedModel,
              error: data.error || `HTTP ${res.status}`,
            },
          ]);
          continue;
        }

        const nextResult: GeneratedResult = {
          combination: combo,
          content: data.content || "",
          dryRun: Boolean(data.dryRun),
          reason: data.reason,
          latencyMs: data.latencyMs ?? 0,
          model: selectedModel,
        };

        // Never auto-save dry-run previews to production MongoDB
        if (autoSave && !nextResult.dryRun && nextResult.content) {
          const saveRes = await fetch("/api/fragments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              dryRun: false,
              strictModel: false,
              Content: nextResult.content,
              Origin: "Machine",
              MachineModel: selectedModel,
              MachinePrompt: combo.prompt,
              ISOLanguage: combo.isoLanguage,
              Language: combo.language,
              Style: combo.style,
              Format: combo.format,
              SeedPhrase: combo.seedPhrase,
              IsFake: isFake,
              Category: category,
              LabelSource: labelSource,
              ActiveUntil: activeUntil || undefined,
              IngestedVia: "web-v2-studio",
              License: "Synthetic / CC0 1.0",
              LicenseURL: "https://creativecommons.org/publicdomain/zero/1.0/",
              PublicDisplayAllowed: true,
              SamplingParams: { temperature, max_tokens: 450 },
            }),
          });
          const saveData = (await saveRes.json()) as {
            ok?: boolean;
            fragment_id?: string;
            error?: string;
          };
          if (saveRes.ok && saveData.ok) {
            nextResult.savedId = saveData.fragment_id;
          } else {
            nextResult.saveError = saveData.error || "Auto-save failed";
          }
        }

        setResults((prev) => [...prev, nextResult]);
      } catch (err) {
        setResults((prev) => [
          ...prev,
          {
            combination: combo,
            content: "",
            dryRun: dryRunMode,
            latencyMs: 0,
            model: selectedModel,
            error: err instanceof Error ? err.message : "Network error",
          },
        ]);
      }
    }

    setRunning(false);
  };

  const copyPreviewPrompt = async () => {
    if (!previewCombination) return;
    try {
      await navigator.clipboard.writeText(previewCombination.prompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      // Clipboard may be unavailable in headless contexts
    }
  };

  const missingParts: string[] = [];
  if (selectedStyles.length === 0) missingParts.push("Style");
  if (selectedFormats.length === 0) missingParts.push("Format");
  if (seedLines.length === 0) missingParts.push("SeedPhrase");

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 Columns: Combinatorial Builder & Prompt Engineering */}
      <div className="lg:col-span-7 space-y-5">
        {/* Combinatorial Matrix Card */}
        <section className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Layers className="h-4 w-4 text-orange-400" />
                Combinatorial Stimulus Matrix
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Powered by <code className="font-mono text-zinc-300">prompt_engine.json</code> · 4
                languages · 20 journalistic styles · 3 formats
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-orange-500/30 bg-orange-500/10 px-3 py-1.5">
              <span className="text-[11px] uppercase tracking-wider text-orange-300">
                Combinations
              </span>
              <span className="text-lg font-semibold font-mono text-white tabular-nums">
                {combinations.length}
              </span>
              <span className="text-[11px] font-mono text-orange-200/80">
                ({seedLines.length}×{selectedStyles.length}×{selectedFormats.length})
              </span>
            </div>
          </div>

          {/* Language Selector */}
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-2">
              1. Target Language <span className="font-mono text-zinc-500">([[Language]])</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {languageNames.map((langName) => {
                const code = config.Components.Language[langName]?.ISOLanguage?.[0] ?? "";
                const active = selectedLanguage === langName;
                return (
                  <button
                    key={langName}
                    type="button"
                    onClick={() => handleLanguageSelect(langName)}
                    className={`rounded-lg border px-3 py-2 text-left transition ${
                      active
                        ? "border-orange-500 bg-orange-500/15 text-white"
                        : "border-zinc-800 bg-zinc-950/70 text-zinc-300 hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium">{langName}</span>
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-300">
                        {code}
                      </span>
                    </div>
                    <div className="mt-1 text-[10px] text-zinc-500">
                      {config.Components.Language[langName]?.Style.length ?? 0} outlet styles
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Style Multi-Select */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-zinc-300">
                2. Journalistic Styles <span className="font-mono text-zinc-500">([[Style]])</span>
              </label>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSelectedStyles(availableStyles)}
                  className="text-orange-400 hover:text-orange-300"
                >
                  Select all ({availableStyles.length})
                </button>
                <span className="text-zinc-700">|</span>
                <button
                  type="button"
                  onClick={() => setSelectedStyles([])}
                  className="text-zinc-400 hover:text-zinc-200"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {availableStyles.map((style) => {
                const active = selectedStyles.includes(style);
                return (
                  <button
                    key={style}
                    type="button"
                    onClick={() => toggleStyle(style)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "border-orange-500/80 bg-orange-500/15 text-orange-100"
                        : "border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        active ? "bg-orange-400" : "bg-zinc-600"
                      }`}
                    />
                    {style}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Format Multi-Select */}
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-2">
              3. Output Formats <span className="font-mono text-zinc-500">([[Format]])</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {config.Components.Format.map((fmt) => {
                const active = selectedFormats.includes(fmt);
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => toggleFormat(fmt)}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium capitalize transition ${
                      active
                        ? "border-orange-500/80 bg-orange-500/15 text-orange-100"
                        : "border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                    }`}
                  >
                    {fmt}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Seed Phrases */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="seed-phrases" className="text-xs font-medium text-zinc-300">
                4. Seed Phrases — 1 per line{" "}
                <span className="font-mono text-zinc-500">([[SeedPhrase]])</span>
              </label>
              <span className="text-[11px] font-mono text-zinc-500">
                {seedLines.length} active {seedLines.length === 1 ? "seed" : "seeds"}
              </span>
            </div>
            <textarea
              id="seed-phrases"
              rows={3}
              value={seedText}
              onChange={(e) => setSeedText(e.target.value)}
              placeholder="Enter one news topic or claim per line…"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none leading-relaxed"
            />
          </div>

          {/* Prompt Template */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="prompt-template" className="text-xs font-medium text-zinc-300">
                5. Prompt Template
              </label>
              <button
                type="button"
                onClick={() => setPromptTemplate(config.PromptTemplate)}
                className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200"
              >
                <RotateCcw className="h-3 w-3" />
                Reset default
              </button>
            </div>
            <textarea
              id="prompt-template"
              rows={2}
              value={promptTemplate}
              onChange={(e) => setPromptTemplate(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs text-zinc-200 focus:border-orange-500 focus:outline-none leading-relaxed"
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px] font-mono text-zinc-500">
              <span>Placeholders:</span>
              {["[[Format]]", "[[SeedPhrase]]", "[[Language]]", "[[Style]]"].map((token) => (
                <span
                  key={token}
                  className="rounded bg-zinc-900 border border-zinc-800 px-1.5 py-0.5 text-orange-300/90"
                >
                  {token}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Live Prompt Preview */}
        <section className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Eye className="h-4 w-4 text-orange-400" />
              Live Prompt Preview
              {combinations.length > 0 && (
                <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-mono text-zinc-300">
                  1 of {combinations.length}
                </span>
              )}
            </h2>
            <button
              type="button"
              onClick={copyPreviewPrompt}
              disabled={!previewCombination}
              className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-zinc-700 hover:text-white disabled:opacity-40"
            >
              {copiedPrompt ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copiedPrompt ? "Copied" : "Copy prompt"}
            </button>
          </div>

          {missingParts.length > 0 ? (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Select at least one value for: {missingParts.join(", ")}. Generation is paused until
              every placeholder is populated.
            </div>
          ) : (
            <>
              <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3.5 font-mono text-xs text-zinc-100 leading-relaxed">
                {previewCombination?.prompt}
              </div>
              {combinations.length > 1 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {combinations.slice(0, 6).map((c, idx) => (
                    <span
                      key={c.id}
                      className="rounded-md border border-zinc-800 bg-zinc-900/70 px-2 py-0.5 text-[10px] font-mono text-zinc-400"
                    >
                      #{idx + 1} {c.isoLanguage} · {c.style} · {c.format}
                    </span>
                  ))}
                  {combinations.length > 6 && (
                    <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-[10px] font-mono text-zinc-500">
                      +{combinations.length - 6} more queued
                    </span>
                  )}
                </div>
              )}
            </>
          )}
        </section>

        {/* Live Generation Output Stream / Results */}
        {results.length > 0 && (
          <section className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-orange-400" />
                Generated Stimuli ({results.length})
              </h2>
              <button
                type="button"
                onClick={() => setResults([])}
                className="text-xs text-zinc-400 hover:text-zinc-200"
              >
                Clear output
              </button>
            </div>

            <div className="space-y-3">
              {results.map((item, idx) => (
                <div
                  key={`${item.combination.id}-${idx}`}
                  className="rounded-lg border border-zinc-800 bg-zinc-950/90 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono">
                      <span className="rounded bg-orange-500/15 px-1.5 py-0.5 text-orange-300 border border-orange-500/25">
                        {item.model}
                      </span>
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-300">
                        {item.combination.isoLanguage.toUpperCase()} · {item.combination.style} ·{" "}
                        {item.combination.format}
                      </span>
                      {item.dryRun && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300 border border-amber-500/30">
                          DRY-RUN PREVIEW
                        </span>
                      )}
                      <span className="text-zinc-500">{item.latencyMs}ms</span>
                    </div>

                    {!item.error && (
                      <div>
                        {item.savedId ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-mono">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Saved ({item.savedId.slice(0, 10)})
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={item.saving}
                            onClick={() => void saveSingleResult(idx, item)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50"
                          >
                            {item.saving ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Database className="h-3 w-3" />
                            )}
                            Save to MongoDB
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {item.error ? (
                    <p className="text-xs text-rose-300">{item.error}</p>
                  ) : (
                    <p className="text-sm text-zinc-100 leading-relaxed whitespace-pre-wrap">
                      {item.content}
                    </p>
                  )}

                  {item.reason && (
                    <p className="text-[11px] text-zinc-500">{item.reason}</p>
                  )}
                  {item.saveError && (
                    <p className="text-[11px] text-rose-400">Save error: {item.saveError}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Right 5 Columns: Provider / Model / Provenance Metadata / Run Controls */}
      <div className="lg:col-span-5 space-y-5">
        {/* Provider & Model Selector */}
        <section className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Server className="h-4 w-4 text-orange-400" />
              Inference Provider &amp; Model
            </h2>
            <span className="text-[11px] font-mono text-zinc-400">
              {config.GeneratorModel.length} models loaded
            </span>
          </div>

          <div className="space-y-2">
            {PROVIDER_PRESETS.map((preset) => {
              const active = providerId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleProviderChange(preset.id)}
                  className={`w-full rounded-lg border p-3 text-left transition ${
                    active
                      ? "border-orange-500 bg-orange-500/10"
                      : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                      {preset.id === "azure-foundry" ? (
                        <Cloud className="h-3.5 w-3.5 text-sky-400" />
                      ) : preset.id === "local" ? (
                        <Terminal className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 text-orange-400" />
                      )}
                      {preset.label}
                    </span>
                    <span className="rounded bg-zinc-900 border border-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                      {preset.badge}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-400">{preset.description}</p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                Endpoint URL
              </label>
              <input
                type="text"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                  API Key <span className="text-zinc-500">(optional if env set)</span>
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={providerId === "local" ? "not-needed" : "Uses env or dry-run"}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                  {providerId === "azure-foundry" ? "API Version" : "Temperature"}
                </label>
                {providerId === "azure-foundry" ? (
                  <input
                    type="text"
                    value={apiVersion}
                    onChange={(e) => setApiVersion(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 focus:border-orange-500 focus:outline-none"
                  />
                ) : (
                  <input
                    type="number"
                    min={0}
                    max={2}
                    step={0.1}
                    value={temperature}
                    onChange={(e) => setTemperature(Number.parseFloat(e.target.value) || 0.7)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 focus:border-orange-500 focus:outline-none"
                  />
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-medium text-zinc-400">
                  MachineModel Registry ({filteredModels.length}/{config.GeneratorModel.length})
                </label>
                <input
                  type="text"
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder="Filter models…"
                  className="w-36 rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-200 placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <select
                aria-label="Select MachineModel"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 focus:border-orange-500 focus:outline-none"
              >
                {filteredModels.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </div>

            {providerId === "azure-foundry" && (
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                  Azure Deployment Override <span className="text-zinc-500">(optional)</span>
                </label>
                <input
                  type="text"
                  value={deploymentName}
                  onChange={(e) => setDeploymentName(e.target.value)}
                  placeholder="Defaults to MachineModel ID if empty"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none"
                />
              </div>
            )}
          </div>
        </section>

        {/* Provenance & Research Metadata */}
        <section className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Tag className="h-4 w-4 text-orange-400" />
            Provenance &amp; Experimental Metadata
          </h2>

          <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2.5">
            <div>
              <div className="text-xs font-medium text-zinc-100">Ground-Truth Veracity (IsFake)</div>
              <div className="text-[11px] text-zinc-500">
                Tags generated stimuli for JudgeGPT evaluation
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsFake((v) => !v)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition ${
                isFake
                  ? "border-rose-500/60 bg-rose-500/15 text-rose-200"
                  : "border-emerald-500/60 bg-emerald-500/15 text-emerald-200"
              }`}
            >
              {isFake ? "IsFake = true" : "IsFake = false"}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FragmentCategory)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100 capitalize focus:border-orange-500 focus:outline-none"
              >
                {FRAGMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                ActiveUntil Window
              </label>
              <input
                type="date"
                value={activeUntil}
                onChange={(e) => setActiveUntil(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 font-mono text-xs text-zinc-100 focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-zinc-400 mb-1">
              LabelSource Provenance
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

          {/* Execution toggles */}
          <div className="space-y-2 pt-1 border-t border-zinc-800/80">
            <label className="flex items-center justify-between cursor-pointer py-1">
              <div>
                <div className="text-xs font-medium text-zinc-200 flex items-center gap-1.5">
                  <FlaskConical className="h-3.5 w-3.5 text-amber-400" />
                  Safe Dry-Run Preview Mode
                </div>
                <div className="text-[11px] text-zinc-500">
                  Simulate output without calling paid APIs or writing to MongoDB
                </div>
              </div>
              <input
                type="checkbox"
                checked={dryRunMode}
                onChange={(e) => setDryRunMode(e.target.checked)}
                className="h-4 w-4 accent-orange-500"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer py-1">
              <div>
                <div className="text-xs font-medium text-zinc-200">
                  Auto-save live generations to MongoDB
                </div>
                <div className="text-[11px] text-zinc-500">
                  Disabled automatically during dry-run previews
                </div>
              </div>
              <input
                type="checkbox"
                checked={autoSave}
                disabled={dryRunMode}
                onChange={(e) => setAutoSave(e.target.checked)}
                className="h-4 w-4 accent-orange-500 disabled:opacity-40"
              />
            </label>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              disabled={running || combinations.length === 0}
              onClick={() => void runBatch(1)}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-xs font-medium text-zinc-100 hover:border-zinc-600 hover:bg-zinc-800 disabled:opacity-40 transition"
            >
              {running ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Eye className="h-3.5 w-3.5 text-orange-400" />
              )}
              Preview First (1)
            </button>

            <button
              type="button"
              disabled={running || combinations.length === 0}
              onClick={() => void runBatch()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-orange-500 px-3 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-orange-400 disabled:opacity-40 transition"
            >
              {running ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Running {progressIndex}/{combinations.length}
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Run Matrix ({combinations.length})
                </>
              )}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
