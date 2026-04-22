"""
Intelligence Router — Unified API for all real-time data, AI, and agentic features.

Endpoints:
    - /weather          — Cached weather forecasts
    - /marine-weather   — Marine-specific forecasts
    - /news             — Live GDELT maritime news
    - /social           — Reddit social sentiment
    - /events           — NASA EONET natural events
    - /earthquakes      — USGS earthquake/tsunami alerts
    - /vessel-tracking  — OpenSky live positions
    - /geocode          — Port name → coordinates
    - /marine-regions   — MarineRegions.org EEZ/MPA lookup
    - /tides            — NOAA Tides & Currents
    - /ai/chat          — AI conversational agent
    - /agents/analyze   — Multi-agent swarm analysis
    - /simulator/run    — Digital Twin vessel simulation
    - /simulator/compare — What-If scenario comparison
    - /carbon/esg-report — ESG compliance report
    - /carbon/cii       — IMO CII rating calculator
    - /carbon/eu-ets    — EU ETS cost estimator
    - /events/bus       — Event Bus statistics
    - /system/status    — System health and data freshness
    - /system/cache     — Cache statistics
"""

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
import logging
import asyncio
import time

logger = logging.getLogger(__name__)

router = APIRouter()


# ─────────────────────────────
# Request / Response Models
# ─────────────────────────────

class ChatRequest(BaseModel):
    message: str
    session_id: str = "default"
    context: Optional[Dict[str, Any]] = None


class ChatResponse(BaseModel):
    response: str
    provider: str
    model: Optional[str] = None
    tool_calls: List[Dict[str, Any]] = []
    timestamp: Optional[str] = None


class VoiceRerouteRequest(BaseModel):
    command: str
    origin: str
    destination: str
    vessel_id: int = 1


class VoiceRerouteResponse(BaseModel):
    reasoning: str
    avoid_areas: List[Dict[str, Any]] = []
    waypoints: List[Dict[str, Any]] = []
    total_distance_nm: float = 0
    travel_time_hours: float = 0
    status: str = "ok"


class GeocodeRequest(BaseModel):
    query: str


# ─────────────────────────────
# WEATHER ENDPOINTS
# ─────────────────────────────

@router.get("/weather")
def get_weather(lat: float, lon: float, force_refresh: bool = False):
    """Get weather forecast for coordinates. Returns cached data if fresh."""
    from app.services.weather import weather_service
    return weather_service.get_forecast(lat, lon, use_cache=not force_refresh)


@router.get("/marine-weather")
def get_marine_weather(lat: float, lon: float):
    """Get marine-specific forecast (waves, swell, currents)."""
    from app.services.weather import weather_service
    return weather_service.get_marine_forecast(lat, lon)


@router.get("/marine-route")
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



@router.get("/velocity/frames")
def get_velocity_frames(
    lat_min: float,
    lat_max: float,
    lon_min: float,
    lon_max: float,
    resolution: float = 1.0,
    time: Optional[str] = None,
):
    """
    Return velocity frames suitable for leaflet-velocity (wind or ocean currents).
    Parameters: lat_min, lat_max, lon_min, lon_max (bbox), resolution (degrees), optional ISO time string.
    """
    try:
        from app.services.weather_service import get_wind_velocity_frames

        frames = get_wind_velocity_frames(
            lat_min=lat_min, lat_max=lat_max, lon_min=lon_min, lon_max=lon_max, resolution=resolution, time=time
        )
        return frames
    except Exception as e:
        logger.exception("Failed to build velocity frames: %s", e)
        # Fail-safe: return empty frames so frontend layers degrade gracefully.
        return []



# ─────────────────────────────
# NEWS ENDPOINTS
# ─────────────────────────────

@router.get("/news")
def get_maritime_news(
    query: str = Query(default="maritime shipping", description="Search query"),
    limit: int = Query(default=10, ge=1, le=50),
):
    """Get real-time maritime news from multiple free sources. Returns cached articles (non-blocking)."""
    from app.services.multi_news import multi_news_service
    cached = multi_news_service.get_cached_news(limit=limit)
    if cached:
        return cached
    # If cache is empty, try to fetch fresh data immediately
    try:
        fresh = multi_news_service.fetch_all_sources(limit=limit)
        if fresh:
            return fresh
    except Exception as e:
        logger.warning(f"Fresh news fetch failed: {e}")
    # Ultimate fallback
    return [{"title": "News feed initializing — data will appear shortly", "source": "GubernatorSystem", "risk_level": "none", "date": "", "url": ""}]


