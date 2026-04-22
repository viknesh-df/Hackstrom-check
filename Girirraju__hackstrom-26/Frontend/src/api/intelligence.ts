import apiClient from "./client";

// ─── Intelligence API ────────────────────────────────

export const intelligenceApi = {
  // Weather
  getWeather: (lat: number, lon: number, forceRefresh = false) =>
    apiClient.get("/intelligence/weather", { params: { lat, lon, force_refresh: forceRefresh } }),

  getMarineWeather: (lat: number, lon: number) =>
    apiClient.get("/intelligence/marine-weather", { params: { lat, lon } }),
 
  getMarineRoute: (origin_lat: number, origin_lon: number, dest_lat: number, dest_lon: number, use_xweather = true) =>
    apiClient.get("/intelligence/marine-route", { params: { origin_lat, origin_lon, dest_lat, dest_lon, use_xweather } }),

  // News
  getNews: (query = "maritime shipping", limit = 10) =>
    apiClient.get("/intelligence/news", { params: { query, limit } }),

  getFreshNews: (limit = 10) =>
    apiClient.get("/intelligence/news/fresh", { params: { limit } }),

  // Social Sentiment
  getSocialSentiment: () =>
    apiClient.get("/intelligence/social/sentiment"),

  getSocialFeed: (platform = "reddit", limit = 15) =>
    apiClient.get("/intelligence/social/feed", { params: { platform, limit } }),

  // Natural Events
  getEvents: () =>
    apiClient.get("/intelligence/events"),

  // Earthquakes
  getEarthquakes: (limit = 20) =>
    apiClient.get("/intelligence/earthquakes", { params: { limit } }),

  getTsunamiAlerts: () =>
    apiClient.get("/intelligence/earthquakes/tsunami"),

  checkRouteEarthquakes: (waypoints: { lat: number; lon: number }[], radiusKm = 500) =>
    apiClient.post("/intelligence/earthquakes/route-check", waypoints, {
      params: { radius_km: radiusKm },
    }),

  // Vessel Tracking
  getVesselPosition: (identifier: string) =>
    apiClient.get(`/intelligence/vessel-tracking/${identifier}`),

  getAreaPositions: (lat: number, lon: number, radiusDeg = 5) =>
    apiClient.get("/intelligence/vessel-tracking/area/positions", {
      params: { lat, lon, radius_deg: radiusDeg },
    }),

  // Geocoding
  geocode: (query: string) =>
    apiClient.get("/intelligence/geocode", { params: { query } }),

  reverseGeocode: (lat: number, lon: number) =>
    apiClient.get("/intelligence/reverse-geocode", { params: { lat, lon } }),

  // Compliance & Marine Regions
  getMarineRegions: (lat: number, lon: number) =>
    apiClient.get("/intelligence/marine-regions", { params: { lat, lon } }),

  // Tides
  getTides: (stationId: string) =>
    apiClient.get("/intelligence/tides", { params: { station_id: stationId } }),
 
  // Velocity frames for leaflet-velocity (wind / currents)
  getVelocityFrames: (lat_min: number, lat_max: number, lon_min: number, lon_max: number, resolution = 0.25, time?: string) =>
    apiClient.get("/intelligence/velocity/frames", { params: { lat_min, lat_max, lon_min, lon_max, resolution, time } }),
  // Voyage analysis (per-leg SST and ice concentration)
  analyzeVoyage: (routeCoords: number[][]) =>
    apiClient.post("/voyage/analyze", { route_coords: routeCoords }),

  // AI Chat
  chat: (message: string, sessionId = "default", context?: Record<string, unknown>) =>
    apiClient.post("/intelligence/ai/chat", {
      message,
      session_id: sessionId,
      context,
    }),

  // Voice Reroute — dedicated endpoint: extract hazard → route → reasoning
  voiceReroute: (command: string, origin: string, destination: string, vesselId = 1) =>
    apiClient.post("/intelligence/ai/voice-reroute", {
      command,
      origin,
      destination,
      vessel_id: vesselId,
    }),

  clearChatSession: (sessionId: string) =>
    apiClient.delete(`/intelligence/ai/chat/${sessionId}`),

  getAiStatus: () =>
    apiClient.get("/intelligence/ai/status"),

  // System
  getSystemStatus: () =>
    apiClient.get("/intelligence/system/status"),

  getCacheStats: () =>
    apiClient.get("/intelligence/system/cache"),

  forceEvict: () =>
    apiClient.post("/intelligence/system/cache/evict"),

  getServiceStatuses: () =>
    apiClient.get("/intelligence/system/services"),

  // ─── Agent Orchestrator (Multi-Agent Swarm) ───
  runAgentSwarm: (params: {
    route_coords: number[][];
    distance_nm: number;
    speed_knots?: number;
    vessel_dwt?: number;
    vessel_type?: string;
    fuel_type?: string;
  }) => apiClient.post("/intelligence/agents/analyze", params),

  getAgentStatus: () =>
    apiClient.get("/intelligence/agents/status"),

  // ─── Digital Twin Simulator ───
  runSimulation: (params: {
    distance_nm: number;
    speed_knots?: number;
    vessel_dwt?: number;
    draft_m?: number;
    beam_m?: number;
    wind_speed_knots?: number;
    swell_height_m?: number;
    fuel_type?: string;
  }) => apiClient.post("/intelligence/simulator/run", params),

  compareScenarios: (params: {
    baseline: Record<string, unknown>;
    alternatives: Record<string, unknown>[];
  }) => apiClient.post("/intelligence/simulator/compare", params),

  // ─── Carbon Intelligence (ESG) ───
  generateESGReport: (params: {
    fuel_mt: number;
    distance_nm: number;
    dwt?: number;
    vessel_type?: string;
    fuel_type?: string;
  }) => apiClient.post("/intelligence/carbon/esg-report", params),

  getCIIRating: (co2Tonnes: number, distanceNm: number, dwt: number, vesselType = "container") =>
    apiClient.get("/intelligence/carbon/cii", {
      params: { co2_tonnes: co2Tonnes, distance_nm: distanceNm, dwt, vessel_type: vesselType },
    }),

  getEUETSCost: (co2Tonnes: number, euWatersPct = 0.5) =>
    apiClient.get("/intelligence/carbon/eu-ets", {
      params: { co2_tonnes: co2Tonnes, eu_waters_pct: euWatersPct },
    }),

  // ─── ML CII Projection ───
  getMLProjection: (params: {
    co2_tonnes: number;
    distance_nm: number;
    dwt?: number;
    vessel_type?: string;
    fuel_type?: string;
    years_ahead?: number;
    speed_knots?: number;
  }) => apiClient.post("/intelligence/carbon/ml-projection", params),

  // ─── ML Reduction Plan ───
  getReductionPlan: (params: {
    co2_tonnes: number;
    distance_nm: number;
    dwt?: number;
    vessel_type?: string;
    fuel_type?: string;
    current_speed_knots?: number;
    target_rating?: string;
  }) => apiClient.post("/intelligence/carbon/reduction-plan", params),

  // ─── Event Bus ───
  getEventBusStats: () =>
    apiClient.get("/intelligence/events/bus"),

};

export default intelligenceApi;
