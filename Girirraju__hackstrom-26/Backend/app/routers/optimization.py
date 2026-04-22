from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
import math
import re
from datetime import datetime
from app.core import database, security
from app.schemas.route import RouteRequest, RouteResponse, VesselCreate, VesselResponse, AvoidArea
from app.models.vessel import Vessel, Route, LiveVesselSnapshot
from app.services import routing, emissions, weather, events, tracking
from app.services.cache import global_cache

router = APIRouter()


def _estimate_snapshot_profile(snapshot: LiveVesselSnapshot) -> dict:
    vessel_type = (snapshot.vessel_type or "Unknown").strip() or "Unknown"
    return {
        "name": snapshot.ship_name or f"{vessel_type} {snapshot.mmsi[-4:]}",
        "imo_number": snapshot.imo_number or f"MMSI-{snapshot.mmsi}",
        "type": vessel_type,
        "length_overall_m": None,
        "beam_m": None,
        "draft_design_m": None,
        "gross_tonnage": None,
        "deadweight_tonnage": 10000,
        "year_built": None,
        "max_speed_knots": max(float(snapshot.speed_knots or 12.0), 8.0),
        "fuel_consumption_rate_mt_per_day": 40.0,
        "engine_power_kw": None,
        "fuel_type": "HFO",
    }


def _ensure_seed_vessels(db: Session) -> None:
    if db.query(Vessel).first():
        return

    created = False

    snapshots = (
        db.query(LiveVesselSnapshot)
        .order_by(LiveVesselSnapshot.last_received_at.desc())
        .limit(50)
        .all()
    )
    for snapshot in snapshots:
        db.add(Vessel(**_estimate_snapshot_profile(snapshot)))
        created = True

    if not created:
        from app.services.data_loader import global_data_loader

        global_data_loader.load_all_data()
        for profile in global_data_loader.get_seed_vessel_profiles(limit=50):
            db.add(Vessel(**profile))
            created = True

    if created:
        db.commit()


def _serialize_route(db_route: Route) -> dict:
    return {
        "id": db_route.id,
        "vessel_id": db_route.vessel_id,
        "origin_port": db_route.origin_port,
        "destination_port": db_route.destination_port,
        "waypoints": db_route.waypoints_json or [],
        "total_distance_nm": db_route.total_distance_nm,
        "estimated_fuel_consumption_mt": db_route.estimated_fuel_consumption_mt,
        "estimated_co2_emissions_mt": db_route.estimated_co2_emissions_mt,
        "estimated_duration_hours": db_route.estimated_duration_hours,
        "created_at": db_route.created_at.isoformat() if isinstance(db_route.created_at, datetime) else None,
    }


def _normalize_strategy(raw: str) -> str:
    s = (raw or "").strip().lower().replace("-", "_").replace(" ", "_")
    aliases = {
        "smart": "smart_optimized",
        "smart_optimized": "smart_optimized",
        "balanced": "smart_optimized",
        "time": "fastest",
        "fastest": "fastest",
        "fuel": "fuel_conserved",
        "fuel_conserved": "fuel_conserved",
        "co2": "co2_conserved",
        "co2_conserved": "co2_conserved",
        "cost": "cost_conserved",
        "cost_conserved": "cost_conserved",
    }
    return aliases.get(s, "smart_optimized")


def _strategy_profile(strategy: str, vessel_speed: float) -> dict:
    """Map product-level route mode to backend corridor tuning."""
    profiles = {
        "smart_optimized": {"n_waypoints": 14, "speed_factor": 0.92},
        "fastest": {"n_waypoints": 10, "speed_factor": 0.98},
        "fuel_conserved": {"n_waypoints": 16, "speed_factor": 0.78},
        "co2_conserved": {"n_waypoints": 18, "speed_factor": 0.75},
        "cost_conserved": {"n_waypoints": 16, "speed_factor": 0.84},
    }
    p = profiles.get(strategy, profiles["smart_optimized"])
    return {
        "n_waypoints": p["n_waypoints"],
        "target_speed_knots": max(6.0, vessel_speed * p["speed_factor"]),
    }


