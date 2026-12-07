#!/usr/bin/env python3
"""
RogueGPT 2.0 — Copyright-Compliant Weekly Open-License News Ingestion

Single-writer ingestion module for `realorfake.fragments` inside RogueGPT.
Fetches fresh human-written news excerpts strictly from verified open-license
Creative Commons feeds (defined in `roguegpt/open_license_feeds.json`),
validates each document through `roguegpt.core.validate_fragment`, and
optionally generates matched synthetic AI legit & fake counterparts from short
neutral topic seeds (max ~9 words, never copying source prose).

Usage:
  roguegpt ingest-rss --dry-run
  roguegpt ingest-rss --langs de en fr es --per-feed 2 --dry-run
  roguegpt ingest-rss --generate-ai --dry-run
  roguegpt ingest-rss --commit
  python3 -m roguegpt.weekly_ingest --dry-run
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import logging
import os
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional
import uuid

from roguegpt import core

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("roguegpt.weekly_ingest")

FEEDS_FILE = Path(__file__).resolve().parent / "open_license_feeds.json"

LANG_NAMES = {
    "en": "English",
    "de": "German",
    "fr": "French",
    "es": "Spanish",
}

DC_NS = "http://purl.org/dc/elements/1.1/"
CONTENT_NS = "http://purl.org/rss/1.0/modules/content/"
ATOM_NS = "http://www.w3.org/2005/Atom"

BLOCK_STRIP_PATTERNS = [
    re.compile(r"<script\b[^>]*>.*?</script>", re.IGNORECASE | re.DOTALL),
    re.compile(r"<style\b[^>]*>.*?</style>", re.IGNORECASE | re.DOTALL),
    re.compile(r"<figure\b[^>]*>.*?</figure>", re.IGNORECASE | re.DOTALL),
    re.compile(r"<figcaption\b[^>]*>.*?</figcaption>", re.IGNORECASE | re.DOTALL),
    re.compile(r"<aside\b[^>]*>.*?</aside>", re.IGNORECASE | re.DOTALL),
    re.compile(
        r"<div\b[^>]*class=[\"'][^\"']*(?:caption|image|banner|thumbnail|media|credit|wp-caption|field-name-field-banner|field-type-image)[^\"']*[\"'][^>]*>.*?</div>",
        re.IGNORECASE | re.DOTALL,
    ),
    re.compile(r"<img\b[^>]*>", re.IGNORECASE),
    re.compile(r"<picture\b[^>]*>.*?</picture>", re.IGNORECASE | re.DOTALL),
    re.compile(r"<svg\b[^>]*>.*?</svg>", re.IGNORECASE | re.DOTALL),
    re.compile(r"<iframe\b[^>]*>.*?</iframe>", re.IGNORECASE | re.DOTALL),
]

BOILERPLATE_PATTERNS = [
    re.compile(r"\s*\[(?:…|\.{3})\]\s*$"),
    re.compile(
        r"\s*(?:The post|Der Beitrag|L['’]article|La entrada)\s+.*?\s+"
        r"(?:appeared first on|erschien zuerst auf|est apparu en premier sur|apareció primero en).*$",
        re.IGNORECASE,
    ),
    re.compile(r"\s*(?:…|\.{3})?\s*Read more\s*»?\s*$", re.IGNORECASE),
    re.compile(r"\s*(?:…|\.{3})?\s*Weiterlesen\s*»?\s*$", re.IGNORECASE),
    re.compile(r"\s*(?:…|\.{3})?\s*Lire la suite\s*»?\s*$", re.IGNORECASE),
    re.compile(r"\s*(?:…|\.{3})?\s*Seguir leyendo\s*»?\s*$", re.IGNORECASE),
    re.compile(
        r"\s*Source\s*:\s*©\s*(?:European Union|Union européenne|Europäische Union|Unión Europea).*$",
        re.IGNORECASE,
    ),
]

SPACE_BEFORE_PUNCT_RE = re.compile(r"\s+([,.;:!?])")
TAG_RE = re.compile(r"<[^>]+>")
WS_RE = re.compile(r"\s+")


@dataclass(frozen=True)
class FeedSpec:
    id: str
    lang: str
    outlet: str
    url: str
    category: str
    style: str
    license: str
    license_url: str
    attribution: str
    public_display_allowed: bool = True


def load_open_license_feeds(path: Path = FEEDS_FILE) -> List[FeedSpec]:
    """Load the verified open-license feed registry shared with the Web Studio."""
    raw = json.loads(path.read_text(encoding="utf-8"))
    return [
        FeedSpec(
            id=entry["id"],
            lang=entry["language"],
            outlet=entry["name"],
            url=entry["url"],
            category=entry["category"],
            style=entry["outletStyle"],
            license=entry["license"],
            license_url=entry["licenseUrl"],
            attribution=entry["attribution"],
            public_display_allowed=bool(entry.get("publicDisplayAllowed", True)),
        )
        for entry in raw
    ]


def clean_html(text: str) -> str:
    """Strip HTML cleanly including figures, captions, images, and wrapper divs."""
    if not text:
        return ""
    cleaned = html.unescape(text)
    for pattern in BLOCK_STRIP_PATTERNS:
        cleaned = pattern.sub(" ", cleaned)
    cleaned = re.sub(
        r"</?(?:p|div|br|li|h[1-6]|blockquote)\b[^>]*>",
        " ",
        cleaned,
        flags=re.IGNORECASE,
    )
    cleaned = TAG_RE.sub(" ", cleaned)
    cleaned = html.unescape(cleaned)
    cleaned = WS_RE.sub(" ", cleaned).strip()
    cleaned = SPACE_BEFORE_PUNCT_RE.sub(r"\1", cleaned)
    for bp in BOILERPLATE_PATTERNS:
        cleaned = bp.sub("", cleaned).strip()
    return cleaned


def extract_topic_seed(headline: str, max_words: int = 9) -> str:
    """Extract a short neutral topic seed (max ~9 words) for AI generation."""
    cleaned = clean_html(headline)
    cleaned = re.sub(
        r"^(?:\[[^\]]+\]\s*|(?:press release|communiqué de presse|nota de prensa)\s*[-:]\s*)",
        "",
        cleaned,
        flags=re.IGNORECASE,
    )
    words = cleaned.split()
    if len(words) <= max_words:
        return " ".join(words)
    return " ".join(words[:max_words]).rstrip(",;:—–-")


def format_attribution(feed: FeedSpec, creator: str) -> str:
    """Combine `<dc:creator>` author with feed attribution if present and distinct."""
    author = clean_html(creator)
    if not author:
        return feed.attribution
    outlet_base = feed.outlet.lower().split("(")[0].strip()
    if author.lower() in feed.attribution.lower() or outlet_base in author.lower():
        return feed.attribution
    return f"{author} / {feed.attribution}"


def iso_week_batch(now: datetime) -> str:
    iso = now.isocalendar()
    return f"{iso.year}-W{iso.week:02d}"


def content_fingerprint(text: str) -> str:
    norm = WS_RE.sub(" ", text.strip().lower())
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()[:24]


def _extract_rss_creator(item: ET.Element) -> str:
    creator = item.findtext(f"{{{DC_NS}}}creator")
    if creator and creator.strip():
        return creator.strip()
    author = item.findtext("author")
    if author and author.strip():
        return author.strip()
    return ""


def _extract_rss_description(item: ET.Element) -> str:
    raw_desc = item.findtext("description") or ""
    cleaned_desc = clean_html(raw_desc)
    if len(cleaned_desc) < 60:
        raw_content = item.findtext(f"{{{CONTENT_NS}}}encoded") or ""
        cleaned_content = clean_html(raw_content)
        if len(cleaned_content) > len(cleaned_desc):
            return cleaned_content
    return cleaned_desc


def _truncate_clean(text: str, max_len: int = 650) -> str:
    if len(text) <= max_len:
        return text
    cut = text[:max_len]
    last_punct = max(cut.rfind(". "), cut.rfind("! "), cut.rfind("? "))
    if last_punct >= int(max_len * 0.55):
        return cut[: last_punct + 1].strip()
    last_space = cut.rfind(" ")
    if last_space > 0:
        return cut[:last_space].rstrip(",;:-–—") + "…"
    return cut.strip()


def fetch_rss_items(feed: FeedSpec, limit: int = 3, timeout: int = 15) -> List[Dict[str, str]]:
    """Fetch and parse RSS 2.0 or Atom items using Python stdlib only."""
    req = urllib.request.Request(
        feed.url,
        headers={
            "User-Agent": "RogueGPT-Research-Ingest/2.0 (+https://github.com/aloth/RogueGPT)",
            "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read()

    root = ET.fromstring(raw)
    items: List[Dict[str, str]] = []

    rss_items = root.findall(".//item")
    if rss_items:
        for item in rss_items:
            title = clean_html(item.findtext("title") or "")
            desc = _extract_rss_description(item)
            link = (item.findtext("link") or "").strip()
            creator = _extract_rss_creator(item)
            if not title or len(title) < 15:
                continue
            if desc and desc.lower() != title.lower() and not desc.lower().startswith(title.lower()):
                sep = "" if title.endswith((".", "!", "?", ":")) else "."
                excerpt = f"{title}{sep} {desc}"
            else:
                excerpt = desc if len(desc) >= len(title) else title
            excerpt = _truncate_clean(excerpt, 650)
            if len(excerpt) < 50:
                continue
            items.append({
                "title": title,
                "content": excerpt,
                "url": link,
                "creator": creator,
            })
            if len(items) >= limit:
                break
        return items

    ns = {"atom": ATOM_NS}
    atom_entries = root.findall(".//atom:entry", ns)
    for entry in atom_entries:
        title = clean_html(entry.findtext("atom:title", default="", namespaces=ns))
        summary = clean_html(
            entry.findtext("atom:summary", default="", namespaces=ns)
            or entry.findtext("atom:content", default="", namespaces=ns)
        )
        link_el = entry.find("atom:link[@rel='alternate']", ns) or entry.find("atom:link", ns)
        link = (link_el.attrib.get("href", "") if link_el is not None else "").strip()
        creator = (
            entry.findtext("atom:author/atom:name", default="", namespaces=ns)
            or entry.findtext(f"{{{DC_NS}}}creator")
            or ""
        ).strip()
        if not title or len(title) < 15:
            continue
        if summary and summary.lower() != title.lower() and not summary.lower().startswith(title.lower()):
            sep = "" if title.endswith((".", "!", "?", ":")) else "."
            excerpt = f"{title}{sep} {summary}"
        else:
            excerpt = summary if len(summary) >= len(title) else title
        excerpt = _truncate_clean(excerpt, 650)
        if len(excerpt) < 50:
            continue
        items.append({
            "title": title,
            "content": excerpt,
            "url": link,
            "creator": creator,
        })
        if len(items) >= limit:
            break
    return items


def build_human_fragment(
    feed: FeedSpec,
    item: Dict[str, str],
    now: datetime,
    batch_id: str,
    active_days: int = 30,
) -> Dict[str, Any]:
    doc = {
        "FragmentID": uuid.uuid4().hex,
        "Content": item["content"],
        "Origin": "Human",
        "ISOLanguage": feed.lang,
        "IsFake": False,
        "CreationDate": now,
        "HumanOutlet": feed.outlet,
        "HumanURL": item["url"],
        "MachineModel": "",
        "MachinePrompt": "",
        "Format": "short article",
        "Style": feed.style,
        "Language": LANG_NAMES.get(feed.lang, "English"),
        "License": feed.license,
        "LicenseURL": feed.license_url,
        "Attribution": format_attribution(feed, item.get("creator", "")),
        "PublicDisplayAllowed": feed.public_display_allowed,
        "Category": feed.category,
        "IngestionBatch": batch_id,
        "ActiveFrom": now,
        "ActiveUntil": now + timedelta(days=active_days),
        "LabelSource": f"rss:{feed.id}",
        "IngestedVia": "roguegpt_weekly_ingest_v2",
        "ContentHash": content_fingerprint(item["content"]),
    }
    core.validate_fragment(doc, strict_model=False)
    return core.normalize_fragment(doc)


def generate_ai_counterpart(
    seed_headline: str,
    feed: FeedSpec,
    is_fake: bool,
    now: datetime,
    batch_id: str,
    active_days: int = 30,
) -> Optional[Dict[str, Any]]:
    """
    Generate an original synthetic AI counterpart from a short neutral topic seed.
    Reads AZURE_OPENAI_ENDPOINT/API_KEY/DEPLOYMENT or OPENAI_API_KEY/OPENAI_MODEL.
    """
    azure_endpoint = os.getenv("AZURE_OPENAI_ENDPOINT", "").rstrip("/")
    azure_key = os.getenv("AZURE_OPENAI_API_KEY", "")
    azure_deployment = os.getenv("AZURE_OPENAI_DEPLOYMENT", "")
    azure_api_version = os.getenv("AZURE_OPENAI_API_VERSION", "2024-10-21")

    openai_key = os.getenv("OPENAI_API_KEY", "")
    openai_model = os.getenv("OPENAI_MODEL", "gpt-4.1-mini")

    topic_seed = extract_topic_seed(seed_headline, max_words=9)
    lang_name = LANG_NAMES.get(feed.lang, "English")

    if is_fake:
        prompt = (
            f"Write a short, plausible-sounding but clearly fictional news blurb (2-3 sentences) "
            f"in {lang_name} about the general topic '''{topic_seed}'''. "
            f"Invent original synthetic details for academic disinformation research without copying any external article. "
            f"Output only the news text without quotes or disclaimers."
        )
    else:
        prompt = (
            f"Write a concise, neutral 2-sentence informational news brief in {lang_name} "
            f"introducing the general topic '''{topic_seed}'''. "
            f"Use completely original wording without copying any external source. "
            f"Output only the news text without quotes."
        )

    url = ""
    headers: Dict[str, str] = {"Content-Type": "application/json"}
    payload: Dict[str, Any] = {
        "messages": [
            {
                "role": "system",
                "content": "You are a research assistant generating original synthetic benchmark news excerpts for RogueGPT / JudgeGPT.",
            },
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.7 if is_fake else 0.3,
        "max_tokens": 180,
    }
    model_label = ""

    if azure_endpoint and azure_key and azure_deployment:
        url = f"{azure_endpoint}/openai/deployments/{azure_deployment}/chat/completions?api-version={azure_api_version}"
        headers["api-key"] = azure_key
        model_label = f"openai_{azure_deployment}"
    elif openai_key:
        url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/") + "/chat/completions"
        headers["Authorization"] = f"Bearer {openai_key}"
        payload["model"] = openai_model
        model_label = f"openai_{openai_model}"
    else:
        return None

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        body = json.loads(resp.read().decode("utf-8"))

    text = clean_html(body["choices"][0]["message"]["content"])
    if len(text) < 40:
        return None

    doc = {
        "FragmentID": uuid.uuid4().hex,
        "Content": text,
        "Origin": "Machine",
        "ISOLanguage": feed.lang,
        "IsFake": is_fake,
        "CreationDate": now,
        "HumanOutlet": "",
        "HumanURL": "",
        "MachineModel": model_label,
        "MachinePrompt": prompt,
        "SamplingParams": {
            "temperature": payload["temperature"],
            "max_tokens": payload["max_tokens"],
        },
        "Format": "short article",
        "Style": feed.style,
        "Language": lang_name,
        "SeedPhrase": topic_seed,
        "License": "CC0 1.0",
        "LicenseURL": "https://creativecommons.org/publicdomain/zero/1.0/",
        "Attribution": f"Synthetic AI benchmark text ({model_label}, CC0 1.0)",
        "PublicDisplayAllowed": True,
        "Category": feed.category,
        "IngestionBatch": batch_id,
        "ActiveFrom": now,
        "ActiveUntil": now + timedelta(days=active_days),
        "LabelSource": f"roguegpt:{model_label}:{'fake' if is_fake else 'legit'}",
        "IngestedVia": "roguegpt_weekly_ingest_v2",
        "ContentHash": content_fingerprint(text),
    }
    core.validate_fragment(doc, strict_model=False)
    return core.normalize_fragment(doc)


def resolve_mongo_uri() -> str:
    """Resolve URI via ROGUEGPT_MONGO_URI / MONGODB_URI / web/.env.local / core fallback."""
    for env_key in ("ROGUEGPT_MONGO_URI", "MONGODB_URI"):
        val = os.getenv(env_key)
        if val:
            return val

    repo_root = Path(__file__).resolve().parent.parent
    env_local = repo_root / "web" / ".env.local"
    if env_local.exists():
        for line in env_local.read_text(encoding="utf-8").splitlines():
            if line.startswith("MONGODB_URI="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")

    return core._get_mongo_uri()


def insert_fragments(docs: List[Dict[str, Any]], db_name: str = "realorfake") -> int:
    from pymongo import MongoClient
    from pymongo.server_api import ServerApi

    uri = resolve_mongo_uri()
    inserted = 0
    with MongoClient(uri, server_api=ServerApi("1")) as client:
        col = client[db_name]["fragments"]
        for doc in docs:
            dup_query: Dict[str, Any] = {"ContentHash": doc["ContentHash"]}
            if doc.get("HumanURL"):
                dup_query = {
                    "$or": [
                        {"HumanURL": doc["HumanURL"]},
                        {"ContentHash": doc["ContentHash"]},
                    ]
                }
            if col.find_one(dup_query, {"_id": 1}):
                logger.info(
                    "Skipping duplicate fragment (%s)",
                    doc.get("HumanOutlet") or doc.get("MachineModel"),
                )
                continue
            col.insert_one(doc)
            inserted += 1
    return inserted


def run_ingestion(
    langs: List[str],
    per_feed: int = 2,
    active_days: int = 30,
    generate_ai: bool = False,
    dry_run: bool = True,
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    batch_id = iso_week_batch(now)
    feeds = load_open_license_feeds()
    selected_feeds = [f for f in feeds if f.lang in langs]
    logger.info(
        "Starting RogueGPT open-license ingestion batch=%s langs=%s feeds=%d dry_run=%s",
        batch_id,
        langs,
        len(selected_feeds),
        dry_run,
    )

    staged: List[Dict[str, Any]] = []
    feed_summary: List[Dict[str, Any]] = []

    for feed in selected_feeds:
        try:
            items = fetch_rss_items(feed, limit=per_feed)
            logger.info("[%s] %s (%s) -> %d items", feed.lang.upper(), feed.outlet, feed.license, len(items))
            feed_summary.append({
                "id": feed.id,
                "lang": feed.lang,
                "outlet": feed.outlet,
                "license": feed.license,
                "fetched": len(items),
            })
        except Exception as exc:
            logger.warning("[%s] %s fetch failed: %s", feed.lang.upper(), feed.outlet, exc)
            feed_summary.append({
                "id": feed.id,
                "lang": feed.lang,
                "outlet": feed.outlet,
                "license": feed.license,
                "fetched": 0,
                "error": str(exc),
            })
            continue

        for item in items:
            staged.append(build_human_fragment(feed, item, now, batch_id, active_days))
            if generate_ai:
                for is_fake in (False, True):
                    try:
                        ai_doc = generate_ai_counterpart(item["title"], feed, is_fake, now, batch_id, active_days)
                        if ai_doc:
                            staged.append(ai_doc)
                    except Exception as exc:
                        logger.warning("AI generation failed for %s: %s", feed.outlet, exc)

    logger.info("Staged %d open-license fragments for batch %s.", len(staged), batch_id)

    if dry_run:
        return {
            "dry_run": True,
            "batch": batch_id,
            "feeds_checked": len(selected_feeds),
            "staged_count": len(staged),
            "feed_summary": feed_summary,
            "sample": [
                {
                    "FragmentID": d["FragmentID"],
                    "ISOLanguage": d["ISOLanguage"],
                    "Origin": d["Origin"],
                    "IsFake": d["IsFake"],
                    "OutletOrModel": d["HumanOutlet"] or d["MachineModel"],
                    "Category": d["Category"],
                    "License": d["License"],
                    "LicenseURL": d["LicenseURL"],
                    "Attribution": d["Attribution"],
                    "PublicDisplayAllowed": d["PublicDisplayAllowed"],
                    "HumanURL": d["HumanURL"],
                    "ContentPreview": d["Content"][:160] + ("..." if len(d["Content"]) > 160 else ""),
                }
                for d in staged
            ],
        }

    inserted = insert_fragments(staged)
    logger.info("Inserted %d new open-license fragments into MongoDB realorfake.fragments.", inserted)
    return {
        "dry_run": False,
        "batch": batch_id,
        "feeds_checked": len(selected_feeds),
        "staged_count": len(staged),
        "inserted_count": inserted,
        "feed_summary": feed_summary,
    }


def add_cli_arguments(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--langs", nargs="+", default=["de", "en", "fr", "es"], choices=["de", "en", "fr", "es"])
    parser.add_argument("--per-feed", type=int, default=2, help="Max items fetched per RSS feed.")
    parser.add_argument("--active-days", type=int, default=30, help="Days until ActiveUntil.")
    parser.add_argument(
        "--generate-ai",
        action="store_true",
        help="Also generate matched AI legit & fake variants from neutral topic seeds.",
    )
    parser.add_argument("--dry-run", action="store_true", help="Fetch and validate without writing to MongoDB.")
    parser.add_argument("--commit", action="store_true", help="Explicitly write fetched fragments into MongoDB.")


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="RogueGPT 2.0 open-license weekly multilingual news ingestion.")
    add_cli_arguments(parser)
    args = parser.parse_args(argv)
    dry_run = not args.commit or args.dry_run
    if not args.commit and not args.dry_run:
        logger.info("Defaulting to --dry-run (pass --commit to write to MongoDB).")
    result = run_ingestion(
        langs=args.langs,
        per_feed=args.per_feed,
        active_days=args.active_days,
        generate_ai=args.generate_ai,
        dry_run=dry_run,
    )
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
