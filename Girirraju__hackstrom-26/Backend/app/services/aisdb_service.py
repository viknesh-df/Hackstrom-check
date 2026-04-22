import logging
import math
import random
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Tuple

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.vessel import LiveVesselSnapshot
from app.services.cache import global_cache

logger = logging.getLogger(__name__)

CACHE_NS = "aisdb"


def _synthetic_density_grid(
    lat_min: float,
    lat_max: float,
    lon_min: float,
    lon_max: float,
    resolution: float = 0.5,
) -> List[Dict[str, Any]]:
    seed = int((lat_min + lon_min) * 1000) % (2**31)
    rng = random.Random(seed)
    cells = []
    lat = lat_min
    while lat < lat_max:
        lon = lon_min
        while lon < lon_max:
            lane_factor = math.exp(-0.5 * ((lat - 1.2) ** 2 / 20**2))
            base = max(0, int(rng.gauss(lane_factor * 120, 30)))
            cells.append(
                {
                    "lat": round(lat + resolution / 2, 4),
                    "lon": round(lon + resolution / 2, 4),
                    "vessel_count": base,
                    "avg_sog": round(rng.uniform(6, 18), 1),
                    "risk_score": round(min(1.0, base / 200), 3),
                }
            )
            lon = round(lon + resolution, 6)
        lat = round(lat + resolution, 6)
    return cells


def _synthetic_vessel_list(lat: float, lon: float, radius_deg: float = 2.0, limit: int = 40) -> List[Dict[str, Any]]:
    seed = int((lat + lon) * 997) % (2**31)
    rng = random.Random(seed)
    vessel_types = [
        "Cargo",
        "Tanker",
        "Container Ship",
        "Bulk Carrier",
        "Ro-Ro Cargo",
        "LNG Carrier",
        "Chemical Tanker",
        "General Cargo",
    ]
    destinations = [
        "SINGAPORE",
        "ROTTERDAM",
        "SHANGHAI",
        "HONG KONG",
        "HOUSTON",
        "DUBAI",
        "BUSAN",
        "MUMBAI",
    ]
    vessels = []
    for _ in range(min(limit, 40)):
        vessels.append(
            {
                "mmsi": 200000000 + rng.randint(0, 700000000),
                "ship_name": f"VESSEL {rng.randint(100, 999)}",
                "ship_type": rng.choice(vessel_types),
                "flag": "",
                "lat": round(max(-89.9, min(89.9, lat + rng.uniform(-radius_deg, radius_deg))), 5),
                "lon": round(lon + rng.uniform(-radius_deg, radius_deg), 5),
                "sog": round(rng.uniform(0, 20), 1),
                "cog": round(rng.uniform(0, 360), 1),
                "heading": round(rng.uniform(0, 360), 1),
                "destination": rng.choice(destinations),
                "last_seen": (datetime.now(timezone.utc) - timedelta(minutes=rng.randint(1, 90))).isoformat(),
                "source": "synthetic",
            }
        )
    return vessels


def _synthetic_track(mmsi: int, days: int = 3) -> List[Dict[str, Any]]:
    seed = int(mmsi) % (2**31)
    rng = random.Random(seed)
    lat = rng.uniform(-10, 60)
    lon = rng.uniform(-10, 120)
    track = []
    now = datetime.now(timezone.utc)
    for i in range(days * 24):
        lat += rng.gauss(0, 0.08)
        lon += rng.gauss(0, 0.12)
        track.append(
            {
                "mmsi": mmsi,
                "timestamp": (now - timedelta(hours=days * 24 - i)).isoformat(),
                "lat": round(lat, 5),
                "lon": round(lon, 5),
                "sog": round(abs(rng.gauss(12, 3)), 1),
                "cog": round(rng.uniform(0, 360), 1),
                "source": "synthetic",
            }
        )
    return track


