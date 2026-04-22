"""
Event monitoring service — unified hub for GDELT news + social sentiment.

Integrates:
    - GDELT real-time maritime news (free, no auth)
    - Reddit social sentiment (free, no auth)
    - Cached + background-polled data
"""

import os
from typing import List, Dict, Any
import logging

from app.services.gdelt import gdelt_service
from app.services.social_sentiment import social_sentiment_service

logger = logging.getLogger(__name__)


class EventMonitoringService:
    def __init__(self):
        pass

    def get_maritime_news(
        self,
        query: str = "maritime shipping route fuel optimization",
        limit: int = 10,
    ) -> List[Dict[str, Any]]:
        """
        Fetches latest maritime news from GDELT.
        Returns cached data if available, otherwise fetches live.
        """
        # Try cached news first (instant response)
        cached = gdelt_service.get_cached_news(limit=limit)
        if cached:
            return cached

        # Live fetch from GDELT
        try:
            articles = gdelt_service.fetch_maritime_news(
                query=query,
                max_records=limit,
                timespan="48h",
            )
            if articles:
                return articles
        except Exception as e:
            logger.error(f"GDELT fetch failed: {e}")

        # Ultimate fallback
        logger.warning("Returning fallback news — all live sources unavailable")
        return [
            {
                "title": "Live maritime news temporarily unavailable — GDELT service recovering",
                "source": "GubernatorSystem",
                "risk_level": "none",
                "date": "",
                "url": "",
            }
        ]

    def get_social_feed(self, platform: str = "reddit", limit: int = 15) -> List[Dict[str, Any]]:
        """
        Get social media sentiment feed.
        Now powered by Reddit public JSON API (no auth required).
        """
        return social_sentiment_service.get_social_feed(platform=platform, limit=limit)

    def get_social_sentiment(self) -> Dict[str, Any]:
        """Get aggregated maritime social sentiment with risk alerts."""
        return social_sentiment_service.get_maritime_sentiment()

    @property
    def status(self) -> Dict[str, Any]:
        return {
            "news": gdelt_service.status,
            "social": social_sentiment_service.status,
        }


event_service = EventMonitoringService()
