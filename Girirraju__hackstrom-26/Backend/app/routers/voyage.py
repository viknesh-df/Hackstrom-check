"""Voyage router

Provides lightweight voyage endpoints that augment route legs with
environmental observations such as sea-surface temperature (SST) and
sea-ice concentration per leg using the weather_service wrapper.
"""
from typing import List, Optional, Dict, Any
from pydantic import BaseModel
from fastapi import APIRouter
import logging

router = APIRouter()
logger = logging.getLogger(__name__)


class Leg(BaseModel):
    start: List[float]  # [lat, lon]
    end: List[float]    # [lat, lon]
    distance_nm: Optional[float] = None
    sst_celsius: Optional[float] = None
    ice_concentration: Optional[float] = None


class VoyageRequest(BaseModel):
    route_coords: List[List[float]]  # [[lat, lon], ...]


class VoyageResponse(BaseModel):
    legs: List[Leg]
    summary: Optional[Dict[str, Any]] = {}


def _extract_scalar(candidate: Any, keys: List[str]) -> Optional[float]:
    """Try several common keys/locations in provider payloads to extract a scalar value."""
    if candidate is None:
        return None
    # If it's already a number
    try:
        if isinstance(candidate, (int, float)):
            return float(candidate)
    except Exception:
        pass

    # If it's a dict, try keys
    if isinstance(candidate, dict):
        for k in keys:
            v = candidate.get(k)
            if v is not None:
                # if list, take first
                if isinstance(v, list) and len(v) > 0:
                    try:
                        return float(v[0])
                    except Exception:
                        pass
                try:
                    return float(v)
                except Exception:
                    pass
    # If it's a list/array, try first numeric entry (recursively)
    if isinstance(candidate, (list, tuple)) and len(candidate) > 0:
        return _extract_scalar(candidate[0], keys)

    return None


@router.post("/analyze", response_model=VoyageResponse)
def analyze_voyage(request: VoyageRequest):
    """Return per-leg SST and sea-ice concentration for a provided route.

    For each leg we sample the midpoint and query the weather service wrapper.
    The implementation is defensive because provider payload shapes may vary.
    """
    from app.services.weather_service import get_sst_overlay, get_ice_overlay
    coords = request.route_coords or []
    legs: List[Leg] = []

    if len(coords) < 2:
        return VoyageResponse(legs=[], summary={"note": "route must contain at least two coordinates"})

    # Build legs between successive coordinates
    for a, b in zip(coords[:-1], coords[1:]):
        try:
            lat1, lon1 = float(a[0]), float(a[1])
            lat2, lon2 = float(b[0]), float(b[1])
        except Exception:
            # skip malformed points
            continue

        mid_lat = (lat1 + lat2) / 2.0
        mid_lon = (lon1 + lon2) / 2.0

        # small bbox around midpoint (0.2 deg ~ ~12nm) for a representative sample
        delta = 0.2
        try:
            sst_payload = get_sst_overlay(lat_min=mid_lat - delta, lat_max=mid_lat + delta, lon_min=mid_lon - delta, lon_max=mid_lon + delta, resolution=0.1)
        except Exception as e:
            logger.warning("SST overlay fetch failed for %s,%s: %s", mid_lat, mid_lon, e)
            sst_payload = None

        try:
            ice_payload = get_ice_overlay(lat_min=mid_lat - delta, lat_max=mid_lat + delta, lon_min=mid_lon - delta, lon_max=mid_lon + delta, resolution=0.1)
        except Exception as e:
            logger.warning("Ice overlay fetch failed for %s,%s: %s", mid_lat, mid_lon, e)
            ice_payload = None

        # Attempt to extract probable scalar values from the provider payloads.
        sst = _extract_scalar(sst_payload, ["sst", "sea_surface_temperature", "sea_surface_temperature_c", "sst_celsius", "value", "data"])
        ice = _extract_scalar(ice_payload, ["ice_concentration", "sea_ice_concentration", "ice", "value", "data"])

        leg = Leg(
            start=[lat1, lon1],
            end=[lat2, lon2],
            distance_nm=None,
            sst_celsius=sst,
            ice_concentration=ice,
        )
        legs.append(leg)

    return VoyageResponse(legs=legs, summary={"legs_count": len(legs)})