def _postgres_density_grid(
    lat_min: float,
    lat_max: float,
    lon_min: float,
    lon_max: float,
    resolution: float,
) -> List[Dict[str, Any]]:
    db = SessionLocal()
    try:
        rows = (
            db.query(LiveVesselSnapshot)
            .filter(LiveVesselSnapshot.latitude.isnot(None))
            .filter(LiveVesselSnapshot.longitude.isnot(None))
            .filter(LiveVesselSnapshot.latitude >= lat_min)
            .filter(LiveVesselSnapshot.latitude <= lat_max)
            .filter(LiveVesselSnapshot.longitude >= lon_min)
            .filter(LiveVesselSnapshot.longitude <= lon_max)
            .all()
        )
    finally:
        db.close()

    cells: Dict[Tuple[float, float], List[float]] = {}
    for row in rows:
        cell_lat = round(math.floor(float(row.latitude) / resolution) * resolution + resolution / 2, 4)
        cell_lon = round(math.floor(float(row.longitude) / resolution) * resolution + resolution / 2, 4)
        key = (cell_lat, cell_lon)
        cells.setdefault(key, []).append(float(row.speed_knots or 0))

    result = []
    for (clat, clon), sogs in cells.items():
        count = len(sogs)
        avg_sog = round(sum(sogs) / count, 1) if sogs else 0
        result.append(
            {
                "lat": clat,
                "lon": clon,
                "vessel_count": count,
                "avg_sog": avg_sog,
                "risk_score": round(min(1.0, count / 200), 3),
            }
        )
    return result


