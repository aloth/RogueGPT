import promptEngineRaw from "@/data/prompt_engine.json";
import type { PromptEngineConfig } from "@/lib/types";

export const promptEngineConfig: PromptEngineConfig =
  promptEngineRaw as PromptEngineConfig;

export function getValidModels(): string[] {
  return promptEngineConfig.GeneratorModel;
}

export function getValidLanguages(): string[] {
  const langs = new Set<string>();
  const languageMap = promptEngineConfig.Components?.Language ?? {};
  for (const block of Object.values(languageMap)) {
    for (const code of block.ISOLanguage ?? []) {
      langs.add(code);
    }
  }
  return Array.from(langs).sort();
}

export function getModelFamily(model: string): string {
  const prefix = model.split("_")[0]?.toLowerCase() ?? "other";
  const labels: Record<string, string> = {
    openai: "OpenAI",
    anthropic: "Anthropic",
    google: "Google",
    meta: "Meta",
    mistralai: "Mistral",
    microsoft: "Microsoft",
    deepseek: "DeepSeek",
    qwen: "Qwen",
    zai: "Z.ai",
    moonshot: "Moonshot",
    minimax: "MiniMax",
  };
  return labels[prefix] ?? "Other";
}
