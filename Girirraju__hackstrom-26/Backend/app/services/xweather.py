"""
Xweather Maritime API — "Precision Layer" for coastal navigation, port entry (tides/surge),
and high-fidelity current verification. Use for waypoints within ~200 NM of coast.

Endpoint: GET https://data.api.xweather.com/maritime/{lat},{lon}
Auth: client_id + client_secret (or API key per Xweather docs).
Fields: tides (m), surge (m), seaCurrentSpeed (kts), seaCurrentDir (°),
        primarySwellHeight (m), primarySwellPeriod (s).
"""

import os
import requests
from typing import Dict, Any, List, Optional, Tuple
import logging

from app.services.cache import global_cache

logger = logging.getLogger(__name__)

XWEATHER_BASE = "https://data.api.xweather.com/maritime"
CACHE_NS = "xw_marine"
CACHE_TTL = 60 * 60  # 1 hour


def _has_credentials() -> bool:
    return bool(
        os.getenv("XWEATHER_CLIENT_ID") and os.getenv("XWEATHER_CLIENT_SECRET")
        or os.getenv("XWEATHER_API_KEY")
    )


class XweatherService:
    """Precision maritime data (tides, surge, currents, primary swell) for coastal waypoints."""

    def get_maritime(self, lat: float, lon: float) -> Dict[str, Any]:
        """
        GET /maritime for one location. Returns tides (m), surge (m), seaCurrentSpeed (kts),
        seaCurrentDir (°), primarySwellHeight (m), primarySwellPeriod (s) with units.
        """
        cache_key = f"{CACHE_NS}_{round(lat, 2)}_{round(lon, 2)}"
        cached = global_cache.get(cache_key)
        if cached is not None:
            return cached

        if not _has_credentials():
            return {}

        params = {}
        if os.getenv("XWEATHER_API_KEY"):
            params["apiKey"] = os.getenv("XWEATHER_API_KEY")
        else:
            params["client_id"] = os.getenv("XWEATHER_CLIENT_ID")
            params["client_secret"] = os.getenv("XWEATHER_CLIENT_SECRET")

        url = f"{XWEATHER_BASE}/{lat},{lon}"
        try:
            r = requests.get(url, params=params, timeout=None)
            r.raise_for_status()
            data = r.json()
            if isinstance(data, list) and data:
                loc_data = data[0]
            else:
                loc_data = data

            periods = loc_data.get("periods", [])
            if not periods:
                return {}

            out = {
                "source": "xweather",
                "latitude": loc_data.get("loc", {}).get("lat", lat),
                "longitude": loc_data.get("loc", {}).get("long", lon),
                "hourly_units": {
                    "tides": "m",
                    "surge": "m",
                    "seaCurrentSpeed": "kts",
                    "seaCurrentDir": "°",
                    "primarySwellHeight": "m",
                    "primarySwellPeriod": "s",
                    "sea_surface_temperature": "°C",
                    "swell_wave_direction": "°",
                    "wave_height": "m",
                    "wind_wave_height": "m",
                },
                "hourly": {
                    "time": [],
                    "tides": [],
                    "surge": [],
                    "seaCurrentSpeed": [],
                    "seaCurrentDir": [],
                    "primarySwellHeight": [],
                    "primarySwellPeriod": [],
                    "sea_surface_temperature": [],
                    "swell_wave_direction": [],
                    "wave_height": [],
                    "wind_wave_height": [],
                },
            }
            for p in periods[:168]:
                out["hourly"]["time"].append(p.get("dateTimeISO", ""))
                out["hourly"]["tides"].append(p.get("tidesM"))
                out["hourly"]["surge"].append(p.get("surgeM"))
                out["hourly"]["seaCurrentSpeed"].append(p.get("seaCurrentSpeedKTS"))
                out["hourly"]["seaCurrentDir"].append(p.get("seaCurrentDirDEG"))
                # primary swell/wave height & period
                out["hourly"]["primarySwellHeight"].append(p.get("primarySwellHeightM") or p.get("primary_swell_height_m") or p.get("swellHeightM"))
                out["hourly"]["primarySwellPeriod"].append(p.get("primarySwellPeriod") or p.get("primary_swell_period_s"))
                # sea surface temperature (°C)
                out["hourly"]["sea_surface_temperature"].append(p.get("seaSurfaceTemperatureC") or p.get("sstC") or p.get("sea_surface_temperature_c"))
                # swell wave direction (°) — try several possible keys from provider
                swell_dir = p.get("primarySwellDirDEG") or p.get("primarySwellDirection") or p.get("swellDirDEG") or p.get("swell_direction_deg")
                out["hourly"]["swell_wave_direction"].append(swell_dir)
                # wave height & wind wave height (m) — provider-specific keys
                wave_h = p.get("primarySwellHeightM") or p.get("waveHeightM") or p.get("significantWaveHeightM") or p.get("wave_height_m")
                wind_wave_h = p.get("windWaveHeightM") or p.get("windWaveHeight") or p.get("wind_wave_height_m")
                out["hourly"]["wave_height"].append(wave_h)
                out["hourly"]["wind_wave_height"].append(wind_wave_h)

            global_cache.set(cache_key, out, ttl_seconds=CACHE_TTL, data_type="xweather_maritime")
            return out
        except requests.RequestException as e:
            logger.warning(f"Xweather maritime ({lat}, {lon}): {e}")
            return {}


xweather_service = XweatherService()
