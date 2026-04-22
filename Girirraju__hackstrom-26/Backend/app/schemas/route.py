from pydantic import BaseModel
from typing import Any, List, Optional, Dict
from datetime import datetime

class Waypoint(BaseModel):
    lat: float
    lon: float
    timestamp: Optional[datetime] = None

class AvoidArea(BaseModel):
    """A hazard zone the router must detour around."""
    lat: float
    lon: float
    radius_nm: float = 100.0  # exclusion radius in nautical miles


class RouteRequest(BaseModel):
    vessel_id: int
    origin: str  # Could be "Lat,Lon" or Port Name
    destination: str
    optimization_strategy: str = "smart_optimized"  # smart_optimized | fastest | fuel_conserved | co2_conserved | cost_conserved
    avoid_areas: Optional[List[AvoidArea]] = None  # dynamic hazard zones (tsunami, storm, etc.)

class RouteResponse(BaseModel):
    route_id: Optional[int] = None
    waypoints: List[Waypoint]
    total_distance_nm: float
    fuel_consumption_mt: float
    co2_emissions_mt: float
    travel_time_hours: float
    warnings: List[str] = []
    baseline_distance_nm: Optional[float] = None
    savings_percentage: Optional[float] = None
    # Debug / developer fields
    raw_waypoints: Optional[List[Waypoint]] = None
    simplified_waypoints: Optional[List[Waypoint]] = None
    # Multiple route variants (fuel / balanced / safety) for UI comparison
    variants: Optional[List[Dict]] = None

    # Intelligence Fields
    route_rationale: Optional[str] = "Conservative Offline RL routing — safety-validated corridor."
    safety_assessment: Optional[str] = "Deterministic safety constraints validated. Human authority preserved."
    efficiency_metrics: Optional[dict] = {}
    tradeoff_analysis: Optional[str] = "CORL policy: multi-objective optimization (time/fuel/emissions/ecology)."
    weather_impact_summary: Optional[str] = None
    emissions_report_detailed: Optional[dict] = None

    # CORL Architecture Fields (Section 6–9)
    corl_policy_metadata: Optional[dict] = None        # behavior support, constraints
    speed_guidance: Optional[dict] = None               # min/max/recommended/eco speed
    eta_forecast: Optional[dict] = None                 # probabilistic ETA with CI
    risk_score: Optional[dict] = None                   # composite risk breakdown
    environmental_assessment: Optional[dict] = None     # fuel, emissions, spill risk
    traffic_forecast: Optional[dict] = None             # congestion, chokepoints
    environmental_grade: Optional[str] = None           # A+…E grade
    weather: Optional[dict] = None
    news: Optional[List[Dict[str, Any]]] = None
    events: Optional[List[Dict[str, Any]]] = None
    earthquakes: Optional[List[Dict[str, Any]]] = None
    sentiment: Optional[dict] = None
    
class VesselCreate(BaseModel):
    name: str
    imo_number: str
    type: str
    
    # SVD Fields
    length_overall_m: Optional[float] = None
    beam_m: Optional[float] = None
    draft_design_m: Optional[float] = None
    gross_tonnage: Optional[int] = None
    deadweight_tonnage: Optional[int] = None
    year_built: Optional[int] = None
    
    max_speed_knots: float
    fuel_consumption_rate_mt_per_day: float
    engine_power_kw: Optional[float] = None
    fuel_type: Optional[str] = "HFO"

class VesselProfile(BaseModel):
    # Used for emissions estimation calculation
    fuel_consumption_rate_mt_per_day: float
    max_speed_knots: float
    fuel_type: Optional[str] = "HFO"
    consumption_rate_liters_per_nm_at_max_speed: Optional[float] = 0.0 # calculated or provided

class VesselResponse(VesselCreate):
    id: int
    class Config:
        from_attributes = True
