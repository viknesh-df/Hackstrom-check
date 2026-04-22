"""
Shared maritime/logistics/political relevance tagging for news items.
"""

from __future__ import annotations

from typing import Any, Dict, Iterable


KEYWORD_WEIGHTS = {
    "maritime": {
        "maritime": 3,
        "shipping": 3,
        "ship": 2,
        "vessel": 2,
        "fleet": 2,
        "port": 2,
        "harbor": 2,
        "harbour": 2,
        "cargo": 2,
        "freight": 2,
        "ocean": 2,
        "sea": 2,
        "seaborne": 3,
        "offshore": 2,
        "naval": 2,
        "canal": 2,
        "chokepoint": 3,
        "suez": 3,
        "panama": 3,
        "hormuz": 3,
        "malacca": 3,
        "bab el-mandeb": 4,
        "red sea": 3,
        "container": 2,
        "tanker": 2,
        "bulk carrier": 2,
        "imo": 2,
    },
    "logistics": {
        "logistics": 4,
        "supply chain": 4,
        "supply-chain": 4,
        "cargo": 3,
        "freight": 3,
        "container": 3,
        "terminal": 2,
        "warehouse": 2,
        "inventory": 2,
        "customs": 2,
        "shipment": 3,
        "transit": 2,
        "lead time": 3,
        "delay": 3,
        "disruption": 3,
        "congestion": 4,
        "bottleneck": 3,
        "reroute": 2,
        "diversion": 2,
        "throughput": 2,
        "berth": 2,
        "queue": 2,
        "backlog": 3,
        "truck": 1,
        "rail": 1,
        "port strike": 4,
        "dockworker": 3,
    },
    "political": {
        "sanction": 4,
        "sanctions": 4,
        "tariff": 3,
        "embargo": 4,
        "blockade": 5,
        "war": 4,
        "conflict": 3,
        "ceasefire": 3,
        "military": 3,
        "navy": 2,
        "naval": 2,
        "missile": 4,
        "attack": 3,
        "rebel": 2,
        "houthi": 5,
        "yemen": 3,
        "iran": 3,
        "china": 2,
        "taiwan": 3,
        "russia": 2,
        "ukraine": 2,
        "government": 2,
        "election": 2,
        "parliament": 2,
        "minister": 2,
        "policy": 2,
        "regulation": 2,
        "regulatory": 2,
        "trade deal": 3,
        "geopolitical": 4,
    },
}


def _normalize_text(parts: Iterable[Any]) -> str:
    text = " ".join(str(part or "") for part in parts)
    return " ".join(text.lower().split())


def _score_category(text: str, category: str) -> int:
    total = 0
    max_total = sum(KEYWORD_WEIGHTS[category].values()) or 1

    for keyword, weight in KEYWORD_WEIGHTS[category].items():
        if keyword in text:
            total += weight

    return min(100, round((total / max_total) * 100))


def enrich_news_item(item: Dict[str, Any]) -> Dict[str, Any]:
    """
    Attach consistent relevance tags and scores to a news item.
    """
    enriched = dict(item)
    text = _normalize_text(
        [
            enriched.get("title"),
            enriched.get("headline"),
            enriched.get("summary"),
            enriched.get("source"),
            enriched.get("source_country"),
        ]
    )

    maritime_score = _score_category(text, "maritime")
    logistics_score = _score_category(text, "logistics")
    political_score = _score_category(text, "political")

    tags = []
    if maritime_score >= 15 or logistics_score >= 20:
        tags.append("maritime")
    if logistics_score >= 20:
        tags.append("logistics")
    if political_score >= 20:
        tags.append("political")

    if any(token in text for token in ("suez", "panama", "hormuz", "malacca", "bab el-mandeb", "red sea")):
        tags.append("chokepoint")
    if any(token in text for token in ("attack", "missile", "piracy", "blockade", "sanction", "war")):
        tags.append("security")
    if any(token in text for token in ("regulation", "regulatory", "imo", "policy", "emission")):
        tags.append("regulation")

    enriched["relevance_scores"] = {
        "maritime": maritime_score,
        "logistics": logistics_score,
        "political": political_score,
    }
    enriched["relevance_tags"] = sorted(set(tags))
    enriched["is_maritime_relevant"] = "maritime" in enriched["relevance_tags"]
    enriched["is_logistics_relevant"] = "logistics" in enriched["relevance_tags"]
    enriched["is_political_relevant"] = "political" in enriched["relevance_tags"]
    return enriched
