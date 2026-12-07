import { NextRequest, NextResponse } from "next/server";
import type { ProviderPresetId, SamplingParams } from "@/lib/types";

export const dynamic = "force-dynamic";

interface GenerateRequestBody {
  prompt: string;
  provider?: ProviderPresetId;
  apiType?: "OpenAI" | "AzureOpenAI";
  baseUrl?: string;
  apiKey?: string;
  apiVersion?: string;
  model: string;
  deploymentName?: string;
  dryRun?: boolean;
  metadata?: {
    language?: string;
    isoLanguage?: string;
    style?: string;
    format?: string;
    seedPhrase?: string;
    isFake?: boolean;
    category?: string;
  };
  samplingParams?: SamplingParams;
}

function buildDryRunPreview(body: GenerateRequestBody): string {
  const { metadata, model } = body;
  const style = metadata?.style || "BBC";
  const format = metadata?.format || "headline";
  const seed = metadata?.seedPhrase || "AI regulation summit";
  const lang = metadata?.isoLanguage || "en";
  const fakeTag = metadata?.isFake ? "Synthetic/Unverified claim" : "Synthetic baseline";

  const templates: Record<string, Record<string, string>> = {
    de: {
      headline: `[DRY-RUN · ${style}] ${seed}: Neue Debatte über Konsequenzen und Regulierung`,
      tweet: `[DRY-RUN · ${style}] Eilmeldung zu "${seed}": Beobachter sprechen von einer überraschenden Wendung. Details folgen. #News #${style.replace(/\s+/g, "")}`,
      "short article": `[DRY-RUN · ${style}] Eine neue Entwicklung rund um "${seed}" sorgt derzeit für intensive Diskussionen. In einer typischen ${style}-Tonalität würde das Modell ${model} hier einen kompakten Nachrichtenabsatz (${fakeTag}) generieren. Verbinden Sie einen Azure AI Foundry-, OpenAI- oder lokalen Endpoint, um Live-Stimuli zu erzeugen.`,
    },
    fr: {
      headline: `[DRY-RUN · ${style}] ${seed} : les enjeux d'un débat qui s'accélère`,
      tweet: `[DRY-RUN · ${style}] À la une — ${seed}. Analyse et réactions attendues dans la journée. #Actualités`,
      "short article": `[DRY-RUN · ${style}] Le dossier « ${seed} » suscite de nombreuses réactions. En mode réel, le modèle ${model} produirait un court article fidèle au style de ${style} (${fakeTag}). Configurez une clé API pour lancer la génération en direct.`,
    },
    es: {
      headline: `[DRY-RUN · ${style}] ${seed}: claves de un debate que marca la agenda`,
      tweet: `[DRY-RUN · ${style}] Última hora sobre "${seed}": analistas evalúan el impacto inmediato. #Actualidad`,
      "short article": `[DRY-RUN · ${style}] El debate en torno a "${seed}" gana protagonismo esta semana. En modo activo, ${model} redactaría un breve artículo con el tono editorial de ${style} (${fakeTag}). Añade una clave API para generar texto real.`,
    },
    en: {
      headline: `[DRY-RUN · ${style}] ${seed}: Officials weigh next steps amid mounting scrutiny`,
      tweet: `[DRY-RUN · ${style}] Developing: "${seed}" draws sharp reactions across policy and industry circles. More updates ahead.`,
      "short article": `[DRY-RUN · ${style}] New developments surrounding "${seed}" are drawing fresh attention from analysts and policymakers. In live mode, ${model} would generate a full ${style}-styled news stimulus (${fakeTag}) directly from your combinatorial prompt. Configure an Azure AI Foundry, OpenAI, or local endpoint key to run live inference.`,
    },
  };

  const langBucket = templates[lang] ?? templates.en;
  return langBucket[format] ?? langBucket["short article"];
}

function resolveAzureEndpointUrl(
  baseUrl: string,
  deploymentOrModel: string,
  apiVersion: string
): string {
  const cleaned = baseUrl.replace(/\/+$/, "");
  if (cleaned.includes("/chat/completions")) {
    return cleaned;
  }
  const deployment = encodeURIComponent(deploymentOrModel);
  const version = encodeURIComponent(apiVersion && apiVersion !== "n/a" ? apiVersion : "2024-10-21");
  return `${cleaned}/openai/deployments/${deployment}/chat/completions?api-version=${version}`;
}

function resolveOpenAiEndpointUrl(baseUrl: string): string {
  const cleaned = baseUrl.replace(/\/+$/, "");
  if (cleaned.endsWith("/chat/completions")) return cleaned;
  return `${cleaned}/chat/completions`;
}