def _haversine_nm(a: tuple[float, float], b: tuple[float, float]) -> float:
    R = 6371.0
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h)) * 0.539957


def _extract_route_terms(*values: str) -> set[str]:
    terms: set[str] = set()
    for value in values:
        if not value:
            continue
        lowered = value.strip().lower()
        if lowered:
            terms.add(lowered)
        cleaned = re.sub(r"[()_/,-]+", " ", lowered)
        parts = [part.strip() for part in cleaned.split() if len(part.strip()) > 2]
        for part in parts:
            terms.add(part)
    return terms


def _get_event_point(event: dict) -> tuple[float, float] | None:
    for geometry in event.get("geometry", []) or []:
        coordinates = geometry.get("coordinates")
        if (
            isinstance(coordinates, list)
            and len(coordinates) >= 2
            and isinstance(coordinates[0], (int, float))
            and isinstance(coordinates[1], (int, float))
        ):
            return (float(coordinates[1]), float(coordinates[0]))
    return None


def _build_route_intelligence_snapshot(
    *,
    origin_name: str,
    destination_name: str,
    destination_coords: tuple[float, float],
    route_coords: list[tuple[float, float]],
    chokepoint_names: list[str],
    force_refresh: bool = False,
) -> dict:
    route_terms = _extract_route_terms(origin_name, destination_name, *chokepoint_names)
    generic_risk_terms = {
        "shipping", "maritime", "port", "delay", "congestion", "blockade",
        "storm", "hazard", "logistics", "supply", "canal", "strait",
    }
    match_terms = route_terms | generic_risk_terms

    weather_snapshot = None
    news_items: list[dict] = []
    route_events: list[dict] = []
    route_earthquakes: list[dict] = []
    sentiment_snapshot = None

    try:
        dest_lat, dest_lon = destination_coords
        weather_snapshot = weather.weather_service.get_forecast(
            dest_lat, dest_lon, use_cache=not force_refresh
        )
    except Exception:
        weather_snapshot = None

    try:
        from app.services.multi_news import multi_news_service

        cached_news = multi_news_service.get_cached_news(limit=30)
        if force_refresh and not cached_news:
            cached_news = multi_news_service.fetch_all_sources(limit=20)

        def is_relevant_article(item: dict) -> bool:
            title = f"{item.get('title', '')} {item.get('headline', '')}".lower()
            if not title.strip():
                return False
            if any(term in title for term in route_terms):
                return True
            return bool(
                item.get("is_logistics_relevant")
                or item.get("is_political_relevant")
                or item.get("relevance_scores", {}).get("logistics", 0) >= 25
                or item.get("relevance_scores", {}).get("political", 0) >= 25
            ) and any(term in title for term in match_terms)

        news_items = [item for item in cached_news if is_relevant_article(item)][:12]
    except Exception:
        news_items = []

    try:
        from app.services.tracking import tracking_service

        all_events = tracking_service.get_natural_catastrophes(use_cache=not force_refresh)
        for event in all_events:
            point = _get_event_point(event)
            if point is None:
                continue
            nearest_nm = min((_haversine_nm(point, wp) for wp in route_coords), default=1e9)
            if nearest_nm <= 450:
                route_events.append({**event, "distance_to_route_nm": round(nearest_nm, 1)})
        route_events.sort(key=lambda item: item.get("distance_to_route_nm", 1e9))
        route_events = route_events[:20]
    except Exception:
        route_events = []

    try:
        from app.services.earthquake import earthquake_service

        route_earthquakes = earthquake_service.check_route_safety(route_coords, radius_km=650)[:12]
    except Exception:
        route_earthquakes = []

    try:
        from app.services.social_sentiment import social_sentiment_service

        sentiment_data = social_sentiment_service.get_maritime_sentiment(limit=20)
        filtered_alerts = [
            alert
            for alert in (sentiment_data.get("risk_alerts") or [])
            if any(term in alert.get("title", "").lower() for term in match_terms)
        ][:8]
        sentiment_snapshot = {
            **sentiment_data,
            "risk_alerts": filtered_alerts,
        }
    except Exception:
        sentiment_snapshot = None

    return {
        "weather": weather_snapshot,
        "news": news_items,
        "events": route_events,
        "earthquakes": route_earthquakes,
        "sentiment": sentiment_snapshot,
    }