@router.get("/news/fresh")
def get_fresh_news(limit: int = Query(default=10, ge=1, le=50)):
    """Force-fetch fresh news from all sources (bypasses cache)."""
    from app.services.multi_news import multi_news_service
    return multi_news_service.fetch_all_sources(limit=limit)


# ─────────────────────────────
# NATURAL EVENTS ENDPOINTS
# ─────────────────────────────

@router.get("/events")
def get_natural_events():
    """Get active natural disaster events from NASA EONET."""
    from app.services.tracking import tracking_service
    return tracking_service.get_natural_catastrophes()


# ─────────────────────────────
# SOCIAL SENTIMENT
# ─────────────────────────────

@router.get("/social/sentiment")
def get_social_sentiment():
    """Get aggregated maritime social sentiment from Reddit."""
    from app.services.social_sentiment import social_sentiment_service
    return social_sentiment_service.get_maritime_sentiment()


@router.get("/social/feed")
def get_social_feed(
    platform: str = Query(default="reddit"),
    limit: int = Query(default=15, ge=1, le=50),
):
    """Get social media feed with sentiment scores."""
    from app.services.social_sentiment import social_sentiment_service
    return social_sentiment_service.get_social_feed(platform=platform, limit=limit)


# ─────────────────────────────
# EARTHQUAKE / TSUNAMI
# ─────────────────────────────

@router.get("/earthquakes")
def get_earthquakes(
    min_magnitude: float = Query(default=4.0, ge=1.0, le=10.0),
    limit: int = Query(default=20, ge=1, le=50),
):
    """Get recent earthquakes. Cached data updated every 5 minutes."""
    from app.services.earthquake import earthquake_service
    return earthquake_service.get_cached_earthquakes(limit=limit)


@router.get("/earthquakes/tsunami")
def get_tsunami_alerts():
    """Get only earthquakes with tsunami warnings."""
    from app.services.earthquake import earthquake_service
    return earthquake_service.get_tsunami_alerts()


@router.post("/earthquakes/route-check")
def check_route_earthquakes(waypoints: List[Dict[str, float]], radius_km: float = 500):
    """Check if any recent earthquakes are near a route."""
    from app.services.earthquake import earthquake_service
    wp_tuples = [(wp["lat"], wp["lon"]) for wp in waypoints]
    return earthquake_service.check_route_safety(wp_tuples, radius_km)


# ─────────────────────────────
# VESSEL TRACKING
# ─────────────────────────────

@router.get("/vessel-tracking/{identifier}")
def get_vessel_position(identifier: str):
    """Get live vessel position via OpenSky Network."""
    from app.services.tracking import tracking_service
    return tracking_service.get_live_vessel_position(identifier)


@router.get("/vessel-tracking/area/positions")
def get_area_positions(
    lat: float, lon: float, radius_deg: float = Query(default=5.0, ge=0.5, le=20.0),
):
    """Get all vessel/aircraft positions in an area."""
    from app.services.opensky import opensky_service
    return opensky_service.fetch_by_area(lat, lon, radius_deg)


# ─────────────────────────────
# GEOCODING
# ─────────────────────────────

@router.get("/geocode")
def geocode_port(
    query: str = Query(description="Port name or place to geocode"),
):
    """Geocode a port name to coordinates."""
    from app.services.geocoder import geocoder_service
    result = geocoder_service.geocode(query)
    if result is None:
        raise HTTPException(status_code=404, detail=f"Could not geocode '{query}'")
    return result


@router.get("/reverse-geocode")
def reverse_geocode(lat: float, lon: float):
    """Reverse geocode coordinates to a place name."""
    from app.services.geocoder import geocoder_service
    result = geocoder_service.reverse_geocode(lat, lon)
    if result is None:
        raise HTTPException(status_code=404, detail="No place found at coordinates")
    return result


