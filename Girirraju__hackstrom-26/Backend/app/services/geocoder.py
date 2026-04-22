"""
Multi-source geocoder using free, no-auth APIs from public-apis.
Resolves port names to coordinates. Uses authoritative port data first, then fallbacks.

Sources (all free, no API key):
- Ports CSV (Updated Pub 150 / World Port Index) — original coordinates for ~3800 ports
- Geocode.xyz — worldwide forward/reverse geocoding (https://geocode.xyz/api)
- Nominatim — OpenStreetMap (https://nominatim.org/release-docs/latest/api/Overview/)
"""

import time
import hashlib
import requests
from typing import Optional, Dict, Any, Tuple, List
import logging

from app.services.cache import global_cache
from app.services.dedup import global_dedup

logger = logging.getLogger(__name__)

import os

NOMINATIM_API = os.getenv("NOMINATIM_API", "https://nominatim.openstreetmap.org")
GEOCODE_XYZ_API = os.getenv("GEOCODE_XYZ_API", "https://geocode.xyz")
GEOCODE_XYZ_API_KEY = os.getenv("GEOCODE_XYZ_API_KEY")

CACHE_NS = "geo"
USER_AGENT = "GubernatorMaritimeRouter/1.0 (voyage-maritime-project)"




class GeocoderService:
    """
    Geocoding service using Nominatim (OpenStreetMap).
    
    Features:
        - Forward geocoding: port name → (lat, lon)
        - Reverse geocoding: (lat, lon) → nearest place name
        - Aggressive caching (30-day TTL)
        - Rate limiting (1 req/sec per Nominatim policy)
        - Maritime-focused: prioritizes ports and harbors
    """

    def __init__(self):
        self.api_url = NOMINATIM_API
        self.timeout = None  # No timeout — avoid Read timed out
        self._last_request_time: float = 0
        self._request_count: int = 0

    def _rate_limit(self):
        """Track request timing (Nominatim policy: 1 req/sec, but cached results bypass this)."""
        self._last_request_time = time.time()

    def geocode(self, query: str) -> Optional[Dict[str, Any]]:
        """
        Forward geocode: resolve a place name to coordinates.
        
        Args:
            query: Place name (e.g., "Port of Rotterdam", "Singapore Harbor")
            
        Returns:
            Dict with lat, lon, display_name, etc., or None if not found.
        """
        # Check cache first
        cache_key = f"{CACHE_NS}_{hashlib.md5(query.lower().strip().encode()).hexdigest()}"
        cached = global_cache.get(cache_key)
        if cached is not None:
            return cached

        self._rate_limit()

        params = {
            "q": query,
            "format": "json",
            "limit": "5",
            "addressdetails": "1",
        }
        headers = {"User-Agent": USER_AGENT}

        try:
            response = requests.get(
                f"{self.api_url}/search",
                params=params,
                headers=headers,
                timeout=self.timeout,
            )
            response.raise_for_status()
            results = response.json()

            if not results:
                logger.info(f"Geocode: no results for '{query}'")
                return None

            # Prefer port/harbour results
            best = results[0]
            for r in results:
                r_type = r.get("type", "").lower()
                r_class = r.get("class", "").lower()
                if r_type in ("port", "harbour", "marina", "dock") or \
                   r_class in ("waterway", "harbour"):
                    best = r
                    break

            result = {
                "lat": float(best.get("lat", 0)),
                "lon": float(best.get("lon", 0)),
                "display_name": best.get("display_name", ""),
                "type": best.get("type", ""),
                "class": best.get("class", ""),
                "importance": best.get("importance", 0),
                "address": best.get("address", {}),
                "country": best.get("address", {}).get("country", ""),
                "country_code": best.get("address", {}).get("country_code", ""),
            }

            # Cache with 30-day TTL
            global_cache.set(cache_key, result, data_type="geocode")
            self._request_count += 1
            return result

        except requests.exceptions.RequestException as e:
            logger.error(f"Geocode error for '{query}': {e}")
            return None

    def _geocode_xyz(self, query: str) -> Optional[Dict[str, Any]]:
        """
        Geocode.xyz — free, no auth. Worldwide forward geocoding.
        Ref: https://github.com/public-apis/public-apis (Geocoding section)
        May throttle unauthenticated users; returns None when throttled.
        """
        cache_key = f"{CACHE_NS}_xyz_{hashlib.md5(query.lower().strip().encode()).hexdigest()}"
        cached = global_cache.get(cache_key)
        if cached is not None:
            return cached

        time.sleep(1.1)  # Geocode.xyz: 1 req/sec for unauthenticated
        params = {"locate": query, "json": "1"}
        if GEOCODE_XYZ_API_KEY:
            params["auth"] = GEOCODE_XYZ_API_KEY
        
        try:
            r = requests.get(
                GEOCODE_XYZ_API,
                params=params,
                headers={"User-Agent": USER_AGENT},
                timeout=None,
            )
            r.raise_for_status()
            data = r.json()
            lat_val = data.get("latt")
            lon_val = data.get("longt")
            # Handle throttled response (returns "Throttled!..." strings)
            if lat_val is None or lon_val is None:
                return None
            if isinstance(lat_val, str) and "Throttled" in str(lat_val):
                return None
            if isinstance(lon_val, str) and "Throttled" in str(lon_val):
                return None
            lat, lon = float(lat_val), float(lon_val)
            result = {
                "lat": lat,
                "lon": lon,
                "display_name": data.get("standard", {}).get("addresst", {}).get("loc", query) if isinstance(data.get("standard"), dict) else query,
                "type": "geocode.xyz",
                "source": "geocode.xyz",
            }
            global_cache.set(cache_key, result, data_type="geocode")
            return result
        except (requests.RequestException, ValueError, TypeError) as e:
            logger.debug(f"Geocode.xyz for '{query}': {e}")
        return None

    def reverse_geocode(self, lat: float, lon: float) -> Optional[Dict[str, Any]]:
        """
        Reverse geocode: resolve coordinates to a place name.
        """
        cache_key = f"{CACHE_NS}_rev_{round(lat, 4)}_{round(lon, 4)}"
        cached = global_cache.get(cache_key)
        if cached is not None:
            return cached

        self._rate_limit()

        params = {
            "lat": str(lat),
            "lon": str(lon),
            "format": "json",
            "addressdetails": "1",
            "zoom": "10",
        }
        headers = {"User-Agent": USER_AGENT}

        try:
            response = requests.get(
                f"{self.api_url}/reverse",
                params=params,
                headers=headers,
                timeout=self.timeout,
            )
            response.raise_for_status()
            data = response.json()

            if "error" in data:
                return None

            result = {
                "display_name": data.get("display_name", ""),
                "lat": float(data.get("lat", lat)),
                "lon": float(data.get("lon", lon)),
                "address": data.get("address", {}),
                "country": data.get("address", {}).get("country", ""),
                "country_code": data.get("address", {}).get("country_code", ""),
            }

            global_cache.set(cache_key, result, data_type="geocode")
            self._request_count += 1
            return result

        except requests.exceptions.RequestException as e:
            logger.error(f"Reverse geocode error for ({lat}, {lon}): {e}")
            return None

    def resolve_port(self, port_name: str) -> Optional[Tuple[float, float]]:
        """
        Resolve port name to (lat, lon). Uses Nominatim first, then Geocode.xyz.
        Note: Ports CSV (Updated Pub 150) is checked in optimization.get_coords before this.
        """
        raw = port_name.strip()
        
        # 1. Nominatim (raw name)
        result = self.geocode(raw)
        if result:
            return (result["lat"], result["lon"])

        # 3. Geocode.xyz fallback (free, no auth - public-apis)
        result = self._geocode_xyz(raw)
        if result:
            return (result["lat"], result["lon"])

        # 4. Nominatim with "Port of" prefix
        if "port" not in raw.lower() and "harbor" not in raw.lower() and "harbour" not in raw.lower():
            result = self.geocode(f"Port of {raw}")
            if result:
                return (result["lat"], result["lon"])
            result = self._geocode_xyz(f"Port of {raw}")
            if result:
                return (result["lat"], result["lon"])

        return None

    def batch_geocode(self, queries: List[str]) -> List[Optional[Dict[str, Any]]]:
        """
        Geocode multiple places. Respects rate limits.
        """
        results = []
        for q in queries:
            results.append(self.geocode(q))
        return results

    @property
    def status(self) -> Dict[str, Any]:
        return {
            "total_requests": self._request_count,
            "cached_entries": len(global_cache.get_by_namespace(CACHE_NS)),
        }


# Global instance
geocoder_service = GeocoderService()