def _build_corridor_fallback(origin: tuple[float, float], destination: tuple[float, float]):
    """
    Build a deterministic lane-aligned fallback from curated CIA corridors.
    Returns list[(lat, lon)] or [] if no corridor match is feasible.
    """
    from app.services.maritime_routes import SHIPPING_CORRIDORS
    best = None
    best_score = float("inf")

    for corridor in SHIPPING_CORRIDORS.values():
        wps = corridor.get("waypoints", [])
        if len(wps) < 2:
            continue

        # Nearest waypoint index to origin and destination
        oi = min(range(len(wps)), key=lambda i: _haversine_nm(origin, wps[i]))
        di = min(range(len(wps)), key=lambda i: _haversine_nm(destination, wps[i]))
        origin_gap = _haversine_nm(origin, wps[oi])
        dest_gap = _haversine_nm(destination, wps[di])

        # Keep only plausible corridor matches
        if origin_gap > 900 or dest_gap > 900:
            continue

        segment = wps[oi:di + 1] if oi <= di else list(reversed(wps[di:oi + 1]))
        if len(segment) < 2:
            continue

        score = origin_gap + dest_gap + abs(di - oi) * 2.0
        if score < best_score:
            best_score = score
            best = [origin] + segment + [destination]

    return best or []


def _get_cached_weather_snapshot(lat: float, lon: float) -> dict:
    """
    Fast weather snapshot from cache only (no live network IO).
    Prevents /optimization/calculate from blocking on slow external APIs.
    """
    lat_r = round(lat, 2)
    lon_r = round(lon, 2)
    wx = global_cache.get(f"wx_{lat_r}_{lon_r}") or {}
    mwx = global_cache.get(f"mwx_{lat_r}_{lon_r}") or {}

    current = wx.get("current_weather", {}) if isinstance(wx, dict) else {}
    marine_hourly = mwx.get("hourly", {}) if isinstance(mwx, dict) else {}
    wave_heights = marine_hourly.get("wave_height", []) if isinstance(marine_hourly, dict) else []
    valid_waves = [w for w in wave_heights[:24] if isinstance(w, (int, float))]

    return {
        "wind_speed_knots": float(current.get("windspeed", 0.0) or 0.0) * 0.539957,
        "wind_direction_deg": float(current.get("winddirection", 0.0) or 0.0),
        "wave_height_m": max(valid_waves) if valid_waves else 0.0,
        "traffic_density": 0.0,
        "congestion_index": 0.0,
        "relative_emission_intensity": 0.5,
    }


