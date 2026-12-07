import crypto from "crypto";
import { getValidLanguages, getValidModels } from "@/lib/config";
import type { FragmentDocument, SamplingParams } from "@/lib/types";

export class FragmentValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FragmentValidationError";
  }
}

export interface FragmentInput {
  FragmentID?: string;
  Content?: string;
  Origin?: string;
  HumanOutlet?: string;
  HumanURL?: string;
  MachineModel?: string;
  MachinePrompt?: string;
  ISOLanguage?: string;
  IsFake?: boolean;
  IngestedVia?: string;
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

const VERIFIED_OPEN_LICENSE_PATTERNS: RegExp[] = [
  /\bcc\s*by(?:-(?:nc|sa|nd))*\b/i,
  /\bcc0\b/i,
  /\bpublic\s*domain\b/i,
  /\bsynthetic\s*\/\s*cc0\b/i,
];

export function isVerifiedOpenLicense(license?: string): boolean {
  if (!license || !license.trim()) return false;
  return VERIFIED_OPEN_LICENSE_PATTERNS.some((pattern) => pattern.test(license.trim()));
}

export function isFragmentPublicSafe(doc: Pick<FragmentDocument, "Origin" | "License" | "PublicDisplayAllowed">): boolean {
  if (typeof doc.PublicDisplayAllowed === "boolean") {
    return doc.PublicDisplayAllowed;
  }
  if (doc.Origin === "Machine") {
    return true;
  }
  return isVerifiedOpenLicense(doc.License);
}

export function validateFragment(
  fragment: FragmentInput,
  options: { strictModel?: boolean } = {}
): string[] {
  const strictModel = options.strictModel ?? false;
  const warnings: string[] = [];

  if (!fragment.Content || !fragment.Content.trim()) {
    throw new FragmentValidationError("Content is required and must not be empty.");
  }

  const origin = fragment.Origin;
  if (origin !== "Human" && origin !== "Machine") {
    throw new FragmentValidationError(
      `Origin must be 'Human' or 'Machine', got '${String(origin ?? "")}'.`
    );
  }

  if (origin === "Human") {
    if (!fragment.HumanOutlet || !fragment.HumanOutlet.trim()) {
      throw new FragmentValidationError(
        "HumanOutlet is required for Human-origin fragments."
      );
    }
    if (!fragment.HumanURL || !fragment.HumanURL.trim()) {
      warnings.push("HumanURL is missing (recommended for provenance).");
    }

    const openLicense = isVerifiedOpenLicense(fragment.License);
    if (!openLicense) {
      if (fragment.PublicDisplayAllowed === true) {
        warnings.push(
          "Human fragment has PublicDisplayAllowed=true without a verified open license (CC BY / CC0 / Public Domain). Verify rights before public JudgeGPT display."
        );
      } else {
        warnings.push(
          "No verified open license (CC BY / CC0 / Public Domain) provided — defaulting PublicDisplayAllowed=false (internal research only, excluded from public JudgeGPT display)."
        );
      }
    } else if (!fragment.Attribution || !fragment.Attribution.trim()) {
      warnings.push(
        "Attribution is missing for an open-licensed Human fragment (recommended for CC BY compliance)."
      );
    }
  } else {
    const model = fragment.MachineModel?.trim();
    if (!model) {
      throw new FragmentValidationError(
        "MachineModel is required for Machine-origin fragments."
      );
    }
    const validModels = getValidModels();
    if (!validModels.includes(model)) {
      const msg = `MachineModel '${model}' is not in prompt_engine.json.`;
      if (strictModel) {
        throw new FragmentValidationError(
          `${msg} Disable strictModel to allow custom model IDs.`
        );
      }
      warnings.push(msg);
    }
    if (!fragment.MachinePrompt || !fragment.MachinePrompt.trim()) {
      warnings.push("MachinePrompt is missing (recommended for reproducibility).");
    }
    if (!fragment.SamplingParams) {
      warnings.push("SamplingParams is missing (recommended for reproducibility).");
    }
  }

  const lang = fragment.ISOLanguage?.trim();
  const validLangs = getValidLanguages();
  if (lang && !validLangs.includes(lang)) {
    warnings.push(
      `ISOLanguage '${lang}' is not in config (known: ${validLangs.join(", ")}).`
    );
  }

  if (typeof fragment.IsFake !== "boolean") {
    throw new FragmentValidationError("IsFake (boolean) is required.");
  }

  return warnings;
}

export function normalizeFragment(fragment: FragmentInput): Record<string, unknown> {
  const isMachine = fragment.Origin === "Machine";
  const providedLicense = fragment.License?.trim() || "";
  const effectiveLicense = isMachine
    ? providedLicense || "Synthetic / CC0 1.0"
    : providedLicense;

  const defaultPublicDisplayAllowed = isMachine
    ? true
    : isVerifiedOpenLicense(effectiveLicense);

  const effectivePublicDisplayAllowed =
    typeof fragment.PublicDisplayAllowed === "boolean"
      ? fragment.PublicDisplayAllowed
      : defaultPublicDisplayAllowed;

  const doc: Record<string, unknown> = {
    FragmentID: fragment.FragmentID?.trim() || crypto.randomUUID().replace(/-/g, ""),
    Content: fragment.Content?.trim() ?? "",
    Origin: fragment.Origin,
    HumanOutlet: fragment.Origin === "Human" ? fragment.HumanOutlet?.trim() ?? "" : "",
    HumanURL: fragment.Origin === "Human" ? fragment.HumanURL?.trim() ?? "" : "",
    MachineModel: isMachine ? fragment.MachineModel?.trim() ?? "" : "",
    MachinePrompt: isMachine ? fragment.MachinePrompt?.trim() ?? "" : "",
    ISOLanguage: fragment.ISOLanguage?.trim() || "en",
    IsFake: Boolean(fragment.IsFake),
    CreationDate: new Date(),
    IngestedVia: fragment.IngestedVia?.trim() || "web-v2",
    PublicDisplayAllowed: effectivePublicDisplayAllowed,
  };

  if (effectiveLicense) doc.License = effectiveLicense;
  if (fragment.LicenseURL?.trim()) {
    doc.LicenseURL = fragment.LicenseURL.trim();
  } else if (isMachine && effectiveLicense === "Synthetic / CC0 1.0") {
    doc.LicenseURL = "https://creativecommons.org/publicdomain/zero/1.0/";
  }
  if (fragment.Attribution?.trim()) doc.Attribution = fragment.Attribution.trim();

  if (fragment.Category?.trim()) doc.Category = fragment.Category.trim();
  if (fragment.LabelSource?.trim()) doc.LabelSource = fragment.LabelSource.trim();
  if (fragment.ActiveUntil?.trim()) doc.ActiveUntil = fragment.ActiveUntil.trim();
  if (fragment.Language?.trim()) doc.Language = fragment.Language.trim();
  if (fragment.Style?.trim()) doc.Style = fragment.Style.trim();
  if (fragment.Format?.trim()) doc.Format = fragment.Format.trim();
  if (fragment.SeedPhrase?.trim()) doc.SeedPhrase = fragment.SeedPhrase.trim();
  if (fragment.SamplingParams && Object.keys(fragment.SamplingParams).length > 0) {
    doc.SamplingParams = fragment.SamplingParams;
  }

  return doc;
}

export function serializeFragment(raw: Record<string, unknown>): FragmentDocument {
  let creationDate = "";
  const rawDate = raw.CreationDate;
  if (rawDate instanceof Date) {
    creationDate = rawDate.toISOString();
  } else if (typeof rawDate === "string") {
    creationDate = rawDate;
  }

  return {
    FragmentID: String(raw.FragmentID ?? ""),
    Content: String(raw.Content ?? ""),
    Origin: raw.Origin === "Human" ? "Human" : "Machine",
    HumanOutlet: String(raw.HumanOutlet ?? ""),
    HumanURL: String(raw.HumanURL ?? ""),
    MachineModel: String(raw.MachineModel ?? ""),
    MachinePrompt: String(raw.MachinePrompt ?? ""),
    ISOLanguage: String(raw.ISOLanguage ?? ""),
    IsFake: Boolean(raw.IsFake),
    CreationDate: creationDate,
    IngestedVia: String(raw.IngestedVia ?? "legacy"),
    Category: raw.Category ? String(raw.Category) : undefined,
    LabelSource: raw.LabelSource ? String(raw.LabelSource) : undefined,
    ActiveUntil: raw.ActiveUntil ? String(raw.ActiveUntil) : undefined,
    Language: raw.Language ? String(raw.Language) : undefined,
    Style: raw.Style ? String(raw.Style) : undefined,
    Format: raw.Format ? String(raw.Format) : undefined,
    SeedPhrase: raw.SeedPhrase ? String(raw.SeedPhrase) : undefined,
    SamplingParams:
      raw.SamplingParams && typeof raw.SamplingParams === "object"
        ? (raw.SamplingParams as SamplingParams)
        : undefined,
    License: raw.License ? String(raw.License) : undefined,
    LicenseURL: raw.LicenseURL ? String(raw.LicenseURL) : undefined,
    Attribution: raw.Attribution ? String(raw.Attribution) : undefined,
    PublicDisplayAllowed:
      typeof raw.PublicDisplayAllowed === "boolean" ? raw.PublicDisplayAllowed : undefined,
  };
}
