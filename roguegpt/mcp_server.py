"""
RogueGPT MCP Server — Expose fragment ingestion and retrieval as MCP tools.

Run:  roguegpt-mcp   (or: python -m roguegpt.mcp_server)
Env:  ROGUEGPT_MONGO_URI=mongodb+srv://...

Two tools:
  - ingest_fragment:  Validate and store a new fragment (human or machine).
  - retrieve_fragments: Fetch random fragments with optional filters.
"""

import json
from typing import Any

from mcp.server.fastmcp import FastMCP

from roguegpt import core

# ─── Server setup ─────────────────────────────────────────────────────

# FastMCP accepts only the server name from mcp 1.13 onwards; `version` and
# `description` were removed from its signature. Passing either raises TypeError
# on every release after 1.12, so the server identity is limited to the name.
mcp = FastMCP("RogueGPT")


# ─── Tool: ingest ─────────────────────────────────────────────────────

@mcp.tool()
def ingest_fragment(
    content: str,
    origin: str,
    is_fake: bool,
    iso_language: str = "en",
    machine_model: str = "",
    machine_prompt: str = "",
    human_outlet: str = "",
    human_url: str = "",
    strict_model: bool = True,
    license: str = "",
    license_url: str = "",
    attribution: str = "",
    public_display_allowed: bool | None = None,
) -> dict[str, Any]:
    """
    Ingest a news fragment into the RogueGPT dataset.

    Args:
        content: The news text (required).
        origin: "Human" or "Machine" (required).
        is_fake: Whether the fragment is fake news (required).
        iso_language: ISO 639-1 language code (default: "en").
        machine_model: Model identifier for Machine origin (must match prompt_engine.json, e.g. "openai_gpt-4o_2024-08-06").
        machine_prompt: The prompt used to generate the fragment (recommended for Machine origin).
        human_outlet: Publishing outlet name for Human origin (required if Human).
        human_url: Source URL for Human origin (recommended).
        strict_model: If True, reject unknown model names. If False, warn but allow.
        license: Optional license identifier (e.g. "CC BY 4.0", "CC0 1.0").
        license_url: Optional URL to the license text.
        attribution: Optional attribution string for public display.
        public_display_allowed: Optional boolean flag indicating whether public display is permitted.

    Returns:
        {"fragment_id": str, "warnings": list[str]} on success.
    """
    fragment: dict[str, Any] = {
        "Content": content,
        "Origin": origin,
        "IsFake": is_fake,
        "ISOLanguage": iso_language,
        "MachineModel": machine_model,
        "MachinePrompt": machine_prompt,
        "HumanOutlet": human_outlet,
        "HumanURL": human_url,
        "IngestedVia": "mcp",
    }
    if license:
        fragment["License"] = license
    if license_url:
        fragment["LicenseURL"] = license_url
    if attribution:
        fragment["Attribution"] = attribution
    if public_display_allowed is not None:
        fragment["PublicDisplayAllowed"] = public_display_allowed

    try:
        result = core.save_fragment(fragment, strict_model=strict_model)
        return {"status": "ok", **result}
    except core.ValidationError as e:
        return {"status": "error", "error": str(e)}


# ─── Tool: retrieve ───────────────────────────────────────────────────

@mcp.tool()
def retrieve_fragments(
    n: int = 1,
    origin: str | None = None,
    model: str | None = None,
    language: str | None = None,
    is_fake: bool | None = None,
) -> dict[str, Any]:
    """
    Retrieve random fragments from the RogueGPT dataset.

    Args:
        n: Number of fragments to return (default: 1, max: 50).
        origin: Filter by "Human" or "Machine" (optional).
        model: Filter by model identifier, e.g. "openai_gpt-4o_2024-08-06" (optional).
        language: Filter by ISO language code (optional).
        is_fake: Filter by fake news status (optional).

    Returns:
        {"fragments": [...], "count": int}
    """
    n = min(max(1, n), 50)
    fragments = core.get_random_fragments(
        n=n, origin=origin, model=model, language=language, is_fake=is_fake
    )
    # Serialize datetimes for JSON
    for f in fragments:
        for k, v in f.items():
            if hasattr(v, "isoformat"):
                f[k] = v.isoformat()
    return {"fragments": fragments, "count": len(fragments)}


# ─── Resource: config info ────────────────────────────────────────────

@mcp.resource("roguegpt://config/models")
def list_models() -> str:
    """List all recognised model identifiers from prompt_engine.json."""
    return json.dumps(core.get_valid_models(), indent=2)


@mcp.resource("roguegpt://config/languages")
def list_languages() -> str:
    """List all supported ISO language codes."""
    return json.dumps(core.get_valid_languages(), indent=2)


@mcp.resource("roguegpt://stats")
def dataset_stats() -> str:
    """Return basic dataset statistics."""
    total = core.count_fragments()
    human = core.count_fragments(origin="Human")
    machine = core.count_fragments(origin="Machine")
    models = core.get_valid_models()

    per_model = {}
    for m in models:
        c = core.count_fragments(model=m)
        if c > 0:
            per_model[m] = c

    return json.dumps(
        {
            "total": total,
            "human": human,
            "machine": machine,
            "by_model": per_model,
        },
        indent=2,
    )


# ─── Main ─────────────────────────────────────────────────────────────

def main() -> None:
    """Run the MCP server over stdio (the roguegpt-mcp command)."""
    mcp.run()


if __name__ == "__main__":
    main()