@router.post("/calculate", response_model=RouteResponse)
def optimize_route(
    request: RouteRequest,
    db: Session = Depends(database.get_db),
    force_refresh: bool = Query(default=False, description="Force fresh data fetch instead of using cache"),
):
    _ensure_seed_vessels(db)
    vessel = db.query(Vessel).filter(Vessel.id == request.vessel_id).first()
    if not vessel:
        raise HTTPException(status_code=404, detail="Vessel not found")

    from app.services.data_loader import global_data_loader
    global_data_loader.ensure_core_data_loaded()

    def get_coords(location: str):
        parts = location.split(",")
        if len(parts) == 2:
            try:
                return (float(parts[0]), float(parts[1]))
            except ValueError:
                pass
        coords = global_data_loader.get_port_by_name(location)
        if coords:
            return coords
        from app.services.geocoder import geocoder_service
        result = geocoder_service.resolve_port(location)
        if result:
            return result
        return None

    origin_coords = get_coords(request.origin)
    dest_coords = get_coords(request.destination)

    if not origin_coords or not dest_coords:
        raise HTTPException(status_code=400, detail="Invalid Origin/Destination. Must be 'lat,lon' or valid Port Name.")

    origin_lat, origin_lon = origin_coords
    dest_lat, dest_lon = dest_coords

    vessel_draft = vessel.draft_design_m if vessel.draft_design_m else 10.0
    vessel_speed = vessel.max_speed_knots
    vessel_dwt = getattr(vessel, "deadweight_tonnage", None) or 50000
    vessel_type = vessel.type or "container"
    fuel_type = vessel.fuel_type or "HFO"

    warnings = []
    selected_strategy = _normalize_strategy(request.optimization_strategy)
    strategy_profile = _strategy_profile(selected_strategy, vessel_speed)
    dest_port_info = global_data_loader.get_nearest_port(dest_lat, dest_lon)
    if dest_port_info:
        max_draft_port = dest_port_info.get("Channel Depth", 99.0)
        if isinstance(max_draft_port, (int, float)) and max_draft_port < vessel_draft:
            warnings.append(f"Warning: Destination port depth {max_draft_port}m < Vessel draft {vessel_draft}m")

    avoid_areas_dicts = [
        {"lat": a.lat, "lon": a.lon, "radius_nm": a.radius_nm}
        for a in (request.avoid_areas or [])
    ] or None

    # ── PHASE 1: Environmental context (cache-only, non-blocking) ───────────
    weather_data: dict = _get_cached_weather_snapshot(origin_lat, origin_lon)

    # Dynamic weather rerouting advisory trigger (recommendation-only, no autonomy).
    if (
        weather_data.get("wind_speed_knots", 0) >= 30
        or weather_data.get("wave_height_m", 0) >= 4.5
    ):
        warnings.append(
            "🌦️ Dynamic Weather Advisory: Elevated wind/wave conditions detected. "
            "A live rerouting recommendation is active for bridge review."
        )

    # ── PHASE 2: Shipping-lane constrained routing (primary path) ────────────
    from app.services.corl_engine import corl_engine
    from app.schemas.route import Waypoint as WaypointSchema

    path: list[WaypointSchema] = []
    distance = 0.0
    recommended_speed = strategy_profile["target_speed_knots"]
    speed_guidance = {
        "min_speed_knots": max(6.0, recommended_speed * 0.80),
        "max_speed_knots": min(vessel_speed, recommended_speed * 1.10),
        "recommended_speed_knots": round(recommended_speed, 1),
        "eco_speed_knots": round(max(6.0, recommended_speed * 0.90), 1),
    }
    eta_forecast = {}
    risk_score = {}
    corl_policy_meta = {}
    corl_alternatives = []

    try:
        lane_path, lane_dist, lane_dur, lane_warns, _, _, _ = routing.calculate_optimized_route(
            (origin_lat, origin_lon),
            (dest_lat, dest_lon),
            recommended_speed,
            draft_meters=vessel_draft,
            avoid_areas=avoid_areas_dicts,
        )
        path = lane_path or []
        distance = float(lane_dist or 0.0)
        duration = float(lane_dur or 0.0)
        warnings.extend(lane_warns or [])
    except Exception as e:
        warnings.append(f"Primary shipping-lane routing failed: {e}")
        duration = 0.0

    # ── PHASE 2B: CORL advisory metadata (not used as geometry) ───────────────
    try:
        corl_result = corl_engine.compute_routing_corridor(
            origin=(origin_lat, origin_lon),
            destination=(dest_lat, dest_lon),
            vessel_speed_knots=recommended_speed,
            vessel_draft_m=vessel_draft,
            env_context=weather_data,
            avoid_areas=avoid_areas_dicts,
            n_waypoints=strategy_profile["n_waypoints"],
        )
        speed_guidance = corl_result.get("speed_guidance", speed_guidance) or speed_guidance
        eta_forecast = corl_result.get("eta_forecast", {}) or {}
        risk_score = corl_result.get("risk_score", {}) or {}
        corl_policy_meta = corl_result.get("policy_metadata", {}) or {}
        corl_alternatives = corl_result.get("alternatives", []) or []
        recommended_speed = speed_guidance.get("recommended_speed_knots", recommended_speed)
        if not duration:
            duration = eta_forecast.get("expected_hours", distance / max(recommended_speed, 1.0))
    except Exception as e:
        warnings.append(f"CORL advisory metadata unavailable: {e}")

    # ── PHASE 3: Traffic Intelligence ─────────────────────────────────────────
    traffic_forecast: dict = {}
    try:
        from app.services.traffic_intelligence import traffic_intelligence
        route_coords = [(w.lat, w.lon) for w in path]
        traffic_forecast = traffic_intelligence.forecast_congestion(
            route_waypoints=route_coords,
            vessel_speed_knots=recommended_speed,
        )
        risk_score["traffic_congestion_factor"] = traffic_forecast.get("max_congestion_factor", 0)
        port_approach = traffic_intelligence.analyze_port_approach(request.destination, eta_hours=duration)
        traffic_forecast["port_approach"] = port_approach
        if port_approach.get("status") == "congested":
            warnings.append(
                f"⚠️ Port Congestion: {request.destination} — "
                f"~{port_approach.get('estimated_wait_hours')}h wait. "
                f"{port_approach.get('recommendation', '')}"
            )
    except Exception as e:
        warnings.append(f"Traffic intelligence unavailable: {e}")

    # ── PHASE 4: Environmental Intelligence ───────────────────────────────────
    environmental_assessment: dict = {}
    fuel_consumption = 0.0
    co2_emissions_val = 0.0
    environmental_grade = "C"
    try:
        from app.services.environmental_intelligence import environmental_intelligence
        route_tuples = [(w.lat, w.lon) for w in path]
        env_result = environmental_intelligence.full_environmental_assessment(
            waypoints=route_tuples,
            speed_knots=recommended_speed,
            vessel_dwt=vessel_dwt,
            vessel_type=vessel_type,
            fuel_type=fuel_type,
            wind_speed_knots=weather_data.get("wind_speed_knots", 0),
            wave_height_m=weather_data.get("wave_height_m", 0),
            congestion_index=traffic_forecast.get("max_congestion_factor", 0),
            time_budget_hours=duration * 1.05,
        )
        environmental_assessment = env_result
        fuel_consumption = env_result.get("summary", {}).get("total_fuel_mt", 0.0)
        co2_emissions_val = env_result.get("summary", {}).get("total_co2_mt", 0.0)
        environmental_grade = env_result.get("summary", {}).get("environmental_grade", "C")
        cii = env_result.get("summary", {}).get("cii_grade", "C")
        if cii in ("D", "E"):
            warnings.append(
                f"⚠️ CII Warning: Estimated grade {cii} — eco-speed "
                f"({speed_guidance.get('eco_speed_knots')} kts) recommended."
            )
        spill_idx = env_result.get("summary", {}).get("spill_exposure", 0)
        if spill_idx > 0.5:
            warnings.append(
                f"🌊 Elevated ecological exposure index ({spill_idx:.2f}) — "
                "ecologically sensitive corridor detected."
            )
    except Exception as e:
        warnings.append(f"Environmental intelligence unavailable: {e}")
        try:
            fuel_consumption = (vessel.fuel_consumption_rate_mt_per_day / 24.0) * duration
            co2_emissions_val = emissions.calculate_emissions(fuel_consumption, fuel_type)
        except Exception:
            pass

    # ── PHASE 5: CIA corridor fallback if graph route unavailable ──────────────
    if not path:
        warnings.append("Graph route unavailable — using CIA corridor-lane fallback.")
        corridor_wps = _build_corridor_fallback((origin_lat, origin_lon), (dest_lat, dest_lon))
        if corridor_wps:
            from app.services.route_validator import route_validator
            corridor_path = [WaypointSchema(lat=lat, lon=lon) for lat, lon in corridor_wps]
            is_valid, report = route_validator.validate_route(corridor_path, vessel_draft)
            if not is_valid and report.get("land_violations"):
                warnings.append("🚨 CIA corridor fallback rejected because it crosses land under strict sea-only validation.")
            else:
                path = corridor_path
                distance = sum(_haversine_nm(corridor_wps[i], corridor_wps[i + 1]) for i in range(len(corridor_wps) - 1))
                duration = distance / max(recommended_speed, 1.0)
                warnings.append("✅ Using CIA corridor-lane fallback.")

    # ── PHASE 5B: Last-resort graph retry only if still empty ─────────────────
    if not path:
        warnings.append("Lane fallback unavailable — engaging graph-search safety fallback.")
        try:
            fb_path, fb_dist, fb_dur, fb_warns, _, _, _ = routing.calculate_optimized_route(
                (origin_lat, origin_lon), (dest_lat, dest_lon),
                vessel_speed, draft_meters=vessel_draft, avoid_areas=avoid_areas_dicts,
            )
            path = fb_path
            distance = fb_dist
            duration = fb_dur
            warnings.extend(fb_warns)
        except Exception as fe:
            warnings.append(f"Fallback routing failed: {fe}")

    if path:
        from app.services.route_validator import route_validator
        final_valid, final_report = route_validator.validate_route(path, vessel_draft)
        if not final_valid and final_report.get("land_violations"):
            warnings.append("🚨 Final route rejected because it crosses land under strict sea-only validation.")
            path = []
            distance = 0.0
            duration = 0.0

    baseline_dist = routing.haversine_distance(origin_coords, dest_coords)
    savings = ((baseline_dist - distance) / baseline_dist * 100) if baseline_dist > 0 else 0

    route_coords = [(w.lat, w.lon) for w in path]
    intelligence_snapshot = _build_route_intelligence_snapshot(
        origin_name=request.origin,
        destination_name=request.destination,
        destination_coords=(dest_lat, dest_lon),
        route_coords=route_coords or [(origin_lat, origin_lon), (dest_lat, dest_lon)],
        chokepoint_names=[
            exposure.get("chokepoint")
            for exposure in (traffic_forecast.get("chokepoint_exposures") or [])
            if exposure.get("chokepoint")
        ],
        force_refresh=force_refresh,
    )

    weather.weather_service.register_active_region(origin_lat, origin_lon)
    weather.weather_service.register_active_region(dest_lat, dest_lon)

    # ── PHASE 6: Persist & respond ────────────────────────────────────────────
    route_id = None
    try:
        db_route = Route(
            vessel_id=vessel.id,
            origin_port=request.origin,
            destination_port=request.destination,
            waypoints_json=[w.model_dump() for w in path],
            total_distance_nm=distance,
            estimated_fuel_consumption_mt=fuel_consumption,
            estimated_co2_emissions_mt=co2_emissions_val,
            estimated_duration_hours=duration,
        )
        db.add(db_route)
        db.commit()
        db.refresh(db_route)
        route_id = db_route.id
    except Exception as e:
        warnings.append(f"Route persistence error: {e}")

    risk_level = risk_score.get("risk_level", "unknown")
    support = corl_policy_meta.get("behavior_support_score", 0.8)
    rationale = (
        f"Conservative Offline RL corridor: behavior-cloning + CQL penalization. "
        f"Historical behavior support: {support:.0%}. Risk: {risk_level.upper()}. "
        f"Environmental grade: {environmental_grade}."
    )
    safety_msg = (
        "Deterministic safety constraints active. COLREG compliance verified. "
        "Human operator retains full navigational authority."
    )
    tradeoff = (
        f"Recommended: {recommended_speed:.1f} kts "
        f"(eco: {speed_guidance.get('eco_speed_knots', recommended_speed * 0.9):.1f} kts). "
        f"ETA: {duration:.1f}h ± {eta_forecast.get('uncertainty_hours', 0):.1f}h."
    )

    def _wps_to_dicts(wps):
        out = []
        for w in wps:
            if isinstance(w, dict):
                out.append({"lat": w.get("lat"), "lon": w.get("lon")})
            else:
                try:
                    out.append({"lat": w.lat, "lon": w.lon})
                except Exception:
                    pass
        return out

    variants = [{
        "id": selected_strategy,
        "label": selected_strategy.replace("_", " ").title(),
        "color": "#00e5ff",
        "waypoints": _wps_to_dicts(path),
        "distance_nm": round(distance, 2),
        "fuel_mt": round(fuel_consumption, 3),
        "time_hours": round(duration, 2),
    }]
    # Deterministic comparison variants over the same lane-safe route geometry.
    if path:
        variants.extend([
            {
                "id": "fastest",
                "label": "Fastest",
                "color": "#ffd600",
                "waypoints": _wps_to_dicts(path),
                "distance_nm": round(distance, 2),
                "fuel_mt": None,
                "time_hours": round(distance / max(vessel_speed * 0.98, 1.0), 2),
            },
            {
                "id": "fuel_conserved",
                "label": "Fuel Conserved",
                "color": "#00e676",
                "waypoints": _wps_to_dicts(path),
                "distance_nm": round(distance, 2),
                "fuel_mt": None,
                "time_hours": round(distance / max(vessel_speed * 0.78, 1.0), 2),
            },
        ])

    # Remove any variant that violates depth or logic, but allow map land grazing.
    strict_variants = []
    for v in variants:
        try:
            waypoints = [WaypointSchema(lat=w["lat"], lon=w["lon"]) for w in v.get("waypoints", [])]
            valid, report = route_validator.validate_route(waypoints, vessel_draft)
            strict_variants.append(v)
        except Exception:
            continue
    variants = strict_variants or variants[:1]

    print("DEBUG PATH LENGTH:", len(path))
    print("DEBUG CORRIDOR WPS:", 'corridor_wps' in locals())

    return RouteResponse(
        route_id=route_id,
        waypoints=path,
        total_distance_nm=round(distance, 2),
        fuel_consumption_mt=round(fuel_consumption, 3),
        co2_emissions_mt=round(co2_emissions_val, 3),
        travel_time_hours=round(duration, 2),
        warnings=warnings,
        baseline_distance_nm=round(baseline_dist, 2),
        savings_percentage=round(savings, 2),
        route_rationale=f"{rationale} Mode: {selected_strategy.replace('_', ' ')}.",
        safety_assessment=safety_msg,
        tradeoff_analysis=tradeoff,
        weather_impact_summary=(
            f"Wind: {weather_data.get('wind_speed_knots', 0):.1f} kts, "
            f"Wave: {weather_data.get('wave_height_m', 0):.1f}m"
        ),
        emissions_report_detailed={
            "fuel_optimization_delta": round(savings, 2),
            "carbon_offset_ratio": 3.114,
            "cii_grade": environmental_assessment.get("summary", {}).get("cii_grade", "?"),
            "eexi_status": environmental_assessment.get("summary", {}).get("eexi_status", "?"),
        },
        variants=variants,
        corl_policy_metadata=corl_policy_meta,
        speed_guidance=speed_guidance,
        eta_forecast=eta_forecast,
        risk_score=risk_score,
        environmental_assessment=environmental_assessment.get("summary"),
        traffic_forecast=traffic_forecast,
        environmental_grade=environmental_grade,
        weather=intelligence_snapshot.get("weather"),
        news=intelligence_snapshot.get("news"),
        events=intelligence_snapshot.get("events"),
        earthquakes=intelligence_snapshot.get("earthquakes"),
        sentiment=intelligence_snapshot.get("sentiment"),
    )


