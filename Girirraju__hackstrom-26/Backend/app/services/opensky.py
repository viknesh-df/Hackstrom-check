"""
OpenSky Network vessel/aircraft transponder tracker.
Polls live ADS-B data for vessel positions (free, no auth for anonymous).

API: https://opensky-network.org/apidoc/
Note: Anonymous access has rate limits (~100 requests/day).
"""

import time
import requests
from typing import List, Dict, Any, Optional, Tuple
from datetime import datetime, timezone
import logging

from app.services.cache import global_cache
from app.services.dedup import global_dedup

logger = logging.getLogger(__name__)

OPENSKY_API = "https://opensky-network.org/api"
CACHE_NS = "ais"


class OpenSkyService:
    """
    Polls OpenSky Network for live transponder data.
    
    Features:
        - Area-based queries for shipping lane monitoring
        - Deduplication by ICAO24 + timestamp_minute
        - TTL-based caching (5 minutes)
        - Callsign-based vessel lookup
    
    Note: OpenSky's anonymous API has rate limits. In production,
    consider registering for a free account for higher limits.
    """

    def __init__(self):
        self.api_url = OPENSKY_API
        self.timeout = None
        self._last_poll_time: float = 0
        self._poll_count: int = 0

    def fetch_states(
        self,
        bbox: Optional[Tuple[float, float, float, float]] = None,
    ) -> List[Dict[str, Any]]:
        """
        Fetch current aircraft/vessel states from OpenSky.
        
        Args:
            bbox: Bounding box (min_lat, max_lat, min_lon, max_lon).
                  If None, fetches global data (large response).
                  
        Returns:
            List of state vectors with position, velocity, etc.
        """
        url = f"{self.api_url}/states/all"
        params = {}
        if bbox:
            params = {
                "lamin": str(bbox[0]),
                "lamax": str(bbox[1]),
                "lomin": str(bbox[2]),
                "lomax": str(bbox[3]),
            }

        try:
            response = requests.get(url, params=params, timeout=self.timeout)
            response.raise_for_status()
            data = response.json()

            states = data.get("states", [])
            if not states:
                return []

            processed = []
            timestamp = data.get("time", int(time.time()))

            for state in states:
                if len(state) < 17:
                    continue

                item = {
                    "icao24": state[0],
                    "callsign": (state[1] or "").strip(),
                    "origin_country": state[2],
                    "timestamp": state[3] or timestamp,
                    "last_contact": state[4],
                    "longitude": state[5],
                    "latitude": state[6],
                    "altitude_m": state[7],  # barometric
                    "on_ground": state[8],
                    "velocity_ms": state[9],
                    "heading": state[10],  # true track in degrees
                    "vertical_rate": state[11],
                    "geo_altitude_m": state[13],
                    "squawk": state[14],
                    "spi": state[15],
                    "position_source": state[16],
                }

                # Skip items with no position
                if item["longitude"] is None or item["latitude"] is None:
                    continue

                # Dedup
                should_store, fingerprint = global_dedup.check_and_store(
                    "vessel_position",
                    {
                        "icao24": item["icao24"],
                        "timestamp": item["timestamp"],
                    },
                )
                if not should_store:
                    continue

                # Cache
                cache_key = f"{CACHE_NS}_{item['icao24']}_{item['timestamp']}"
                global_cache.set(
                    cache_key, item, data_type="vessel_position", fingerprint=fingerprint
                )

                processed.append(item)

            self._last_poll_time = time.time()
            self._poll_count += 1
            logger.info(
                f"OpenSky poll: {len(states)} states, "
                f"{len(processed)} new positions"
            )
            return processed

        except requests.exceptions.Timeout:
            logger.warning("OpenSky API request timed out")
            return []
        except requests.exceptions.RequestException as e:
            logger.error(f"OpenSky API error: {e}")
            return []
        except (ValueError, KeyError) as e:
            logger.error(f"OpenSky response parsing error: {e}")
            return []

    def fetch_by_area(
        self,
        center_lat: float,
        center_lon: float,
        radius_deg: float = 5.0,
    ) -> List[Dict[str, Any]]:
        """
        Fetch aircraft in a circular area around a point.
        Approximates circle with a bounding box.
        """
        bbox = (
            center_lat - radius_deg,
            center_lat + radius_deg,
            center_lon - radius_deg,
            center_lon + radius_deg,
        )
        return self.fetch_states(bbox=bbox)

    def get_cached_positions(self, limit: int = 50) -> List[Dict[str, Any]]:
        """Return all cached (non-expired) positions."""
        cached = global_cache.get_by_namespace(CACHE_NS)
        if cached:
            positions = [v for _, v in cached]
            positions.sort(key=lambda x: x.get("timestamp", 0), reverse=True)
            return positions[:limit]
        return []

    def track_vessel(self, icao24: str) -> Optional[Dict[str, Any]]:
        """
        Get the latest cached position for a specific vessel/aircraft.
        """
        cached = global_cache.get_by_namespace(f"{CACHE_NS}_{icao24}")
        if cached:
            # Get most recent
            positions = sorted(
                [v for _, v in cached], key=lambda x: x.get("timestamp", 0), reverse=True
            )
            return positions[0] if positions else None
        return None

    def poll(self) -> List[Dict[str, Any]]:
        """
        Single poll cycle — called by scheduler every 60 seconds.
        Polls major shipping lane areas in rotation.
        """
        # Rotate through major maritime areas
        areas = [
            ("Strait of Malacca", 3.0, 100.0, 5.0),
            ("Suez approaches", 30.0, 33.0, 3.0),
            ("Panama approaches", 9.0, -80.0, 3.0),
            ("Strait of Hormuz", 26.0, 56.0, 3.0),
            ("English Channel", 50.5, 0.0, 3.0),
            ("Singapore Strait", 1.3, 104.0, 2.0),
        ]

        area_idx = self._poll_count % len(areas)
        name, lat, lon, radius = areas[area_idx]
        logger.info(f"OpenSky polling area: {name}")
        return self.fetch_by_area(lat, lon, radius)

    @property
    def status(self) -> Dict[str, Any]:
        return {
            "last_poll_time": datetime.fromtimestamp(
                self._last_poll_time, tz=timezone.utc
            ).isoformat() if self._last_poll_time > 0 else "never",
            "total_polls": self._poll_count,
            "cached_positions": len(global_cache.get_by_namespace(CACHE_NS)),
        }


# Global instance
opensky_service = OpenSkyService()
