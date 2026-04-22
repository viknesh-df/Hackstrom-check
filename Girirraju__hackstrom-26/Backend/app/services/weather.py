"""
Weather service with TTL caching and background polling support.
Uses Open-Meteo API (free, no auth).

Upgrades from original:
    - In-memory TTL cache (30 min)
    - Background polling for active route regions
    - Deduplication by lat/lon/hour
    - Returns cached data instantly (<100ms) instead of live-fetching (~2s)
"""

import time
import requests
from typing import Dict, Any, Tuple, List, Optional
import logging

from app.services.cache import global_cache
from app.services.dedup import global_dedup

logger = logging.getLogger(__name__)

CACHE_NS = "wx"
CACHE_TTL = 30 * 60  # 30 minutes
ACTIVE_REGION_NS = "wx_region"


class WeatherService:
    BASE_URL = "https://api.open-meteo.com/v1"
    MARINE_BASE_URL = "https://marine-api.open-meteo.com/v1"

    def __init__(self):
        self._active_regions: List[Tuple[float, float]] = []
        self._last_poll_time: float = 0
        self._poll_count: int = 0

    def get_forecast(self, lat: float, lon: float, use_cache: bool = True) -> Dict[str, Any]:
        """
        Fetches weather forecast for a specific location using Open-Meteo.
        Returns cached data if available and fresh (<30 min).
        """
        # Round coordinates for cache key consistency
        lat_r = round(lat, 2)
        lon_r = round(lon, 2)
        cache_key = f"{CACHE_NS}_{lat_r}_{lon_r}"

        # Check cache first
        if use_cache:
            cached = global_cache.get(cache_key)
            if cached is not None:
                return cached

        # Live fetch
        endpoint = f"{self.BASE_URL}/forecast"
        params = {
            "latitude": lat,
            "longitude": lon,
            "hourly": "wave_height,wind_speed_10m,wind_direction_10m",
            "current_weather": "true"
        }

        try:
            response = requests.get(endpoint, params=params, timeout=None)
            response.raise_for_status()
            data = response.json()

            # Enrich with MET Norway if available (High precision enhancement)
            try:
                met_data = self.get_met_norway_forecast(lat, lon)
                if met_data and "properties" in met_data:
                    data["high_precision_met"] = met_data["properties"].get("timeseries", [])[:24]
            except Exception:
                pass

            # Store in cache with 30 min TTL
            global_cache.set(
                cache_key, data,
                ttl_seconds=CACHE_TTL,
                data_type="weather",
            )

            # Dedup tracking
            global_dedup.check_and_store("weather", {
                "lat": lat_r, "lon": lon_r,
                "forecast_hour": time.strftime("%Y%m%d%H"),
            })

            return data
        except requests.RequestException as e:
            logger.error(f"Error fetching weather for ({lat}, {lon}): {e}")
            # Return cached even if expired, as fallback
            expired = global_cache.get(cache_key)
            return expired if expired else {}

    def get_marine_forecast(self, lat: float, lon: float) -> Dict[str, Any]:
        """
        Fetches marine-specific forecast from Open-Meteo Marine API (ECMWF/NOAA baseload).
        Returns wave_height, wave_direction, wave_period, wind_wave_height, wind_wave_direction,
        swell_wave_height, swell_wave_direction, sea_surface_temperature, ocean_current_* with units (°, °C, m).
        """
        lat_r = round(lat, 2)
        lon_r = round(lon, 2)
        cache_key = f"mwx_{lat_r}_{lon_r}"

        cached = global_cache.get(cache_key)
        if cached is not None:
            return cached

        hourly_vars = (
            "wave_height,wave_direction,wave_period,"
            "wind_wave_height,wind_wave_direction,"
            "swell_wave_height,swell_wave_direction,swell_wave_period,"
            "sea_surface_temperature,ocean_current_velocity,ocean_current_direction"
        )
        params = {
            "latitude": lat,
            "longitude": lon,
            "hourly": hourly_vars,
            "forecast_days": 7,
        }

        try:
            response = requests.get(
                f"{self.MARINE_BASE_URL}/marine",
                params=params,
                timeout=None,
            )
            response.raise_for_status()
            data = response.json()
            # Attach explicit units for UI/optimization (Open-Meteo returns hourly_units; we normalize)
            data.setdefault("hourly_units", {})
            units = data["hourly_units"]
            units.setdefault("wave_height", "m")
            units.setdefault("wave_direction", "°")
            units.setdefault("wind_wave_height", "m")
            units.setdefault("swell_wave_direction", "°")
            units.setdefault("sea_surface_temperature", "°C")
            units.setdefault("ocean_current_velocity", "km/h")
            units.setdefault("ocean_current_direction", "°")

            global_cache.set(
                cache_key, data,
                ttl_seconds=CACHE_TTL,
                data_type="marine_weather",
            )
            return data
        except requests.RequestException as e:
            logger.error(f"Error fetching marine forecast for ({lat}, {lon}): {e}")
            return {}

    def get_met_norway_forecast(self, lat: float, lon: float) -> Dict[str, Any]:
        """
        Fetches high-precision weather from MET Norway (api.met.no).
        Free, no auth, but requires a unique User-Agent.
        """
        lat_r = round(lat, 4)
        lon_r = round(lon, 4)
        cache_key = f"met_{lat_r}_{lon_r}"

        cached = global_cache.get(cache_key)
        if cached is not None:
            return cached

        endpoint = "https://api.met.no/weatherapi/locationforecast/2.0/compact"
        headers = {
            "User-Agent": "GubernatorMaritimeIntelligence/1.0 (https://github.com/Neil2813/Gubernator)"
        }
        params = {"lat": lat_r, "lon": lon_r}

        try:
            response = requests.get(endpoint, headers=headers, params=params, timeout=None)
            response.raise_for_status()
            data = response.json()

            # Cache for 1 hour (MET Norway asks for caching)
            global_cache.set(
                cache_key, data,
                ttl_seconds=3600,
                data_type="met_norway_weather",
            )
            return data
        except requests.RequestException as e:
            logger.error(f"Error fetching MET Norway weather: {e}")
            return {}

    def get_weather_impact(self, waypoints: List[Tuple[float, float]]) -> Dict[str, Any]:
        """
        Samples weather along a path and estimates fuel penalty.
        Now uses cached data for instant response.
        """
        if not waypoints:
            return {"penalty_factor": 1.0, "rationale": "No waypoints provided."}

        # Sample start, mid, end
        sample_indices = [0, len(waypoints) // 2, len(waypoints) - 1]
        max_wind = 0
        max_waves = 0

        for idx in sample_indices:
            lat, lon = waypoints[idx]
            data = self.get_forecast(lat, lon)

            curr = data.get("current_weather", {})
            wind = curr.get("windspeed")
            if wind is not None:
                max_wind = max(max_wind, wind)

            hourly = data.get("hourly", {})
            waves = hourly.get("wave_height", [])
            if isinstance(waves, list) and waves:
                # Filter out None values which cause max() to fail
                valid_waves = [w for w in waves[:24] if w is not None]
                if valid_waves:
                    max_waves = max(max_waves, max(valid_waves))

        # Penalty logic: every 10 knots wind > 20 knots adds 5% fuel. Every 1m wave adds 3%.
        penalty = 1.0
        rationale = "Navigating through favorable sea conditions."

        if max_wind > 25:
            penalty += (max_wind - 25) * 0.005
            rationale = f"Weather Impact: Strong winds ({max_wind} km/h) detected. Rerouting considered to maintain efficiency."

        if max_waves > 3.0:
            penalty += (max_waves - 3.0) * 0.02
            if "Strong winds" not in rationale:
                rationale = f"Sea State: High swell ({max_waves}m) encountered. Propulsion efficiency reduced."

        return {
            "penalty_factor": round(penalty, 3),
            "rationale": rationale,
            "max_wind": max_wind,
            "max_waves": max_waves,
            "data_source": "cached" if global_cache.get(f"{CACHE_NS}_{round(waypoints[0][0], 2)}_{round(waypoints[0][1], 2)}") else "live",
        }

    def register_active_region(self, lat: float, lon: float) -> None:
        """Register a region to be actively polled in background."""
        coord = (round(lat, 1), round(lon, 1))
        if coord not in self._active_regions:
            self._active_regions.append(coord)
            # Keep max 50 active regions
            if len(self._active_regions) > 50:
                self._active_regions = self._active_regions[-50:]
        global_cache.set(
            f"{ACTIVE_REGION_NS}_{coord[0]}_{coord[1]}",
            {"lat": coord[0], "lon": coord[1]},
            ttl_seconds=24 * 3600,
            data_type="weather",
        )

    def poll_active_regions(self) -> None:
        """
        Background poll: fetch weather for all active route regions.
        Called by the scheduler every 10 minutes.
        """
        if not self._active_regions:
            shared_regions = global_cache.get_by_namespace(ACTIVE_REGION_NS)
            self._active_regions = [
                (float(value["lat"]), float(value["lon"]))
                for _, value in shared_regions
                if isinstance(value, dict) and "lat" in value and "lon" in value
            ]

        if not self._active_regions:
            # Pre-seed with major shipping chokepoints
            default_regions = [
                (1.3, 103.8),   # Singapore Strait
                (30.0, 32.5),   # Suez Canal
                (9.0, -79.5),   # Panama Canal
                (26.5, 56.3),   # Strait of Hormuz
                (51.0, 1.5),    # English Channel
                (35.0, 140.0),  # Tokyo Bay approaches
                (40.5, -74.0),  # New York Harbor
                (22.3, 114.2),  # Hong Kong approaches
            ]
            self._active_regions = default_regions

        polled = 0
        for lat, lon in self._active_regions:
            try:
                self.get_forecast(lat, lon, use_cache=False)
                polled += 1
            except Exception as e:
                logger.error(f"Weather poll error for ({lat}, {lon}): {e}")

        self._last_poll_time = time.time()
        self._poll_count += 1
        logger.info(f"Weather poll: refreshed {polled}/{len(self._active_regions)} regions")

    @property
    def status(self) -> Dict[str, Any]:
        from datetime import datetime, timezone
        return {
            "last_poll_time": datetime.fromtimestamp(
                self._last_poll_time, tz=timezone.utc
            ).isoformat() if self._last_poll_time > 0 else "never",
            "total_polls": self._poll_count,
            "active_regions": len(self._active_regions),
            "cached_forecasts": len(global_cache.get_by_namespace(CACHE_NS)),
        }


weather_service = WeatherService()