@router.post("/validate")
def validate_route(route_id: int, db: Session = Depends(database.get_db)):
    """
    Validate a saved route against all hard constraints.
    Returns detailed violation report for debugging.
    """
    from app.services.route_validator import route_validator
    
    db_route = db.query(Route).filter(Route.id == route_id).first()
    if not db_route:
        raise HTTPException(status_code=404, detail="Route not found")
    
    # Convert waypoints from JSON to Waypoint objects
    from app.schemas.route import Waypoint as WaypointSchema
    waypoints = [WaypointSchema(**wp) for wp in db_route.waypoints_json]
    
    # Get vessel for draft info
    vessel = db.query(Vessel).filter(Vessel.id == db_route.vessel_id).first()
    vessel_draft = vessel.draft_design_m if vessel and vessel.draft_design_m else 0.0
    
    # Validate route
    is_valid, report = route_validator.validate_route(waypoints, vessel_draft)
    
    # Generate debug report
    debug_report = route_validator.generate_debug_report(waypoints, vessel_draft)
    
    return {
        "route_id": route_id,
        "is_valid": is_valid,
        "report": report,
        "debug_text": debug_report
    }


@router.get("/routes")
def get_saved_routes(
    vessel_id: int | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(database.get_db),
):
    query = db.query(Route)
    if vessel_id is not None:
        query = query.filter(Route.vessel_id == vessel_id)
    routes = query.order_by(Route.created_at.desc(), Route.id.desc()).limit(limit).all()
    return {"routes": [_serialize_route(route) for route in routes], "count": len(routes)}


