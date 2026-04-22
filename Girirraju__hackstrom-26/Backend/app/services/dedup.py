"""
Deduplication engine for incoming data items.
Each data type has a unique fingerprint strategy to prevent duplicate storage.
"""

import hashlib
import time
import threading
from typing import Optional, Set, Dict, Any
import logging

logger = logging.getLogger(__name__)


class DedupEngine:
    """
    Every incoming data item gets a unique fingerprint.
    If the fingerprint already exists in the store, the item is DISCARDED.
    
    Fingerprint strategies per data type:
        - weather:         lat_lon_forecast_hour
        - eonet_event:     NASA event ID
        - earthquake:      USGS event ID
        - news:            MD5 hash of article URL
        - vessel_position: ICAO24 + timestamp_minute
        - country:         country code
        - geocode:         MD5 hash of query string
    """

    def __init__(self, max_fingerprints: int = 50_000):
        self._seen: Dict[str, float] = {}  # fingerprint -> timestamp_added
        self._lock = threading.RLock()
        self._max_fingerprints = max_fingerprints
        self._stats = {
            "total_checked": 0,
            "duplicates_rejected": 0,
            "unique_accepted": 0,
        }

    def compute_fingerprint(self, data_type: str, item: dict) -> str:
        """
        Compute a unique fingerprint for a data item based on its type.
        Returns a string fingerprint that uniquely identifies this data point.
        """
        if data_type == "weather":
            # Same location + same hour = duplicate
            lat = round(item.get("lat", 0), 2)
            lon = round(item.get("lon", 0), 2)
            hour = item.get("forecast_hour", "")
            return f"wx_{lat}_{lon}_{hour}"

        elif data_type == "marine_weather":
            lat = round(item.get("lat", 0), 2)
            lon = round(item.get("lon", 0), 2)
            param = item.get("parameter", "")
            hour = item.get("forecast_hour", "")
            return f"mwx_{lat}_{lon}_{param}_{hour}"

        elif data_type == "eonet_event":
            # NASA assigns unique event IDs
            return f"eonet_{item.get('id', '')}"

        elif data_type == "earthquake":
            # USGS assigns unique event IDs
            return f"usgs_{item.get('id', '')}"

        elif data_type == "news":
            # Hash the URL — same article = same hash
            url = item.get("url", item.get("title", ""))
            url_hash = hashlib.md5(url.encode()).hexdigest()
            return f"news_{url_hash}"

        elif data_type == "vessel_position":
            # Same vessel + same minute = duplicate
            icao24 = item.get("icao24", item.get("callsign", ""))
            ts = item.get("timestamp", int(time.time()))
            return f"ais_{icao24}_{ts // 60}"

        elif data_type == "country":
            return f"country_{item.get('cca2', item.get('code', ''))}"

        elif data_type == "geocode":
            query = item.get("query", "")
            query_hash = hashlib.md5(query.lower().strip().encode()).hexdigest()
            return f"geo_{query_hash}"

        else:
            # Fallback: hash the entire item
            item_str = str(sorted(item.items())) if isinstance(item, dict) else str(item)
            return f"unknown_{hashlib.md5(item_str.encode()).hexdigest()}"

    def should_store(self, fingerprint: str) -> bool:
        """
        Check if data with this fingerprint should be stored.
        Returns True if new (not seen before), False if duplicate.
        """
        with self._lock:
            self._stats["total_checked"] += 1

            if fingerprint in self._seen:
                self._stats["duplicates_rejected"] += 1
                return False

            # Evict oldest fingerprints if at capacity
            if len(self._seen) >= self._max_fingerprints:
                self._evict_oldest(count=self._max_fingerprints // 10)

            self._seen[fingerprint] = time.time()
            self._stats["unique_accepted"] += 1
            return True

    def check_and_store(self, data_type: str, item: dict) -> tuple:
        """
        Convenience method: compute fingerprint and check in one call.
        Returns (should_store: bool, fingerprint: str).
        """
        fp = self.compute_fingerprint(data_type, item)
        return self.should_store(fp), fp

    def remove_fingerprint(self, fingerprint: str) -> bool:
        """Remove a fingerprint from the seen set (e.g., when data is evicted from cache)."""
        with self._lock:
            if fingerprint in self._seen:
                del self._seen[fingerprint]
                return True
            return False

    def _evict_oldest(self, count: int = 1000) -> int:
        """Remove the oldest fingerprints to make room."""
        evicted = 0
        sorted_fps = sorted(self._seen.items(), key=lambda x: x[1])
        for fp, _ in sorted_fps[:count]:
            del self._seen[fp]
            evicted += 1
        logger.debug(f"Dedup engine evicted {evicted} oldest fingerprints")
        return evicted

    def clear_by_type(self, data_type: str) -> int:
        """Clear all fingerprints for a specific data type prefix."""
        prefix_map = {
            "weather": "wx_",
            "marine_weather": "mwx_",
            "eonet_event": "eonet_",
            "earthquake": "usgs_",
            "news": "news_",
            "vessel_position": "ais_",
            "country": "country_",
            "geocode": "geo_",
        }
        prefix = prefix_map.get(data_type, f"{data_type}_")
        removed = 0
        with self._lock:
            keys_to_remove = [k for k in self._seen if k.startswith(prefix)]
            for k in keys_to_remove:
                del self._seen[k]
                removed += 1
        return removed

    def clear_all(self) -> None:
        """Clear all fingerprints."""
        with self._lock:
            self._seen.clear()

    @property
    def stats(self) -> Dict[str, Any]:
        with self._lock:
            total = self._stats["total_checked"]
            collision_rate = (
                self._stats["duplicates_rejected"] / total * 100
            ) if total > 0 else 0
            return {
                **self._stats,
                "active_fingerprints": len(self._seen),
                "max_fingerprints": self._max_fingerprints,
                "collision_rate_percent": round(collision_rate, 3),
            }


# Global dedup engine instance
global_dedup = DedupEngine(max_fingerprints=50_000)
