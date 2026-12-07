import { NextResponse } from "next/server";
import { getValidLanguages, promptEngineConfig } from "@/lib/config";
import { FRAGMENT_CATEGORIES, LABEL_SOURCES, PROVIDER_PRESETS } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ...promptEngineConfig,
    meta: {
      modelCount: promptEngineConfig.GeneratorModel.length,
      languages: getValidLanguages(),
      categories: FRAGMENT_CATEGORIES,
      labelSources: LABEL_SOURCES,
      providerPresets: PROVIDER_PRESETS,
      hasAzureFoundryEnvKey: Boolean(process.env.AZURE_FOUNDRY_API_KEY),
      hasOpenAiEnvKey: Boolean(process.env.OPENAI_API_KEY),
      azureFoundryEndpoint:
        process.env.AZURE_FOUNDRY_ENDPOINT || "https://openclaw-foundry-se.openai.azure.com",
    },
  });
}