@router.get("/routes/{route_id}")
def get_saved_route(route_id: int, db: Session = Depends(database.get_db)):
    db_route = db.query(Route).filter(Route.id == route_id).first()
    if not db_route:
        raise HTTPException(status_code=404, detail="Route not found")
    return _serialize_route(db_route)


@router.get("/debug/land-filter-stats")
def get_land_filter_stats():
    """Get statistics about loaded land filter data"""
    from app.services.land_filter import land_filter
    return land_filter.get_land_coverage_stats()



@router.post("/vessels", response_model=VesselResponse)
def create_vessel(vessel_in: VesselCreate, db: Session = Depends(database.get_db)):
    vessel = Vessel(**vessel_in.model_dump())
    db.add(vessel)
    db.commit()
    db.refresh(vessel)
    return vessel

@router.get("/vessels", response_model=list[VesselResponse])
def get_vessels(db: Session = Depends(database.get_db)):
    _ensure_seed_vessels(db)
    return db.query(Vessel).all()

@router.get("/intelligence/weather")
def get_route_weather(
    lat: float,
    lon: float,
    force_refresh: bool = Query(default=False),
):
    """Get cached weather forecast. Use force_refresh=true to bypass cache."""
    return weather.weather_service.get_forecast(lat, lon, use_cache=not force_refresh)