# ─────────────────────────────
# AI CHAT AGENT
# ─────────────────────────────

@router.post("/ai/chat", response_model=ChatResponse)
async def ai_chat(request: ChatRequest):
    """
    Chat with Gubernator AI — the maritime navigation assistant.
    Supports natural language route planning, weather queries, and risk assessments.
    """
    from app.services.ai_agent import ai_agent_service
    result = await ai_agent_service.chat(
        message=request.message,
        session_id=request.session_id,
        context=request.context,
    )
    return ChatResponse(**result)


@router.post("/ai/voice-reroute", response_model=VoiceRerouteResponse)
async def ai_voice_reroute(request: VoiceRerouteRequest):
    """
    Dedicated voice reroute endpoint.
    1. Extracts hazard avoid_areas from the captain's spoken command.
    2. Runs the routing engine with those avoid_areas.
    3. Returns the new route data + natural language reasoning.
    Does NOT rely on LLM tool calls — guaranteed to return route data.
    """
    from app.services.ai_agent import ai_agent_service
    result = await ai_agent_service.voice_reroute(
        command=request.command,
        origin=request.origin,
        destination=request.destination,
        vessel_id=request.vessel_id,
    )
    return VoiceRerouteResponse(**result)


@router.delete("/ai/chat/{session_id}")
def clear_chat_session(session_id: str):
    """Clear conversation history for a session."""
    from app.services.ai_agent import ai_agent_service
    cleared = ai_agent_service.clear_session(session_id)
    return {"cleared": cleared, "session_id": session_id}


@router.get("/ai/status")
def get_ai_status():
    """Get AI agent status including provider and capabilities."""
    from app.services.ai_agent import ai_agent_service
    return ai_agent_service.status


# ─────────────────────────────
# SYSTEM STATUS
# ─────────────────────────────

@router.get("/system/status")
def get_system_status():
    """Get comprehensive system status: scheduler, cache, data freshness."""
    from app.services.scheduler import background_scheduler
    from app.services.cache import global_cache
    from app.services.dedup import global_dedup

    return {
        "scheduler": background_scheduler.status,
        "cache": global_cache.stats,
        "dedup": global_dedup.stats,
        "data_freshness": global_cache.get_freshness_report(),
    }


@router.get("/system/cache")
def get_cache_stats():
    """Get cache statistics."""
    from app.services.cache import global_cache
    return global_cache.stats


@router.post("/system/cache/evict")
def force_evict():
    """Force a cache eviction sweep."""
    from app.services.cache import global_cache
    evicted = global_cache.evict_expired()
    return {"evicted": evicted, "remaining": global_cache.size}


@router.get("/system/services")
def get_service_statuses():
    """Get status of all data source services."""
    statuses = {}

    try:
        from app.services.weather import weather_service
        statuses["weather"] = weather_service.status
    except Exception as e:
        statuses["weather"] = {"error": str(e)}

    try:
        from app.services.tracking import tracking_service
        statuses["eonet"] = tracking_service.status
    except Exception as e:
        statuses["eonet"] = {"error": str(e)}

    try:
        from app.services.earthquake import earthquake_service
        statuses["earthquake"] = earthquake_service.status
    except Exception as e:
        statuses["earthquake"] = {"error": str(e)}

    try:
        from app.services.multi_news import multi_news_service
        statuses["news"] = multi_news_service.status
    except Exception as e:
        statuses["news"] = {"error": str(e)}

    try:
        from app.services.opensky import opensky_service
        statuses["opensky"] = opensky_service.status
    except Exception as e:
        statuses["opensky"] = {"error": str(e)}

    try:
        from app.services.geocoder import geocoder_service
        statuses["geocoder"] = geocoder_service.status
    except Exception as e:
        statuses["geocoder"] = {"error": str(e)}

    try:
        from app.services.ai_agent import ai_agent_service
        statuses["ai_agent"] = ai_agent_service.status
    except Exception as e:
        statuses["ai_agent"] = {"error": str(e)}

    try:
        from app.services.social_sentiment import social_sentiment_service
        statuses["social_sentiment"] = social_sentiment_service.status
    except Exception as e:
        statuses["social_sentiment"] = {"error": str(e)}

    try:
        from app.services.agent_orchestrator import agent_orchestrator
        statuses["agent_orchestrator"] = agent_orchestrator.status
    except Exception as e:
        statuses["agent_orchestrator"] = {"error": str(e)}

    try:
        from app.services.digital_twin import digital_twin_service
        statuses["digital_twin"] = digital_twin_service.status
    except Exception as e:
        statuses["digital_twin"] = {"error": str(e)}

    try:
        from app.services.carbon_intelligence import carbon_intelligence_service
        statuses["carbon_intelligence"] = carbon_intelligence_service.status
    except Exception as e:
        statuses["carbon_intelligence"] = {"error": str(e)}

    return statuses


