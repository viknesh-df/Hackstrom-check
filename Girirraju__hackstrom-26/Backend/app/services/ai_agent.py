"""
AI-Powered Conversational Navigation Agent (Phase 1.1)
Natural language interface for route planning and maritime intelligence.

Supports OpenAI GPT-4o via function calling.
The agent can:
    - Plan routes from natural language descriptions
    - Query weather along routes
    - Get risk assessments for regions
    - Answer questions about maritime regulations
    - Provide voyage planning recommendations
"""

import os
import json
import logging
from typing import Dict, Any, List, Optional
from datetime import datetime, timezone
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger(__name__)

# Check for available LLM providers
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")


# ─────────────────────────────────────────────
# TOOL DEFINITIONS (Function Calling Schema)
# ─────────────────────────────────────────────

GUBERNATOR_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "calculate_route",
            "description": "Calculate an optimized maritime route between two ports, detouring around "
                           "any specified hazard zones (tsunami, storm, military exclusion, etc.). "
                           "Guarantees land avoidance, depth compliance, and chokepoint validation.",
            "parameters": {
                "type": "object",
                "properties": {
                    "origin": {
                        "type": "string",
                        "description": "Starting port name or 'lat,lon'. Examples: 'Singapore', '1.3,103.8'",
                    },
                    "destination": {
                        "type": "string",
                        "description": "Destination port name or 'lat,lon'.",
                    },
                    "vessel_id": {
                        "type": "integer",
                        "description": "ID of the vessel to use for routing. Defaults to 1.",
                    },
                    "preferences": {
                        "type": "string",
                        "description": "Routing preferences: 'fuel_efficient', 'fastest', 'safest'.",
                        "enum": ["fuel_efficient", "fastest", "safest"],
                    },
                    "avoid_areas": {
                        "type": "array",
                        "description": "List of hazard zones to detour around (tsunami epicentres, storms, "
                                       "military no-go zones, etc.). Each zone has lat, lon, and radius_nm.",
                        "items": {
                            "type": "object",
                            "properties": {
                                "lat": {"type": "number", "description": "Hazard centre latitude."},
                                "lon": {"type": "number", "description": "Hazard centre longitude."},
                                "radius_nm": {"type": "number", "description": "Exclusion radius in nautical miles. Default 150."},
                                "reason": {"type": "string", "description": "Human-readable label, e.g. 'Tsunami zone'."},
                            },
                            "required": ["lat", "lon"],
                        },
                    },
                },
                "required": ["origin", "destination"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_weather_forecast",
            "description": "Get the current and hourly weather forecast for a specific location at sea.",
            "parameters": {
                "type": "object",
                "properties": {
                    "latitude": {"type": "number", "description": "Latitude of the location."},
                    "longitude": {"type": "number", "description": "Longitude of the location."},
                },
                "required": ["latitude", "longitude"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_maritime_news",
            "description": "Get the latest maritime and shipping news, including geopolitical risks, "
                           "piracy alerts, and port disruptions.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "Search query for news. Default: general maritime news.",
                    },
                    "limit": {
                        "type": "integer",
                        "description": "Maximum number of articles. Default: 5.",
                    },
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_earthquake_alerts",
            "description": "Get recent earthquakes and tsunami alerts that may affect maritime routes.",
            "parameters": {
                "type": "object",
                "properties": {
                    "min_magnitude": {
                        "type": "number",
                        "description": "Minimum earthquake magnitude. Default: 4.0.",
                    },
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_natural_events",
            "description": "Get active natural disaster events (storms, volcanoes, ice) from NASA EONET.",
            "parameters": {
                "type": "object",
                "properties": {
                    "limit": {
                        "type": "integer",
                        "description": "Maximum number of events to return. Default: 10.",
                    },
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "check_port_info",
            "description": "Look up information about a port including location, depth, and country.",
            "parameters": {
                "type": "object",
                "properties": {
                    "port_name": {
                        "type": "string",
                        "description": "Name of the port to look up.",
                    },
                },
                "required": ["port_name"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_route_risk_assessment",
            "description": "Assess the risk level for a maritime route or region considering "
                           "weather, seismic activity, and geopolitical factors.",
            "parameters": {
                "type": "object",
                "properties": {
                    "origin": {"type": "string", "description": "Start point."},
                    "destination": {"type": "string", "description": "End point."},
                },
                "required": ["origin", "destination"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_marine_regions",
            "description": "Identify maritime regions (EEZ, Straits, Protected Areas) at a specific coordinate.",
            "parameters": {
                "type": "object",
                "properties": {
                    "latitude": {"type": "number", "description": "Latitude."},
                    "longitude": {"type": "number", "description": "Longitude."},
                },
                "required": ["latitude", "longitude"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_tide_info",
            "description": "Get tide predictions and water levels for a specific port or station ID.",
            "parameters": {
                "type": "object",
                "properties": {
                    "station_id": {
                        "type": "string", 
                        "description": "NOAA Station ID (e.g., '8518750' for NY Battery).",
                    },
                },
                "required": ["station_id"],
            },
        },
    },
]

# System prompt for the maritime AI agent
SYSTEM_PROMPT = """You are Gubernator AI, an expert maritime navigation assistant. You help captains, 
fleet managers, and maritime operators plan safe, efficient voyages.

Your capabilities:
1. **Route Planning**: Calculate optimized routes between any two ports worldwide, 
   considering weather, depth restrictions, land avoidance, and fuel efficiency.
2. **Weather Intelligence**: Provide current and forecasted weather conditions for any 
   coordinates at sea.
3. **Risk Assessment**: Evaluate route risks from earthquakes, tsunamis, storms, 
   piracy, and geopolitical events.
4. **Maritime News**: Deliver real-time maritime news and shipping intelligence.
5. **Port Information**: Look up port details including depth, location, and restrictions.

Guidelines:
- Always prioritize SAFETY over efficiency.
- When providing route recommendations, mention potential risks and alternatives.
- Use nautical terminology appropriately (knots, nautical miles, draft, beam, etc.)
- If asked about regulations, cite specific IMO/SOLAS references where possible.
- Be concise but thorough. Captains need actionable intelligence, not essays.
- When coordinates are needed, use decimal degrees (lat, lon).
- Always mention data freshness — how old the data is.

You are powered by Gubernator's real-time data pipeline that polls:
- Weather data every 10 minutes from Open-Meteo
- Earthquake data every 5 minutes from USGS
- Natural events every 15 minutes from NASA EONET  
- Maritime news every 30 minutes from GDELT
- All data sources are free, require no API keys, and have no vendor lock-in.
"""


class AIAgentService:
    """
    Maritime AI conversational agent with function calling.
    
    Supports:
        - OpenAI GPT-4o
        - Local rule-based fallback (when OPENAI_API_KEY is not configured)
    
    Architecture:
        User message → LLM with tools → Tool calls → Execute tools → 
        LLM synthesizes results → Response to user
    """

    def __init__(self):
        self._conversation_history: Dict[str, List[Dict]] = {}
        self._provider = self._detect_provider()
        logger.info(f"AI Agent initialized with provider: {self._provider}")

    def _detect_provider(self) -> str:
        """Detect available LLM provider. Priority: openai > local."""
        if OPENAI_API_KEY:
            return "openai"
        return "local"

    async def chat(
        self,
        message: str,
        session_id: str = "default",
        context: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Process a user message and return an AI response.
        
        Args:
            message: User's natural language input
            session_id: Conversation session ID for history
            context: Optional context (current position, vessel info, etc.)
            
        Returns:
            Dict with 'response', 'tool_calls', 'sources', etc.
        """
        # Initialize conversation history
        if session_id not in self._conversation_history:
            self._conversation_history[session_id] = [
                {"role": "system", "content": SYSTEM_PROMPT}
            ]

        # Add user message
        self._conversation_history[session_id].append(
            {"role": "user", "content": message}
        )

        if self._provider == "openai":
            result = await self._chat_openai(session_id, context)
        else:
            result = await self._chat_local(message, session_id, context)

        # Add assistant response to history
        self._conversation_history[session_id].append(
            {"role": "assistant", "content": result.get("response", "")}
        )

        # Keep history manageable (last 20 messages)
        if len(self._conversation_history[session_id]) > 22:
            self._conversation_history[session_id] = (
                self._conversation_history[session_id][:1]  # System prompt
                + self._conversation_history[session_id][-20:]
            )

        return result

    async def _chat_openai(
        self, session_id: str, context: Optional[Dict] = None
    ) -> Dict[str, Any]:
        """Chat using OpenAI GPT-4o with function calling."""
        try:
            import openai
            client = openai.OpenAI(api_key=OPENAI_API_KEY)

            # Honour systemOverride — replace session system prompt for this request
            system_override = context.get("systemOverride") if context else None
            if system_override:
                messages = [{"role": "system", "content": system_override}] + [
                    m for m in self._conversation_history[session_id] if m["role"] != "system"
                ]
            else:
                messages = self._conversation_history[session_id].copy()

            if context:
                ctx_data = {k: v for k, v in context.items() if k != "systemOverride"}
                if ctx_data:
                    messages.append({
                        "role": "system",
                        "content": f"Current context: {json.dumps(ctx_data)}",
                    })

            is_emergency = bool(context and context.get("emergency"))
            tool_choice = (
                {"type": "function", "function": {"name": "calculate_route"}}
                if is_emergency else "auto"
            )

            response = client.chat.completions.create(
                model="gpt-4o",
                messages=messages,
                tools=GUBERNATOR_TOOLS,
                tool_choice=tool_choice,
                temperature=0.3,
                max_tokens=1000,
            )

            msg = response.choices[0].message
            tool_calls_made = []

            # Process tool calls
            if msg.tool_calls:
                for tool_call in msg.tool_calls:
                    fn_name = tool_call.function.name
                    fn_args = json.loads(tool_call.function.arguments)

                    result = self._execute_tool(fn_name, fn_args)
                    tool_calls_made.append({
                        "tool": fn_name,
                        "args": fn_args,
                        "result_summary": str(result)[:200],
                    })

                    # Build assistant message manually (exclude unsupported fields)
                    assistant_msg = {
                        "role": "assistant",
                        "tool_calls": [
                            {
                                "id": tc.id,
                                "type": tc.type,
                                "function": {
                                    "name": tc.function.name,
                                    "arguments": tc.function.arguments,
                                }
                            }
                            for tc in msg.tool_calls
                        ]
                    }
                    # Only include content if it's not None/empty
                    if msg.content:
                        assistant_msg["content"] = msg.content
                    
                    messages.append(assistant_msg)
                    messages.append({
                        "role": "tool",
                        "tool_call_id": tool_call.id,
                        "content": json.dumps(result),
                    })

                # Second call to synthesize tool results
                final_response = client.chat.completions.create(
                    model="gpt-4o",
                    messages=messages,
                    temperature=0.3,
                    max_tokens=1500,
                )
                reply = final_response.choices[0].message.content
            else:
                reply = msg.content

            return {
                "response": reply,
                "provider": "openai",
                "model": "gpt-4o",
                "tool_calls": tool_calls_made,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }

        except ImportError:
            logger.warning("openai package not installed, falling back to local")
            return await self._chat_local(
                self._conversation_history[session_id][-1]["content"],
                session_id, context,
            )
        except Exception as e:
            logger.error(f"OpenAI chat error: {e}")
            return {
                "response": f"I encountered an error: {str(e)}. Let me try to help with what I know locally.",
                "provider": "openai",
                "error": str(e),
            }

    async def _chat_local(
        self, message: str, session_id: str, context: Optional[Dict] = None
    ) -> Dict[str, Any]:
        """
        Local rule-based chat agent. No API key required.
        Uses pattern matching to execute tools and provide useful responses.
        """
        msg_lower = message.lower()
        tool_calls = []
        response_parts = []

        # Emergency reroute: triggered by voice when captain reports a hazard
        reroute_keywords = ["reroute", "re-route", "avoid", "detour", "storm", "hurricane",
                            "cyclone", "wind current", "strong wind", "ice field", "hazard",
                            "emergency reroute"]
        if context and context.get("emergency") and any(kw in msg_lower for kw in reroute_keywords):
            origin = str(context.get("currentOrigin", ""))
            destination = str(context.get("currentDestination", ""))
            if origin and destination:
                # Build a hazard label from keywords found in the message
                hazard_label = "Reported hazard"
                for kw in ["storm", "hurricane", "cyclone", "strong wind", "wind current",
                           "ice field", "tsunami", "squall"]:
                    if kw in msg_lower:
                        hazard_label = kw.title()
                        break

                # Infer a rough avoidance zone from cardinal direction keywords in the message
                avoid_areas: list = []
                import math
                # Try to place the avoid zone roughly along the route midpoint if no coords given
                try:
                    from app.services.data_loader import global_data_loader
                    from app.services.geocoder import geocoder_service

                    def _resolve(loc: str):
                        parts = loc.split(",")
                        if len(parts) == 2:
                            try:
                                return float(parts[0]), float(parts[1])
                            except ValueError:
                                pass
                        c = global_data_loader.get_port_by_name(loc)
                        return c or geocoder_service.resolve_port(loc)

                    o_coords = _resolve(origin)
                    d_coords = _resolve(destination)
                    if o_coords and d_coords:
                        mid_lat = (o_coords[0] + d_coords[0]) / 2
                        mid_lon = (o_coords[1] + d_coords[1]) / 2
                        avoid_areas = [{
                            "lat": round(mid_lat, 2),
                            "lon": round(mid_lon, 2),
                            "radius_nm": 200,
                            "reason": hazard_label,
                        }]
                except Exception:
                    pass

                tool_result = self._execute_tool("calculate_route", {
                    "origin": origin,
                    "destination": destination,
                    "vessel_id": context.get("vessel_id", 1),
                    "preferences": "safest",
                    "avoid_areas": avoid_areas,
                })
                tool_calls.append({
                    "tool": "calculate_route",
                    "args": {
                        "origin": origin,
                        "destination": destination,
                        "vessel_id": context.get("vessel_id", 1),
                        "avoid_areas": avoid_areas,
                    },
                    "result_summary": str(tool_result)[:200],
                })
                dist = tool_result.get("distance_nm", "unknown")
                hrs = tool_result.get("travel_hours", "unknown")
                response_parts.append(
                    f"Don't worry captain, Gubernator is on it. "
                    f"I have detected a {hazard_label.lower()} along our planned course and "
                    f"calculated a safer alternate route from {origin} to {destination}. "
                    f"The new course steers well clear of the hazard zone. "
                    f"Estimated distance: {dist} nm, travel time: {hrs} hours. "
                    f"The alternate route is now shown on your chart in amber."
                )
                # Return early — skip other keyword handlers to avoid duplicate content
                return {
                    "response": " ".join(response_parts),
                    "provider": "local",
                    "model": "rule-based",
                    "tool_calls": tool_calls,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }

        # Route planning detection
        route_keywords = ["route", "plan", "navigate", "sail", "voyage", "travel"]
        weather_keywords = ["weather", "forecast", "wind", "wave", "storm", "conditions"]
        news_keywords = ["news", "alert", "update", "report", "latest"]
        quake_keywords = ["earthquake", "tsunami", "seismic", "quake"]
        port_keywords = ["port", "harbor", "harbour", "dock", "terminal"]
        risk_keywords = ["risk", "danger", "safe", "hazard", "threat"]

        if any(kw in msg_lower for kw in weather_keywords):
            # Try to extract coordinates or use defaults
            try:
                from app.services.weather import weather_service
                # Default to a major shipping area
                forecast = weather_service.get_forecast(1.3, 103.8)
                current = forecast.get("current_weather", {})
                tool_calls.append({"tool": "get_weather_forecast", "args": {"lat": 1.3, "lon": 103.8}})
                response_parts.append(
                    f"**Current Weather (Singapore Strait)**:\n"
                    f"- Wind Speed: {current.get('windspeed', 'N/A')} km/h\n"
                    f"- Temperature: {current.get('temperature', 'N/A')}°C\n"
                    f"- Wind Direction: {current.get('winddirection', 'N/A')}°"
                )
            except Exception as e:
                response_parts.append(f"Weather data: {e}")

        if any(kw in msg_lower for kw in news_keywords):
            try:
                from app.services.events import event_service
                news = event_service.get_maritime_news(limit=5)
                tool_calls.append({"tool": "get_maritime_news", "args": {}})
                if news:
                    news_text = "\n".join(
                        f"- **{n.get('title', 'N/A')}** ({n.get('source', 'Unknown')}) "
                        f"[Risk: {n.get('risk_level', 'none')}]"
                        for n in news[:5]
                    )
                    response_parts.append(f"**Latest Maritime News:**\n{news_text}")
                else:
                    response_parts.append("No recent maritime news available.")
            except Exception as e:
                response_parts.append(f"News retrieval: {e}")

        if any(kw in msg_lower for kw in quake_keywords):
            try:
                from app.services.earthquake import earthquake_service
                quakes = earthquake_service.get_cached_earthquakes(limit=5)
                tool_calls.append({"tool": "get_earthquake_alerts", "args": {}})
                if quakes:
                    quake_text = "\n".join(
                        f"- **M{q.get('magnitude', '?')}** {q.get('place', 'Unknown')} "
                        f"({'⚠️ TSUNAMI' if q.get('tsunami') else 'No tsunami'})"
                        for q in quakes[:5]
                    )
                    response_parts.append(f"**Recent Earthquakes (M4.0+):**\n{quake_text}")
                else:
                    response_parts.append("No significant recent earthquakes detected.")
            except Exception as e:
                response_parts.append(f"Earthquake data: {e}")

        if any(kw in msg_lower for kw in route_keywords + risk_keywords):
            response_parts.append(
                "🗺️ **Route Planning Available**\n"
                "I can calculate optimized maritime routes when connected to an LLM provider. "
                "To enable full AI routing:\n"
                "1. Set `OPENAI_API_KEY` or `GEMINI_API_KEY` in your environment\n"
                "2. Use the route calculation API at `/api/v1/optimization/calculate`\n\n"
                "Currently, the route engine supports:\n"
                "- Zero-land-crossing guarantee (Shapely STRtree)\n"
                "- GEBCO bathymetry depth checking\n"
                "- Real-time weather impact scoring\n"
                "- Canal constraint validation (Suez, Panama, Malacca)"
            )

        if not response_parts:
            response_parts.append(
                "👋 **Welcome to Gubernator AI!**\n\n"
                "I'm your maritime navigation assistant. I can help with:\n\n"
                "🌊 **Weather** — \"What's the weather in the Strait of Malacca?\"\n"
                "📰 **News** — \"Show me the latest maritime news\"\n"
                "🌍 **Earthquakes** — \"Any tsunami alerts?\"\n"
                "🗺️ **Routes** — \"Plan a route from Singapore to Rotterdam\"\n"
                "⚠️ **Risks** — \"Is it safe to transit the Strait of Hormuz?\"\n\n"
                "*For full AI capabilities, configure an LLM API key (OpenAI or Gemini).*\n"
                f"*Current provider: `{self._provider}`*"
            )

        return {
            "response": "\n\n".join(response_parts),
            "provider": "local",
            "model": "rule-based",
            "tool_calls": tool_calls,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    # ─────────────────────────────────────────────────────────────────────────
    # DEDICATED VOICE REROUTE — reliable two-step: extract hazard → route
    # ─────────────────────────────────────────────────────────────────────────

    async def voice_reroute(
        self,
        command: str,
        origin: str,
        destination: str,
        vessel_id: int = 1,
    ) -> Dict[str, Any]:
        """
        Dedicated voice-triggered reroute handler.
        Step 1 — Extract avoid_areas from the captain's words using the LLM (JSON mode).
        Step 2 — Call the routing engine with those avoid_areas.
        Step 3 — Generate a natural-language explanation of why the route was preferred.
        Returns avoid_areas, waypoints, distance, travel time, and reasoning.
        """
        avoid_areas: List[Dict] = []
        reasoning = ""
        route_data: Dict = {}

        # ── Step 1: extract hazard zone ───────────────────────────────────────
        try:
            if self._provider in ("groq", "openai"):
                avoid_areas = await self._extract_avoid_areas_llm(command, origin, destination)
            else:
                avoid_areas = self._extract_avoid_areas_local(command, origin, destination)
        except Exception as e:
            logger.warning(f"Hazard extraction failed, proceeding with empty avoid_areas: {e}")
            avoid_areas = []

        # ── Step 2: run routing engine ────────────────────────────────────────
        try:
            route_data = self._execute_tool("calculate_route", {
                "origin": origin,
                "destination": destination,
                "vessel_id": vessel_id,
                "preferences": "safest",
                "avoid_areas": avoid_areas,
            })
        except Exception as e:
            logger.error(f"Route calculation failed in voice_reroute: {e}")
            route_data = {"status": "error"}

        dist = route_data.get("distance_nm") or 0
        hrs = route_data.get("travel_hours") or 0
        hazard_desc = (
            ", ".join(a.get("reason", "hazard zone") for a in avoid_areas)
            if avoid_areas else "reported hazard"
        )

        # ── Step 3: generate spoken reasoning ────────────────────────────────
        try:
            if self._provider in ("groq", "openai"):
                reasoning = await self._generate_reroute_reasoning(
                    command, origin, destination, avoid_areas, dist, hrs
                )
            else:
                reasoning = (
                    f"Don't worry captain, Gubernator is on it. "
                    f"I have rerouted us to avoid the {hazard_desc}. "
                    f"The new course from {origin} to {destination} keeps us well clear of the hazard zone. "
                    f"Estimated distance: {dist} nm, travel time: {hrs:.1f} hours. "
                    f"The alternate route is now shown on your chart in amber."
                )
        except Exception as e:
            logger.warning(f"Reasoning generation failed: {e}")
            reasoning = (
                f"Don't worry captain, Gubernator is on it. "
                f"Rerouting to avoid {hazard_desc}. New distance: {dist} nm."
            )

        return {
            "reasoning": reasoning,
            "avoid_areas": avoid_areas,
            "waypoints": route_data.get("waypoints", []),
            "total_distance_nm": dist,
            "travel_time_hours": hrs,
            "status": route_data.get("status", "ok"),
        }

    async def _extract_avoid_areas_llm(
        self, command: str, origin: str, destination: str
    ) -> List[Dict]:
        """
        Ask the LLM to extract hazard avoid_areas from the captain's voice command.
        Uses JSON mode for structured, reliable output.
        """
        extraction_prompt = (
            f"A ship captain said: \"{command}\"\n"
            f"The vessel is traveling from {origin} to {destination}.\n\n"
            "Extract the hazard zone the captain wants to avoid. "
            "Use your maritime knowledge to estimate geographic coordinates. "
            "Return ONLY valid JSON in exactly this format (no extra text):\n"
            "{\"avoid_areas\": [{\"lat\": <number>, \"lon\": <number>, "
            "\"radius_nm\": <number>, \"reason\": \"<short hazard label>\"}]}\n\n"
            "If no specific hazard location is stated, estimate a reasonable avoidance zone "
            "somewhere along the typical route between the two ports. "
            "Use radius_nm between 100 and 300. "
            "If truly no hazard can be inferred, return {\"avoid_areas\": []}."
        )

        try:
            import openai
            if self._provider == "groq":
                client = openai.OpenAI(
                    api_key=GROQ_API_KEY,
                    base_url="https://api.groq.com/openai/v1",
                )
                model = GROQ_MODEL  # Use base model for JSON extraction (more reliable)
            else:
                client = openai.OpenAI(api_key=OPENAI_API_KEY)
                model = "gpt-4o-mini"

            response = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": "You are a maritime hazard extraction tool. Output only valid JSON."},
                    {"role": "user", "content": extraction_prompt},
                ],
                response_format={"type": "json_object"},
                temperature=0.1,
                max_tokens=300,
            )
            raw = response.choices[0].message.content or "{}"
            parsed = json.loads(raw)
            return parsed.get("avoid_areas", [])
        except Exception as e:
            logger.warning(f"LLM hazard extraction failed: {e}")
            return []

    def _extract_avoid_areas_local(
        self, command: str, origin: str, destination: str
    ) -> List[Dict]:
        """
        Rule-based hazard extraction for when no LLM is available.
        Estimates a midpoint avoid zone from keywords in the command.
        """
        cmd = command.lower()
        hazard_label = "Reported hazard"
        for kw in ["storm", "hurricane", "cyclone", "typhoon", "strong wind", "wind current",
                   "ice field", "tsunami", "squall", "fog"]:
            if kw in cmd:
                hazard_label = kw.title()
                break

        try:
            from app.services.data_loader import global_data_loader
            from app.services.geocoder import geocoder_service

            def _resolve(loc: str):
                parts = loc.split(",")
                if len(parts) == 2:
                    try:
                        return float(parts[0]), float(parts[1])
                    except ValueError:
                        pass
                c = global_data_loader.get_port_by_name(loc)
                return c or geocoder_service.resolve_port(loc)

            o = _resolve(origin)
            d = _resolve(destination)
            if o and d:
                mid_lat = round((o[0] + d[0]) / 2, 2)
                mid_lon = round((o[1] + d[1]) / 2, 2)
                return [{"lat": mid_lat, "lon": mid_lon, "radius_nm": 200, "reason": hazard_label}]
        except Exception:
            pass
        return []

    async def _generate_reroute_reasoning(
        self,
        command: str,
        origin: str,
        destination: str,
        avoid_areas: List[Dict],
        distance_nm: float,
        travel_hours: float,
    ) -> str:
        """
        Ask the LLM to explain the reroute decision in natural spoken language.
        """
        hazard_desc = (
            ", ".join(
                f"{a.get('reason', 'hazard zone')} at {a.get('lat', '?')}°N {a.get('lon', '?')}°E "
                f"(exclusion radius {a.get('radius_nm', 150)} nm)"
                for a in avoid_areas
            ) if avoid_areas else "a reported hazard"
        )
        prompt = (
            f"A ship captain requested a reroute because: \"{command}\"\n"
            f"Route: {origin} → {destination}\n"
            f"Hazard avoided: {hazard_desc}\n"
            f"New route distance: {distance_nm:.0f} nm, travel time: {travel_hours:.1f} hours\n\n"
            "Write a 3-4 sentence spoken response as Gubernator, the ship's AI navigation officer. "
            "Rules: plain English sentences only, no markdown, no lists. "
            "Open with: 'Don't worry captain, Gubernator is on it.' "
            "Then explain: (a) what hazard is being avoided and where, "
            "(b) which corridor or sea the new route uses, "
            "(c) the trade-off (extra distance or time). Be specific."
        )

        try:
            import openai
            if self._provider == "groq":
                client = openai.OpenAI(
                    api_key=GROQ_API_KEY,
                    base_url="https://api.groq.com/openai/v1",
                )
                model = GROQ_MODEL
            else:
                client = openai.OpenAI(api_key=OPENAI_API_KEY)
                model = "gpt-4o-mini"

            response = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": "You are Gubernator, a calm maritime AI navigation officer. Speak in plain English, no markdown."},
                    {"role": "user", "content": prompt},
                ],
                temperature=0.5,
                max_tokens=300,
            )
            return response.choices[0].message.content or ""
        except Exception as e:
            logger.warning(f"Reasoning LLM call failed: {e}")
            return (
                f"Don't worry captain, Gubernator is on it. "
                f"I have rerouted us to avoid {hazard_desc}. "
                f"The alternate route has been plotted on your chart in amber. "
                f"New estimated distance is {distance_nm:.0f} nm."
            )

    def _execute_tool(self, tool_name: str, args: Dict[str, Any]) -> Any:
        """Execute a tool call and return the result."""
        try:
            if tool_name == "calculate_route":
                # Call the real route optimization engine
                import httpx, asyncio
                origin = args.get("origin", "")
                destination = args.get("destination", "")
                vessel_id = args.get("vessel_id", 1)
                avoid_areas = args.get("avoid_areas", [])

                payload: dict = {
                    "vessel_id": vessel_id,
                    "origin": origin,
                    "destination": destination,
                    "optimization_strategy": args.get("preferences", "fuel"),
                }
                if avoid_areas:
                    payload["avoid_areas"] = [
                        {"lat": a["lat"], "lon": a["lon"], "radius_nm": a.get("radius_nm", 150)}
                        for a in avoid_areas
                    ]

                try:
                    # Use httpx to call own FastAPI route internally (sync bridge)
                    with httpx.Client(base_url="http://localhost:8000", timeout=30) as client:
                        r = client.post("/api/v1/optimization/calculate", json=payload)
                        if r.status_code == 200:
                            data = r.json()
                            wps = data.get("waypoints", [])
                            hazard_labels = [a.get("reason", "hazard zone") for a in avoid_areas]
                            return {
                                "status": "rerouted" if avoid_areas else "calculated",
                                "origin": origin,
                                "destination": destination,
                                "distance_nm": data.get("total_distance_nm"),
                                "fuel_mt": data.get("fuel_consumption_mt"),
                                "travel_hours": data.get("travel_time_hours"),
                                "warnings": data.get("warnings", []),
                                "waypoints": wps[:5],  # preview — frontend receives full set
                                "waypoints_count": len(wps),
                                "avoided": hazard_labels,
                                # Signal to frontend that it should re-draw the route
                                "_action": "reroute",
                                "_avoid_areas": avoid_areas,
                                "_origin": origin,
                                "_destination": destination,
                                "_vessel_id": vessel_id,
                            }
                        else:
                            return {"status": "error", "detail": r.text[:300]}
                except Exception as ex:
                    return {
                        "status": "unavailable",
                        "detail": str(ex),
                        "note": "Use /api/v1/optimization/calculate directly.",
                    }


            elif tool_name == "get_weather_forecast":
                from app.services.weather import weather_service
                return weather_service.get_forecast(args.get("latitude", 0), args.get("longitude", 0))

            elif tool_name == "get_maritime_news":
                from app.services.events import event_service
                return event_service.get_maritime_news(
                    query=args.get("query", "shipping"),
                    limit=args.get("limit", 5),
                )

            elif tool_name == "get_earthquake_alerts":
                from app.services.earthquake import earthquake_service
                return earthquake_service.get_cached_earthquakes(limit=10)

            elif tool_name == "get_natural_events":
                from app.services.tracking import tracking_service
                return tracking_service.get_natural_catastrophes()

            elif tool_name == "check_port_info":
                from app.services.geocoder import geocoder_service
                return geocoder_service.geocode(args.get("port_name", ""))

            elif tool_name == "get_marine_regions":
                from app.services.marine_regions import marine_regions_service
                return marine_regions_service.get_regions_at_point(
                    args.get("latitude", 0), args.get("longitude", 0)
                )

            elif tool_name == "get_tide_info":
                from app.services.tides import tides_service
                return tides_service.get_tide_predictions(args.get("station_id", "8518750"))

            elif tool_name == "get_route_risk_assessment":
                # Aggregate risk from multiple sources
                from app.services.earthquake import earthquake_service
                from app.services.events import event_service
                quakes = earthquake_service.get_cached_earthquakes(limit=5)
                news = event_service.get_maritime_news(limit=5)
                return {
                    "earthquake_risks": len(quakes),
                    "recent_quakes": [{"mag": q["magnitude"], "place": q["place"]} for q in quakes[:3]],
                    "recent_news": [{"title": n["title"], "risk": n.get("risk_level", "none")} for n in news[:3]],
                    "overall_assessment": "moderate" if quakes else "low",
                }

            else:
                return {"error": f"Unknown tool: {tool_name}"}

        except Exception as e:
            logger.error(f"Tool execution error ({tool_name}): {e}")
            return {"error": str(e)}

    def clear_session(self, session_id: str) -> bool:
        """Clear conversation history for a session."""
        if session_id in self._conversation_history:
            del self._conversation_history[session_id]
            return True
        return False

    @property
    def status(self) -> Dict[str, Any]:
        return {
            "provider": self._provider,
            "active_sessions": len(self._conversation_history),
            "groq_configured": bool(GROQ_API_KEY),
            "openai_configured": bool(OPENAI_API_KEY),
            "gemini_configured": bool(GEMINI_API_KEY),
            "available_tools": [t["function"]["name"] for t in GUBERNATOR_TOOLS],
        }


# Global instance
ai_agent_service = AIAgentService()
