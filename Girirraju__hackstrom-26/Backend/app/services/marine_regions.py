"""
MarineRegions.org integration for maritime spatial awareness.
Identifies EEZs, Straits, and High Risk Areas near route waypoints.
Free, no API key, no auth required.
"""

import requests
import logging
from typing import List, Dict, Any, Optional, Tuple
from app.services.cache import global_cache

logger = logging.getLogger(__name__)

CACHE_NS = "mregions"

class MarineRegionsService:
    BASE_URL = "https://marineregions.org/rest"

    def __init__(self):
        self.timeout = None

    def get_regions_at_point(self, lat: float, lon: float) -> List[Dict[str, Any]]:
        """
        Identify maritime regions at a specific point (Gazetteer lookup).
        """
        lat_r = round(lat, 4)
        lon_r = round(lon, 4)
        cache_key = f"{CACHE_NS}_pt_{lat_r}_{lon_r}"

        # Check cache
        cached = global_cache.get(cache_key)
        if cached is not None:
            return cached

        # MarineRegions API endpoint for lat/lon lookup
        endpoint = f"{self.BASE_URL}/getGazetteerRecordsByLatLong.json/{lat_r}/{lon_r}/"
        
        try:
            response = requests.get(endpoint, timeout=self.timeout)
            if response.status_code == 200:
                data = response.json()
                # Filter for relevant types (EEZ, Straits, etc.)
                # Type 79 = EEZ, Type 10 = Strait, Type 102 = Marine Protected Area
                relevant_types = {10, 79, 102, 19, 21, 5}
                
                regions = []
                for item in data:
                    place_type_id = item.get("placeTypeId")
                    if place_type_id in relevant_types or not relevant_types:
                        regions.append({
                            "mrgid": item.get("MRGID"),
                            "name": item.get("preferredGazetteerName"),
                            "type": item.get("placeType"),
                            "status": item.get("status"),
                            "latitude": item.get("latitude"),
                            "longitude": item.get("longitude")
                        })
                
                global_cache.set(cache_key, regions, ttl_seconds=86400 * 7, data_type="marine_regions") # Cache for 1 week
                return regions
            return []
        except Exception as e:
            logger.error(f"Error fetching MarineRegions data: {e}")
            return []

    def get_eez_info(self, lat: float, lon: float) -> Optional[Dict[str, Any]]:
        """Specific helper to find the EEZ at a location."""
        regions = self.get_regions_at_point(lat, lon)
        for r in regions:
            if "EEZ" in r.get("type", ""):
                return r
        return None

marine_regions_service = MarineRegionsService()
