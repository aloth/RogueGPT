export interface LanguageComponentConfig {
  Style: string[];
  ISOLanguage: string[];
}

export interface PromptEngineConfig {
  PromptTemplate: string;
  GeneratorURL: string;
  GeneratorAPIKey: string;
  GeneratorAPIType: string[];
  GeneratorAPIVersion: string[];
  GeneratorModel: string[];
  Components: {
    Language: Record<string, LanguageComponentConfig>;
    Format: string[];
  };
}

export type FragmentOrigin = "Human" | "Machine";

export const FRAGMENT_CATEGORIES = [
  "tech",
  "politics",
  "gaming",
  "business",
  "science",
  "general",
] as const;

export type FragmentCategory = (typeof FRAGMENT_CATEGORIES)[number];

export const LABEL_SOURCES = [
  "human-curated",
  "rss-verified-outlet",
  "synthetic-llm-generation",
  "factcheck-adjudicated",
  "editorial-review",
] as const;

export type LabelSourceOption = (typeof LABEL_SOURCES)[number] | string;

export const LICENSE_OPTIONS = [
  {
    value: "CC BY 4.0",
    label: "CC BY 4.0 (Open — Public-Safe)",
    url: "https://creativecommons.org/licenses/by/4.0/",
    open: true,
  },
  {
    value: "CC BY 3.0",
    label: "CC BY 3.0 (Open — Public-Safe)",
    url: "https://creativecommons.org/licenses/by/3.0/",
    open: true,
  },
  {
    value: "CC BY 3.0 US",
    label: "CC BY 3.0 US (Open — Public-Safe)",
    url: "https://creativecommons.org/licenses/by/3.0/us/",
    open: true,
  },
  {
    value: "CC BY-SA 4.0",
    label: "CC BY-SA 4.0 (Open ShareAlike — Public-Safe)",
    url: "https://creativecommons.org/licenses/by-sa/4.0/",
    open: true,
  },
  {
    value: "CC BY-NC-SA 4.0",
    label: "CC BY-NC-SA 4.0 (Open Non-Commercial — Research Public-Safe)",
    url: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
    open: true,
  },
  {
    value: "CC0 1.0",
    label: "CC0 1.0 Public Domain Dedication",
    url: "https://creativecommons.org/publicdomain/zero/1.0/",
    open: true,
  },
  {
    value: "Public Domain",
    label: "Public Domain (No Rights Reserved)",
    url: "https://creativecommons.org/publicdomain/mark/1.0/",
    open: true,
  },
  {
    value: "Synthetic / CC0 1.0",
    label: "Synthetic / CC0 1.0 (LLM Output)",
    url: "https://creativecommons.org/publicdomain/zero/1.0/",
    open: true,
  },
  {
    value: "All Rights Reserved (Internal Research Only)",
    label: "All Rights Reserved — Internal Research Only",
    url: "",
    open: false,
  },
] as const;

export type ComplianceFilter = "all" | "public-safe" | "legacy-unlicensed";

export interface SamplingParams {
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
}

export interface FragmentDocument {
  FragmentID: string;
  Content: string;
  Origin: FragmentOrigin;
  HumanOutlet: string;
  HumanURL: string;
  MachineModel: string;
  MachinePrompt: string;
  ISOLanguage: string;
  IsFake: boolean;
  CreationDate: string;
  IngestedVia: string;
  Category?: string;
  LabelSource?: string;
  ActiveUntil?: string;
  Language?: string;
  Style?: string;
  Format?: string;
  SeedPhrase?: string;
  SamplingParams?: SamplingParams;
  License?: string;
  LicenseURL?: string;
  Attribution?: string;
  PublicDisplayAllowed?: boolean;
}

export interface CorpusStats {
  total: number;
  humanCount: number;
  machineCount: number;
  fakeCount: number;
  legitCount: number;
  languages: Array<{ code: string; count: number }>;
  topModels: Array<{ model: string; count: number }>;
  ingestedVia: Array<{ source: string; count: number }>;
  recentBatches: Array<{
    date: string;
    total: number;
    human: number;
    machine: number;
    fake: number;
    models: string[];
    sources: string[];
  }>;
  distinctModels: string[];
}

export interface FragmentsResponse {
  fragments: FragmentDocument[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  stats?: CorpusStats;
}

export type ProviderPresetId = "azure-foundry" | "openai" | "local";

export interface ProviderPreset {
  id: ProviderPresetId;
  label: string;
  badge: string;
  apiType: "AzureOpenAI" | "OpenAI";
  defaultBaseUrl: string;
  defaultApiVersion: string;
  description: string;
  resourceMeta?: string;
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: "azure-foundry",
    label: "Azure AI Foundry",
    badge: "openclaw-foundry-se",
    apiType: "AzureOpenAI",
    defaultBaseUrl: "https://openclaw-foundry-se.openai.azure.com",
    defaultApiVersion: "2024-10-21",
    description: "First-class Azure AI Foundry endpoint (rg-openclaw-ai · swedencentral)",
    resourceMeta: "openclaw-foundry-se · rg-openclaw-ai · swedencentral",
  },
  {
    id: "openai",
    label: "OpenAI API",
    badge: "api.openai.com",
    apiType: "OpenAI",
    defaultBaseUrl: "https://api.openai.com/v1",
    defaultApiVersion: "n/a",
    description: "Standard OpenAI or OpenAI-compatible cloud endpoint",
  },
  {
    id: "local",
    label: "Local / LM Studio / Ollama",
    badge: "localhost:1234",
    apiType: "OpenAI",
    defaultBaseUrl: "http://localhost:1234/v1",
    defaultApiVersion: "n/a",
    description: "Local OpenAI-compatible server (LM Studio, Ollama, vLLM)",
  },
];

export interface RssFeedSource {
  id: string;
  name: string;
  language: "en" | "de" | "fr" | "es";
  country: string;
  category: FragmentCategory;
  url: string;
  outletStyle: string;
  license: string;
  licenseUrl: string;
  attribution: string;
  publicDisplayAllowed: true;
}

export interface RssItem {
  id: string;
  title: string;
  summary: string;
  link: string;
  pubDate: string;
  sourceId: string;
  sourceName: string;
  language: "en" | "de" | "fr" | "es";
  category: FragmentCategory;
  outletStyle: string;
  author?: string;
  license: string;
  licenseUrl: string;
  attribution: string;
  publicDisplayAllowed: true;
}
