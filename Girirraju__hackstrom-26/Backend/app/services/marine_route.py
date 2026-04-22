"""
Route-level marine intelligence: grid of waypoints every ~50 NM along Great Circle,
batch Open-Meteo (baseload) + optional Xweather (precision) for coastal waypoints.
Maps data to KPIs: Fuel Efficiency, Safety/Hull Stress, ETA/Punctuality, Speed Loss.
"""

import math
from typing import Dict, Any, List, Tuple, Optional

from app.services.weather import weather_service
from app.services.routing import haversine_distance, calculate_great_circle_path
from app.schemas.route import Waypoint

# 50 NM spacing for route grid
GRID_SPACING_NM = 50.0
COASTAL_THRESHOLD_NM = 200.0


def _waypoints_along_great_circle(
    origin: Tuple[float, float],
    dest: Tuple[float, float],
    spacing_nm: float = GRID_SPACING_NM,
) -> List[Tuple[float, float]]:
    """Generate (lat, lon) waypoints along great circle every spacing_nm."""
    baseline_nm = haversine_distance(origin, dest)
    if baseline_nm <= 0:
        return [origin, dest]
    n = max(2, int(baseline_nm / spacing_nm) + 1)
    path = calculate_great_circle_path(origin, dest, points=n - 1)
    return [(w.lat, w.lon) for w in path]


def _is_coastal(
    point: Tuple[float, float],
    origin: Tuple[float, float],
    dest: Tuple[float, float],
    threshold_nm: float = COASTAL_THRESHOLD_NM,
) -> bool:
    """True if point is within threshold_nm of origin or destination (port approach)."""
    d_orig = haversine_distance(point, origin)
    d_dest = haversine_distance(point, dest)
    return d_orig <= threshold_nm or d_dest <= threshold_nm


def fetch_marine_route(
    origin: Tuple[float, float],
    dest: Tuple[float, float],
    use_xweather_for_coastal: bool = True,
) -> Dict[str, Any]:
    """
    Grid generation: waypoints every ~50 NM along Great Circle.
    Batch: Open-Meteo for full route (7-day marine forecast per point);
    Xweather only for waypoints within 200 NM of origin/dest (coastal).
    Returns waypoints with open_meteo (and optionally xweather) marine data plus KPI summary.
    """
    waypoints = _waypoints_along_great_circle(origin, dest)
    results = []
    try:
        from app.services.xweather import xweather_service
        has_xweather = True
    except Exception:
        has_xweather = False

    for lat, lon in waypoints:
        # Baseload: Open-Meteo marine (global coverage)
        open_meteo = weather_service.get_marine_forecast(lat, lon)
        entry = {
            "lat": lat,
            "lon": lon,
            "open_meteo": open_meteo,
            "xweather": None,
            "is_coastal": _is_coastal((lat, lon), origin, dest),
        }
        if use_xweather_for_coastal and has_xweather and entry["is_coastal"]:
            entry["xweather"] = xweather_service.get_maritime(lat, lon)
        results.append(entry)

    # KPI mapping from aggregated marine data
    kpis = _compute_route_kpis(results)
    return {
        "waypoints": results,
        "waypoint_count": len(results),
        "grid_spacing_nm": GRID_SPACING_NM,
        "coastal_threshold_nm": COASTAL_THRESHOLD_NM,
        "kpis": kpis,
        "units": {
            "swell_wave_direction": "°",
            "sea_surface_temperature": "°C",
            "wave_height": "m",
            "wind_wave_height": "m",
            "primarySwellHeight": "m",
            "primarySwellPeriod": "s",
            "tides": "m",
            "surge": "m",
        },
    }


