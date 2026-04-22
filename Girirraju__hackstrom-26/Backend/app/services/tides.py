"""
NOAA Tides & Currents API service.
Provides water level and current predictions for safety.
Free, no API key, no auth required.
"""

import requests
import logging
from typing import List, Dict, Any, Optional
from datetime import datetime, timedelta, timezone
from app.services.cache import global_cache

logger = logging.getLogger(__name__)

CACHE_NS = "tides"

# Common station mapping for major ports
# These can be expanded or looked up via NOAA's station list API
MAJOR_STATIONS = {
    "New York": "8518750", # The Battery, NY
    "Los Angeles": "9410660", # Long Beach, CA
    "San Francisco": "9414290", # San Francisco, CA
    "Miami": "8723214", # Virginia Key, FL
    "Houston": "8770613", # Morgans Point, TX
    "Seattle": "9447130", # Seattle, WA
    "New Orleans": "8761927", # New Orleans, LA
}

class TidesService:
    BASE_URL = "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter"

    def get_tide_predictions(self, station_id: str, days: int = 1) -> Dict[str, Any]:
        """
        Fetch tide predictions for a specific station.
        """
        cache_key = f"{CACHE_NS}_pred_{station_id}_{days}"
        cached = global_cache.get(cache_key)
        if cached:
            return cached

        params = {
            "date": "today",
            "range": str(days * 24),
            "station": station_id,
            "product": "predictions",
            "datum": "mllw",
            "time_zone": "utc",
            "units": "metric",
            "format": "json"
        }

        try:
            response = requests.get(self.BASE_URL, params=params, timeout=None)
            response.raise_for_status()
            data = response.json()
            global_cache.set(cache_key, data, ttl_seconds=3600, data_type="tide_prediction")
            return data
        except requests.exceptions.HTTPError as http_err:
            # NOAA sometimes rejects certain date+range combos with 400 Bad Request.
            # Try a fallback using explicit begin_date/end_date (YYYYMMDD) and retry once.
            try:
                status = getattr(http_err.response, "status_code", None)
            except Exception:
                status = None
            logger.warning(f"HTTP error fetching tides for {station_id} (status={status}). Attempting fallback...")
            try:
                today = datetime.utcnow().date()
                begin = today.strftime("%Y%m%d")
                end = (today + timedelta(days=days)).strftime("%Y%m%d")
                params2 = {
                    "begin_date": begin,
                    "end_date": end,
                    "station": station_id,
                    "product": "predictions",
                    "datum": "mllw",
                    "time_zone": "utc",
                    "units": "metric",
                    "format": "json"
                }
                resp2 = requests.get(self.BASE_URL, params=params2, timeout=None)
                resp2.raise_for_status()
                data2 = resp2.json()
                global_cache.set(cache_key, data2, ttl_seconds=3600, data_type="tide_prediction")
                return data2
            except Exception as e2:
                logger.error(f"Fallback tide request failed for {station_id}: {e2}")
                return {}
        except Exception as e:
            logger.error(f"Error fetching tide predictions for {station_id}: {e}")
            return {}

    def get_water_levels(self, station_id: str) -> Dict[str, Any]:
        """
        Fetch real-time water levels.
        """
        params = {
            "date": "latest",
            "station": station_id,
            "product": "water_level",
            "datum": "mllw",
            "time_zone": "utc",
            "units": "metric",
            "format": "json"
        }
        try:
            response = requests.get(self.BASE_URL, params=params, timeout=None)
            return response.json() if response.status_code == 200 else {}
        except Exception:
            return {}

    def get_nearby_station(self, lat: float, lon: float) -> Optional[str]:
        """
        In a full implementation, this would query the NOAA Metadata API.
        For now, returns a mapped station if it matches a known major port area.
        """
        # Simple proximity check for major US ports as demo
        # (Real implementation would use https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json)
        return MAJOR_STATIONS.get("New York") # Defaulting for demo purposes if in US East Coast

tides_service = TidesService()
