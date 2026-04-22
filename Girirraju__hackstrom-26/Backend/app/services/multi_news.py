"""
Multi-source news aggregator — fetches from multiple free news APIs.
Uses GDELT, Spaceflight News API, and other free sources (no API keys required).

Free APIs used:
    - GDELT Project (maritime/geopolitical news)
    - Spaceflight News API (general tech/science news)
"""

import time
import hashlib
import requests
from typing import List, Dict, Any, Optional
from datetime import datetime, timezone
import logging

from app.services.cache import global_cache
from app.services.dedup import global_dedup
from app.services.news_relevance import enrich_news_item

logger = logging.getLogger(__name__)

# ─────────────────────────────
# API Endpoints (all free, no auth)
# ─────────────────────────────

GDELT_DOC_API = "https://api.gdeltproject.org/api/v2/doc/doc"
SPACEFLIGHT_NEWS_API = "https://api.spaceflightnewsapi.net/v4/articles"

# Maritime-specific search queries
MARITIME_QUERIES = [
    "maritime shipping route",
    "sea lane piracy",
    "port congestion delay",
    "suez canal panama canal",
    "shipping fuel emissions IMO",
    "tsunami earthquake sea",
    "naval blockade sanctions shipping",
    "maritime trade logistics",
    "ocean freight transport",
]

CACHE_NS = "news"


