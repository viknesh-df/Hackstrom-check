"""
Environmental Intelligence Layer (Sections 9.1–9.5)
=====================================================
Unified framework combining:
  - Fuel consumption & emissions modeling (Section 9.2)
  - Oil spill risk intelligence (Section 9.3)
  - Bayesian environmental uncertainty propagation (Section 9.4)
  - Unified environmental objective function (Section 9.5)

All outputs are advisory. Human operators retain full authority.
"""

import math
import logging
from typing import Any, Dict, List, Optional, Tuple
from datetime import datetime, timezone

logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────────
# Constants
# ─────────────────────────────────────────────────────────────────

# Admiralty coefficient — approximate fuel-speed cubic relationship
ADMIRALTY_CONSTANTS = {
    "bulk_carrier": 750.0,
    "tanker": 620.0,
    "container": 420.0,
    "general_cargo": 500.0,
    "lng_carrier": 400.0,
    "ro_ro": 350.0,
}

# Emission factors (kg CO₂ per kg fuel, IMO 4th GHG Study 2020)
EMISSION_FACTORS = {
    "HFO": 3.114, "VLSFO": 3.114, "LSFO": 3.151,
    "MDO": 3.206, "MGO": 3.206, "LNG": 2.750,
    "Methanol": 1.375, "Hydrogen": 0.0, "Ammonia": 0.0,
}

# EEXI reference indices (gCO₂/t·nm) — IMO Resolution MEPC.337(76)
EEXI_REFERENCE = {
    "bulk_carrier": 5.0, "tanker": 5.5, "container": 10.0,
    "general_cargo": 12.0, "lng_carrier": 10.5, "ro_ro": 22.0,
}

# Ecologically sensitive zone multipliers (spill consequence amplifier)
ECOLOGICAL_SENSITIVITY = {
    "coral_reef": 4.0,
    "marine_protected_area": 3.0,
    "fishery_zone": 2.5,
    "wetland_coastal": 3.5,
    "open_ocean": 1.0,
    "shipping_lane": 1.2,
}

# Historical incident density proxy by major region (per 1000 NM)
INCIDENT_DENSITY = {
    "strait_of_malacca": 0.042,
    "south_china_sea":   0.031,
    "bay_of_bengal":     0.018,
    "red_sea":           0.025,
    "straits_of_dover":  0.038,
    "gulf_of_mexico":    0.029,
    "open_atlantic":     0.005,
    "default":           0.012,
}


# ─────────────────────────────────────────────────────────────────
# 9.2 — Fuel Consumption & Emissions Modeling
# ─────────────────────────────────────────────────────────────────

