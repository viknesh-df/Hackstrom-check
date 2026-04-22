"""
Multi-Agent Orchestrator — Conservative RL Maritime Intelligence System.

Conservative Offline RL Architecture (Section 6–11):
  ┌──────────────────────────────────────────────────────────────┐
  │                    Master Coordinator                        │
  └───┬──────────┬──────────┬──────────────┬────────────────────┘
      │          │          │              │
  ┌───▼───┐  ┌──▼───┐  ┌───▼──┐  ┌───────▼──────────────────┐
  │Weather│  │ Risk │  │Traffic│  │Environmental Intelligence │
  │ Agent │  │Agent │  │Agent │  │ (Fuel/Spill/Bayesian)     │
  └───────┘  └──────┘  └──────┘  └──────────────────────────┘
      │          │          │              │
  ┌───▼───────────▼──────────▼──────────────▼──────────────────┐
  │           CORL Routing Engine                               │
  │  Behavior Cloning → CQL Optimizer → Constraint Projection  │
  └───────────────────────────┬────────────────────────────────┘
                              │
                    Advisory Output (No autonomous control)

Each agent:
    1. Has a specialized domain
    2. Produces a typed result dict
    3. Publishes events to the Event Bus
    4. Can be run independently or orchestrated
    5. Never performs live vessel experimentation
"""

import asyncio
import time
import logging
from typing import Any, Dict, List, Optional, Tuple
from datetime import datetime, timezone
from concurrent.futures import ThreadPoolExecutor

logger = logging.getLogger(__name__)



class AgentResult:
    """Standardized result from any agent execution."""

    def __init__(
        self,
        agent_name: str,
        status: str = "success",
        data: Optional[Dict[str, Any]] = None,
        summary: str = "",
        confidence: float = 1.0,
        execution_time_ms: float = 0,
    ):
        self.agent_name = agent_name
        self.status = status
        self.data = data or {}
        self.summary = summary
        self.confidence = confidence
        self.execution_time_ms = execution_time_ms
        self.timestamp = datetime.now(timezone.utc).isoformat()

    def to_dict(self) -> Dict[str, Any]:
        return {
            "agent": self.agent_name,
            "status": self.status,
            "data": self.data,
            "summary": self.summary,
            "confidence": self.confidence,
            "execution_time_ms": round(self.execution_time_ms, 1),
            "timestamp": self.timestamp,
        }


# ─────────────────────────────────────────
# Individual Specialized Agents
# ─────────────────────────────────────────

class WeatherIntelligenceAgent:
    """Ingests MET Norway and Open-Meteo to assess route weather."""

    name = "weather_intelligence"

    def execute(self, lat: float, lon: float, route_coords: Optional[List[Tuple[float, float]]] = None) -> AgentResult:
        start = time.time()
        try:
            from app.services.weather import weather_service

            forecast = weather_service.get_forecast(lat, lon)
            marine = weather_service.get_marine_forecast(lat, lon)

            # Try MET Norway for validation
            met_norway = None
            try:
                met_norway = weather_service.get_met_norway_forecast(lat, lon)
            except Exception:
                pass

            # Analyze risk
            current = forecast.get("current_weather", {})
            wind_speed = current.get("windspeed", 0)
            marine_hourly = marine.get("hourly", {})
            swell_heights = marine_hourly.get("swell_wave_height", [0])
            max_swell = max(swell_heights) if swell_heights else 0

            risk_level = "low"
            if wind_speed > 40 or max_swell > 4:
                risk_level = "high"
            elif wind_speed > 25 or max_swell > 2.5:
                risk_level = "moderate"

            summary = (
                f"Wind: {wind_speed} km/h, Max Swell: {max_swell:.1f}m. "
                f"Risk: {risk_level.upper()}."
            )

            return AgentResult(
                agent_name=self.name,
                data={
                    "forecast": forecast,
                    "marine": marine,
                    "met_norway": met_norway,
                    "risk_level": risk_level,
                    "wind_speed_kmh": wind_speed,
                    "max_swell_m": max_swell,
                },
                summary=summary,
                confidence=0.9 if met_norway else 0.75,
                execution_time_ms=(time.time() - start) * 1000,
            )
        except Exception as e:
            logger.error(f"WeatherAgent error: {e}")
            return AgentResult(
                agent_name=self.name,
                status="error",
                summary=str(e),
                execution_time_ms=(time.time() - start) * 1000,
            )