class AISdbService:
    def __init__(self):
        self.available = True

    def get_density_grid(
        self,
        lat_min: float,
        lat_max: float,
        lon_min: float,
        lon_max: float,
        resolution: float = 0.5,
    ) -> Dict[str, Any]:
        cache_key = f"{CACHE_NS}_density_{lat_min}_{lat_max}_{lon_min}_{lon_max}_{resolution}"
        for key, value in global_cache.get_by_namespace(CACHE_NS):
            if key == cache_key:
                return value

        try:
            cells = _postgres_density_grid(lat_min, lat_max, lon_min, lon_max, resolution)
        except Exception as exc:
            logger.warning(f"PostgreSQL density query failed, using synthetic fallback: {exc}")
            cells = []

        source = "postgresql"
        if not cells:
            cells = _synthetic_density_grid(lat_min, lat_max, lon_min, lon_max, resolution)
            source = "synthetic"

        result = {
            "bbox": {"lat_min": lat_min, "lat_max": lat_max, "lon_min": lon_min, "lon_max": lon_max},
            "resolution_deg": resolution,
            "cell_count": len(cells),
            "cells": cells,
            "source": source,
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }
        global_cache.set(cache_key, result, data_type="aisdb_density")
        return result

    def get_nearby_vessels(
        self,
        lat: float,
        lon: float,
        radius_deg: float = 2.0,
        limit: int = 50,
    ) -> Dict[str, Any]:
        cache_key = f"{CACHE_NS}_nearby_{lat:.2f}_{lon:.2f}_{radius_deg}"
        for key, value in global_cache.get_by_namespace(CACHE_NS):
            if key == cache_key:
                return value

        try:
            vessels = self._live_nearby_vessels(lat, lon, radius_deg, limit)
            source = "postgresql"
        except Exception as exc:
            logger.warning(f"PostgreSQL nearby query failed, using synthetic fallback: {exc}")
            vessels = []
            source = "synthetic"

        if not vessels:
            vessels = _synthetic_vessel_list(lat, lon, radius_deg, limit)
            source = "synthetic"

        result = {
            "center": {"lat": lat, "lon": lon},
            "radius_deg": radius_deg,
            "vessel_count": len(vessels),
            "vessels": vessels,
            "source": source,
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }
        global_cache.set(cache_key, result, data_type="aisdb_nearby")
        return result

    def _live_nearby_vessels(self, lat: float, lon: float, radius_deg: float, limit: int) -> List[Dict[str, Any]]:
        db = SessionLocal()
        try:
            rows = (
                db.query(LiveVesselSnapshot)
                .filter(LiveVesselSnapshot.latitude.isnot(None))
                .filter(LiveVesselSnapshot.longitude.isnot(None))
                .filter(LiveVesselSnapshot.latitude >= lat - radius_deg)
                .filter(LiveVesselSnapshot.latitude <= lat + radius_deg)
                .filter(LiveVesselSnapshot.longitude >= lon - radius_deg)
                .filter(LiveVesselSnapshot.longitude <= lon + radius_deg)
                .order_by(LiveVesselSnapshot.last_received_at.desc())
                .all()
            )
        finally:
            db.close()

        vessels = []
        for row in rows:
            vessels.append(
                {
                    "mmsi": row.mmsi,
                    "ship_name": row.ship_name or f"VESSEL {row.mmsi}",
                    "ship_type": row.vessel_type or "Unknown",
                    "flag": "",
                    "lat": round(float(row.latitude), 5),
                    "lon": round(float(row.longitude), 5),
                    "sog": round(float(row.speed_knots or 0), 1),
                    "cog": round(float(row.course_over_ground or 0), 1),
                    "heading": round(float(row.heading or 0), 1),
                    "destination": row.destination or "",
                    "last_seen": row.last_received_at.replace(tzinfo=timezone.utc).isoformat()
                    if row.last_received_at
                    else None,
                    "source": "postgresql",
                    "_distance": ((float(row.latitude) - lat) ** 2) + ((float(row.longitude) - lon) ** 2),
                }
            )

        vessels.sort(key=lambda vessel: vessel["_distance"])
        for vessel in vessels[:limit]:
            vessel.pop("_distance", None)
        return vessels[:limit]

    def get_vessel_track(self, mmsi: int, days: int = 3) -> Dict[str, Any]:
        cache_key = f"{CACHE_NS}_track_{mmsi}_{days}"
        for key, value in global_cache.get_by_namespace(CACHE_NS):
            if key == cache_key:
                return value

        db = SessionLocal()
        try:
            row = db.query(LiveVesselSnapshot).filter(LiveVesselSnapshot.mmsi == str(mmsi)).first()
        finally:
            db.close()

        if row and row.latitude is not None and row.longitude is not None:
            track = [
                {
                    "mmsi": int(row.mmsi),
                    "timestamp": row.last_received_at.replace(tzinfo=timezone.utc).isoformat()
                    if row.last_received_at
                    else datetime.now(timezone.utc).isoformat(),
                    "lat": round(float(row.latitude), 5),
                    "lon": round(float(row.longitude), 5),
                    "sog": round(float(row.speed_knots or 0), 1),
                    "cog": round(float(row.course_over_ground or 0), 1),
                    "source": "postgresql",
                }
            ]
            source = "postgresql"
        else:
            track = _synthetic_track(mmsi, days)
            source = "synthetic"

        result = {
            "mmsi": mmsi,
            "days_history": days,
            "point_count": len(track),
            "track": track,
            "source": source,
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }
        global_cache.set(cache_key, result, data_type="aisdb_track")
        return result

    def get_route_congestion(self, waypoints: List[Dict[str, float]]) -> Dict[str, Any]:
        scores = []
        for waypoint in waypoints:
            lat, lon = waypoint.get("lat", 0), waypoint.get("lon", 0)
            grid = self.get_density_grid(lat - 0.5, lat + 0.5, lon - 0.5, lon + 0.5, resolution=0.25)
            avg_density = sum(cell["vessel_count"] for cell in grid["cells"]) / len(grid["cells"]) if grid["cells"] else 0
            congestion = round(min(1.0, avg_density / 80), 3) if grid["cells"] else 0.0
            scores.append(
                {
                    "lat": lat,
                    "lon": lon,
                    "vessel_density": round(avg_density, 1),
                    "congestion_score": congestion,
                    "risk_level": "HIGH" if congestion > 0.7 else "MODERATE" if congestion > 0.4 else "LOW",
                }
            )

        overall = round(sum(score["congestion_score"] for score in scores) / len(scores), 3) if scores else 0
        return {
            "waypoint_count": len(waypoints),
            "overall_congestion": overall,
            "waypoints": scores,
            "source": "aisdb_service",
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }

    def get_zone_density(self, zone_polygon: List[Dict[str, float]]) -> Dict[str, Any]:
        if not zone_polygon:
            return {"vessel_count": 0, "risk_score": 0.0, "source": "aisdb_service"}

        lats = [point["lat"] for point in zone_polygon]
        lons = [point["lon"] for point in zone_polygon]
        grid = self.get_density_grid(min(lats), max(lats), min(lons), max(lons), resolution=1.0)
        total = sum(cell["vessel_count"] for cell in grid["cells"])
        risk = round(min(1.0, total / (len(grid["cells"]) * 100 + 1)), 3) if grid["cells"] else 0.0
        return {
            "vessel_count": total,
            "cell_count": grid["cell_count"],
            "risk_score": risk,
            "risk_level": "HIGH" if risk > 0.7 else "MODERATE" if risk > 0.4 else "LOW",
            "source": grid["source"],
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }

    @property
    def status(self) -> Dict[str, Any]:
        return {
            "aisdb_installed": self.available,
            "db_path": settings.dataset_database_uri,
            "backend": "postgresql",
            "cached_queries": len(global_cache.get_by_namespace(CACHE_NS)),
        }


aisdb_service = AISdbService()