def _compute_route_kpis(waypoint_data: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Map marine API parameters to optimization KPIs:
    - Fuel Efficiency: currents + wind waves (avoid head currents > 2 kn)
    - Safety/Hull Stress: swell period vs natural roll (parametric rolling risk)
    - ETA/Punctuality: tides + surge for port entry
    - Speed Loss: significant wave height > 3 m → ~10% speed reduction
    """
    fuel_notes = []
    safety_notes = []
    eta_notes = []
    speed_loss_pct = 0.0
    max_wave_height = 0.0
    max_head_current_kn = 0.0
    swell_resonance_risk = False

    for wp in waypoint_data:
        om = wp.get("open_meteo") or {}
        hourly = om.get("hourly", {})
        # Wave height (m) — Speed Loss KPI
        wh = hourly.get("wave_height") or []
        valid_wh = [x for x in (wh[:24] if isinstance(wh, list) else []) if x is not None]
        if valid_wh:
            m = max(valid_wh)
            max_wave_height = max(max_wave_height, m)
            if m > 3.0:
                speed_loss_pct = max(speed_loss_pct, min(25, 10 + (m - 3) * 5))  # ~10% at 3m, more above

        # Ocean current (Open-Meteo: km/h; convert to kn for comparison). Head current > 2 kn → fuel impact
        ov = hourly.get("ocean_current_velocity") or []
        od = hourly.get("ocean_current_direction") or []
        if isinstance(ov, list) and isinstance(od, list) and len(ov) and len(od):
            v_kn = (ov[0] or 0) * 0.539957  # km/h -> knots
            if v_kn > 2.0:
                max_head_current_kn = max(max_head_current_kn, v_kn)
                fuel_notes.append(f"Current {v_kn:.1f} kn may increase resistance.")

        # Swell period — parametric roll risk (simplified: if swell period 6–18 s, flag for assessment)
        swp = (hourly.get("swell_wave_period") or [])
        if isinstance(swp, list) and swp:
            periods = [p for p in swp[:24] if p is not None]
            if any(6 <= p <= 18 for p in periods):
                swell_resonance_risk = True
                safety_notes.append("Swell period in range that may excite roll; verify vs vessel natural period.")

        # Xweather: tides/surge for ETA and port entry
        xw = wp.get("xweather") or {}
        if xw and wp.get("is_coastal"):
            tides = (xw.get("hourly") or {}).get("tides") or []
            surge = (xw.get("hourly") or {}).get("surge") or []
            if tides or surge:
                eta_notes.append("Tide/surge data available for port window; check Water Depth + Tide > Draft + UKC.")
    if max_head_current_kn > 2.0:
        fuel_notes.insert(0, f"Avoid head currents > 2 kn (max along route ~{max_head_current_kn:.1f} kn).")
    return {
        "fuel_efficiency": {
            "goal": "Minimize resistance",
            "data_used": "Currents (Open-Meteo/Xweather) + Wind waves (Open-Meteo)",
            "formula_note": "Speed over Ground = Engine Speed + (Current Speed × cos(Relative Angle)). Avoid head currents > 2 kn.",
            "notes": fuel_notes[:5],
        },
        "safety_hull_stress": {
            "goal": "Avoid parametric rolling",
            "data_used": "Swell period & height (Xweather primarySwell / Open-Meteo swell)",
            "formula_note": "Alert if swell period matches ship natural roll period (resonance risk).",
            "resonance_risk": swell_resonance_risk,
            "notes": safety_notes[:5],
        },
        "eta_punctuality": {
            "goal": "Precise arrival window",
            "data_used": "Tides & surge (Xweather) for coastal waypoints",
            "formula_note": "Water Depth + Tide Height > Ship Draft + UKC for port entry time slots.",
            "notes": eta_notes[:5],
        },
        "speed_loss": {
            "goal": "Maintain average speed",
            "data_used": "Significant wave height (combined)",
            "formula_note": "Added Resistance in Waves: e.g. significant wave height > 3 m → ~10% speed reduction.",
            "max_wave_height_m": round(max_wave_height, 2),
            "estimated_speed_loss_pct": round(speed_loss_pct, 1),
        },
    }
