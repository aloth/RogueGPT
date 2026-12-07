"""Import-level smoke test for the MCP server.

Issue #3 (JOSS review): the server failed at import time, so importing the
module is enough to catch the regression. `FastMCP` rejected the `version` and
`description` kwargs from mcp 1.13 onwards, and `mcp.server.fastmcp` does not
exist before 1.2 at all.

Skipped when the optional `mcp` extra is absent, so the default `.[dev]` test
run stays green.
"""

import pytest

mcp_pkg = pytest.importorskip("mcp", reason="optional 'mcp' extra not installed")


def test_mcp_server_imports():
    """The module must import; construction of FastMCP happens at import time."""
    from roguegpt import mcp_server

    assert mcp_server.mcp is not None


def test_server_name_is_set():
    from roguegpt import mcp_server

    assert mcp_server.mcp.name == "RogueGPT"


def test_expected_tools_are_defined():
    from roguegpt import mcp_server

    assert callable(mcp_server.ingest_fragment)
    assert callable(mcp_server.retrieve_fragments)


def test_ingest_fragment_forwards_optional_license_fields(monkeypatch):
    from roguegpt import mcp_server

    captured = {}

    def fake_save_fragment(fragment, strict_model=True):
        captured["fragment"] = fragment
        captured["strict_model"] = strict_model
        return {"fragment_id": "abc123", "warnings": []}

    monkeypatch.setattr(mcp_server.core, "save_fragment", fake_save_fragment)

    result = mcp_server.ingest_fragment(
        content="Verified open-license report.",
        origin="Human",
        is_fake=False,
        iso_language="en",
        human_outlet="Global Voices (EN)",
        human_url="https://globalvoices.org/example",
        license="CC BY 3.0",
        license_url="https://creativecommons.org/licenses/by/3.0/",
        attribution="Jane Doe / Global Voices (CC BY 3.0)",
        public_display_allowed=True,
    )

    assert result["status"] == "ok"
    assert captured["fragment"]["License"] == "CC BY 3.0"
    assert captured["fragment"]["LicenseURL"] == "https://creativecommons.org/licenses/by/3.0/"
    assert captured["fragment"]["Attribution"] == "Jane Doe / Global Voices (CC BY 3.0)"
    assert captured["fragment"]["PublicDisplayAllowed"] is True


def test_ingest_fragment_omits_optional_license_fields_by_default(monkeypatch):
    from roguegpt import mcp_server

    captured = {}

    def fake_save_fragment(fragment, strict_model=True):
        captured["fragment"] = fragment
        return {"fragment_id": "def456", "warnings": []}

    monkeypatch.setattr(mcp_server.core, "save_fragment", fake_save_fragment)

    result = mcp_server.ingest_fragment(
        content="Synthetic test fragment.",
        origin="Machine",
        is_fake=True,
        machine_model="openai_gpt-4o_2024-08-06",
    )

    assert result["status"] == "ok"
    for field in ("License", "LicenseURL", "Attribution", "PublicDisplayAllowed"):
        assert field not in captured["fragment"]