class RiskAssessmentAgent:
    """Aggregates earthquake, news, and EONET data into a unified risk score."""

    name = "risk_assessment"

    def execute(self, lat: float, lon: float) -> AgentResult:
        start = time.time()
        try:
            from app.services.earthquake import earthquake_service
            from app.services.events import event_service
            from app.services.social_sentiment import social_sentiment_service

            quakes = earthquake_service.get_cached_earthquakes(limit=10)
            news = event_service.get_maritime_news(limit=5)
            sentiment = social_sentiment_service.get_maritime_sentiment()

            # Score calculation
            quake_risk = min(len(quakes) * 0.1, 1.0)
            news_risk_count = sum(1 for n in news if n.get("risk_level") in ("high", "elevated"))
            news_risk = min(news_risk_count * 0.15, 1.0)

            sentiment_score = 0.0
            if isinstance(sentiment, dict):
                overall = sentiment.get("overall_sentiment", "neutral")
                if overall == "negative":
                    sentiment_score = 0.3

            composite_risk = min((quake_risk + news_risk + sentiment_score), 1.0)
            risk_level = "high" if composite_risk > 0.6 else "moderate" if composite_risk > 0.3 else "low"

            summary = (
                f"Composite Risk: {composite_risk:.0%} ({risk_level.upper()}). "
                f"Earthquakes: {len(quakes)}, High-risk news: {news_risk_count}."
            )

            return AgentResult(
                agent_name=self.name,
                data={
                    "composite_risk_score": round(composite_risk, 3),
                    "risk_level": risk_level,
                    "earthquake_count": len(quakes),
                    "high_risk_news": news_risk_count,
                    "sentiment_overall": sentiment.get("overall_sentiment", "unknown") if isinstance(sentiment, dict) else "unknown",
                    "top_quakes": [{"mag": q.get("magnitude"), "place": q.get("place")} for q in quakes[:3]],
                    "top_news": [{"title": n.get("title"), "risk": n.get("risk_level")} for n in news[:3]],
                },
                summary=summary,
                confidence=0.85,
                execution_time_ms=(time.time() - start) * 1000,
            )
        except Exception as e:
            logger.error(f"RiskAgent error: {e}")
            return AgentResult(
                agent_name=self.name, status="error", summary=str(e),
                execution_time_ms=(time.time() - start) * 1000,
            )


class FuelOptimizationAgent:
    """Uses the Digital Twin to estimate fuel under current conditions."""

    name = "fuel_optimization"

    def execute(
        self,
        distance_nm: float,
        speed_knots: float = 14.0,
        vessel_dwt: float = 50000,
        wind_speed_knots: float = 0,
        swell_height_m: float = 0,
    ) -> AgentResult:
        start = time.time()
        try:
            from app.services.digital_twin import digital_twin_service

            result = digital_twin_service.simulate_voyage(
                distance_nm=distance_nm,
                speed_knots=speed_knots,
                vessel_dwt=vessel_dwt,
                wind_speed_knots=wind_speed_knots,
                swell_height_m=swell_height_m,
            )

            fuel = result["fuel"]["consumption_mt"]
            penalty = result["fuel"]["weather_penalty_factor"]
            load = result["propulsion"]["engine_load_pct"]

            summary = (
                f"Fuel: {fuel:.2f} MT, Weather penalty: {penalty:.2f}x, "
                f"Engine load: {load:.0f}%."
            )

            return AgentResult(
                agent_name=self.name,
                data=result,
                summary=summary,
                confidence=0.80,
                execution_time_ms=(time.time() - start) * 1000,
            )
        except Exception as e:
            logger.error(f"FuelAgent error: {e}")
            return AgentResult(
                agent_name=self.name, status="error", summary=str(e),
                execution_time_ms=(time.time() - start) * 1000,
            )


