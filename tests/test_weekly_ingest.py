"""Offline unit tests for roguegpt.weekly_ingest (no network, no MongoDB)."""

from roguegpt.weekly_ingest import (
    FeedSpec,
    clean_html,
    extract_topic_seed,
    format_attribution,
    load_open_license_feeds,
)


class TestLoadOpenLicenseFeeds:
    def test_loads_ten_verified_feeds(self):
        feeds = load_open_license_feeds()
        assert len(feeds) == 10
        assert all(isinstance(feed, FeedSpec) for feed in feeds)

    def test_covers_all_four_languages(self):
        feeds = load_open_license_feeds()
        langs = {feed.lang for feed in feeds}
        assert langs == {"en", "de", "fr", "es"}

    def test_all_feeds_carry_cc_license_and_public_display(self):
        feeds = load_open_license_feeds()
        for feed in feeds:
            assert feed.license.startswith("CC "), f"unexpected license: {feed.license}"
            assert feed.license_url.startswith("https://creativecommons.org/licenses/")
            assert feed.attribution
            assert feed.public_display_allowed is True


class TestCleanHtml:
    def test_strips_figure_and_figcaption(self):
        raw = (
            "<p>Parliament adopted the new AI transparency rule.</p>"
            "<figure><img src='https://example.org/a.jpg' alt='Photo'>"
            "<figcaption>Photo credit: Agency / Example</figcaption></figure>"
            "<p>The vote passed with broad cross-party support.</p>"
        )
        cleaned = clean_html(raw)
        assert "Photo credit" not in cleaned
        assert "<figure" not in cleaned
        assert "Parliament adopted the new AI transparency rule." in cleaned
        assert "The vote passed with broad cross-party support." in cleaned

    def test_strips_wordpress_and_read_more_boilerplate(self):
        raw = (
            "<p>Independent journalists published a new dataset on public spending. "
            "The post Public spending tracker appeared first on Global Voices.</p>"
        )
        assert clean_html(raw) == "Independent journalists published a new dataset on public spending."

        raw_de = "<p>Neue Analyse zu digitalen Freiheitsrechten. ... Weiterlesen »</p>"
        assert clean_html(raw_de) == "Neue Analyse zu digitalen Freiheitsrechten."

    def test_strips_eu_source_footer_and_handles_empty(self):
        raw = "<p>MEPs approved the budget update. Source : © European Union, 2026 - EP</p>"
        assert clean_html(raw) == "MEPs approved the budget update."
        assert clean_html("") == ""


class TestExtractTopicSeed:
    def test_truncates_to_at_most_nine_words(self):
        headline = (
            "European regulators propose sweeping transparency rules for foundation "
            "models deployed across municipal public services in 2026"
        )
        seed = extract_topic_seed(headline)
        assert len(seed.split()) <= 9
        assert seed == (
            "European regulators propose sweeping transparency rules for foundation models"
        )

    def test_strips_press_release_prefixes(self):
        assert extract_topic_seed("Press release: New energy grid plan") == "New energy grid plan"
        assert (
            extract_topic_seed("Communiqué de presse - Réforme numérique européenne")
            == "Réforme numérique européenne"
        )
        assert (
            extract_topic_seed("Nota de prensa: Datos abiertos municipales")
            == "Datos abiertos municipales"
        )
        assert extract_topic_seed("[Update] Digital privacy audit") == "Digital privacy audit"


class TestFormatAttribution:
    def _sample_feed(self) -> FeedSpec:
        return FeedSpec(
            id="globalvoices-en",
            lang="en",
            outlet="Global Voices (EN)",
            url="https://globalvoices.org/feed/",
            category="general",
            style="Global Voices",
            license="CC BY 3.0",
            license_url="https://creativecommons.org/licenses/by/3.0/",
            attribution="Global Voices (CC BY 3.0)",
            public_display_allowed=True,
        )

    def test_combines_distinct_creator_and_feed_attribution(self):
        feed = self._sample_feed()
        assert format_attribution(feed, "Jane Doe") == "Jane Doe / Global Voices (CC BY 3.0)"

    def test_avoids_duplicate_outlet_or_empty_creator(self):
        feed = self._sample_feed()
        assert format_attribution(feed, "") == "Global Voices (CC BY 3.0)"
        assert format_attribution(feed, "Global Voices") == "Global Voices (CC BY 3.0)"
        assert format_attribution(feed, "Global Voices Editorial") == "Global Voices (CC BY 3.0)"
