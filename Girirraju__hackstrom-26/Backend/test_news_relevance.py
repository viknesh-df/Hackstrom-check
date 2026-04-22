from app.services.news_relevance import enrich_news_item


def test_enrich_news_item_flags_logistics_and_political_relevance():
    item = enrich_news_item(
        {
            "title": "Red Sea shipping delays worsen as new sanctions disrupt cargo flows",
            "summary": "Port congestion and rerouting continue after political escalation.",
            "source": "Example Maritime Wire",
        }
    )

    assert item["is_maritime_relevant"] is True
    assert item["is_logistics_relevant"] is True
    assert item["is_political_relevant"] is True
    assert "logistics" in item["relevance_tags"]
    assert "political" in item["relevance_tags"]
    assert item["relevance_scores"]["logistics"] >= 20
    assert item["relevance_scores"]["political"] >= 20


def test_enrich_news_item_avoids_political_tag_for_pure_operations_headline():
    item = enrich_news_item(
        {
            "title": "Port terminal expands container throughput to ease supply chain backlog",
            "summary": "Operators added berth capacity and improved truck turn times.",
            "source": "Port Operations Daily",
        }
    )

    assert item["is_maritime_relevant"] is True
    assert item["is_logistics_relevant"] is True
    assert item["is_political_relevant"] is False