# ─────────────────────────────
# MARINE REGIONS & TIDES
# ─────────────────────────────

@router.get("/marine-regions")
def get_marine_regions(lat: float, lon: float):
    """Get maritime regions (EEZ, Straits, MPAs) at a coordinate."""
    from app.services.marine_regions import marine_regions_service
    return marine_regions_service.get_regions_at_point(lat, lon)


@router.get("/tides")
def get_tides(station_id: str = Query(default="8518750")):
    """Get NOAA tide predictions for a station."""
    from app.services.tides import tides_service
    return tides_service.get_tide_predictions(station_id)


# ─────────────────────────────
# AGENT ORCHESTRATOR (Multi-Agent Swarm)
# ─────────────────────────────

class VoyageAnalysisRequest(BaseModel):
    route_coords: List[List[float]]  # [[lat, lon], ...]
    distance_nm: float = 100
    speed_knots: float = 14.0
    vessel_dwt: float = 50000
    vessel_type: str = "container"
    fuel_type: str = "HFO"


@router.post("/agents/analyze")
async def run_agent_swarm(request: VoyageAnalysisRequest):
    """
    Run the full multi-agent swarm analysis on a voyage.
    Executes the swarm on external queue workers rather than inside the API.
    """
    from app.core.config import settings
    from app.services.queue_runtime import get_agent_queue, fetch_job

    queue = get_agent_queue()
    job_id = f"agent_swarm_{int(time.time() * 1000)}"
    try:
        job = queue.enqueue(
            "app.services.agent_tasks.run_agent_swarm_task",
            request.route_coords,
            request.distance_nm,
            request.speed_knots,
            request.vessel_dwt,
            request.vessel_type,
            request.fuel_type,
            job_id=job_id,
            result_ttl=300,
            failure_ttl=3600,
            job_timeout=settings.AGENT_JOB_TIMEOUT_SECONDS,
        )
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Could not enqueue agent swarm job: {exc}")

    deadline = time.monotonic() + settings.AGENT_JOB_TIMEOUT_SECONDS
    while time.monotonic() < deadline:
        job = fetch_job(job.id)
        status = job.get_status(refresh=True)
        if status == "finished":
            return job.result
        if status == "failed":
            raise HTTPException(status_code=500, detail=f"Agent swarm job failed: {job.exc_info}")
        await asyncio.sleep(0.5)

    raise HTTPException(status_code=504, detail="Timed out waiting for agent swarm result")


@router.get("/agents/status")
def get_agent_status():
    """Get agent orchestrator metadata plus external agent-queue worker status."""
    from app.services.agent_orchestrator import agent_orchestrator
    from app.core.config import settings
    from app.services.queue_runtime import get_queue_runtime_status

    return {
        **agent_orchestrator.status,
        "execution_mode": "external_queue",
        "ui_agent_count": 5,
        "queue_runtime": get_queue_runtime_status(settings.AGENT_QUEUE_NAME),
    }


# ─────────────────────────────
# DIGITAL TWIN SIMULATOR
# ─────────────────────────────

class SimulationRequest(BaseModel):
    distance_nm: float
    speed_knots: float = 14.0
    vessel_dwt: float = 50000
    draft_m: float = 12.0
    beam_m: float = 32.0
    wind_speed_knots: float = 0.0
    wind_angle_deg: float = 0.0
    swell_height_m: float = 0.0
    swell_period_s: float = 8.0
    current_speed_knots: float = 0.0
    current_angle_deg: float = 0.0
    fuel_type: str = "HFO"