class MultiNewsService:
    """
    Aggregates news from multiple free sources:
        - GDELT (maritime/geopolitical)
        - Spaceflight News API (general tech/science)
    
    Features:
        - Multiple source aggregation
        - Deduplication by URL hash
        - TTL-based caching (48 hours)
        - Risk level classification
        - Fallback chain if one source fails
    """

    def __init__(self):
        self.timeout = None
        self._last_poll_time: float = 0
        self._poll_count: int = 0

    def fetch_gdelt_news(
        self,
        query: Optional[str] = None,
        max_records: int = 15,
        timespan: str = "24h",
    ) -> List[Dict[str, Any]]:
        """Fetch news from GDELT Project."""
        if query is None:
            query = MARITIME_QUERIES[self._poll_count % len(MARITIME_QUERIES)]
            self._poll_count += 1

        params = {
            "query": query,
            "mode": "ArtList",
            "maxrecords": str(max_records),
            "timespan": timespan,
            "format": "json",
            "sort": "DateDesc",
        }

        # Retry logic for unreliable endpoints
        attempts = 0
        max_attempts = 3
        backoff = 1.0
        data = None
        while attempts < max_attempts:
            try:
                response = requests.get(GDELT_DOC_API, params=params, timeout=self.timeout)
                response.raise_for_status()
                data = response.json()
                break
            except Exception as e:
                attempts += 1
                logger.warning(f"GDELT fetch attempt {attempts} failed: {e}")
                time.sleep(backoff)
                backoff *= 2

        if data is None:
            logger.warning("GDELT fetch failed after retries")
            return []

        articles = data.get("articles", []) or []
        processed = []

        for article in articles:
            item = enrich_news_item({
                "title": article.get("title", "").strip(),
                "url": article.get("url", ""),
                "source": article.get("domain", article.get("source", "GDELT")),
                "date": article.get("seendate", ""),
                "language": article.get("language", "English"),
                "source_country": article.get("sourcecountry", ""),
                "image_url": article.get("socialimage", ""),
                "source_type": "gdelt",
            })

            if not item["title"]:
                continue

            item["risk_level"] = self._classify_risk(item["title"])

            should_store, fingerprint = global_dedup.check_and_store("news", item)
            if not should_store:
                continue

            cache_key = f"{CACHE_NS}_{fingerprint}"
            global_cache.set(cache_key, item, data_type="news", fingerprint=fingerprint)
            processed.append(item)

        logger.info(f"GDELT: fetched {len(processed)} new articles")
        return processed

        # end fetch_gdelt_news

    def fetch_spaceflight_news(self, limit: int = 10) -> List[Dict[str, Any]]:
        """Fetch news from Spaceflight News API (free, no auth)."""
        try:
            response = requests.get(
                SPACEFLIGHT_NEWS_API,
                params={"limit": limit, "ordering": "-published_at"},
                timeout=self.timeout,
            )
            response.raise_for_status()
            data = response.json()

            articles = data.get("results", [])
            processed = []

            for article in articles:
                item = enrich_news_item({
                    "title": article.get("title", "").strip(),
                    "url": article.get("url", ""),
                    "source": article.get("news_site", "Spaceflight News"),
                    "date": article.get("published_at", ""),
                    "image_url": article.get("image_url", ""),
                    "summary": article.get("summary", ""),
                    "source_type": "spaceflight",
                })

                if not item["title"]:
                    continue

                # Filter for maritime/transportation related articles
                if item.get("is_maritime_relevant"):
                    item["risk_level"] = self._classify_risk(item["title"])

                    # Dedup check
                    should_store, fingerprint = global_dedup.check_and_store("news", item)
                    if not should_store:
                        continue

                    cache_key = f"{CACHE_NS}_{fingerprint}"
                    global_cache.set(cache_key, item, data_type="news", fingerprint=fingerprint)

                    processed.append(item)

            logger.info(f"Spaceflight News: fetched {len(processed)} relevant articles")
            return processed

        except Exception as e:
            logger.warning(f"Spaceflight News fetch failed: {e}")
            return []

    def fetch_all_sources(self, limit: int = 20) -> List[Dict[str, Any]]:
        """
        Fetch from all available sources and merge results.
        Returns deduplicated, sorted articles.
        """
        all_articles = []

        # Fetch from GDELT (primary source)
        gdelt_articles = self.fetch_gdelt_news(max_records=limit // 2)
        all_articles.extend(gdelt_articles)

        # Fetch from Spaceflight News (backup source)
        spaceflight_articles = self.fetch_spaceflight_news(limit=limit // 2)
        all_articles.extend(spaceflight_articles)

        # Sort by date (most recent first)
        all_articles.sort(
            key=lambda x: x.get("date", ""),
            reverse=True
        )

        self._last_poll_time = time.time()
        logger.info(f"Multi-source news: aggregated {len(all_articles)} total articles")
        return all_articles[:limit]

    def get_cached_news(self, limit: int = 20) -> List[Dict[str, Any]]:
        """Return all cached (non-expired) news articles."""
        cached = global_cache.get_by_namespace(CACHE_NS)
        if cached:
            articles = [enrich_news_item(v) for _, v in cached]
            articles.sort(key=lambda x: x.get("date", ""), reverse=True)
            return articles[:limit]
        return []

    def poll(self) -> List[Dict[str, Any]]:
        """Single poll cycle — called by scheduler every 30 minutes."""
        return self.fetch_all_sources(limit=25)

    @staticmethod
    def _classify_risk(title: str) -> str:
        """Classify risk level based on keywords."""
        title_lower = title.lower()

        high_risk = [
            "piracy", "attack", "hijack", "missile", "war", "conflict",
            "blockade", "sanction", "seizure", "explosion", "collision",
            "tsunami", "cyclone", "hurricane", "typhoon",
        ]
        medium_risk = [
            "delay", "congestion", "restriction", "closure", "draft limit",
            "storm", "warning", "disruption", "diversion", "grounding",
            "spill", "leak", "fire",
        ]
        low_risk = [
            "new route", "regulation", "emission", "inspection", "audit",
            "port", "canal", "maintenance", "upgrade",
        ]

        for kw in high_risk:
            if kw in title_lower:
                return "high"
        for kw in medium_risk:
            if kw in title_lower:
                return "medium"
        for kw in low_risk:
            if kw in title_lower:
                return "low"
        return "none"

    @property
    def status(self) -> Dict[str, Any]:
        return {
            "last_poll_time": datetime.fromtimestamp(
                self._last_poll_time, tz=timezone.utc
            ).isoformat() if self._last_poll_time > 0 else "never",
            "total_polls": self._poll_count,
            "cached_articles": len(global_cache.get_by_namespace(CACHE_NS)),
            "sources": ["GDELT", "Spaceflight News API"],
        }


# Global instance
multi_news_service = MultiNewsService()