class FuelEmissionsModeler:
    """
    Statistical fuel and emissions estimation using observed voyage behavior.
    Does NOT require engine telemetry — all inputs are observable signals.
    """

    def estimate_fuel_consumption(
        self,
        speed_knots: float,
        vessel_dwt: float,
        vessel_type: str = "container",
        wind_speed_knots: float = 0.0,
        wave_height_m: float = 0.0,
        current_favourable_knots: float = 0.0,
        distance_nm: float = 0.0,
    ) -> Dict[str, Any]:
        """
        Estimate fuel consumption using Admiralty coefficient + resistance adjustments.

        Formula: P ∝ V³ (power–speed cubic law)
        Fuel = (DWT / Admiralty)^(2/3) * (speed_eff)^3 * voyage_hours * specific_consumption
        """
        ac = ADMIRALTY_CONSTANTS.get(vessel_type.lower(), 500.0)

        # Effective speed accounting for favourable current
        speed_eff = max(speed_knots + current_favourable_knots * 0.6, 1.0)

        # Added wave resistance (ITTC approximation)
        wave_resistance_factor = 1.0 + 0.04 * wave_height_m + 0.001 * wave_height_m ** 2

        # Wind resistance factor
        wind_factor = 1.0 + 0.002 * wind_speed_knots

        # Shaft power proxy (kW)
        shaft_power_kw = (vessel_dwt / ac) ** (2 / 3) * (speed_eff ** 3) * \
                         wave_resistance_factor * wind_factor

        # Voyage duration
        voyage_hours = distance_nm / max(speed_knots, 1.0) if distance_nm > 0 else 24.0

        # Specific fuel oil consumption (g/kWh) — typical MC engine
        sfoc = 190.0  # g/kWh
        fuel_kg = shaft_power_kw * sfoc * voyage_hours / 1000.0  # kg
        fuel_mt = fuel_kg / 1000.0

        fuel_per_nm = fuel_mt / max(distance_nm, 1.0)

        return {
            "fuel_consumption_mt": round(fuel_mt, 3),
            "fuel_per_nm_mt": round(fuel_per_nm, 5),
            "shaft_power_kw": round(shaft_power_kw, 1),
            "voyage_hours": round(voyage_hours, 2),
            "wave_resistance_factor": round(wave_resistance_factor, 3),
            "wind_resistance_factor": round(wind_factor, 3),
            "inputs": {
                "speed_knots": speed_knots,
                "distance_nm": distance_nm,
                "vessel_dwt": vessel_dwt,
                "vessel_type": vessel_type,
            },
        }

    def estimate_emissions(
        self,
        fuel_mt: float,
        fuel_type: str = "HFO",
        distance_nm: float = 0.0,
        vessel_dwt: float = 50000.0,
        vessel_type: str = "container",
    ) -> Dict[str, Any]:
        """
        Compute CO₂ projections and regulatory exposure indicators.
        """
        ef = EMISSION_FACTORS.get(fuel_type.upper(), 3.114)
        co2_mt = fuel_mt * ef

        # Emission intensity
        emission_intensity = co2_mt / max(distance_nm, 1.0)  # MT CO₂ / NM

        # EEXI attained (gCO₂/t·nm)
        ref_eexi = EEXI_REFERENCE.get(vessel_type.lower(), 10.0)
        co2_grams = co2_mt * 1_000_000
        attained_eexi = co2_grams / max(vessel_dwt * distance_nm, 1.0)
        eexi_ratio = attained_eexi / ref_eexi

        # CII proxy (voyage level)
        cii_grams_per_dwt_nm = co2_grams / max(vessel_dwt * distance_nm, 1.0)
        cii_grade = self._estimate_cii_grade(eexi_ratio)

        # Fuel-time tradeoff curve
        fuel_time_curve = self._fuel_time_tradeoff(fuel_mt, distance_nm, vessel_dwt, vessel_type)

        return {
            "co2_mt": round(co2_mt, 3),
            "emission_intensity_mt_per_nm": round(emission_intensity, 5),
            "co2_per_dwt_nm_grams": round(cii_grams_per_dwt_nm, 4),
            "fuel_type": fuel_type,
            "emission_factor": ef,
            "eexi_attained": round(attained_eexi, 3),
            "eexi_reference": round(ref_eexi, 3),
            "eexi_ratio": round(eexi_ratio, 3),
            "eexi_status": "compliant" if eexi_ratio <= 1.07 else "non_compliant",
            "cii_grade_estimate": cii_grade,
            "eu_ets_exposure_mt": round(co2_mt * 0.5, 3),  # 50% EU waters estimate
            "fuel_time_tradeoff": fuel_time_curve,
        }

    def _estimate_cii_grade(self, eexi_ratio: float) -> str:
        if eexi_ratio <= 0.86:
            return "A"
        elif eexi_ratio <= 0.94:
            return "B"
        elif eexi_ratio <= 1.06:
            return "C"
        elif eexi_ratio <= 1.18:
            return "D"
        return "E"

    def _fuel_time_tradeoff(
        self,
        base_fuel_mt: float,
        distance_nm: float,
        dwt: float,
        vessel_type: str,
    ) -> List[Dict[str, float]]:
        """Generate fuel-time tradeoff curve at ±20% speed variations."""
        curve = []
        for speed_fraction in [0.80, 0.85, 0.90, 0.95, 1.00, 1.05]:
            # Fuel scales with speed cubed
            fuel = base_fuel_mt * (speed_fraction ** 3)
            time_factor = 1.0 / speed_fraction
            curve.append({
                "speed_fraction": speed_fraction,
                "relative_fuel": round(fuel / max(base_fuel_mt, 0.001), 3),
                "relative_time": round(time_factor, 3),
                "fuel_mt": round(fuel, 3),
            })
        return curve