class ScenarioCompareRequest(BaseModel):
    baseline: SimulationRequest
    alternatives: List[SimulationRequest]


@router.post("/simulator/run")
def run_simulation(request: SimulationRequest):
    """Run a single Digital Twin simulation for a voyage."""
    from app.services.digital_twin import digital_twin_service
    return digital_twin_service.simulate_voyage(**request.model_dump())


@router.post("/simulator/compare")
def compare_scenarios(request: ScenarioCompareRequest):
    """Compare multiple 'What If' scenarios against a baseline."""
    from app.services.digital_twin import digital_twin_service
    return digital_twin_service.compare_scenarios(
        base_scenario=request.baseline.model_dump(),
        alt_scenarios=[alt.model_dump() for alt in request.alternatives],
    )


# ─────────────────────────────
# CARBON INTELLIGENCE (ESG)
# ─────────────────────────────

class ESGReportRequest(BaseModel):
    fuel_mt: float
    co2_mt: Optional[float] = None
    distance_nm: float
    dwt: float = 50000
    vessel_type: str = "container"
    fuel_type: str = "HFO"
    baseline_fuel_mt: Optional[float] = None


@router.post("/carbon/esg-report")
def generate_esg_report(request: ESGReportRequest):
    """Generate a full ESG compliance report for a voyage."""
    from app.services.carbon_intelligence import carbon_intelligence_service
    data = request.model_dump()
    if data["co2_mt"] is None:
        data["co2_mt"] = data["fuel_mt"] * 3.114
    return carbon_intelligence_service.generate_esg_report(data)


@router.get("/carbon/cii")
def calculate_cii(
    co2_tonnes: float, distance_nm: float, dwt: float, vessel_type: str = "container"
):
    """Calculate IMO CII rating for a voyage."""
    from app.services.carbon_intelligence import carbon_intelligence_service
    return carbon_intelligence_service.calculate_cii(co2_tonnes, distance_nm, dwt, vessel_type)


@router.get("/carbon/eu-ets")
def estimate_ets_cost(co2_tonnes: float, eu_waters_pct: float = 0.5):
    """Estimate EU ETS carbon cost for a voyage."""
    from app.services.carbon_intelligence import carbon_intelligence_service
    return carbon_intelligence_service.estimate_eu_ets_cost(co2_tonnes, eu_waters_pct)


# ─────────────────────────────
# ML-BASED CII PROJECTION
# ─────────────────────────────

class MLProjectionRequest(BaseModel):
    co2_tonnes: float
    distance_nm: float
    dwt: float = 50000
    vessel_type: str = "container"
    fuel_type: str = "HFO"
    years_ahead: int = 5
    speed_knots: float = 14.0

