from app.schemas.route import VesselProfile, Waypoint
from typing import List, Tuple
import math

def haversine_distance(coord1: Tuple[float, float], coord2: Tuple[float, float]) -> float:
    """
    Calculate the great circle distance between two points 
    on the earth (specified in decimal degrees)
    coord: (lat, lon)
    """
    lat1, lon1 = coord1
    lat2, lon2 = coord2
    
    R = 6371  # Radius of earth in km
    nm_conversion = 0.539957 # km to nm
    
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat/2) * math.sin(dlat/2) + \
        math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * \
        math.sin(dlon/2) * math.sin(dlon/2)
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))
    d = R * c
    return d * nm_conversion

def calculate_emissions(fuel_consumption_mt: float, fuel_type: str = "HFO") -> float:
    """
    IMO Standard Carbon Conversion Factors (Cf)
    - HFO: 3.114
    - LFO: 3.151
    - MDO/MGO: 3.206
    - LNG: 2.750
    - Methanol: 1.375
    """
    factors = {
        "HFO": 3.114,
        "LFO": 3.151,
        "MDO": 3.206,
        "MGO": 3.206,
        "LNG": 2.750,
        "Methanol": 1.375
    }
    cf = factors.get(fuel_type.upper(), 3.114)
    return fuel_consumption_mt * cf

def estimate_emissions(vessel_profile: VesselProfile, path: List[Waypoint]) -> Tuple[float, float]:
    """
    Estimates fuel consumption (MT) and CO2 emissions (MT) for a given path and vessel.
    """
    total_distance_nm = 0
    if not path or len(path) < 2:
        return 0.0, 0.0
        
    for i in range(len(path) - 1):
        p1 = (path[i].lat, path[i].lon)
        p2 = (path[i+1].lat, path[i+1].lon)
        total_distance_nm += haversine_distance(p1, p2)
    
    # Fuel in Liters
    # Rate is L/nm
    fuel_liters = total_distance_nm * vessel_profile.consumption_rate_liters_per_nm_at_max_speed
    
    # Convert to Metric Tonnes
    # avg density of HFO is ~0.991 kg/L => 0.000991 mt/L
    fuel_mt = fuel_liters * 0.000991
    
    co2_mt = calculate_emissions(fuel_mt, vessel_profile.fuel_type or "HFO")
    
    return fuel_mt, co2_mt
