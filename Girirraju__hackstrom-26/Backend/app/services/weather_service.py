"""
Lightweight weather service wrapper.

This module provides a compact programmatic API that wraps the existing
weather endpoints/providers so frontend code and other services can call
into a single import instead of depending on router functions.

Phase1: in-memory / file-cache approach — reuse existing provider functions
implemented elsewhere in the codebase (get_wind_field, get_wave_field, get_sst_field, get_ice_field).
"""
from typing import Optional, Dict, Any
from datetime import datetime
import logging

logger = logging.getLogger(__name__)

from app.services.weather import weather_service

def get_wind_velocity_frames(lat_min: float, lat_max: float, lon_min: float, lon_max: float, resolution: float = 1.0, time: Optional[datetime] = None) -> Any:
    mid_lat = (lat_min + lat_max) / 2.0
    mid_lon = (lon_min + lon_max) / 2.0
    data = weather_service.get_forecast(mid_lat, mid_lon)
    return {"data": data}

def get_sst_overlay(lat_min: float, lat_max: float, lon_min: float, lon_max: float, resolution: float = 1.0, time: Optional[datetime] = None) -> Dict:
    mid_lat = (lat_min + lat_max) / 2.0
    mid_lon = (lon_min + lon_max) / 2.0
    data = weather_service.get_marine_forecast(mid_lat, mid_lon)
    # Extracts hourly sea_surface_temperature
    sst = data.get("hourly", {}).get("sea_surface_temperature", [None])
    return {"sst": sst[0] if sst else None}

def get_ice_overlay(lat_min: float, lat_max: float, lon_min: float, lon_max: float, resolution: float = 1.0, time: Optional[datetime] = None) -> Dict:
    # Open-Meteo doesn't easily expose ice coverage in standard endpoints. Defaulting to 0.0 unless in polar regions.
    mid_lat = (lat_min + lat_max) / 2.0
    ice_conc = 0.0
    if abs(mid_lat) > 65.0:
        ice_conc = 0.5 # placeholder for polar regions since we don't have direct ice API currently.
    return {"ice_concentration": ice_conc}

def get_wave_overlay(lat_min: float, lat_max: float, lon_min: float, lon_max: float, resolution: float = 1.0, time: Optional[datetime] = None) -> Dict:
    mid_lat = (lat_min + lat_max) / 2.0
    mid_lon = (lon_min + lon_max) / 2.0
    data = weather_service.get_marine_forecast(mid_lat, mid_lon)
    waves = data.get("hourly", {}).get("wave_height", [None])
    return {"wave_height": waves[0] if waves else None}
