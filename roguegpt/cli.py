#!/usr/bin/env python3
"""
CLI wrapper for RogueGPT core operations.
Usage:
  roguegpt ingest --origin Machine --model openai_gpt-4o_2024-08-06 --content "..." --is-fake --lang en --prompt "..."
  roguegpt ingest --origin Human --outlet "NYT" --url "https://..." --content "..." --lang en
  roguegpt ingest-rss [--langs de en fr es] [--per-feed 2] [--dry-run | --commit]
  roguegpt retrieve [--n 5] [--origin Machine] [--model ...] [--lang en] [--is-fake]
  roguegpt stats
  roguegpt models
"""

import argparse
import json
import sys

from roguegpt import core


def _bool_arg(value: str) -> bool:
    """Parse a true/false command-line value.

    `type=bool` cannot be used here: bool("false") is True, so --is-fake false
    silently selected the opposite set of fragments.
    """
    lowered = value.strip().lower()
    if lowered in ("true", "t", "yes", "y", "1"):
        return True
    if lowered in ("false", "f", "no", "n", "0"):
        return False
    raise argparse.ArgumentTypeError(
        f"expected true or false, got {value!r}"
    )


def cmd_ingest(args):
    fragment = {
        "Content": args.content,
        "Origin": args.origin,
        "IsFake": args.is_fake,
        "ISOLanguage": args.lang,
        "MachineModel": args.model or "",
        "MachinePrompt": args.prompt or "",
        "HumanOutlet": args.outlet or "",
        "HumanURL": args.url or "",
        "IngestedVia": "cli",
    }
    try:
        result = core.save_fragment(fragment, strict_model=not args.lenient)
        print(json.dumps(result, indent=2, default=str))
    except core.ValidationError as e:
        print(json.dumps({"error": str(e)}), file=sys.stderr)
        sys.exit(1)


def cmd_retrieve(args):
    fragments = core.get_random_fragments(
        n=args.n,
        origin=args.origin,
        model=args.model,
        language=args.lang,
        is_fake=args.is_fake,
    )
    for f in fragments:
        for k, v in f.items():
            if hasattr(v, "isoformat"):
                f[k] = v.isoformat()
    print(json.dumps(fragments, indent=2))


def cmd_stats(args):
    total = core.count_fragments()
    human = core.count_fragments(origin="Human")
    machine = core.count_fragments(origin="Machine")
    print(json.dumps({"total": total, "human": human, "machine": machine}, indent=2))


def cmd_models(args):
    models = core.get_valid_models()
    for m in models:
        print(m)


def cmd_mcp(args):
    """Start the MCP server; same as the roguegpt-mcp command."""
    try:
        from roguegpt.mcp_server import main as mcp_main
    except ImportError:
        print('The MCP server needs the mcp extra: pip install "roguegpt[mcp]"', file=sys.stderr)
        sys.exit(1)
    mcp_main()


def cmd_ingest_rss(args):
    """Fetch open-license RSS feeds and stage/insert copyright-compliant fragments."""
    from roguegpt import weekly_ingest

    dry_run = not args.commit or args.dry_run
    result = weekly_ingest.run_ingestion(
        langs=args.langs,
        per_feed=args.per_feed,
        active_days=args.active_days,
        generate_ai=args.generate_ai,
        dry_run=dry_run,
    )
    print(json.dumps(result, indent=2, ensure_ascii=False))


def main():
    parser = argparse.ArgumentParser(prog="roguegpt", description="RogueGPT CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    # ingest
    p_ingest = sub.add_parser("ingest", help="Ingest a fragment")
    p_ingest.add_argument("--content", required=True)
    p_ingest.add_argument("--origin", required=True, choices=["Human", "Machine"])
    p_ingest.add_argument("--is-fake", action="store_true", default=False)
    p_ingest.add_argument("--lang", default="en")
    p_ingest.add_argument("--model", default="")
    p_ingest.add_argument("--prompt", default="")
    p_ingest.add_argument("--outlet", default="")
    p_ingest.add_argument("--url", default="")
    p_ingest.add_argument("--lenient", action="store_true", default=False)
    p_ingest.set_defaults(func=cmd_ingest)

    # ingest-rss
    from roguegpt import weekly_ingest

    p_rss = sub.add_parser(
        "ingest-rss",
        help="Fetch verified Creative Commons RSS feeds and stage or commit fragments",
    )
    weekly_ingest.add_cli_arguments(p_rss)
    p_rss.set_defaults(func=cmd_ingest_rss)

    # retrieve
    p_retrieve = sub.add_parser("retrieve", help="Retrieve random fragments")
    p_retrieve.add_argument("--n", type=int, default=1)
    p_retrieve.add_argument("--origin", default=None)
    p_retrieve.add_argument("--model", default=None)
    p_retrieve.add_argument("--lang", default=None)
    p_retrieve.add_argument(
        "--is-fake",
        type=_bool_arg,
        default=None,
        metavar="{true,false}",
        help="Filter by veracity label. argparse's bool() would treat any non-empty string, including 'false', as True.",
    )
    p_retrieve.set_defaults(func=cmd_retrieve)

    # stats
    p_stats = sub.add_parser("stats", help="Show dataset stats")
    p_stats.set_defaults(func=cmd_stats)

    # models
    p_models = sub.add_parser("models", help="List valid model identifiers")
    p_models.set_defaults(func=cmd_models)

    # mcp
    p_mcp = sub.add_parser("mcp", help="Run the MCP server over stdio (needs the mcp extra)")
    p_mcp.set_defaults(func=cmd_mcp)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