class CarbonComplianceAgent:
    """Monitors CII ratings, EU ETS costs, and generates ESG summaries."""

    name = "carbon_compliance"

    def execute(
        self,
        fuel_mt: float,
        distance_nm: float,
        dwt: float = 50000,
        vessel_type: str = "container",
        fuel_type: str = "HFO",
        baseline_fuel_mt: Optional[float] = None,
    ) -> AgentResult:
        start = time.time()
        try:
            from app.services.carbon_intelligence import carbon_intelligence_service

            esg = carbon_intelligence_service.generate_esg_report({
                "fuel_mt": fuel_mt,
                "co2_mt": fuel_mt * 3.114,
                "distance_nm": distance_nm,
                "dwt": dwt,
                "vessel_type": vessel_type,
                "fuel_type": fuel_type,
                "baseline_fuel_mt": baseline_fuel_mt or fuel_mt * 1.12,
            })

            rating = esg.get("cii_rating", {}).get("rating", "?")
            cost = esg.get("eu_ets", {}).get("estimated_cost_usd", 0)
            savings = esg.get("savings_vs_baseline", {}).get("savings", {})

            summary = (
                f"CII Rating: {rating}, EU ETS Cost: ${cost:,.0f}, "
                f"CO₂ saved: {savings.get('co2_mt', 0):.1f} MT."
            )

            return AgentResult(
                agent_name=self.name,
                data=esg,
                summary=summary,
                confidence=0.95,
                execution_time_ms=(time.time() - start) * 1000,
            )
        except Exception as e:
            logger.error(f"CarbonAgent error: {e}")
            return AgentResult(
                agent_name=self.name, status="error", summary=str(e),
                execution_time_ms=(time.time() - start) * 1000,
            )


