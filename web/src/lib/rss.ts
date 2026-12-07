import openLicenseFeeds from "@/data/open_license_feeds.json";
import type { RssFeedSource, RssItem } from "@/lib/types";

export const RSS_FEED_SOURCES: RssFeedSource[] = openLicenseFeeds as RssFeedSource[];

function decodeEntitiesOnly(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, num: string) => {
      const code = Number.parseInt(num, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    });
}

function decodeXmlEntities(input: string): string {
  // 1. Unwrap CDATA sections first
  let text = input.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  // 2. Decode HTML entities once so entity-encoded <figure>/<figcaption> tags are also stripped
  text = decodeEntitiesOnly(text);
  // 3. Strip <figure>...</figure>, <figcaption>...</figcaption>, <script>, <style> completely
  text = text
    .replace(/<figure\b[^>]*>[\s\S]*?<\/figure>/gi, " ")
    .replace(/<figcaption\b[^>]*>[\s\S]*?<\/figcaption>/gi, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ");
  // 4. Strip remaining HTML tags
  text = text.replace(/<[^>]+>/g, " ");
  // 5. Decode any double-encoded entities and normalize whitespace
  return decodeEntitiesOnly(text).replace(/\s+/g, " ").trim();
}

function extractTag(block: string, tagName: string): string {
  const regex = new RegExp(
    `<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`,
    "i"
  );
  const match = block.match(regex);
  return match ? decodeXmlEntities(match[1]) : "";
}

function extractAtomLink(block: string): string {
  const hrefMatch = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*\/?>/i);
  if (hrefMatch?.[1]) return hrefMatch[1].trim();
  return extractTag(block, "link");
}

function extractCreator(block: string): string {
  const dcCreator = extractTag(block, "dc:creator");
  if (dcCreator) return dcCreator;

  // Atom <author><name>...</name></author>
  const authorBlockMatch = block.match(/<author\b[^>]*>([\s\S]*?)<\/author>/i);
  if (authorBlockMatch?.[1]) {
    const atomName = extractTag(authorBlockMatch[1], "name");
    if (atomName) return atomName;
    const plainAuthor = decodeXmlEntities(authorBlockMatch[1]);
    if (plainAuthor) return plainAuthor;
  }

  return "";
}

function buildItemAttribution(source: RssFeedSource, author: string): string {
  if (author && !source.name.toLowerCase().includes(author.toLowerCase())) {
    return `${author} / ${source.name} (${source.license})`;
  }
  return source.attribution;
}

export function parseRssOrAtom(xml: string, source: RssFeedSource, limit = 15): RssItem[] {
  const items: RssItem[] = [];

  const rssItemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const atomEntryMatches =
    rssItemMatches.length === 0 ? xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [] : [];
  const blocks = rssItemMatches.length > 0 ? rssItemMatches : atomEntryMatches;

  for (let i = 0; i < blocks.length && items.length < limit; i++) {
    const block = blocks[i];
    const title = extractTag(block, "title");
    if (!title) continue;

    const description =
      extractTag(block, "description") ||
      extractTag(block, "summary") ||
      extractTag(block, "content:encoded") ||
      extractTag(block, "content");

    const link = extractAtomLink(block) || extractTag(block, "guid");
    const pubDate =
      extractTag(block, "pubDate") ||
      extractTag(block, "updated") ||
      extractTag(block, "published") ||
      extractTag(block, "dc:date");
    const author = extractCreator(block);
    const attribution = buildItemAttribution(source, author);

    items.push({
      id: `${source.id}-${i}-${Buffer.from(link || title)
        .toString("base64url")
        .slice(0, 10)}`,
      title,
      summary: description.slice(0, 420),
      link,
      pubDate,
      sourceId: source.id,
      sourceName: source.name,
      language: source.language,
      category: source.category,
      outletStyle: source.outletStyle,
      ...(author ? { author } : {}),
      license: source.license,
      licenseUrl: source.licenseUrl,
      attribution,
      publicDisplayAllowed: true,
    });
  }

  return items;
}
