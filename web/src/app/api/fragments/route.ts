import { NextRequest, NextResponse } from "next/server";
import type { Document, Filter } from "mongodb";
import { getFragmentsCollection } from "@/lib/mongodb";
import {
  FragmentValidationError,
  normalizeFragment,
  serializeFragment,
  validateFragment,
  type FragmentInput,
} from "@/lib/validation";
import type { CorpusStats } from "@/lib/types";

export const dynamic = "force-dynamic";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function computeCorpusStats(): Promise<CorpusStats> {
  const collection = await getFragmentsCollection();

  const [facetResult] = await collection
    .aggregate([
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                humanCount: {
                  $sum: { $cond: [{ $eq: ["$Origin", "Human"] }, 1, 0] },
                },
                machineCount: {
                  $sum: { $cond: [{ $eq: ["$Origin", "Machine"] }, 1, 0] },
                },
                fakeCount: {
                  $sum: { $cond: [{ $eq: ["$IsFake", true] }, 1, 0] },
                },
                legitCount: {
                  $sum: { $cond: [{ $eq: ["$IsFake", false] }, 1, 0] },
                },
              },
            },
          ],
          languages: [
            {
              $group: {
                _id: { $ifNull: ["$ISOLanguage", "unknown"] },
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1 } },
          ],
          topModels: [
            {
              $match: {
                Origin: "Machine",
                MachineModel: { $exists: true, $ne: "" },
              },
            },
            {
              $group: {
                _id: "$MachineModel",
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1 } },
            { $limit: 12 },
          ],
          distinctModels: [
            {
              $match: {
                MachineModel: { $exists: true, $ne: "" },
              },
            },
            {
              $group: {
                _id: "$MachineModel",
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1 } },
          ],
          ingestedVia: [
            {
              $group: {
                _id: { $ifNull: ["$IngestedVia", "legacy"] },
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1 } },
          ],
          recentBatches: [
            {
              $match: {
                CreationDate: { $type: "date" },
              },
            },
            {
              $group: {
                _id: {
                  $dateToString: { format: "%Y-%m-%d", date: "$CreationDate" },
                },
                total: { $sum: 1 },
                human: {
                  $sum: { $cond: [{ $eq: ["$Origin", "Human"] }, 1, 0] },
                },
                machine: {
                  $sum: { $cond: [{ $eq: ["$Origin", "Machine"] }, 1, 0] },
                },
                fake: {
                  $sum: { $cond: [{ $eq: ["$IsFake", true] }, 1, 0] },
                },
                models: { $addToSet: "$MachineModel" },
                sources: { $addToSet: { $ifNull: ["$IngestedVia", "legacy"] } },
              },
            },
            { $sort: { _id: -1 } },
            { $limit: 8 },
          ],
        },
      },
    ])
    .toArray();

  const totals = facetResult?.totals?.[0] ?? {
    total: 0,
    humanCount: 0,
    machineCount: 0,
    fakeCount: 0,
    legitCount: 0,
  };

  return {
    total: totals.total ?? 0,
    humanCount: totals.humanCount ?? 0,
    machineCount: totals.machineCount ?? 0,
    fakeCount: totals.fakeCount ?? 0,
    legitCount: totals.legitCount ?? 0,
    languages: (facetResult?.languages ?? []).map((row: { _id: string; count: number }) => ({
      code: row._id || "unknown",
      count: row.count,
    })),
    topModels: (facetResult?.topModels ?? []).map((row: { _id: string; count: number }) => ({
      model: row._id,
      count: row.count,
    })),
    distinctModels: (facetResult?.distinctModels ?? []).map(
      (row: { _id: string }) => row._id
    ),
    ingestedVia: (facetResult?.ingestedVia ?? []).map(
      (row: { _id: string; count: number }) => ({
        source: row._id || "legacy",
        count: row.count,
      })
    ),
    recentBatches: (facetResult?.recentBatches ?? []).map(
      (row: {
        _id: string;
        total: number;
        human: number;
        machine: number;
        fake: number;
        models: string[];
        sources: string[];
      }) => ({
        date: row._id,
        total: row.total,
        human: row.human,
        machine: row.machine,
        fake: row.fake,
        models: (row.models ?? []).filter((m) => Boolean(m && m.trim())),
        sources: (row.sources ?? []).filter(Boolean),
      })
    ),
  };
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(searchParams.get("limit") || "25", 10) || 25)
    );
    const language = searchParams.get("language")?.trim();
    const origin = searchParams.get("origin")?.trim();
    const isFakeParam = searchParams.get("isFake")?.trim();
    const model = searchParams.get("model")?.trim();
    const category = searchParams.get("category")?.trim();
    const compliance = searchParams.get("compliance")?.trim();
    const q = searchParams.get("q")?.trim();
    const includeStats = searchParams.get("includeStats") !== "false";

    const andConditions: Filter<Document>[] = [];
    if (language && language !== "all") {
      andConditions.push({ ISOLanguage: language });
    }
    if (origin && origin !== "all" && (origin === "Human" || origin === "Machine")) {
      andConditions.push({ Origin: origin });
    }
    if (isFakeParam === "true") {
      andConditions.push({ IsFake: true });
    } else if (isFakeParam === "false") {
      andConditions.push({ IsFake: false });
    }
    if (model && model !== "all") {
      andConditions.push({ MachineModel: model });
    }
    if (category && category !== "all") {
      andConditions.push({ Category: category });
    }
    if (compliance === "public-safe") {
      const openLicenseRegex = /\b(cc\s*by|cc0|public\s*domain|synthetic\s*\/\s*cc0)\b/i;
      andConditions.push({
        $or: [
          { PublicDisplayAllowed: true },
          {
            PublicDisplayAllowed: { $exists: false },
            $or: [{ Origin: "Machine" }, { License: openLicenseRegex }],
          },
        ],
      });
    } else if (compliance === "legacy-unlicensed") {
      const openLicenseRegex = /\b(cc\s*by|cc0|public\s*domain|synthetic\s*\/\s*cc0)\b/i;
      andConditions.push({
        $or: [
          { PublicDisplayAllowed: false },
          {
            PublicDisplayAllowed: { $exists: false },
            Origin: "Human",
            $or: [
              { License: { $exists: false } },
              { License: "" },
              { License: { $not: openLicenseRegex } },
            ],
          },
        ],
      });
    }
    if (q) {
      const regex = new RegExp(escapeRegex(q), "i");
      andConditions.push({
        $or: [
          { Content: regex },
          { MachineModel: regex },
          { MachinePrompt: regex },
          { HumanOutlet: regex },
          { HumanURL: regex },
          { FragmentID: regex },
          { SeedPhrase: regex },
          { License: regex },
          { Attribution: regex },
        ],
      });
    }

    const filter: Filter<Document> =
      andConditions.length === 0
        ? {}
        : andConditions.length === 1
          ? andConditions[0]
          : { $and: andConditions };

    const collection = await getFragmentsCollection();

    const [total, rawDocs, stats] = await Promise.all([
      collection.countDocuments(filter),
      collection
        .find(filter, { projection: { _id: 0 } })
        .sort({ CreationDate: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      includeStats ? computeCorpusStats() : Promise.resolve(undefined),
    ]);

    const fragments = rawDocs.map((doc) =>
      serializeFragment(doc as Record<string, unknown>)
    );

    return NextResponse.json({
      fragments,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      ...(stats ? { stats } : {}),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to query fragments";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as FragmentInput & {
      dryRun?: boolean;
      strictModel?: boolean;
    };

    const { dryRun = false, strictModel = false, ...fragmentInput } = body;

    const warnings = validateFragment(fragmentInput, { strictModel });
    const normalized = normalizeFragment(fragmentInput);

    if (dryRun) {
      return NextResponse.json(
        {
          ok: true,
          dryRun: true,
          fragment_id: normalized.FragmentID,
          warnings,
          document: serializeFragment(normalized),
        },
        { status: 200 }
      );
    }

    const collection = await getFragmentsCollection();
    await collection.insertOne(normalized);

    return NextResponse.json(
      {
        ok: true,
        dryRun: false,
        fragment_id: normalized.FragmentID,
        warnings,
        document: serializeFragment(normalized),
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof FragmentValidationError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }
    const message = error instanceof Error ? error.message : "Failed to save fragment";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
