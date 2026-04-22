import asyncio
from typing import Any, Dict, List, Tuple


def run_agent_swarm_task(
    route_coords: List[List[float]],
    distance_nm: float,
    speed_knots: float = 14.0,
    vessel_dwt: float = 50000.0,
    vessel_type: str = "container",
    fuel_type: str = "HFO",
) -> Dict[str, Any]:
    """
    Execute the UI agent swarm on an external RQ worker.
    """
    from app.services.agent_orchestrator import agent_orchestrator

    coords: List[Tuple[float, float]] = [(float(lat), float(lon)) for lat, lon in route_coords]
    return asyncio.run(
        agent_orchestrator.analyze_voyage(
            route_coords=coords,
            distance_nm=float(distance_nm),
            speed_knots=float(speed_knots),
            vessel_dwt=float(vessel_dwt),
            vessel_type=vessel_type,
            fuel_type=fuel_type,
        )
    )
