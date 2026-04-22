"""
GDELT Project news fetcher — replaces hardcoded mock news in events.py.
Fetches real-time geopolitical and maritime news from GDELT (free, no auth).

GDELT API v2 Documentation: https://api.gdeltproject.org/api/v2/doc/doc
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

# GDELT GDoc 2.0 API base URL
GDELT_DOC_API = "https://api.gdeltproject.org/api/v2/doc/doc"

# Maritime-specific search queries
MARITIME_QUERIES = [
    "maritime shipping route",
    "sea lane piracy",
    "port congestion delay",
    "suez canal panama canal",
    "shipping fuel emissions IMO",
    "tsunami earthquake sea",
    "naval blockade sanctions shipping",
]

# Cache namespace prefix
CACHE_NS = "news"


class GDELTService:
    """
    Fetches real-time geopolitical and maritime news from GDELT Project.
    Free, no API key, no auth required.
    
    Features:
        - Multiple maritime-related query rotation
        - Deduplication by article URL hash
        - TTL-based caching (48 hours)
        - Risk level classification
    """

    def __init__(self):
        self.api_url = GDELT_DOC_API
        self.timeout = None
        self._last_poll_time: float = 0
        self._poll_count: int = 0

    def fetch_maritime_news(
        self,
        query: Optional[str] = None,
        max_records: int = 25,
        timespan: str = "24h",
    ) -> List[Dict[str, Any]]:
        """
        Fetch maritime news from GDELT.
        
        Args:
            query: Custom search query. If None, uses rotating maritime queries.
            max_records: Maximum number of articles to return.
            timespan: Time window for articles (e.g., "24h", "48h", "7d").
            
        Returns:
            List of news article dicts with title, url, source, date, risk_level.
        """
        if query is None:
            # Rotate through maritime queries based on poll count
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

        try:
            response = requests.get(self.api_url, params=params, timeout=self.timeout)
            response.raise_for_status()
            data = response.json()

            articles = data.get("articles", [])
            processed = []

            for article in articles:
                item = enrich_news_item({
                    "title": article.get("title", "").strip(),
                    "url": article.get("url", ""),
                    "source": article.get("domain", article.get("source", "Unknown")),
                    "date": article.get("seendate", ""),
                    "language": article.get("language", "English"),
                    "source_country": article.get("sourcecountry", ""),
                    "image_url": article.get("socialimage", ""),
                })

                # Skip articles with no title
                if not item["title"]:
                    continue

                # Classify risk level based on keywords
                item["risk_level"] = self._classify_risk(item["title"])

                # Dedup check
                should_store, fingerprint = global_dedup.check_and_store("news", item)
                if not should_store:
                    continue

                # Cache the article
                cache_key = f"{CACHE_NS}_{fingerprint}"
                global_cache.set(
                    cache_key, item, data_type="news", fingerprint=fingerprint
                )

                processed.append(item)

            self._last_poll_time = time.time()
            logger.info(
                f"GDELT poll: fetched {len(articles)} articles, "
                f"{len(processed)} new (deduped) for query '{query}'"
            )
            return processed

        except requests.exceptions.Timeout:
            logger.warning("GDELT API request timed out")
            return []
        except requests.exceptions.RequestException as e:
            logger.error(f"GDELT API error: {e}")
            return []
        except (ValueError, KeyError) as e:
            logger.error(f"GDELT response parsing error: {e}")
            return []

    def get_cached_news(self, limit: int = 20) -> List[Dict[str, Any]]:
        """
        Return all cached (non-expired) news articles.
        Returns empty list if cache hasn't been populated yet (non-blocking).
        """
        cached = global_cache.get_by_namespace(CACHE_NS)
        if cached:
            articles = [enrich_news_item(v) for _, v in cached]
            # Sort by date descending
            articles.sort(key=lambda x: x.get("date", ""), reverse=True)
            return articles[:limit]
        return []

    def poll(self) -> List[Dict[str, Any]]:
        """
        Single poll cycle — called by the scheduler every 30 minutes.
        Fetches news for the next maritime query in rotation.
        """
        return self.fetch_maritime_news()

    @staticmethod
    def _classify_risk(title: str) -> str:
        """
        Classify risk level of a news article based on keywords.
        Returns: 'high', 'medium', 'low', or 'none'
        """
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
        }


# Global instance
gdelt_service = GDELTService()
