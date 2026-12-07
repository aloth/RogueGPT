import { NextRequest, NextResponse } from "next/server";
import { parseRssOrAtom, RSS_FEED_SOURCES } from "@/lib/rss";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const sourceId = (searchParams.get("source") || "globalvoices-en").toLowerCase().trim();
  const limit = Math.min(
    25,
    Math.max(1, Number.parseInt(searchParams.get("limit") || "12", 10) || 12)
  );

  const source = RSS_FEED_SOURCES.find((item) => item.id === sourceId);
  if (!source) {
    return NextResponse.json(
      {
        ok: false,
        error: `Unknown RSS source '${sourceId}'.`,
        availableSources: RSS_FEED_SOURCES.map((s) => ({
          id: s.id,
          name: s.name,
          language: s.language,
          country: s.country,
          license: s.license,
          licenseUrl: s.licenseUrl,
          publicDisplayAllowed: s.publicDisplayAllowed,
        })),
      },
      { status: 400 }
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 9000);

  try {
    const response = await fetch(source.url, {
      headers: {
        "User-Agent": "RogueGPT-ResearchStudio/2.0 (+https://github.com/aloth/RogueGPT)",
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9",
      },
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      return NextResponse.json(
        {
          ok: false,
          source,
          error: `Feed returned HTTP ${response.status}`,
          items: [],
          sources: RSS_FEED_SOURCES,
        },
        { status: 502 }
      );
    }

    const xml = await response.text();
    const items = parseRssOrAtom(xml, source, limit);

    return NextResponse.json({
      ok: true,
      source,
      fetchedAt: new Date().toISOString(),
      count: items.length,
      items,
      sources: RSS_FEED_SOURCES,
    });
  } catch (error) {
    const isAbort = error instanceof Error && error.name === "AbortError";
    return NextResponse.json(
      {
        ok: false,
        source,
        error: isAbort
          ? `Feed request timed out for ${source.name}`
          : error instanceof Error
            ? error.message
            : "Failed to fetch RSS feed",
        items: [],
        sources: RSS_FEED_SOURCES,
      },
      { status: isAbort ? 504 : 502 }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
