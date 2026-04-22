"""
Digital Twin Simulator — "What If" Scenario Engine.

Simulates a vessel's voyage under different conditions to predict:
    - Fuel consumption under varied weather
    - Engine load stress
    - Wave resistance penalties
    - ETA changes from speed adjustments

Implements the "Digital Twin Simulator" from Claude.md.
"""

import math
import logging
from typing import Any, Dict, List, Optional, Tuple
from datetime import datetime, timezone

logger = logging.getLogger(__name__)


class DigitalTwinSimulator:
    """
    Virtual ship model that predicts fuel, engine load, and wave resistance
    for any "What If" scenario.
    """

    # Default vessel physics constants
    DEFAULT_CONSTANTS = {
        "water_density_kg_m3": 1025.0,
        "air_density_kg_m3": 1.225,
        "gravity_m_s2": 9.81,
        "drag_coefficient_hull": 0.003,
        "drag_coefficient_air": 0.8,
        "propulsive_efficiency": 0.65,
        "engine_sfoc_g_kwh": 175.0,  # Specific Fuel Oil Consumption
    }

    def simulate_voyage(
        self,
        distance_nm: float,
        speed_knots: float,
        vessel_dwt: float = 50000,
        draft_m: float = 12.0,
        beam_m: float = 32.0,
        wind_speed_knots: float = 0.0,
        wind_angle_deg: float = 0.0,
        swell_height_m: float = 0.0,
        swell_period_s: float = 8.0,
        current_speed_knots: float = 0.0,
        current_angle_deg: float = 0.0,
        fuel_type: str = "HFO",
    ) -> Dict[str, Any]:
        """
        Simulate a complete voyage with environmental conditions.
        
        Returns fuel consumption, engine load, wave resistance,
        and ETA predictions.
        """
        c = self.DEFAULT_CONSTANTS

        # ─── Speed through water (accounting for current) ───
        current_effect = current_speed_knots * math.cos(math.radians(current_angle_deg))
        speed_through_water = max(1.0, speed_knots - current_effect)

        # ─── Hull Resistance (Holtrop-Mennen simplified) ───
        speed_ms = speed_through_water * 0.5144  # knots → m/s
        wetted_area = 2.0 * draft_m * (beam_m + draft_m) * 0.85  # simplified
        hull_resistance_n = 0.5 * c["water_density_kg_m3"] * c["drag_coefficient_hull"] * wetted_area * speed_ms ** 2

        # ─── Wind Resistance ───
        wind_ms = wind_speed_knots * 0.5144
        apparent_wind_angle = math.radians(wind_angle_deg)
        frontal_area = beam_m * 15.0  # approx superstructure height
        wind_resistance_n = (
            0.5 * c["air_density_kg_m3"] * c["drag_coefficient_air"] *
            frontal_area * (wind_ms * math.cos(apparent_wind_angle)) ** 2
        )

        # ─── Wave Added Resistance (Faltinsen simplified) ───
        if swell_height_m > 0 and swell_period_s > 0:
            wave_frequency = 2 * math.pi / swell_period_s
            wave_resistance_n = (
                c["water_density_kg_m3"] * c["gravity_m_s2"] *
                (swell_height_m ** 2) * beam_m / 8.0
            )
        else:
            wave_resistance_n = 0.0

        # ─── Total Resistance & Power ───
        total_resistance_n = hull_resistance_n + wind_resistance_n + wave_resistance_n
        power_kw = (total_resistance_n * speed_ms) / (c["propulsive_efficiency"] * 1000)
        power_kw = max(power_kw, 100)  # minimum engine idle

        # ─── Engine Load ───
        max_power_kw = vessel_dwt * 0.15  # rough: 0.15 kW per DWT
        engine_load_pct = min((power_kw / max_power_kw) * 100, 100) if max_power_kw > 0 else 50

        # ─── Fuel Consumption ───
        voyage_hours = distance_nm / speed_through_water if speed_through_water > 0 else 0
        fuel_kg = c["engine_sfoc_g_kwh"] * power_kw * voyage_hours / 1000
        fuel_mt = fuel_kg / 1000

        # ─── CO₂ Emissions ───
        carbon_factors = {"HFO": 3.114, "LFO": 3.151, "MDO": 3.206, "LNG": 2.750}
        cf = carbon_factors.get(fuel_type.upper(), 3.114)
        co2_mt = fuel_mt * cf

        # ─── Calm water baseline (for savings comparison) ───
        calm_hull_r = 0.5 * c["water_density_kg_m3"] * c["drag_coefficient_hull"] * wetted_area * (speed_knots * 0.5144) ** 2
        calm_power = (calm_hull_r * speed_knots * 0.5144) / (c["propulsive_efficiency"] * 1000)
        calm_power = max(calm_power, 100)
        calm_fuel_kg = c["engine_sfoc_g_kwh"] * calm_power * (distance_nm / speed_knots if speed_knots > 0 else 0) / 1000
        calm_fuel_mt = calm_fuel_kg / 1000

        # ─── Weather penalty factor ───
        weather_penalty = (fuel_mt / calm_fuel_mt) if calm_fuel_mt > 0 else 1.0

        return {
            "simulation_timestamp": datetime.now(timezone.utc).isoformat(),
            "input": {
                "distance_nm": distance_nm,
                "speed_knots": speed_knots,
                "vessel_dwt": vessel_dwt,
                "wind": {"speed_knots": wind_speed_knots, "angle_deg": wind_angle_deg},
                "swell": {"height_m": swell_height_m, "period_s": swell_period_s},
                "current": {"speed_knots": current_speed_knots, "angle_deg": current_angle_deg},
            },
            "navigation": {
                "speed_through_water_knots": round(speed_through_water, 2),
                "eta_hours": round(voyage_hours, 2),
                "eta_days": round(voyage_hours / 24, 2),
            },
            "resistance": {
                "hull_kn": round(hull_resistance_n / 1000, 2),
                "wind_kn": round(wind_resistance_n / 1000, 2),
                "wave_kn": round(wave_resistance_n / 1000, 2),
                "total_kn": round(total_resistance_n / 1000, 2),
            },
            "propulsion": {
                "power_required_kw": round(power_kw, 1),
                "max_power_kw": round(max_power_kw, 1),
                "engine_load_pct": round(engine_load_pct, 1),
                "engine_stress": "critical" if engine_load_pct > 90 else
                                 "high" if engine_load_pct > 70 else
                                 "moderate" if engine_load_pct > 50 else "normal",
            },
            "fuel": {
                "consumption_mt": round(fuel_mt, 3),
                "calm_water_mt": round(calm_fuel_mt, 3),
                "weather_penalty_factor": round(weather_penalty, 3),
                "fuel_type": fuel_type,
            },
            "emissions": {
                "co2_mt": round(co2_mt, 3),
                "calm_water_co2_mt": round(calm_fuel_mt * cf, 3),
            },
        }

    def compare_scenarios(
        self,
        base_scenario: Dict[str, Any],
        alt_scenarios: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """
        Compare multiple "What If" scenarios against a baseline.
        
        Each scenario dict should contain the same keys as simulate_voyage kwargs.
        """
        base_result = self.simulate_voyage(**base_scenario)

        comparisons = []
        for i, scenario in enumerate(alt_scenarios):
            alt_result = self.simulate_voyage(**scenario)

            fuel_diff = alt_result["fuel"]["consumption_mt"] - base_result["fuel"]["consumption_mt"]
            co2_diff = alt_result["emissions"]["co2_mt"] - base_result["emissions"]["co2_mt"]
            eta_diff = alt_result["navigation"]["eta_hours"] - base_result["navigation"]["eta_hours"]

            comparisons.append({
                "scenario_index": i,
                "scenario_label": scenario.get("label", f"Scenario {i+1}"),
                "result": alt_result,
                "delta": {
                    "fuel_mt": round(fuel_diff, 3),
                    "co2_mt": round(co2_diff, 3),
                    "eta_hours": round(eta_diff, 2),
                    "recommendation": "preferred" if fuel_diff < 0 else "avoid",
                },
            })

        return {
            "baseline": base_result,
            "alternatives": comparisons,
            "best_scenario": min(
                range(len(comparisons)),
                key=lambda i: comparisons[i]["result"]["fuel"]["consumption_mt"],
            ) if comparisons else None,
        }

    @property
    def status(self) -> Dict[str, Any]:
        return {
            "service": "digital_twin_simulator",
            "physics_model": "Holtrop-Mennen (simplified)",
            "capabilities": [
                "fuel_prediction",
                "engine_load_estimation",
                "wave_resistance_calculation",
                "scenario_comparison",
            ],
        }


# ─── Global Instance ───
digital_twin_service = DigitalTwinSimulator()