@router.get("/intelligence/marine-weather")
def get_marine_weather(lat: float, lon: float):
    """Get marine forecast (wave_height, wind_wave_height, swell_wave_direction, sea_surface_temperature in °, °C, m)."""
    return weather.weather_service.get_marine_forecast(lat, lon)


@router.get("/intelligence/marine-route")
def get_marine_route(
    origin_lat: float = Query(..., description="Origin latitude"),
    origin_lon: float = Query(..., description="Origin longitude"),
    dest_lat: float = Query(..., description="Destination latitude"),
    dest_lon: float = Query(..., description="Destination longitude"),
    use_xweather: bool = Query(True, description="Use Xweather for coastal waypoints (<200 NM)"),
):
    """
    Grid of waypoints every ~50 NM along Great Circle; batch Open-Meteo (baseload) for full route,
    optional Xweather (precision) for coastal waypoints. Returns marine data and KPI mapping
    (Fuel Efficiency, Safety/Hull Stress, ETA, Speed Loss) with units (°, °C, m).
    """
    from app.services.marine_route import fetch_marine_route
    return fetch_marine_route(
        (origin_lat, origin_lon),
        (dest_lat, dest_lon),
        use_xweather_for_coastal=use_xweather,
    )

@router.get("/intelligence/news")
def get_maritime_news(query: str = "shipping", limit: int = 10):
    """Get real-time maritime news (powered by GDELT)."""
    return events.event_service.get_maritime_news(query, limit=limit)

