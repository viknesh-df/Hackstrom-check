"""
USGS Earthquake real-time poller.
Fetches earthquakes > 4.0 magnitude for tsunami/maritime route safety.
Free, no API key, no auth required.

API: https://earthquake.usgs.gov/fdsnws/event/1/
"""

import time
import requests
from typing import List, Dict, Any, Optional, Tuple
from datetime import datetime, timezone, timedelta
import logging

from app.services.cache import global_cache
from app.services.dedup import global_dedup

logger = logging.getLogger(__name__)

USGS_API = "https://earthquake.usgs.gov/fdsnws/event/1/query"
CACHE_NS = "usgs"


class EarthquakeService:
    """
    Polls USGS for significant earthquakes that may affect maritime routes.
    
    Features:
        - Filters for M4.0+ earthquakes (maritime relevance)
        - Tsunami flag detection
        - Maritime proximity scoring (distance to nearest shipping lane)
        - Deduplication by USGS event ID
        - TTL-based caching (24 hours)
    """

    def __init__(self):
        self.api_url = USGS_API
        self.timeout = None
        self._last_poll_time: float = 0
        self._poll_count: int = 0
        # Major shipping lane bounding boxes for proximity check
        self._shipping_lanes = [
            {"name": "Strait of Malacca", "bounds": (0, 93, 8, 106)},
            {"name": "Suez Canal", "bounds": (27, 32, 32, 35)},
            {"name": "Panama Canal", "bounds": (7, -82, 10, -77)},
            {"name": "Strait of Hormuz", "bounds": (25, 54, 28, 58)},
            {"name": "South China Sea", "bounds": (0, 105, 23, 121)},
            {"name": "Mediterranean", "bounds": (30, -6, 46, 36)},
            {"name": "North Atlantic", "bounds": (30, -80, 60, 0)},
            {"name": "Indian Ocean", "bounds": (-35, 40, 25, 100)},
        ]

    def fetch_earthquakes(
        self,
        min_magnitude: float = 4.0,
        timespan_hours: int = 24,
        limit: int = 50,
    ) -> List[Dict[str, Any]]:
        """
        Fetch recent earthquakes from USGS.
        
        Args:
            min_magnitude: Minimum magnitude to include.
            timespan_hours: How far back to look.
            limit: Maximum results.
            
        Returns:
            List of earthquake dicts with location, magnitude, tsunami flag, etc.
        """
        now = datetime.now(timezone.utc)
        start_time = now - timedelta(hours=timespan_hours)

        params = {
            "format": "geojson",
            "starttime": start_time.strftime("%Y-%m-%dT%H:%M:%S"),
            "endtime": now.strftime("%Y-%m-%dT%H:%M:%S"),
            "minmagnitude": str(min_magnitude),
            "limit": str(limit),
            "orderby": "magnitude",
        }

        try:
            response = requests.get(self.api_url, params=params, timeout=self.timeout)
            response.raise_for_status()
            data = response.json()

            features = data.get("features", [])
            processed = []

            for feature in features:
                props = feature.get("properties", {})
                geom = feature.get("geometry", {})
                coords = geom.get("coordinates", [0, 0, 0])

                item = {
                    "id": feature.get("id", ""),
                    "title": props.get("title", "Unknown earthquake"),
                    "magnitude": props.get("mag", 0),
                    "magnitude_type": props.get("magType", ""),
                    "place": props.get("place", ""),
                    "time": datetime.fromtimestamp(
                        props.get("time", 0) / 1000, tz=timezone.utc
                    ).isoformat(),
                    "coordinates": {
                        "lon": coords[0],
                        "lat": coords[1],
                        "depth_km": coords[2] if len(coords) > 2 else 0,
                    },
                    "tsunami": bool(props.get("tsunami", 0)),
                    "alert": props.get("alert", None),  # green/yellow/orange/red
                    "felt": props.get("felt", 0),
                    "significance": props.get("sig", 0),
                    "url": props.get("url", ""),
                    "detail_url": props.get("detail", ""),
                }

                # Calculate maritime relevance
                item["maritime_impact"] = self._assess_maritime_impact(item)

                # Dedup check
                should_store, fingerprint = global_dedup.check_and_store(
                    "earthquake", {"id": item["id"]}
                )
                if not should_store:
                    continue

                # Cache
                cache_key = f"{CACHE_NS}_{item['id']}"
                global_cache.set(
                    cache_key, item, data_type="earthquake", fingerprint=fingerprint
                )

                processed.append(item)

            self._last_poll_time = time.time()
            self._poll_count += 1
            logger.info(
                f"USGS poll: {len(features)} earthquakes, "
                f"{len(processed)} new (M{min_magnitude}+)"
            )
            return processed

        except requests.exceptions.Timeout:
            logger.warning("USGS API request timed out")
            return []
        except requests.exceptions.RequestException as e:
            logger.error(f"USGS API error: {e}")
            return []
        except (ValueError, KeyError) as e:
            logger.error(f"USGS response parsing error: {e}")
            return []

    def get_cached_earthquakes(self, limit: int = 20) -> List[Dict[str, Any]]:
        """Return cached earthquakes, or live-fetch if cache empty."""
        cached = global_cache.get_by_namespace(CACHE_NS)
        if cached:
            quakes = [v for _, v in cached]
            quakes.sort(key=lambda x: x.get("magnitude", 0), reverse=True)
            return quakes[:limit]
        return self.fetch_earthquakes(limit=limit)

    def get_tsunami_alerts(self) -> List[Dict[str, Any]]:
        """Get only earthquakes with tsunami flag set."""
        cached = global_cache.get_by_namespace(CACHE_NS)
        tsunamis = [v for _, v in cached if v.get("tsunami")]
        tsunamis.sort(key=lambda x: x.get("magnitude", 0), reverse=True)
        return tsunamis

    def check_route_safety(
        self, waypoints: List[Tuple[float, float]], radius_km: float = 500
    ) -> List[Dict[str, Any]]:
        """
        Check if any recent earthquakes are within radius_km of the given route.
        Returns list of earthquakes that pose a risk.
        """
        import math

        def haversine_km(lat1, lon1, lat2, lon2):
            R = 6371
            dlat = math.radians(lat2 - lat1)
            dlon = math.radians(lon2 - lon1)
            a = (math.sin(dlat / 2) ** 2 +
                 math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) *
                 math.sin(dlon / 2) ** 2)
            return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

        cached = global_cache.get_by_namespace(CACHE_NS)
        risks = []

        for _, quake in cached:
            q_lat = quake["coordinates"]["lat"]
            q_lon = quake["coordinates"]["lon"]

            for wp_lat, wp_lon in waypoints:
                dist = haversine_km(wp_lat, wp_lon, q_lat, q_lon)
                if dist <= radius_km:
                    risks.append({
                        **quake,
                        "distance_to_route_km": round(dist, 1),
                    })
                    break  # Don't add same quake twice

        risks.sort(key=lambda x: x.get("distance_to_route_km", 999))
        return risks

    def poll(self) -> List[Dict[str, Any]]:
        """Single poll cycle — called by scheduler every 5 minutes."""
        return self.fetch_earthquakes()

    def _assess_maritime_impact(self, quake: Dict[str, Any]) -> Dict[str, Any]:
        """
        Assess the maritime impact of an earthquake.
        Considers magnitude, tsunami flag, proximity to shipping lanes, and depth.
        """
        lat = quake["coordinates"]["lat"]
        lon = quake["coordinates"]["lon"]
        mag = quake["magnitude"]
        tsunami = quake["tsunami"]
        depth = quake["coordinates"]["depth_km"]

        # Find nearest shipping lane
        nearest_lane = None
        for lane in self._shipping_lanes:
            b = lane["bounds"]  # (min_lat, min_lon, max_lat, max_lon)
            if b[0] <= lat <= b[2] and b[1] <= lon <= b[3]:
                nearest_lane = lane["name"]
                break

        # Risk scoring
        risk_score = 0
        risk_factors = []

        if tsunami:
            risk_score += 40
            risk_factors.append("Tsunami warning issued")

        if mag >= 7.0:
            risk_score += 30
            risk_factors.append(f"Major earthquake (M{mag})")
        elif mag >= 5.5:
            risk_score += 15
            risk_factors.append(f"Moderate earthquake (M{mag})")
        else:
            risk_score += 5

        if depth < 70:
            risk_score += 10
            risk_factors.append(f"Shallow depth ({depth}km)")

        if nearest_lane:
            risk_score += 20
            risk_factors.append(f"Near shipping lane: {nearest_lane}")

        # Classify
        if risk_score >= 50:
            severity = "critical"
        elif risk_score >= 30:
            severity = "high"
        elif risk_score >= 15:
            severity = "moderate"
        else:
            severity = "low"

        return {
            "severity": severity,
            "risk_score": risk_score,
            "risk_factors": risk_factors,
            "nearest_shipping_lane": nearest_lane,
            "recommendation": (
                "REROUTE IMMEDIATELY" if severity == "critical"
                else "Monitor closely" if severity == "high"
                else "Awareness only"
            ),
        }

    @property
    def status(self) -> Dict[str, Any]:
        return {
            "last_poll_time": datetime.fromtimestamp(
                self._last_poll_time, tz=timezone.utc
            ).isoformat() if self._last_poll_time > 0 else "never",
            "total_polls": self._poll_count,
            "cached_earthquakes": len(global_cache.get_by_namespace(CACHE_NS)),
        }


# Global instance
earthquake_service = EarthquakeService()