# ─────────────────────────────────────────────────────────────────
# 9.3 — Oil Spill Risk Intelligence
# ─────────────────────────────────────────────────────────────────

class OilSpillRiskEngine:
    """
    Probabilistic oil spill risk modeling (Section 9.3).
    Models ecological consequence, drift vulnerability, and regulatory liability.
    """

    def assess_spill_risk(
        self,
        waypoints: List[Tuple[float, float]],
        vessel_type: str = "tanker",
        vessel_dwt: float = 50000.0,
        congestion_index: float = 0.0,
        ecological_zones: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        """
        Compute spill probability, ecological consequence, and liability indicators.
        """
        # Base incident probability per NM (from historical dataset proxies)
        route_region = self._classify_region(waypoints)
        incident_rate = INCIDENT_DENSITY.get(route_region, INCIDENT_DENSITY["default"])

        # Distance approximation
        distance_nm = self._path_distance(waypoints)

        # Probability of incident on this voyage
        p_incident = 1.0 - math.exp(-incident_rate * distance_nm / 1000.0)

        # Congestion amplifier
        congestion_amplifier = 1.0 + congestion_index * 2.5

        # Vessel type risk factor (tankers >> containers >> bulk)
        vessel_risk = {
            "tanker": 3.5, "lng_carrier": 2.0, "container": 1.0,
            "bulk_carrier": 0.8, "ro_ro": 0.9, "general_cargo": 1.1,
        }.get(vessel_type.lower(), 1.0)

        spill_probability = min(p_incident * congestion_amplifier * vessel_risk * 0.5, 1.0)

        # Ecological consequence score
        eco_consequence = self._ecological_consequence(waypoints, ecological_zones)

        # Drift vulnerability (simplified: high in enclosed seas, low in open ocean)
        drift_vuln = self._drift_vulnerability(waypoints)

        # Regulatory liability
        reg_liability = self._regulatory_liability(waypoints, vessel_type)

        # Composite environmental exposure index
        exposure_index = (spill_probability * 0.40 + eco_consequence * 0.35 + drift_vuln * 0.25)

        return {
            "spill_probability_index": round(spill_probability, 4),
            "ecological_consequence_score": round(eco_consequence, 3),
            "drift_vulnerability_index": round(drift_vuln, 3),
            "regulatory_liability_indicator": reg_liability,
            "composite_exposure_index": round(exposure_index, 3),
            "route_region": route_region,
            "distance_nm": round(distance_nm, 1),
            "methodology": "probabilistic_bayesian",
        }

    def _classify_region(self, waypoints: List[Tuple[float, float]]) -> str:
        """Rough region classification based on waypoint centroid."""
        if not waypoints:
            return "default"
        mid = waypoints[len(waypoints) // 2]
        lat, lon = mid

        if 1 <= lat <= 7 and 96 <= lon <= 105:
            return "strait_of_malacca"
        if 5 <= lat <= 25 and 105 <= lon <= 125:
            return "south_china_sea"
        if 5 <= lat <= 22 and 80 <= lon <= 97:
            return "bay_of_bengal"
        if 12 <= lat <= 30 and 32 <= lon <= 45:
            return "red_sea"
        if 49 <= lat <= 52 and -2 <= lon <= 3:
            return "straits_of_dover"
        return "default"

    def _ecological_consequence(
        self,
        waypoints: List[Tuple[float, float]],
        ecological_zones: Optional[List[Dict[str, Any]]],
    ) -> float:
        """Aggregate ecological consequence score along route."""
        base_score = 0.15  # default open-ocean baseline
        if not ecological_zones:
            return base_score

        max_sensitivity = base_score
        for zone in ecological_zones:
            sensitivity = ECOLOGICAL_SENSITIVITY.get(
                zone.get("type", "open_ocean"), 1.0
            )
            normalized = min(sensitivity / 4.0, 1.0)
            max_sensitivity = max(max_sensitivity, normalized)

        return round(max_sensitivity, 3)

    def _drift_vulnerability(self, waypoints: List[Tuple[float, float]]) -> float:
        """Simple drift vulnerability: enclosed seas score higher."""
        if not waypoints:
            return 0.2
        mid = waypoints[len(waypoints) // 2]
        lat, lon = mid
        # Enclosed / semi-enclosed seas
        if (1 <= lat <= 24 and 50 <= lon <= 80) or \
           (30 <= lat <= 45 and -5 <= lon <= 42) or \
           (12 <= lat <= 30 and 32 <= lon <= 45):
            return 0.75
        # Near-coastal
        if abs(lat) <= 40 and any(abs(lon - cl) < 15 for cl in [-90, 0, 50, 100, 150]):
            return 0.45
        return 0.20

    def _regulatory_liability(self, waypoints: List[Tuple[float, float]], vessel_type: str) -> str:
        """Estimate regulatory exposure level."""
        if not waypoints:
            return "standard"
        mid = waypoints[len(waypoints) // 2]
        lat, lon = mid
        # EU waters
        if 36 <= lat <= 71 and -10 <= lon <= 45:
            return "eu_marpol_ets_high"
        # IMO special areas
        if (1 <= lat <= 7 and 96 <= lon <= 105) or (12 <= lat <= 30 and 32 <= lon <= 45):
            return "imo_special_area"
        return "standard_marpol"

    @staticmethod
    def _path_distance(waypoints: List[Tuple[float, float]]) -> float:
        total = 0.0
        for i in range(len(waypoints) - 1):
            a, b = waypoints[i], waypoints[i + 1]
            lat1, lon1 = math.radians(a[0]), math.radians(a[1])
            lat2, lon2 = math.radians(b[0]), math.radians(b[1])
            d_lat, d_lon = lat2 - lat1, lon2 - lon1
            h = math.sin(d_lat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(d_lon / 2) ** 2
            total += 2 * 6371.0 * math.asin(math.sqrt(h)) * 0.539957
        return total


# ─────────────────────────────────────────────────────────────────
# 9.4 — Bayesian Environmental Updating
# ─────────────────────────────────────────────────────────────────

class BayesianEnvironmentalUpdater:
    """
    Bayesian inference layer for propagating uncertainty from live feeds (Section 9.4).

    Maintains running posterior distributions for:
      - Emissions confidence
      - Spill exposure estimates
      - Ecological risk bounds
    """

    def __init__(self):
        # Prior parameters (mean, variance) from historical database
        self._emission_prior = {"mean": 1.0, "variance": 0.04}
        self._spill_prior = {"mean": 0.012, "variance": 0.0002}
        self._eco_prior = {"mean": 0.15, "variance": 0.01}
        self._update_count = 0

    def update_with_observation(
        self,
        observation: Dict[str, Any],
        observation_noise_variance: float = 0.01,
    ) -> Dict[str, Any]:
        """
        Bayesian update step using new environmental observation.
        Implements Kalman-filter-style scalar Gaussian update.
        """
        self._update_count += 1
        results = {}

        if "emission_intensity" in observation:
            self._emission_prior = self._gaussian_update(
                self._emission_prior, observation["emission_intensity"], observation_noise_variance
            )
            results["emission_posterior"] = self._credible_interval(self._emission_prior)

        if "spill_rate" in observation:
            self._spill_prior = self._gaussian_update(
                self._spill_prior, observation["spill_rate"], observation_noise_variance * 0.1
            )
            results["spill_posterior"] = self._credible_interval(self._spill_prior, width=1.96)

        if "eco_sensitivity" in observation:
            self._eco_prior = self._gaussian_update(
                self._eco_prior, observation["eco_sensitivity"], observation_noise_variance
            )
            results["eco_posterior"] = self._credible_interval(self._eco_prior)

        results["update_count"] = self._update_count
        results["timestamp"] = datetime.now(timezone.utc).isoformat()
        return results

    def get_uncertainty_bands(self) -> Dict[str, Any]:
        """Return current 95% credible intervals for all tracked quantities."""
        return {
            "emission_confidence_range": self._credible_interval(self._emission_prior),
            "spill_exposure_range": self._credible_interval(self._spill_prior, width=1.96),
            "ecological_risk_range": self._credible_interval(self._eco_prior),
            "model_confidence": min(0.99, 0.60 + self._update_count * 0.02),
            "updates_received": self._update_count,
        }

    @staticmethod
    def _gaussian_update(
        prior: Dict[str, float], observation: float, obs_var: float
    ) -> Dict[str, float]:
        """Scalar Gaussian Bayes update (conjugate prior)."""
        k = prior["variance"] / (prior["variance"] + obs_var)  # Kalman gain
        new_mean = prior["mean"] + k * (observation - prior["mean"])
        new_var = (1 - k) * prior["variance"]
        return {"mean": round(new_mean, 6), "variance": round(new_var, 8)}

    @staticmethod
    def _credible_interval(
        dist: Dict[str, float], width: float = 1.645
    ) -> Dict[str, float]:
        """Return mean ± width * std credible interval."""
        std = math.sqrt(dist["variance"])
        return {
            "mean": round(dist["mean"], 5),
            "lower": round(dist["mean"] - width * std, 5),
            "upper": round(dist["mean"] + width * std, 5),
            "std": round(std, 6),
        }


# ─────────────────────────────────────────────────────────────────
# 9.5 — Unified Environmental Objective Function
# ─────────────────────────────────────────────────────────────────

class UnifiedEnvironmentalObjective:
    """
    Multi-objective environmental optimizer (Section 9.5).

    Jointly minimises: time, fuel, congestion, emissions, ecological exposure.
    When ETA differences are small, environmentally safer routes are preferred.
    """

    def score_route(
        self,
        route_data: Dict[str, Any],
        emissions_data: Dict[str, Any],
        spill_risk: Dict[str, Any],
        time_budget_hours: Optional[float] = None,
    ) -> Dict[str, Any]:
        """
        Compute unified environmental score for a route candidate.
        Lower score = better environmental performance.
        """
        # Normalised component scores (all 0–1, lower = better)
        time_score = self._normalise(
            route_data.get("eta_hours", 100.0), lo=0.0, hi=500.0
        )
        fuel_score = self._normalise(
            emissions_data.get("fuel_consumption_mt", 100.0), lo=0.0, hi=1000.0
        )
        congestion_score = route_data.get("congestion_index", 0.0)
        emission_score = self._normalise(
            emissions_data.get("co2_mt", 0.0), lo=0.0, hi=3000.0
        )
        eco_score = spill_risk.get("composite_exposure_index", 0.15)

        # ETA slack check — if within 5% of time budget, prefer eco routing
        eta_slack = 1.0
        if time_budget_hours and time_budget_hours > 0:
            actual_eta = route_data.get("eta_hours", 0)
            slack_fraction = max(0.0, (time_budget_hours - actual_eta) / time_budget_hours)
            if slack_fraction > 0.05:
                eta_slack = 0.5   # eco routes preferred when ETAs are close

        # Weighted composite (architecture Section 9.5 objective)
        weights = {
            "time": 0.25 * eta_slack,
            "fuel": 0.25,
            "congestion": 0.15,
            "emissions": 0.20,
            "ecological": 0.15,
        }
        total = (
            weights["time"] * time_score
            + weights["fuel"] * fuel_score
            + weights["congestion"] * congestion_score
            + weights["emissions"] * emission_score
            + weights["ecological"] * eco_score
        )

        # Normalise to [0, 1] accounting for eta_slack
        max_weight_sum = sum(weights.values())
        score = total / max_weight_sum

        grade = (
            "A+" if score < 0.20 else
            "A"  if score < 0.35 else
            "B"  if score < 0.50 else
            "C"  if score < 0.65 else
            "D"  if score < 0.80 else "E"
        )

        return {
            "unified_environmental_score": round(score, 4),
            "environmental_grade": grade,
            "components": {
                "time_score": round(time_score, 3),
                "fuel_score": round(fuel_score, 3),
                "congestion_score": round(congestion_score, 3),
                "emission_score": round(emission_score, 3),
                "ecological_score": round(eco_score, 3),
            },
            "weights": weights,
            "eco_preference_active": eta_slack < 1.0,
            "recommendation": self._recommendation(grade),
        }

    @staticmethod
    def _normalise(value: float, lo: float, hi: float) -> float:
        return max(0.0, min(1.0, (value - lo) / max(hi - lo, 1e-9)))

    @staticmethod
    def _recommendation(grade: str) -> str:
        return {
            "A+": "Optimal — environmental performance exceeds all targets",
            "A":  "Excellent — proceed with current routing",
            "B":  "Good — minor eco-speed adjustment recommended",
            "C":  "Moderate — consider fuel-efficiency corridor",
            "D":  "Poor — review routing for emission-heavy segments",
            "E":  "Critical — significant re-routing recommended",
        }.get(grade, "Unknown")


# ─────────────────────────────────────────────────────────────────
# Unified Environmental Intelligence Service
# ─────────────────────────────────────────────────────────────────

class EnvironmentalIntelligenceService:
    """
    Facade integrating all environmental intelligence sub-modules.
    Single entry point for routing engine and orchestrator.
    """

    def __init__(self):
        self.fuel_modeler = FuelEmissionsModeler()
        self.spill_engine = OilSpillRiskEngine()
        self.bayesian_updater = BayesianEnvironmentalUpdater()
        self.objective = UnifiedEnvironmentalObjective()

    def full_environmental_assessment(
        self,
        waypoints: List[Tuple[float, float]],
        speed_knots: float,
        vessel_dwt: float,
        vessel_type: str = "container",
        fuel_type: str = "HFO",
        wind_speed_knots: float = 0.0,
        wave_height_m: float = 0.0,
        current_favourable_knots: float = 0.0,
        congestion_index: float = 0.0,
        ecological_zones: Optional[List[Dict[str, Any]]] = None,
        time_budget_hours: Optional[float] = None,
    ) -> Dict[str, Any]:
        """Run complete environmental assessment pipeline."""

        distance_nm = self.spill_engine._path_distance(waypoints)

        # 1. Fuel & emissions
        fuel_data = self.fuel_modeler.estimate_fuel_consumption(
            speed_knots=speed_knots,
            vessel_dwt=vessel_dwt,
            vessel_type=vessel_type,
            wind_speed_knots=wind_speed_knots,
            wave_height_m=wave_height_m,
            current_favourable_knots=current_favourable_knots,
            distance_nm=distance_nm,
        )
        emission_data = self.fuel_modeler.estimate_emissions(
            fuel_mt=fuel_data["fuel_consumption_mt"],
            fuel_type=fuel_type,
            distance_nm=distance_nm,
            vessel_dwt=vessel_dwt,
            vessel_type=vessel_type,
        )

        # 2. Spill risk
        spill_data = self.spill_engine.assess_spill_risk(
            waypoints=waypoints,
            vessel_type=vessel_type,
            vessel_dwt=vessel_dwt,
            congestion_index=congestion_index,
            ecological_zones=ecological_zones,
        )

        # 3. Bayesian update with new observations
        obs = {
            "emission_intensity": emission_data.get("emission_intensity_mt_per_nm", 0),
            "spill_rate": spill_data.get("spill_probability_index", 0),
            "eco_sensitivity": spill_data.get("ecological_consequence_score", 0),
        }
        posterior = self.bayesian_updater.update_with_observation(obs)
        uncertainty_bands = self.bayesian_updater.get_uncertainty_bands()

        # 4. Unified objective score
        route_summary = {
            "eta_hours": distance_nm / max(speed_knots, 1.0),
            "congestion_index": congestion_index,
        }
        objective_score = self.objective.score_route(
            route_data=route_summary,
            emissions_data={
                "fuel_consumption_mt": fuel_data["fuel_consumption_mt"],
                "co2_mt": emission_data["co2_mt"],
            },
            spill_risk=spill_data,
            time_budget_hours=time_budget_hours,
        )

        return {
            "fuel_emissions": {**fuel_data, **emission_data},
            "spill_risk": spill_data,
            "bayesian_uncertainty": {**posterior, **uncertainty_bands},
            "environmental_objective": objective_score,
            "summary": {
                "total_fuel_mt": fuel_data["fuel_consumption_mt"],
                "total_co2_mt": emission_data["co2_mt"],
                "cii_grade": emission_data["cii_grade_estimate"],
                "eexi_status": emission_data["eexi_status"],
                "spill_exposure": spill_data["composite_exposure_index"],
                "environmental_grade": objective_score["environmental_grade"],
                "recommendation": objective_score["recommendation"],
            },
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }


# ─── Global Instance ───────────────────────────────────────────────
environmental_intelligence = EnvironmentalIntelligenceService()
