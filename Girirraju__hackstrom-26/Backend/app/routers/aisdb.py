"""
aisdb.py — AISdb API Router
============================
Exposes AIS traffic data via REST endpoints consumed by the frontend
Traffic Density page and the agentic Risk / Spatial Compliance layers.

Endpoints:
  GET  /aisdb/density          — vessel density grid for a bounding box
  GET  /aisdb/vessels/nearby   — nearby vessel list
  GET  /aisdb/vessel/{mmsi}/track — historical track
  POST /aisdb/route/congestion — route waypoint congestion scores
  POST /aisdb/zone/density     — zone polygon vessel density
  GET  /aisdb/status           — service health
"""

from fastapi import APIRouter, Query, HTTPException
from typing import List, Optional
from pydantic import BaseModel

from app.services.aisdb_service import aisdb_service

router = APIRouter()


# ─── Pydantic schemas ─────────────────────────────────────────────────────────

class Waypoint(BaseModel):
    lat: float
    lon: float


class RouteRequest(BaseModel):
    waypoints: List[Waypoint]


class ZoneRequest(BaseModel):
    polygon: List[Waypoint]


# ─── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/density")
def get_density_grid(
    lat_min: float = Query(..., description="Southern boundary latitude"),
    lat_max: float = Query(..., description="Northern boundary latitude"),
    lon_min: float = Query(..., description="Western boundary longitude"),
    lon_max: float = Query(..., description="Eastern boundary longitude"),
    resolution: float = Query(0.5, description="Grid cell size in degrees (0.1–2.0)"),
):
    """
    Return vessel-density heat-map cells for the given bounding box.
    Each cell contains vessel_count, avg_sog, and risk_score.
    """
    if lat_min >= lat_max or lon_min >= lon_max:
        raise HTTPException(status_code=400, detail="Invalid bounding box: min must be less than max")
    resolution = max(0.1, min(resolution, 2.0))
    return aisdb_service.get_density_grid(lat_min, lat_max, lon_min, lon_max, resolution)


@router.get("/vessels/nearby")
def get_nearby_vessels(
    lat: float = Query(..., description="Center latitude"),
    lon: float = Query(..., description="Center longitude"),
    radius_deg: float = Query(2.0, description="Search radius in degrees"),
    limit: int = Query(50, description="Maximum number of vessels to return"),
):
    """Return vessels within radius_deg of the given point."""
    return aisdb_service.get_nearby_vessels(lat, lon, radius_deg, limit)


@router.get("/vessel/{mmsi}/track")
def get_vessel_track(
    mmsi: int,
    days: int = Query(3, description="Number of days of history to return (1–30)"),
):
    """Return historical positional track for a vessel identified by MMSI."""
    days = max(1, min(days, 30))
    return aisdb_service.get_vessel_track(mmsi, days)


@router.post("/route/congestion")
def get_route_congestion(body: RouteRequest):
    """
    Calculate AIS-based congestion scores for a list of route waypoints.
    Used by the Risk Assessment Agent to rank route alternatives.
    """
    waypoints = [{"lat": w.lat, "lon": w.lon} for w in body.waypoints]
    if not waypoints:
        raise HTTPException(status_code=400, detail="At least one waypoint is required")
    return aisdb_service.get_route_congestion(waypoints)


@router.post("/zone/density")
def get_zone_density(body: ZoneRequest):
    """
    Return vessel density inside a zone polygon.
    Used by the Spatial Compliance Agent for EEZ / MPA analysis.
    """
    polygon = [{"lat": p.lat, "lon": p.lon} for p in body.polygon]
    if not polygon:
        raise HTTPException(status_code=400, detail="Polygon must have at least one point")
    return aisdb_service.get_zone_density(polygon)


@router.get("/status")
def get_aisdb_status():
    """Return AISdb service health and backend mode (live vs synthetic)."""
    return aisdb_service.status
