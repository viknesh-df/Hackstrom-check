"""
Tracking service with EONET caching and background polling.
Also integrates OpenSky for live vessel positions.

Upgrades from original:
    - EONET results are cached with 72h TTL
    - Background polling via poll_eonet()
    - Deduplication by EONET event ID
    - Live vessel tracking via OpenSky (replaces mock data)
"""

import time
import requests
from typing import List, Dict, Any
from datetime import datetime, timezone
import logging

from app.services.cache import global_cache
from app.services.dedup import global_dedup
from app.services.opensky import opensky_service

logger = logging.getLogger(__name__)

CACHE_NS = "eonet"


class TrackingService:
    def __init__(self):
        self.eonet_url = "https://eonet.gsfc.nasa.gov/api/v3/events"
        self._last_poll_time: float = 0
        self._poll_count: int = 0

    def get_natural_catastrophes(self, use_cache: bool = True) -> List[Dict[str, Any]]:
        """
        Fetches natural events from NASA EONET.
        Returns cached events if available, otherwise live-fetches.
        """
        # Check cache first
        if use_cache:
            cached = global_cache.get_by_namespace(CACHE_NS)
            if cached:
                events = [v for _, v in cached]
                events.sort(key=lambda x: x.get("title", ""))
                return events

        # Live fetch
        try:
            response = requests.get(
                self.eonet_url, params={"status": "open"}, timeout=None
            )
            if response.status_code == 200:
                events = response.json().get("events", [])
                # Filter for maritime relevance
                maritime_categories = {
                    "severeStorms", "seaLakeIce", "volcanoes",
                    "floods", "earthquakes", "wildfires",
                }
                maritime_events = []

                for e in events:
                    cats = [c["id"] for c in e.get("categories", [])]
                    is_maritime = any(c in maritime_categories for c in cats)

                    item = {
                        "id": e.get("id", ""),
                        "title": e.get("title", ""),
                        "description": e.get("description", ""),
                        "categories": e.get("categories", []),
                        "geometry": e.get("geometry", []),
                        "sources": e.get("sources", []),
                        "closed": e.get("closed", None),
                        "is_maritime_relevant": is_maritime,
                    }

                    # Dedup
                    should_store, fingerprint = global_dedup.check_and_store(
                        "eonet_event", {"id": item["id"]}
                    )

                    # Cache even if duplicate (update position)
                    cache_key = f"{CACHE_NS}_{item['id']}"
                    global_cache.set(
                        cache_key, item,
                        data_type="eonet_event",
                        fingerprint=fingerprint,
                    )

                    if is_maritime:
                        maritime_events.append(item)

                if maritime_events:
                    return maritime_events

                # Return all events if none are maritime-specific
                return [v for _, v in global_cache.get_by_namespace(CACHE_NS)][:20]
        except Exception as e:
            logger.error(f"Error fetching NASA EONET data: {e}")

        # Fallback to cache even if expired
        cached = global_cache.get_by_namespace(CACHE_NS)
        if cached:
            return [v for _, v in cached]
        return []

    def get_live_vessel_position(self, imo_number: str) -> Dict[str, Any]:
        """
        Get live vessel position via OpenSky Network.
        Falls back to cached position if live fetch fails.
        """
        # Try OpenSky cached data
        position = opensky_service.track_vessel(imo_number)
        if position:
            return {
                "imo": imo_number,
                "position": {
                    "lat": position.get("latitude", 0),
                    "lon": position.get("longitude", 0),
                },
                "altitude_m": position.get("altitude_m", 0),
                "velocity_ms": position.get("velocity_ms", 0),
                "heading": position.get("heading", 0),
                "origin_country": position.get("origin_country", ""),
                "status": "Tracked (OpenSky)",
                "last_updated": datetime.fromtimestamp(
                    position.get("timestamp", 0), tz=timezone.utc
                ).isoformat(),
                "source": "opensky_network",
            }

        # Fallback — no live position available
        return {
            "imo": imo_number,
            "position": {"lat": 0, "lon": 0},
            "status": "Position unavailable — vessel not in OpenSky coverage",
            "last_updated": None,
            "source": "none",
        }

    def poll_eonet(self) -> None:
        """
        Background poll: fetch latest EONET events.
        Called by the scheduler every 15 minutes.
        """
        try:
            self.get_natural_catastrophes(use_cache=False)
            self._last_poll_time = time.time()
            self._poll_count += 1
            logger.info(f"EONET poll #{self._poll_count} completed")
        except Exception as e:
            logger.error(f"EONET poll error: {e}")

    @property
    def status(self) -> Dict[str, Any]:
        return {
            "last_poll_time": datetime.fromtimestamp(
                self._last_poll_time, tz=timezone.utc
            ).isoformat() if self._last_poll_time > 0 else "never",
            "total_polls": self._poll_count,
            "cached_events": len(global_cache.get_by_namespace(CACHE_NS)),
        }


tracking_service = TrackingService()