class ComplianceAgent:
    """Checks marine region compliance (EEZ, MPAs, straits)."""

    name = "spatial_compliance"

    def execute(self, route_coords: List[Tuple[float, float]]) -> AgentResult:
        start = time.time()
        try:
            from app.services.marine_regions import marine_regions_service

            all_regions: List[Dict[str, Any]] = []
            # Sample every Nth waypoint to avoid hammering the API
            sample_indices = list(range(0, len(route_coords), max(1, len(route_coords) // 5)))
            if route_coords and (len(route_coords) - 1) not in sample_indices:
                sample_indices.append(len(route_coords) - 1)

            for idx in sample_indices:
                lat, lon = route_coords[idx]
                try:
                    regions = marine_regions_service.get_regions_at_point(lat, lon)
                    if isinstance(regions, list):
                        all_regions.extend(regions)
                except Exception:
                    pass

            # Deduplicate by name
            seen = set()
            unique_regions = []
            for r in all_regions:
                name = r.get("preferredGazetteerName", r.get("name", ""))
                if name and name not in seen:
                    seen.add(name)
                    unique_regions.append(r)

            summary = (
                f"Route crosses {len(unique_regions)} maritime zones. "
                f"Sampled {len(sample_indices)} waypoints."
            )

            return AgentResult(
                agent_name=self.name,
                data={
                    "regions": unique_regions,
                    "region_count": len(unique_regions),
                    "waypoints_sampled": len(sample_indices),
                },
                summary=summary,
                confidence=0.90,
                execution_time_ms=(time.time() - start) * 1000,
            )
        except Exception as e:
            logger.error(f"ComplianceAgent error: {e}")
            return AgentResult(
                agent_name=self.name, status="error", summary=str(e),
                execution_time_ms=(time.time() - start) * 1000,
            )


# ─────────────────────────────────────────
# Master Coordinator (LangGraph-style Orchestrator)
# ─────────────────────────────────────────

class AgentOrchestrator:
    """
    Coordinates the agent swarm for a voyage analysis.
    
    This is the local fallback for a LangGraph StateGraph.
    It runs agents in parallel using a thread pool and
    publishes results to the Event Bus.
    """

    def __init__(self):
        self._weather_agent = WeatherIntelligenceAgent()
        self._risk_agent = RiskAssessmentAgent()
        self._fuel_agent = FuelOptimizationAgent()
        self._carbon_agent = CarbonComplianceAgent()
        self._compliance_agent = ComplianceAgent()
        self._executor = ThreadPoolExecutor(max_workers=5, thread_name_prefix="agent")
        self._run_count = 0

    async def analyze_voyage(
        self,
        route_coords: List[Tuple[float, float]],
        distance_nm: float,
        speed_knots: float = 14.0,
        vessel_dwt: float = 50000,
        vessel_type: str = "container",
        fuel_type: str = "HFO",
    ) -> Dict[str, Any]:
        """
        Run ALL agents in parallel for a comprehensive voyage analysis.
        Returns a unified intelligence report.
        """
        start = time.time()
        self._run_count += 1

        # Get representative point for weather/risk
        if route_coords:
            mid_idx = len(route_coords) // 2
            mid_lat, mid_lon = route_coords[mid_idx]
        else:
            mid_lat, mid_lon = 0.0, 0.0

        loop = asyncio.get_event_loop()

        # ─── Run agents in parallel ───
        weather_future = loop.run_in_executor(
            self._executor, self._weather_agent.execute, mid_lat, mid_lon
        )
        risk_future = loop.run_in_executor(
            self._executor, self._risk_agent.execute, mid_lat, mid_lon
        )
        fuel_future = loop.run_in_executor(
            self._executor, self._fuel_agent.execute, distance_nm, speed_knots, vessel_dwt
        )
        compliance_future = loop.run_in_executor(
            self._executor, self._compliance_agent.execute, route_coords
        )

        # Gather all agent results
        weather_result, risk_result, fuel_result, compliance_result = await asyncio.gather(
            weather_future, risk_future, fuel_future, compliance_future,
            return_exceptions=True,
        )

        # Handle any exceptions
        agent_results = {}
        for name, result in [
            ("weather", weather_result),
            ("risk", risk_result),
            ("fuel", fuel_result),
            ("compliance", compliance_result),
        ]:
            if isinstance(result, Exception):
                agent_results[name] = AgentResult(
                    agent_name=name, status="error", summary=str(result)
                ).to_dict()
            else:
                agent_results[name] = result.to_dict()

        # ─── Carbon agent (depends on fuel result) ───
        fuel_mt = 0
        if isinstance(fuel_result, AgentResult) and fuel_result.status == "success":
            fuel_mt = fuel_result.data.get("fuel", {}).get("consumption_mt", 0)

        if fuel_mt > 0:
            carbon_result = self._carbon_agent.execute(
                fuel_mt=fuel_mt,
                distance_nm=distance_nm,
                dwt=vessel_dwt,
                vessel_type=vessel_type,
                fuel_type=fuel_type,
            )
            agent_results["carbon"] = carbon_result.to_dict()

        # ─── Publish to Event Bus ───
        try:
            from app.services.event_bus import event_bus
            await event_bus.publish("voyage.analyzed", {
                "run_id": self._run_count,
                "agents_executed": list(agent_results.keys()),
                "distance_nm": distance_nm,
            }, source="agent_orchestrator")
        except Exception:
            pass

        # ─── Synthesize Master Directive ───
        directive = self._synthesize_directive(agent_results)

        total_time = (time.time() - start) * 1000
        return {
            "orchestrator_run_id": self._run_count,
            "execution_time_ms": round(total_time, 1),
            "agents": agent_results,
            "master_directive": directive,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    def _synthesize_directive(self, agent_results: Dict[str, Any]) -> Dict[str, Any]:
        """
        Combine all agent outputs into a single Master Directive.
        This is the 'Decision Assistant' agent.
        """
        weather = agent_results.get("weather", {})
        risk = agent_results.get("risk", {})
        fuel = agent_results.get("fuel", {})
        carbon = agent_results.get("carbon", {})

        # Extract key metrics
        weather_risk = weather.get("data", {}).get("risk_level", "unknown")
        composite_risk = risk.get("data", {}).get("composite_risk_score", 0)
        engine_stress = fuel.get("data", {}).get("propulsion", {}).get("engine_stress", "unknown")
        cii_rating = carbon.get("data", {}).get("cii_rating", {}).get("rating", "?")

        # Overall recommendation
        if weather_risk == "high" or composite_risk > 0.6:
            recommendation = "CAUTION — Consider route deviation or speed reduction."
            priority = "high"
        elif weather_risk == "moderate" or composite_risk > 0.3:
            recommendation = "ADVISORY — Monitor conditions. Minor adjustments recommended."
            priority = "moderate"
        else:
            recommendation = "CLEAR — Proceed as planned. Conditions are favorable."
            priority = "low"

        return {
            "recommendation": recommendation,
            "priority": priority,
            "weather_risk": weather_risk,
            "composite_risk_score": composite_risk,
            "engine_stress": engine_stress,
            "cii_rating": cii_rating,
            "agent_summaries": {
                name: r.get("summary", "") for name, r in agent_results.items()
            },
        }

    @property
    def status(self) -> Dict[str, Any]:
        return {
            "service": "agent_orchestrator",
            "architecture": "conservative_offline_rl_swarm",
            "total_runs": self._run_count,
            "agents": [
                self._weather_agent.name,
                self._risk_agent.name,
                self._fuel_agent.name,
                self._carbon_agent.name,
                self._compliance_agent.name,
                "traffic_intelligence",
                "environmental_intelligence",
                "corl_policy_validator",
            ],
            "corl_principles": [
                "No unsafe experimentation during live operations",
                "Offline learning only — historical + validated data",
                "Real voyages provide feedback, not experiments",
                "Deterministic safety overrides AI optimization",
                "Controlled, validated continuous improvement",
            ],
        }


# ─────────────────────────────────────────────────────────────────
# CORL-Specific Agents (Sections 6–9)
# ─────────────────────────────────────────────────────────────────

class TrafficIntelligenceAgent:
    """
    Hierarchical MARL-based traffic and congestion forecasting agent (Section 8).
    Analyses AIS cluster behavior and predicts congestion along routing corridors.
    """

    name = "traffic_intelligence"

    def execute(
        self,
        route_coords: List[Tuple[float, float]],
        speed_knots: float = 14.0,
    ) -> "AgentResult":
        start = time.time()
        try:
            from app.services.traffic_intelligence import traffic_intelligence

            congestion = traffic_intelligence.forecast_congestion(
                route_waypoints=route_coords,
                vessel_speed_knots=speed_knots,
            )
            level = congestion.get("congestion_level", "unknown")
            max_factor = congestion.get("max_congestion_factor", 0)
            chokepoints = congestion.get("chokepoint_exposures", [])

            summary = (
                f"Congestion level: {level.upper()}. "
                f"Max factor: {max_factor:.0%}. "
                f"Chokepoints exposed: {len(chokepoints)}."
            )

            return AgentResult(
                agent_name=self.name,
                data=congestion,
                summary=summary,
                confidence=0.82,
                execution_time_ms=(time.time() - start) * 1000,
            )
        except Exception as e:
            logger.error(f"TrafficIntelligenceAgent error: {e}")
            return AgentResult(
                agent_name=self.name, status="error", summary=str(e),
                execution_time_ms=(time.time() - start) * 1000,
            )


class EnvironmentalIntelligenceAgent:
    """
    Environmental Intelligence agent integrating fuel, emissions,
    oil-spill risk, Bayesian updating, and unified objective scoring (Sections 9.1–9.5).
    """

    name = "environmental_intelligence"

    def execute(
        self,
        route_coords: List[Tuple[float, float]],
        speed_knots: float = 14.0,
        vessel_dwt: float = 50000.0,
        vessel_type: str = "container",
        fuel_type: str = "HFO",
        wind_speed_knots: float = 0.0,
        wave_height_m: float = 0.0,
    ) -> "AgentResult":
        start = time.time()
        try:
            from app.services.environmental_intelligence import environmental_intelligence

            result = environmental_intelligence.full_environmental_assessment(
                waypoints=route_coords,
                speed_knots=speed_knots,
                vessel_dwt=vessel_dwt,
                vessel_type=vessel_type,
                fuel_type=fuel_type,
                wind_speed_knots=wind_speed_knots,
                wave_height_m=wave_height_m,
            )
            summary_data = result.get("summary", {})
            summary = (
                f"Env grade: {summary_data.get('environmental_grade', '?')}. "
                f"CO₂: {summary_data.get('total_co2_mt', 0):.1f} MT. "
                f"Spill exposure: {summary_data.get('spill_exposure', 0):.2f}. "
                f"CII: {summary_data.get('cii_grade', '?')}."
            )

            return AgentResult(
                agent_name=self.name,
                data=result,
                summary=summary,
                confidence=0.88,
                execution_time_ms=(time.time() - start) * 1000,
            )
        except Exception as e:
            logger.error(f"EnvironmentalIntelligenceAgent error: {e}")
            return AgentResult(
                agent_name=self.name, status="error", summary=str(e),
                execution_time_ms=(time.time() - start) * 1000,
            )


class CORLPolicyValidatorAgent:
    """
    Conservative Offline RL policy validation agent (Section 6.2–6.3).
    Validates that proposed route actions are within the historical safety envelope
    and computes behavior support score + CQL penalty metrics.
    """

    name = "corl_policy_validator"

    def execute(
        self,
        route_coords: List[Tuple[float, float]],
        speed_knots: float = 14.0,
        vessel_draft_m: float = 10.0,
        wind_speed_knots: float = 0.0,
        wave_height_m: float = 0.0,
        avoid_areas: Optional[List[Dict[str, Any]]] = None,
    ) -> "AgentResult":
        start = time.time()
        try:
            from app.services.corl_engine import (
                corl_engine, MaritimeState, RoutingAction
            )

            if not route_coords:
                raise ValueError("Empty route coordinates")

            mid = route_coords[len(route_coords) // 2]
            state = MaritimeState(
                lat=mid[0], lon=mid[1],
                speed_knots=speed_knots, max_speed_knots=speed_knots,
                draft_m=vessel_draft_m,
                wind_speed_knots=wind_speed_knots,
                wave_height_m=wave_height_m,
            )

            # Estimate behavior support for each waypoint
            env_ctx = {
                "wind_speed_knots": wind_speed_knots,
                "wave_height_m": wave_height_m,
            }
            support_scores = [
                corl_engine._estimate_behavior_support(state, env_ctx)
                for _ in route_coords[::max(1, len(route_coords) // 5)]
            ]
            avg_support = sum(support_scores) / max(len(support_scores), 1)

            # Validate a sample action at midpoint
            sample_action = RoutingAction(
                waypoint_lat=mid[0], waypoint_lon=mid[1],
                recommended_speed_knots=speed_knots,
                behavior_support_score=avg_support,
            )
            is_valid, violations = corl_engine._constraints.validate_action(
                sample_action, state,
                avoid_areas=avoid_areas,
                origin=route_coords[0] if route_coords else None,
                destination=route_coords[-1] if route_coords else None,
            )

            support_level = (
                "high" if avg_support > 0.8 else
                "moderate" if avg_support > 0.6 else "low"
            )
            summary = (
                f"Behavior support: {avg_support:.0%} ({support_level}). "
                f"Safety envelope: {'valid' if is_valid else 'VIOLATED'}. "
                f"Violations: {len(violations)}."
            )

            return AgentResult(
                agent_name=self.name,
                data={
                    "avg_behavior_support": round(avg_support, 3),
                    "support_level": support_level,
                    "safety_envelope_valid": is_valid,
                    "constraint_violations": violations,
                    "policy_type": "behavior_cloning_cql",
                    "autonomous_control": False,
                },
                summary=summary,
                confidence=avg_support,
                execution_time_ms=(time.time() - start) * 1000,
            )
        except Exception as e:
            logger.error(f"CORLPolicyValidatorAgent error: {e}")
            return AgentResult(
                agent_name=self.name, status="error", summary=str(e),
                execution_time_ms=(time.time() - start) * 1000,
            )


# ─────────────────────────────────────────────────────────────────
# Extended CORL Orchestrator
# ─────────────────────────────────────────────────────────────────

class CORLAgentOrchestrator(AgentOrchestrator):
    """
    Extended orchestrator integrating CORL-specific agents alongside
    the existing weather/risk/fuel/carbon swarm.

    Adds: TrafficIntelligenceAgent, EnvironmentalIntelligenceAgent,
    CORLPolicyValidatorAgent.
    """

    def __init__(self):
        super().__init__()
        self._traffic_agent = TrafficIntelligenceAgent()
        self._env_agent = EnvironmentalIntelligenceAgent()
        self._corl_validator = CORLPolicyValidatorAgent()

    async def analyze_voyage(
        self,
        route_coords: List[Tuple[float, float]],
        distance_nm: float,
        speed_knots: float = 14.0,
        vessel_dwt: float = 50000,
        vessel_type: str = "container",
        fuel_type: str = "HFO",
        vessel_draft_m: float = 10.0,
        wind_speed_knots: float = 0.0,
        wave_height_m: float = 0.0,
        avoid_areas: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        """
        Full CORL voyage analysis — runs all agents in parallel.
        """
        start = time.time()
        self._run_count += 1

        if route_coords:
            mid_idx = len(route_coords) // 2
            mid_lat, mid_lon = route_coords[mid_idx]
        else:
            mid_lat, mid_lon = 0.0, 0.0

        loop = asyncio.get_event_loop()

        # ── Run base agents in parallel ──
        weather_fut = loop.run_in_executor(
            self._executor, self._weather_agent.execute, mid_lat, mid_lon
        )
        risk_fut = loop.run_in_executor(
            self._executor, self._risk_agent.execute, mid_lat, mid_lon
        )
        fuel_fut = loop.run_in_executor(
            self._executor,
            self._fuel_agent.execute,
            distance_nm, speed_knots, vessel_dwt,
        )
        compliance_fut = loop.run_in_executor(
            self._executor, self._compliance_agent.execute, route_coords
        )
        traffic_fut = loop.run_in_executor(
            self._executor,
            self._traffic_agent.execute,
            route_coords, speed_knots,
        )
        env_fut = loop.run_in_executor(
            self._executor,
            self._env_agent.execute,
            route_coords, speed_knots, vessel_dwt,
            vessel_type, fuel_type, wind_speed_knots, wave_height_m,
        )
        corl_fut = loop.run_in_executor(
            self._executor,
            self._corl_validator.execute,
            route_coords, speed_knots, vessel_draft_m,
            wind_speed_knots, wave_height_m, avoid_areas,
        )

        results = await asyncio.gather(
            weather_fut, risk_fut, fuel_fut, compliance_fut,
            traffic_fut, env_fut, corl_fut,
            return_exceptions=True,
        )

        agent_results: Dict[str, Any] = {}
        names = ["weather", "risk", "fuel", "compliance",
                 "traffic", "environmental", "corl_policy"]
        for name, result in zip(names, results):
            if isinstance(result, Exception):
                agent_results[name] = AgentResult(
                    agent_name=name, status="error", summary=str(result)
                ).to_dict()
            else:
                agent_results[name] = result.to_dict()

        # Carbon agent (depends on fuel result)
        fuel_mt = 0.0
        if isinstance(results[2], AgentResult) and results[2].status == "success":
            fuel_mt = results[2].data.get("fuel", {}).get("consumption_mt", 0)
        if fuel_mt > 0:
            carbon = self._carbon_agent.execute(
                fuel_mt=fuel_mt, distance_nm=distance_nm,
                dwt=vessel_dwt, vessel_type=vessel_type, fuel_type=fuel_type,
            )
            agent_results["carbon"] = carbon.to_dict()

        # Publish to event bus
        try:
            from app.services.event_bus import event_bus
            await event_bus.publish("voyage.analyzed.corl", {
                "run_id": self._run_count,
                "agents_executed": list(agent_results.keys()),
                "distance_nm": distance_nm,
                "architecture": "conservative_offline_rl",
            }, source="corl_orchestrator")
        except Exception:
            pass

        directive = self._synthesize_corl_directive(agent_results)
        total_ms = (time.time() - start) * 1000

        return {
            "orchestrator_run_id": self._run_count,
            "architecture": "conservative_offline_rl",
            "execution_time_ms": round(total_ms, 1),
            "agents": agent_results,
            "master_directive": directive,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    def _synthesize_corl_directive(self, agent_results: Dict[str, Any]) -> Dict[str, Any]:
        """CORL-enriched master directive synthesis."""
        weather = agent_results.get("weather", {})
        risk = agent_results.get("risk", {})
        traffic = agent_results.get("traffic", {})
        environmental = agent_results.get("environmental", {})
        corl = agent_results.get("corl_policy", {})
        carbon = agent_results.get("carbon", {})

        weather_risk = weather.get("data", {}).get("risk_level", "unknown")
        composite_risk = risk.get("data", {}).get("composite_risk_score", 0)
        congestion_level = traffic.get("data", {}).get("congestion_level", "unknown")
        env_grade = environmental.get("data", {}).get("summary", {}).get("environmental_grade", "?")
        behavior_support = corl.get("data", {}).get("avg_behavior_support", 0.8)
        cii = carbon.get("data", {}).get("cii_rating", {}).get("rating", "?")

        # Priority derived from composite signals
        if weather_risk == "high" or composite_risk > 0.6:
            recommendation = "CAUTION — Route deviation or speed reduction recommended."
            priority = "high"
        elif congestion_level in ("high", "critical"):
            recommendation = "ADVISORY — Significant congestion ahead. Consider departure-time shift."
            priority = "moderate"
        elif env_grade in ("D", "E"):
            recommendation = "ECO-ADVISORY — Eco-speed mode recommended for CII compliance."
            priority = "moderate"
        elif weather_risk == "moderate" or composite_risk > 0.3:
            recommendation = "ADVISORY — Monitor conditions. Minor adjustments may be needed."
            priority = "moderate"
        else:
            recommendation = "CLEAR — Proceed as planned. All systems within safe envelope."
            priority = "low"

        return {
            "recommendation": recommendation,
            "priority": priority,
            "weather_risk": weather_risk,
            "composite_risk_score": composite_risk,
            "congestion_level": congestion_level,
            "environmental_grade": env_grade,
            "cii_rating": cii,
            "behavior_support_score": behavior_support,
            "safety_envelope": corl.get("data", {}).get("safety_envelope_valid", True),
            "autonomous_control": False,
            "human_authority": "FULL",
            "agent_summaries": {
                name: r.get("summary", "") for name, r in agent_results.items()
            },
        }


# ─── Global Instances ───
agent_orchestrator = CORLAgentOrchestrator()