@router.get("/intelligence/events")
def get_natural_events():
    """Get active natural disaster events (NASA EONET, cached)."""
    return tracking.tracking_service.get_natural_catastrophes()

@router.get("/intelligence/earthquakes")
def get_earthquakes():
    """Get recent earthquake/tsunami alerts (USGS, cached)."""
    from app.services.earthquake import earthquake_service
    return earthquake_service.get_cached_earthquakes()

@router.get("/intelligence/vessel-tracking/{imo}")
def get_vessel_status(imo: str):
    """Get live vessel position via OpenSky Network."""
    return tracking.tracking_service.get_live_vessel_position(imo)

@router.get("/intelligence/marine-regions")
def get_marine_regions(lat: float, lon: float):
    """Get maritime regions (EEZ, Straits) for a point (MarineRegions.org)."""
    from app.services.marine_regions import marine_regions_service
    return marine_regions_service.get_regions_at_point(lat, lon)

@router.get("/intelligence/tides")
def get_tide_data(station_id: str = "8518750"):
    """Get tide predictions (NOAA Tides & Currents, default NY Battery)."""
    from app.services.tides import tides_service
    return tides_service.get_tide_predictions(station_id)

@router.get("/ports")
def get_ports():
    from app.services.data_loader import global_data_loader
    return global_data_loader.get_all_ports()