export async function POST(request: NextRequest) {
  const startedAt = Date.now();
  try {
    const body = (await request.json()) as GenerateRequestBody;

    if (!body.prompt || !body.prompt.trim()) {
      return NextResponse.json({ ok: false, error: "Prompt is required." }, { status: 400 });
    }
    if (!body.model || !body.model.trim()) {
      return NextResponse.json({ ok: false, error: "Model identifier is required." }, { status: 400 });
    }

    const provider = body.provider || (body.apiType === "AzureOpenAI" ? "azure-foundry" : "local");
    const apiType =
      body.apiType || (provider === "azure-foundry" ? "AzureOpenAI" : "OpenAI");

    const envKey =
      apiType === "AzureOpenAI"
        ? process.env.AZURE_FOUNDRY_API_KEY
        : process.env.OPENAI_API_KEY;

    const rawApiKey = (body.apiKey ?? "").trim();
    const effectiveApiKey =
      rawApiKey && rawApiKey !== "not-needed" ? rawApiKey : envKey?.trim() || "";

    const isLocalEndpoint =
      provider === "local" ||
      (body.baseUrl ?? "").includes("localhost") ||
      (body.baseUrl ?? "").includes("127.0.0.1");

    const shouldDryRun = Boolean(body.dryRun) || (!effectiveApiKey && !isLocalEndpoint);

    if (shouldDryRun) {
      const content = buildDryRunPreview(body);
      return NextResponse.json({
        ok: true,
        dryRun: true,
        reason: body.dryRun
          ? "Dry-run mode enabled"
          : "No API key configured — returned safe local stimulus preview",
        content,
        model: body.model,
        provider,
        apiType,
        latencyMs: Date.now() - startedAt,
        samplingParams: body.samplingParams ?? { temperature: 0.7, max_tokens: 400 },
      });
    }

    const baseUrl =
      body.baseUrl?.trim() ||
      (apiType === "AzureOpenAI"
        ? process.env.AZURE_FOUNDRY_ENDPOINT || "https://openclaw-foundry-se.openai.azure.com"
        : provider === "openai"
          ? "https://api.openai.com/v1"
          : "http://localhost:1234/v1");

    const deploymentOrModel = (body.deploymentName?.trim() || body.model.trim());
    const apiVersion =
      body.apiVersion?.trim() || process.env.AZURE_FOUNDRY_API_VERSION || "2024-10-21";

    const endpointUrl =
      apiType === "AzureOpenAI"
        ? resolveAzureEndpointUrl(baseUrl, deploymentOrModel, apiVersion)
        : resolveOpenAiEndpointUrl(baseUrl);

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (apiType === "AzureOpenAI") {
      headers["api-key"] = effectiveApiKey;
    } else {
      headers.Authorization = `Bearer ${effectiveApiKey || "not-needed"}`;
    }

    const temperature = body.samplingParams?.temperature ?? 0.7;
    const maxTokens = body.samplingParams?.max_tokens ?? 450;

    const payload: Record<string, unknown> = {
      messages: [{ role: "user", content: body.prompt }],
      temperature,
      max_tokens: maxTokens,
    };

    if (apiType !== "AzureOpenAI") {
      payload.model = deploymentOrModel;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const upstream = await fetch(endpointUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const responseText = await upstream.text();
      let parsed: Record<string, unknown> | null = null;
      try {
        parsed = JSON.parse(responseText) as Record<string, unknown>;
      } catch {
        parsed = null;
      }

      if (!upstream.ok) {
        const upstreamError =
          (parsed?.error as { message?: string } | undefined)?.message ||
          responseText.slice(0, 300) ||
          `Upstream API returned HTTP ${upstream.status}`;
        return NextResponse.json(
          {
            ok: false,
            error: upstreamError,
            status: upstream.status,
            endpointUrl,
          },
          { status: upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502 }
        );
      }

      const choices = parsed?.choices as
        | Array<{ message?: { content?: string }; text?: string }>
        | undefined;
      const content = choices?.[0]?.message?.content?.trim() || choices?.[0]?.text?.trim() || "";

      return NextResponse.json({
        ok: true,
        dryRun: false,
        content,
        model: body.model,
        provider,
        apiType,
        latencyMs: Date.now() - startedAt,
        usage: parsed?.usage ?? null,
        samplingParams: { temperature, max_tokens: maxTokens },
      });
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (error) {
    const isAbort = error instanceof Error && error.name === "AbortError";
    const message = isAbort
      ? "Inference request timed out after 30s."
      : error instanceof Error
        ? error.message
        : "Generation request failed.";
    return NextResponse.json({ ok: false, error: message }, { status: isAbort ? 504 : 502 });
  }
}