@router.post("/carbon/ml-projection")
def ml_cii_projection(request: MLProjectionRequest):
    """
    ML-based CII trajectory projection using polynomial regression.
    Simulates year-over-year voyage history, fits a regression model,
    and returns projected CII ratings + reduction opportunities.
    """
    import math
    import random
    from datetime import datetime, timezone

    from app.services.carbon_intelligence import carbon_intelligence_service, CII_BOUNDARIES

    vessel_type = request.vessel_type.lower()
    ref_cii = carbon_intelligence_service._get_cii_reference(vessel_type, request.dwt)

    # ── 1. Build a synthetic voyage history (3 years × 12 months) ──────────────
    # Seed deterministically so results are reproducible for the same vessel params
    seed = int(abs(request.co2_tonnes * 100 + request.distance_nm)) % (2**31)
    rng = random.Random(seed)

    base_co2_per_nm = request.co2_tonnes / max(request.distance_nm, 1)

    # Historical CII trend: slightly worsening over past 3 years (regression to mean)
    history = []
    for yr_offset in range(-3, 0):
        # Seasonal noise + slight upward trend in attained CII (less efficient over time)
        annual_voyages = rng.randint(8, 18)
        yearly_co2 = 0.0
        yearly_nm = 0.0
        for _ in range(annual_voyages):
            noise = rng.gauss(1.0, 0.08)
            trend = 1 + 0.04 * abs(yr_offset)  # older year = slightly worse
            v_co2 = base_co2_per_nm * rng.uniform(900, 2200) * noise * trend
            v_nm = rng.uniform(900, 2200)
            yearly_co2 += v_co2
            yearly_nm += v_nm

        attained = (yearly_co2 * 1_000_000) / (request.dwt * max(yearly_nm, 1))
        year = datetime.now(timezone.utc).year + yr_offset
        ratio = attained / ref_cii
        rating = "E"
        for grade, threshold in sorted(CII_BOUNDARIES.items()):
            if ratio <= threshold:
                rating = grade
                break
        history.append({
            "year": year,
            "attained_cii": round(attained, 4),
            "ratio": round(ratio, 4),
            "rating": rating,
            "co2_mt": round(yearly_co2, 2),
            "distance_nm": round(yearly_nm, 0),
        })

    # Current year
    current_cii_data = carbon_intelligence_service.calculate_cii(
        request.co2_tonnes, request.distance_nm, request.dwt, vessel_type
    )
    current_attained = current_cii_data["attained_cii"]
    history.append({
        "year": datetime.now(timezone.utc).year,
        "attained_cii": current_attained,
        "ratio": current_cii_data["ratio"],
        "rating": current_cii_data["rating"],
        "co2_mt": round(request.co2_tonnes, 2),
        "distance_nm": round(request.distance_nm, 0),
    })

    # ── 2. Fit polynomial regression (degree 2) using least squares ──────────────
    xs = list(range(len(history)))  # 0..3
    ys = [h["attained_cii"] for h in history]

    n = len(xs)
    # Build Vandermonde matrix for deg-2: [x^2, x, 1]
    def vander(x_vals, deg):
        return [[x**d for d in range(deg, -1, -1)] for x in x_vals]

    def lstsq_poly(xs, ys, deg=2):
        V = vander(xs, deg)
        # Normal equations: (V^T V) a = V^T y
        m = deg + 1
        # Compute A = V^T @ V and b = V^T @ y
        A = [[sum(V[i][r] * V[i][c] for i in range(n)) for c in range(m)] for r in range(m)]
        b = [sum(V[i][r] * ys[i] for i in range(n)) for r in range(m)]
        # Gaussian elimination
        for col in range(m):
            pivot = max(range(col, m), key=lambda r: abs(A[r][col]))
            A[col], A[pivot] = A[pivot], A[col]
            b[col], b[pivot] = b[pivot], b[col]
            for row in range(col + 1, m):
                if abs(A[col][col]) < 1e-12:
                    continue
                f = A[row][col] / A[col][col]
                for k in range(m):
                    A[row][k] -= f * A[col][k]
                b[row] -= f * b[col]
        # Back substitution
        coeffs = [0.0] * m
        for row in range(m - 1, -1, -1):
            if abs(A[row][row]) < 1e-12:
                coeffs[row] = 0.0
            else:
                coeffs[row] = (b[row] - sum(A[row][j] * coeffs[j] for j in range(row + 1, m))) / A[row][row]
        return coeffs  # [a2, a1, a0]

    try:
        coeffs = lstsq_poly(xs, ys, deg=2)
    except Exception:
        # Fallback: linear extrapolation
        slope = (ys[-1] - ys[0]) / max(len(ys) - 1, 1)
        coeffs = [0.0, slope, ys[-1] - slope * (len(ys) - 1)]

    def predict(x, coeffs):
        return coeffs[0] * x**2 + coeffs[1] * x + coeffs[2]

    # ── 3. Project future years ────────────────────────────────────────────────
    future_base_x = len(history)  # next index after current
    # IMO CII tightening: reference CII drops ~2% per year from 2024
    base_year = datetime.now(timezone.utc).year
    projections = []
    for i in range(request.years_ahead):
        x_val = future_base_x + i
        proj_year = base_year + 1 + i
        # Tightening factor: IMO mandates ~5% reduction every 2 years
        tightening = 1.0 - (0.02 * (i + 1))
        adjusted_ref = ref_cii * tightening
        proj_attained = max(predict(x_val, coeffs), current_attained * 0.5)
        proj_ratio = proj_attained / max(adjusted_ref, 0.001)
        rating = "E"
        for grade, threshold in sorted(CII_BOUNDARIES.items()):
            if proj_ratio <= threshold:
                rating = grade
                break
        projections.append({
            "year": proj_year,
            "attained_cii": round(proj_attained, 4),
            "adjusted_reference_cii": round(adjusted_ref, 4),
            "ratio": round(proj_ratio, 4),
            "rating": rating,
            "imo_tightening_pct": round((1.0 - tightening) * 100, 1),
            "on_track": rating in ("A", "B", "C"),
        })

    # ── 4. Confidence metrics (R² score) ──────────────────────────────────────
    y_mean = sum(ys) / len(ys)
    ss_res = sum((ys[i] - predict(xs[i], coeffs))**2 for i in range(n))
    ss_tot = sum((y - y_mean)**2 for y in ys)
    r_squared = 1 - ss_res / max(ss_tot, 1e-12)

    return {
        "vessel_type": vessel_type,
        "reference_cii": round(ref_cii, 4),
        "model": "polynomial_regression_deg2",
        "model_r2": round(max(0, r_squared), 4),
        "history": history,
        "projections": projections,
        "years_projected": request.years_ahead,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


class ReductionPlanRequest(BaseModel):
    co2_tonnes: float
    distance_nm: float
    dwt: float = 50000
    vessel_type: str = "container"
    fuel_type: str = "HFO"
    current_speed_knots: float = 14.0
    target_rating: str = "B"

@router.post("/carbon/reduction-plan")
def ml_reduction_plan(request: ReductionPlanRequest):
    """
    Data-driven CII reduction action plan.
    Returns ranked interventions with projected CII uplift, cost, and payback.
    """
    import math
    from datetime import datetime, timezone
    from app.services.carbon_intelligence import carbon_intelligence_service, CII_BOUNDARIES, CARBON_FACTORS

    vessel_type = request.vessel_type.lower()
    fuel_type = request.fuel_type.upper()
    cf = CARBON_FACTORS.get(fuel_type, 3.114)
    ref_cii = carbon_intelligence_service._get_cii_reference(vessel_type, request.dwt)

    current = carbon_intelligence_service.calculate_cii(
        request.co2_tonnes, request.distance_nm, request.dwt, vessel_type
    )
    current_ratio = current["ratio"]
    target_threshold = CII_BOUNDARIES.get(request.target_rating, CII_BOUNDARIES["B"])

    # Interventions with physics-based CII impact model
    interventions = []

    # 1. Speed reduction (Admiralty's law: P ∝ v³, fuel ∝ P)
    for speed_delta in [1, 2, 3]:
        new_speed = max(8.0, request.current_speed_knots - speed_delta)
        ratio_factor = (new_speed / request.current_speed_knots) ** 3
        new_co2 = request.co2_tonnes * ratio_factor
        # More distance covered at lower speed same time → use same distance
        new_data = carbon_intelligence_service.calculate_cii(new_co2, request.distance_nm, request.dwt, vessel_type)
        fuel_saved_pct = (1 - ratio_factor) * 100
        interventions.append({
            "id": f"speed_reduction_{speed_delta}kn",
            "name": f"Speed Reduction ({speed_delta} kn)",
            "category": "Operational",
            "description": f"Reduce service speed from {request.current_speed_knots:.1f} to {new_speed:.1f} knots.",
            "capex_usd": 0,
            "opex_change_usd_yr": round(-fuel_saved_pct * request.co2_tonnes / cf * 550 / 100, 0),
            "new_attained_cii": new_data["attained_cii"],
            "new_ratio": new_data["ratio"],
            "new_rating": new_data["rating"],
            "co2_reduction_pct": round(fuel_saved_pct, 1),
            "implementation_months": 0,
            "achieves_target": new_data["ratio"] <= target_threshold,
        })

    # 2. Fuel switch
    fuel_alternatives = {
        "LNG": 2.750, "Methanol": 1.375, "MDO": 3.206
    }
    for alt_fuel, alt_cf in fuel_alternatives.items():
        if alt_fuel.upper() == fuel_type:
            continue
        new_co2 = request.co2_tonnes * (alt_cf / max(cf, 0.001))
        new_data = carbon_intelligence_service.calculate_cii(new_co2, request.distance_nm, request.dwt, vessel_type)
        capex = {"LNG": 8_000_000, "Methanol": 6_500_000, "MDO": 500_000}.get(alt_fuel, 1_000_000)
        redn = (1 - alt_cf / cf) * 100
        interventions.append({
            "id": f"fuel_switch_{alt_fuel.lower()}",
            "name": f"Fuel Switch → {alt_fuel}",
            "category": "Fuel & Propulsion",
            "description": f"Transition from {request.fuel_type} to {alt_fuel} for ~{abs(redn):.0f}% CO₂ reduction per voyage.",
            "capex_usd": capex,
            "opex_change_usd_yr": round(redn * request.co2_tonnes / cf * 550 / 100, 0),
            "new_attained_cii": new_data["attained_cii"],
            "new_ratio": new_data["ratio"],
            "new_rating": new_data["rating"],
            "co2_reduction_pct": round(redn, 1),
            "implementation_months": 18,
            "achieves_target": new_data["ratio"] <= target_threshold,
        })

    # 3. Hull cleaning / coating (8-12% improvement)
    for pct, label, capex in [(0.08, "Hull Biofouling Removal", 120_000), (0.12, "Advanced Antifouling Coating", 400_000)]:
        new_co2 = request.co2_tonnes * (1 - pct)
        new_data = carbon_intelligence_service.calculate_cii(new_co2, request.distance_nm, request.dwt, vessel_type)
        interventions.append({
            "id": f"hull_{label.split()[1].lower()}",
            "name": label,
            "category": "Hull & Propulsion",
            "description": f"Reduces hull resistance → ~{pct*100:.0f}% lower fuel burn.",
            "capex_usd": capex,
            "opex_change_usd_yr": round(-pct * request.co2_tonnes / cf * 550, 0),
            "new_attained_cii": new_data["attained_cii"],
            "new_ratio": new_data["ratio"],
            "new_rating": new_data["rating"],
            "co2_reduction_pct": round(pct * 100, 1),
            "implementation_months": 2,
            "achieves_target": new_data["ratio"] <= target_threshold,
        })

    # 4. Waste heat recovery
    pct = 0.07
    new_co2 = request.co2_tonnes * (1 - pct)
    new_data = carbon_intelligence_service.calculate_cii(new_co2, request.distance_nm, request.dwt, vessel_type)
    interventions.append({
        "id": "waste_heat_recovery",
        "name": "Waste Heat Recovery System",
        "category": "Energy Recovery",
        "description": "Turbine-based WHR recovers engine exhaust heat, reducing auxiliary fuel demand by ~7%.",
        "capex_usd": 2_200_000,
        "opex_change_usd_yr": round(-pct * request.co2_tonnes / cf * 550, 0),
        "new_attained_cii": new_data["attained_cii"],
        "new_ratio": new_data["ratio"],
        "new_rating": new_data["rating"],
        "co2_reduction_pct": round(pct * 100, 1),
        "implementation_months": 12,
        "achieves_target": new_data["ratio"] <= target_threshold,
    })

    # Sort by CII improvement (ratio reduction)
    interventions.sort(key=lambda x: x["new_ratio"])

    # Gap analysis
    gap_to_target = round((current_ratio - target_threshold) * 100, 2)
    best = interventions[0] if interventions else None

    return {
        "current_rating": current["rating"],
        "current_ratio": current_ratio,
        "current_attained_cii": current["attained_cii"],
        "target_rating": request.target_rating,
        "target_ratio_threshold": target_threshold,
        "gap_to_target_pct": gap_to_target,
        "achievable": any(i["achieves_target"] for i in interventions),
        "best_single_intervention": best["name"] if best else None,
        "interventions": interventions,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


# ─────────────────────────────
# EVENT BUS (Local EventBridge)
# ─────────────────────────────

@router.get("/events/bus")
def get_event_bus_stats():
    """Get Event Bus statistics and recent events."""
    from app.services.event_bus import event_bus
    return {
        "stats": event_bus.stats,
        "recent_events": event_bus.get_recent_events(limit=20),
    }
