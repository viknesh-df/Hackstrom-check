/**
 * Charts — Performance Predictor Page
 *
 * • User types a port/city → geocoded → weather fetched live
 * • ALL environmental sliders (wind, wave, current) are READ-ONLY, driven by API
 * • User only controls vessel parameters: condition (laden/ballast) + engine load
 * • OpenAI-backed AI analysis via the /intelligence/ai/chat backend endpoint
 * • Zero hardcoded geographical or condition values
 */
import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  Zap,
  Cloud,
  Waves,
  Wind,
  Search,
  RefreshCw,
  Bot,
  AlertTriangle,
  Activity,
  Fuel,
  Gauge,
  MapPin,
  Lock,
} from "lucide-react";
import intelligenceApi from "@/api/intelligence";
import { useRouteContext } from "@/context/RouteContext";


// ─── Types ────────────────────────────────────────────────────────────────────

interface VesselParams {
  condition: "laden" | "ballast";
  engineLoad: number; // 10–100 % MCR
}

/** Weather values all sourced from the API — never from user input */
interface WeatherState {
  windSpeed: number;    // knots
  windDir: number;      // degrees true
  waveHeight: number;   // metres
  currentSpeed: number; // knots (estimated from wind proxy if N/A)
  currentDir: number;   // degrees
  temperature: number | null;
  locationName: string;
  lat: number;
  lon: number;
  loaded: boolean;
  loading: boolean;
  error: string | null;
}

interface CalcResult {
  stw: number;
  sog: number;
  fuelDay: number;
  fuelNm: number;
  power: number;
  sfoc: number;
  calmPct: number;
  windPct: number;
  wavePct: number;
  totalR: number;
  speedLossPct: number;
  calmSpd: number;
}

interface GrokState {
  text: string;
  loading: boolean;
  error: string | null;
}

// ─── Physics engine (pure function, no hardcoded geographical values) ─────────

function calcPerformance(v: VesselParams, w: WeatherState): CalcResult {
  const maxPwr = v.condition === "laden" ? 6600 : 3800;
  const pwr = maxPwr * (v.engineLoad / 100);

  const baseSpd =
    v.condition === "laden"
      ? 8.5 * Math.pow(v.engineLoad / 100, 1 / 3)
      : 9.2 * Math.pow(v.engineLoad / 100, 1 / 3);

  const windRad = (w.windDir * Math.PI) / 180;
  const windPen = (w.windSpeed / 60) * 0.12 * Math.max(0, Math.cos(windRad));
  const wavePen = (w.waveHeight / 10) * 0.22;
  const currRad = (w.currentDir * Math.PI) / 180;
  const currEff = (w.currentSpeed / 5) * 0.04 * Math.cos(currRad);

  const sfoc = 185 - (v.engineLoad - 50) * 0.12;
  const fuelH = (pwr * sfoc) / 1e6;
  const fuelDay = fuelH * 24;
  const sog = Math.max(4, baseSpd * (1 - windPen - wavePen + currEff));
  const fuelNm = sog > 0 ? fuelH / sog : 0;

  const windR = w.windSpeed * 1.8 * Math.max(0, Math.cos(windRad));
  const waveR = w.waveHeight * 15;
  const totR = Math.max(50, (200 + pwr * 0.06));
  const calmR = Math.max(10, totR - windR - waveR);
  const realTot = calmR + windR + waveR;

  return {
    stw: baseSpd,
    sog,
    fuelDay,
    fuelNm,
    power: Math.round(pwr),
    sfoc,
    calmPct: (calmR / realTot) * 100,
    windPct: (windR / realTot) * 100,
    wavePct: (waveR / realTot) * 100,
    totalR: realTot,
    speedLossPct: (windPen + wavePen) * 100,
    calmSpd: baseSpd,
  };
}

/** Compute calm-water (no env) result for WIA baseline */
function calmResult(v: VesselParams): CalcResult {
  const emptyW: WeatherState = {
    windSpeed: 0, windDir: 0, waveHeight: 0,
    currentSpeed: 0, currentDir: 0,
    temperature: null, locationName: "", lat: 0, lon: 0,
    loaded: false, loading: false, error: null,
  };
  return calcPerformance(v, emptyW);
}

// ─── Custom Tooltip ───────────────────────────────────────────────────────────

interface TpPayload { name: string; value: number; color: string }
interface TpProps { active?: boolean; payload?: TpPayload[]; label?: string }

const CustomTooltip: React.FC<TpProps> = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((s, p) => s + (p.value || 0), 0);
  return (
    <div className="bg-[#ffffff] border border-[#cbd5e1] rounded-lg p-3 shadow-xl text-xs font-mono">
      <p className="text-[#0f172a] font-semibold mb-2 text-[11px] font-sans">{label}</p>
      {payload.map((e, i) =>
        e.value > 0.01 ? (
          <p key={i} style={{ color: e.color }} className="mb-0.5">
            {e.name}: {e.value.toFixed(2)} MT/day
          </p>
        ) : null
      )}
      <p className="text-[#0f172a] border-t border-[#cbd5e1] mt-1.5 pt-1.5">
        Total: {total.toFixed(2)} MT/day
      </p>
    </div>
  );
};

// ─── Sub-components ───────────────────────────────────────────────────────────

const Panel: React.FC<{
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, icon, children, className = "" }) => (
  <div
    className={`rounded-[10px] p-5 relative overflow-hidden ${className}`}
    style={{ background: "#ffffff", border: "1px solid #e2e8f0" }}
  >
    <div
      className="absolute top-0 left-0 right-0 h-px"
      style={{ background: "linear-gradient(90deg,transparent,rgba(2, 132, 199, 0.3),transparent)" }}
    />
    <div className="flex items-center gap-2.5 mb-4 font-[Bebas_Neue,Syne,sans-serif] text-[16px] tracking-[2px] text-[#0f172a]">
      {icon}
      {title}
    </div>
    {children}
  </div>
);

const KpiCard: React.FC<{ label: string; value: string; unit: string; highlight?: boolean }> = ({
  label, value, unit, highlight,
}) => (
  <div className="rounded-lg p-3" style={{ background: "#f8fafc", border: "1px solid #e2e8f0" }}>
    <div className="text-[10px] tracking-widest text-[#64748b] mb-1">{label}</div>
    <div>
      <span className="font-mono text-[22px] font-semibold" style={{ color: highlight ? "#0284c7" : "#0f172a" }}>
        {value}
      </span>
      <span className="text-[11px] text-[#64748b] ml-1">{unit}</span>
    </div>
  </div>
);

const DetailRow: React.FC<{ label: string; value: string; last?: boolean }> = ({ label, value, last }) => (
  <div
    className="flex justify-between items-center py-1.5"
    style={{ borderBottom: last ? "none" : "1px solid #e2e8f0" }}
  >
    <span className="text-[11px] text-[#64748b]">{label}</span>
    <span className="font-mono text-[12px] text-[#0f172a]">{value}</span>
  </div>
);

/** Read-only weather metric display */
const WeatherMetric: React.FC<{ label: string; value: string; unit: string; icon?: React.ReactNode }> = ({
  label, value, unit, icon,
}) => (
  <div
    className="rounded-lg p-3 flex flex-col gap-1"
    style={{ background: "#f8fafc", border: "1px solid #e2e8f0" }}
  >
    <div className="flex items-center gap-1.5 text-[10px] tracking-widest text-[#64748b]">
      {icon}
      {label}
      <Lock className="w-2.5 h-2.5 ml-auto text-[#94a3b8]" />
    </div>
    <div>
      <span className="font-mono text-[20px] font-semibold text-[#0284c7]">{value}</span>
      <span className="text-[11px] text-[#64748b] ml-1">{unit}</span>
    </div>
    <div className="text-[9px] text-[#94a3b8] tracking-widest">LIVE FROM API — READ ONLY</div>
  </div>
);

const ScenarioCard: React.FC<{
  title: string; sub: string; badge: string; badgeVariant: "laden" | "ballast";
  fuel: string; power: string;
}> = ({ title, sub, badge, badgeVariant, fuel, power }) => (
  <div
    className="rounded-lg p-4 transition-all duration-200 hover:-translate-y-px"
    style={{ background: "#ffffff", border: "1px solid #e2e8f0" }}
  >
    <div className="text-[12px] font-semibold text-[#0f172a] mb-0.5">{title}</div>
    <div className="text-[10px] text-[#64748b] mb-2.5">{sub}</div>
    <span
      className="inline-block px-1.5 py-0.5 rounded text-[9px] tracking-[1px] font-bold mb-2.5"
      style={{
        background: badgeVariant === "laden" ? "rgba(2, 132, 199, 0.15)" : "rgba(0,255,179,0.1)",
        color: badgeVariant === "laden" ? "#0284c7" : "#059669",
        border: `1px solid ${badgeVariant === "laden" ? "rgba(2, 132, 199, 0.3)" : "rgba(0,255,179,0.3)"}`,
      }}
    >
      {badge}
    </span>
    <div className="text-[10px] text-[#64748b] mb-0.5">Daily Fuel</div>
    <div>
      <span className="font-mono text-[26px] font-semibold text-[#0f172a]">{fuel}</span>
      <span className="text-[11px] text-[#64748b] ml-1">MT</span>
    </div>
    <div className="font-mono text-[10px] text-[#64748b] mt-1.5">
      Power: <span style={{ color: "#0284c7" }}>{power} kW</span>
    </div>
  </div>
);

const WiaRow: React.FC<{ label: string; pct: string; positive: boolean; neutral?: boolean }> = ({
  label, pct, positive, neutral,
}) => {
  const color = neutral ? "#64748b" : positive ? "#ea580c" : "#059669";
  return (
    <div
      className="flex justify-between items-center py-3"
      style={{ borderBottom: "1px solid #e2e8f0" }}
    >
      <span className="text-[12px] text-[#334155]">{label}</span>
      <span className="flex items-center gap-1 font-mono text-[13px] font-semibold" style={{ color }}>
        {!neutral && (positive ? "+" : "-")}
        {pct}%
      </span>
    </div>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────

const Charts: React.FC = () => {
  const { route: selectedRoute } = useRouteContext();
  // ── Vessel params (user-controlled) ──────────────────────────────────────
  const [vessel, setVessel] = useState<VesselParams>({ condition: "laden", engineLoad: 70 });

  // ── Location search state ─────────────────────────────────────────────────
  const [locationQuery, setLocationQuery] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // ── Live weather (all from API) ───────────────────────────────────────────
  const [weather, setWeather] = useState<WeatherState>({
    windSpeed: 0, windDir: 0, waveHeight: 0,
    currentSpeed: 0, currentDir: 0,
    temperature: null, locationName: "",
    lat: 0, lon: 0,
    loaded: false, loading: false, error: null,
  });

  // ── AI analysis ───────────────────────────────────────────────────────────
  const [grok, setGrok] = useState<GrokState>({ text: "", loading: false, error: null });
  const grokSessionRef = useRef(`charts-${Date.now()}`);
  const lastAutoLoadedRouteRef = useRef<string | null>(null);

  // ── Derived performance calculations ─────────────────────────────────────
  const p = calcPerformance(vessel, weather);
  const calm = calmResult(vessel);
  const calmOpposite = calmResult({ ...vessel, condition: vessel.condition === "laden" ? "ballast" : "laden" });

  // WIA: percentage vs calm base
  const wiaWindPct = weather.loaded
    ? ((p.fuelDay - calm.fuelDay) / calm.fuelDay) * 100
    : 0;
  const wiaSpeedLoss = p.speedLossPct;

  // Chart data — compare calm vs actual across conditions
  const chartData = [
    {
      scenario: `Calm (${vessel.condition === "laden" ? "Laden" : "Ballast"})`,
      calm: parseFloat(calm.fuelDay.toFixed(2)),
      weatherPenalty: 0,
    },
    {
      scenario: `Live Weather (${vessel.condition === "laden" ? "Laden" : "Ballast"})`,
      calm: parseFloat(calm.fuelDay.toFixed(2)),
      weatherPenalty: parseFloat(Math.max(0, p.fuelDay - calm.fuelDay).toFixed(2)),
    },
    {
      scenario: `Calm (${vessel.condition === "laden" ? "Ballast" : "Laden"})`,
      calm: parseFloat(calmOpposite.fuelDay.toFixed(2)),
      weatherPenalty: 0,
    },
  ];

  // ── Geocode + fetch weather ───────────────────────────────────────────────

  const fetchWeatherForLocation = useCallback(async (lat: number, lon: number, name: string) => {
    setWeather((prev) => ({ ...prev, loading: true, error: null, lat, lon, locationName: name }));
    try {
      const [weatherRes, marineRes] = await Promise.allSettled([
        intelligenceApi.getWeather(lat, lon, true),
        intelligenceApi.getMarineWeather(lat, lon),
      ]);

      let windSpeedKts = 0;
      let windDir = 0;
      let waveHeight = 0;
      let temperature: number | null = null;
      let currentSpeed = 0;
      let currentDir = 0;

      if (weatherRes.status === "fulfilled") {
        const wd = weatherRes.value?.data;
        const cw = wd?.current_weather;
        if (cw) {
          // Open-Meteo returns km/h — convert to knots
          windSpeedKts = cw.windspeed != null ? Math.round(cw.windspeed * 0.539957) : 0;
          windDir = cw.winddirection ?? 0;
          temperature = cw.temperature ?? null;
        }
      }
      if (marineRes.status === "fulfilled") {
        const md = marineRes.value?.data;
        const waveArr = md?.hourly?.wave_height;
        const currSpeedArr = md?.hourly?.ocean_current_velocity;
        const currDirArr = md?.hourly?.ocean_current_direction;
        if (Array.isArray(waveArr) && waveArr.length > 0) {
          const validWaves = waveArr.filter((v: unknown) => v != null && typeof v === "number");
          waveHeight = validWaves.length > 0 ? parseFloat(validWaves[0].toFixed(1)) : 0;
        }
        if (Array.isArray(currSpeedArr) && currSpeedArr.length > 0) {
          const v = currSpeedArr[0];
          // open-meteo ocean currents are in m/s → knots
          currentSpeed = v != null ? parseFloat((v * 1.94384).toFixed(2)) : 0;
        }
        if (Array.isArray(currDirArr) && currDirArr.length > 0) {
          currentDir = currDirArr[0] ?? 0;
        }
      }

      setWeather({
        windSpeed: windSpeedKts,
        windDir,
        waveHeight,
        currentSpeed,
        currentDir,
        temperature,
        locationName: name,
        lat,
        lon,
        loaded: true,
        loading: false,
        error: null,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setWeather((prev) => ({ ...prev, loading: false, error: msg }));
    }
  }, []);

  const handleSearch = useCallback(async () => {
    const q = locationQuery.trim();
    if (!q) return;
    setSearchLoading(true);
    setSearchError(null);
    try {
      const res = await intelligenceApi.geocode(q);
      const data = res?.data;
      // Handle array or object response from geocoder
      const result = Array.isArray(data) ? data[0] : data;
      if (!result || result.lat == null || result.lon == null) {
        setSearchError(`No location found for "${q}". Try a different port or city name.`);
        return;
      }
      const lat = parseFloat(result.lat);
      const lon = parseFloat(result.lon);
      const name =
        result.display_name ||
        result.name ||
        `${lat.toFixed(3)}°N ${lon.toFixed(3)}°E`;
      await fetchWeatherForLocation(lat, lon, name);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setSearchError(msg || "Geocoding failed. Try again.");
    } finally {
      setSearchLoading(false);
    }
  }, [locationQuery, fetchWeatherForLocation]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleSearch();
  };

  useEffect(() => {
    const coords = selectedRoute?.coordinates || [];
    if (coords.length === 0) return;

    const lastPoint = coords[coords.length - 1];
    if (!lastPoint) return;

    const routeLabel =
      selectedRoute?.departure && selectedRoute?.arrival
        ? `${selectedRoute.departure} to ${selectedRoute.arrival}`
        : selectedRoute?.arrival || selectedRoute?.departure || "Selected route";

    const routeKey = `${routeLabel}|${lastPoint[0]}|${lastPoint[1]}`;
    if (lastAutoLoadedRouteRef.current === routeKey) return;
    lastAutoLoadedRouteRef.current = routeKey;

    setLocationQuery(routeLabel);
    void fetchWeatherForLocation(lastPoint[0], lastPoint[1], routeLabel);
  }, [selectedRoute, fetchWeatherForLocation]);

  // ── AI analysis ───────────────────────────────────────────────────────────

  const requestAiAnalysis = useCallback(async () => {
    if (!weather.loaded) return;
    setGrok({ text: "", loading: true, error: null });

    const corridorLabel =
      selectedRoute?.departure && selectedRoute?.arrival
        ? `${selectedRoute.departure} to ${selectedRoute.arrival}`
        : weather.locationName;

    const ctx = {
      location: weather.locationName,
      selectedRoute: {
        departure: selectedRoute?.departure || null,
        arrival: selectedRoute?.arrival || null,
        corridor: corridorLabel,
        distance_nm: selectedRoute?.distance ?? null,
        eta_hours: selectedRoute?.time ?? null,
      },
      condition: vessel.condition,
      engineLoad: vessel.engineLoad,
      liveWeather: {
        windSpeed_kts: weather.windSpeed,
        windDir_deg: weather.windDir,
        waveHeight_m: weather.waveHeight,
        currentSpeed_kts: weather.currentSpeed,
        currentDir_deg: weather.currentDir,
        temperature_C: weather.temperature,
      },
      performance: {
        stw_kts: p.stw.toFixed(2),
        sog_kts: p.sog.toFixed(2),
        fuelDay_MT: p.fuelDay.toFixed(3),
        fuelPerNM: p.fuelNm.toFixed(4),
        power_kW: p.power,
        sfoc_g_per_kWh: p.sfoc.toFixed(1),
        speedLoss_pct: p.speedLossPct.toFixed(1),
        resistanceBreakdown: {
          calm_pct: p.calmPct.toFixed(0),
          wind_pct: p.windPct.toFixed(0),
          wave_pct: p.wavePct.toFixed(0),
        },
      },
      calmWaterFuelDay_MT: calm.fuelDay.toFixed(3),
      weatherFuelPenalty_pct: wiaWindPct.toFixed(1),
    };

    const prompt = `You are an expert maritime performance analyst for the GUBERNATOR weather routing system. Analyze the following real-time vessel performance data for a ${vessel.condition} vessel on the selected route ${corridorLabel}, using the live weather snapshot currently tied to ${weather.locationName}. Provide a concise 4-6 sentence analysis covering: (1) current performance vs calm-water baseline, (2) the dominant weather impact factor, (3) speed-power trade-off recommendation for this selected route, and (4) one actionable fuel optimization suggestion specific to the current conditions. Be precise with the numbers and refer to the route corridor when relevant. Data: ${JSON.stringify(ctx)}`;

    try {
      const res = await intelligenceApi.chat(prompt, grokSessionRef.current, ctx as unknown as Record<string, unknown>);
      const text = res?.data?.response || "No analysis returned.";
      setGrok({ text, loading: false, error: null });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setGrok({ text: "", loading: false, error: msg });
    }
  }, [vessel, weather, p, calm, wiaWindPct, selectedRoute]);

  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div
      className="min-h-screen text-[#334155] flex flex-col"
      style={{
        background: "#f8fafc",
        backgroundImage:
          "linear-gradient(rgba(2,132,199,0.018) 1px, transparent 1px), linear-gradient(90deg, rgba(2,132,199,0.018) 1px, transparent 1px)",
        backgroundSize: "48px 48px",
        fontFamily: "'Syne', 'Inter', sans-serif",
        fontSize: "13px",
      }}
    >
      {/* Global radial glow */}
      <div
        className="fixed pointer-events-none z-0"
        style={{
          top: "-200px",
          left: "50%",
          transform: "translateX(-50%)",
          width: "800px",
          height: "400px",
          background: "radial-gradient(ellipse, rgba(2,132,199,0.05) 0%, transparent 70%)",
        }}
      />

      {/* ── Shared Navigation ─────────────────────────────────────────────── */}
      <div className="relative z-20">

      </div>

      {/* ── Page body ─────────────────────────────────────────────────────── */}
      <div className="relative z-10 flex-1 max-w-[1240px] w-full mx-auto px-6 pb-16 pt-6">

        {/* Page title */}
        <div className="mb-6">
          <h1
            className="font-[Bebas_Neue,Syne,sans-serif] text-[28px] tracking-[4px]"
            style={{ color: "#0f172a", textShadow: "0 0 30px rgba(2,132,199,0.12)" }}
          >
            PERFORMANCE PREDICTOR
          </h1>
        </div>

        {/* ── Location Search ───────────────────────────────────────────── */}
        <div
          className="flex items-stretch gap-3 mb-5 rounded-xl p-4"
          style={{ background: "rgba(2, 132, 199, 0.04)", border: "1px solid rgba(2, 132, 199, 0.15)" }}
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <MapPin className="w-4 h-4 flex-shrink-0" style={{ color: "#0284c7" }} />
            <input
              type="text"
              value={locationQuery}
              onChange={(e) => setLocationQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Enter port, city or sea area (e.g. Port of Rotterdam, Bay of Bengal, Strait of Malacca)…"
              className="flex-1 bg-transparent outline-none text-[13px] placeholder-[#94a3b8]"
              style={{ color: "#0f172a", caretColor: "#0284c7" }}
            />
          </div>
          <button
            onClick={handleSearch}
            disabled={searchLoading || !locationQuery.trim()}
            className="flex items-center gap-2 px-5 py-2 rounded-lg text-[12px] font-bold transition-all"
            style={{
              background: searchLoading || !locationQuery.trim() ? "rgba(2, 132, 199, 0.06)" : "rgba(2, 132, 199, 0.18)",
              border: "1px solid rgba(2, 132, 199, 0.35)",
              color: searchLoading || !locationQuery.trim() ? "#94a3b8" : "#0284c7",
              cursor: searchLoading || !locationQuery.trim() ? "not-allowed" : "pointer",
            }}
          >
            {searchLoading || weather.loading ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Search className="w-3.5 h-3.5" />
            )}
            {searchLoading ? "Searching…" : weather.loading ? "Fetching Weather…" : "Get Live Weather"}
          </button>
        </div>

        {/* Search error */}
        {searchError && (
          <div
            className="flex items-center gap-2 rounded-lg px-4 py-2.5 mb-4 text-[12px]"
            style={{ background: "rgba(255,59,92,0.08)", border: "1px solid rgba(255,59,92,0.25)", color: "#ff3b5c" }}
          >
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
            {searchError}
          </div>
        )}

        {/* Weather fetch error */}
        {weather.error && (
          <div
            className="flex items-center gap-2 rounded-lg px-4 py-2.5 mb-4 text-[12px]"
            style={{ background: "rgba(255,119,51,0.08)", border: "1px solid rgba(255,119,51,0.25)", color: "#ea580c" }}
          >
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
            Weather fetch failed: {weather.error}
          </div>
        )}

        {/* ── Live Weather Banner ──────────────────────────────────────── */}
        {weather.loaded && (
          <div
            className="flex flex-wrap items-center gap-4 mb-5 rounded-lg px-4 py-3"
            style={{ background: "rgba(2, 132, 199, 0.06)", border: "1px solid rgba(2, 132, 199, 0.2)" }}
          >
            <Cloud className="w-4 h-4 flex-shrink-0" style={{ color: "#0284c7" }} />
            <span className="font-mono text-[11px] tracking-widest" style={{ color: "#0284c7" }}>
              LIVE CONDITIONS — {weather.locationName.toUpperCase().slice(0, 60)}
            </span>
            <span className="text-[11px] text-[#334155]">
              <span className="text-[#64748b]">Wind</span>{" "}
              <span className="text-[#0284c7] font-mono">{weather.windSpeed} kts</span>{" "}
              <span className="text-[#64748b]">at {weather.windDir}°</span>
            </span>
            <span className="text-[11px] text-[#334155]">
              <span className="text-[#64748b]">Waves</span>{" "}
              <span className="text-[#0284c7] font-mono">{weather.waveHeight.toFixed(1)} m</span>
            </span>
            <span className="text-[11px] text-[#334155]">
              <span className="text-[#64748b]">Current</span>{" "}
              <span className="text-[#0284c7] font-mono">{weather.currentSpeed.toFixed(1)} kts</span>
            </span>
            {weather.temperature != null && (
              <span className="text-[11px] text-[#334155]">
                <span className="text-[#64748b]">Temp</span>{" "}
                <span className="text-[#0284c7] font-mono">{weather.temperature}°C</span>
              </span>
            )}
            <button
              onClick={() => fetchWeatherForLocation(weather.lat, weather.lon, weather.locationName)}
              className="ml-auto p-1.5 rounded hover:bg-white/5 transition-colors"
              title="Refresh weather data"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${weather.loading ? "animate-spin" : ""}`}
                style={{ color: "#64748b" }}
              />
            </button>
          </div>
        )}

        {/* ── No weather yet — prompt ───────────────────────────────── */}
        {!weather.loaded && !weather.loading && (
          <div
            className="flex flex-col items-center justify-center rounded-xl py-14 mb-5"
            style={{ background: "#ffffff", border: "1px dashed #e2e8f0" }}
          >
            <Search className="w-10 h-10 mb-3" style={{ color: "#cbd5e1" }} />
            <p className="text-[#64748b] text-[13px] mb-1">Enter a location above to load live weather data</p>
            <p className="text-[11px] text-[#94a3b8]">
              Examples: &ldquo;Singapore Strait&rdquo;, &ldquo;Port of Rotterdam&rdquo;, &ldquo;Bay of Bengal&rdquo;
            </p>
          </div>
        )}

        {/* ── Loading weather spinner ─────────────────────────────── */}
        {weather.loading && (
          <div
            className="flex items-center justify-center gap-3 rounded-xl py-10 mb-5"
            style={{ background: "#ffffff", border: "1px solid #e2e8f0" }}
          >
            <RefreshCw className="w-5 h-5 animate-spin" style={{ color: "#0284c7" }} />
            <span className="text-[13px]" style={{ color: "#64748b" }}>
              Fetching live weather for {locationQuery}…
            </span>
          </div>
        )}

        {/* ── Main content — only shown when weather is loaded ─────── */}
        {weather.loaded && (
          <>
            {/* PERFORMANCE PREDICTOR */}
            <Panel
              title="PERFORMANCE PREDICTOR"
              icon={<Zap className="w-4 h-4" style={{ color: "#0284c7" }} />}
              className="mb-5"
            >
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Left: Vessel controls + live weather display */}
                <div className="flex flex-col gap-4">
                  {/* Vessel params — user-adjustable */}
                  <div>
                    <div
                      className="text-[10px] tracking-[2px] uppercasefont-bold mb-2 flex items-center gap-2"
                      style={{ color: "#64748b" }}
                    >
                      <span>VESSEL PARAMETERS</span>
                      <div className="flex-1 h-px" style={{ background: "#e2e8f0" }} />
                      <span className="text-[9px]">USER CONTROLLED</span>
                    </div>

                    {/* Condition toggle */}
                    <div className="flex items-center gap-3 mb-3">
                      <span className="text-[12px] text-[#64748b] min-w-[90px]">Condition</span>
                      <div className="flex gap-1">
                        {(["laden", "ballast"] as const).map((opt) => (
                          <button
                            key={opt}
                            onClick={() => setVessel((v) => ({ ...v, condition: opt }))}
                            className="px-3.5 py-1.5 rounded text-[11px] border transition-all duration-200 font-semibold capitalize"
                            style={{
                              background: vessel.condition === opt ? "#0284c7" : "transparent",
                              color: vessel.condition === opt ? "#000" : "#64748b",
                              border: `1px solid ${vessel.condition === opt ? "#0284c7" : "#cbd5e1"}`,
                            }}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Engine load slider */}
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[11px]">
                        <span style={{ color: "#64748b" }}>Engine Load</span>
                        <span className="font-mono" style={{ color: "#0284c7" }}>
                          {vessel.engineLoad}% MCR
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={vessel.engineLoad}
                        aria-label="Engine Load percentage of MCR"
                        onChange={(e) => setVessel((v) => ({ ...v, engineLoad: parseInt(e.target.value) }))}
                        className="w-full h-[3px] bg-[#e2e8f0] rounded-sm cursor-pointer accent-[#0284c7]"
                      />
                      <div className="flex justify-between text-[9px] text-[#94a3b8] font-mono">
                        <span>10% (Slow)</span>
                        <span>100% (MCR)</span>
                      </div>
                    </div>
                  </div>

                  {/* Live weather metrics (read-only) */}
                  <div>
                    <div
                      className="text-[10px] tracking-[2px] font-bold mb-2 flex items-center gap-2"
                      style={{ color: "#64748b" }}
                    >
                      <Lock className="w-3 h-3" />
                      <span>ENVIRONMENTAL CONDITIONS</span>
                      <div className="flex-1 h-px" style={{ background: "#e2e8f0" }} />
                      <span className="text-[9px]">FROM LIVE API — READ ONLY</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <WeatherMetric
                        label="WIND SPEED"
                        value={weather.windSpeed.toString()}
                        unit="kts"
                        icon={<Wind className="w-3 h-3" />}
                      />
                      <WeatherMetric
                        label="WIND DIRECTION"
                        value={`${weather.windDir}°`}
                        unit=""
                        icon={<Wind className="w-3 h-3" />}
                      />
                      <WeatherMetric
                        label="WAVE HEIGHT"
                        value={weather.waveHeight.toFixed(1)}
                        unit="m"
                        icon={<Waves className="w-3 h-3" />}
                      />
                      <WeatherMetric
                        label="CURRENT"
                        value={weather.currentSpeed.toFixed(1)}
                        unit="kts"
                        icon={<Activity className="w-3 h-3" />}
                      />
                    </div>
                  </div>
                </div>

                {/* Right: Performance results */}
                <div className="flex flex-col gap-2.5">
                  {/* KPI grid */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <KpiCard label="SPEED THROUGH WATER" value={p.stw.toFixed(2)} unit="kts" />
                    <KpiCard label="SPEED OVER GROUND" value={p.sog.toFixed(2)} unit="kts" />
                    <KpiCard label="FUEL / DAY" value={p.fuelDay.toFixed(3)} unit="MT" highlight />
                    <KpiCard label="FUEL / NM" value={p.fuelNm.toFixed(4)} unit="MT" />
                  </div>

                  {/* Details */}
                  <div className="rounded-lg p-3" style={{ background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                    <DetailRow label="Engine Power" value={`${p.power} kW`} />
                    <DetailRow label="Engine Load" value={`${vessel.engineLoad}%`} />
                    <DetailRow label="SFOC" value={`${p.sfoc.toFixed(1)} g/kWh`} last />
                  </div>

                  {/* Weather impact */}
                  <div
                    className="rounded-lg p-3 flex flex-col gap-2"
                    style={{
                      background: "linear-gradient(135deg,rgba(255,119,51,0.08),rgba(255,194,51,0.05))",
                      border: "1px solid rgba(255,119,51,0.25)",
                    }}
                  >
                    <div className="flex items-center gap-1.5 font-mono text-[11px] tracking-wider" style={{ color: "#ea580c" }}>
                      <Wind className="w-3.5 h-3.5" />
                      WEATHER IMPACT ON PERFORMANCE
                    </div>
                    <p className="text-[12px]">
                      Speed loss:{" "}
                      <span className="font-semibold" style={{ color: "#ea580c" }}>
                        {p.speedLossPct.toFixed(1)}%
                      </span>{" "}
                      <span className="text-[#64748b]">
                        (calm water: {p.calmSpd.toFixed(1)} kts → SOG: {p.sog.toFixed(1)} kts)
                      </span>
                    </p>
                    <div>
                      <div className="text-[10px] text-[#64748b] mb-1.5">Resistance Breakdown</div>
                      <div className="flex h-2 rounded overflow-hidden gap-px">
                        <div
                          style={{ width: `${p.calmPct}%`, background: "#0284c7", borderRadius: "2px", transition: "width 0.4s ease" }}
                        />
                        <div
                          style={{ width: `${p.windPct}%`, background: "#ea580c", borderRadius: "2px", transition: "width 0.4s ease" }}
                        />
                        <div
                          style={{ width: `${p.wavePct}%`, background: "#059669", borderRadius: "2px", transition: "width 0.4s ease" }}
                        />
                      </div>
                      <div className="flex flex-wrap gap-3 mt-1.5 text-[10px] font-mono text-[#64748b]">
                        <span>
                          <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: "#0284c7" }} />
                          Calm {p.calmPct.toFixed(0)}%
                        </span>
                        <span>
                          <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: "#ea580c" }} />
                          Wind {p.windPct.toFixed(0)}%
                        </span>
                        <span>
                          <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: "#059669" }} />
                          Waves {p.wavePct.toFixed(0)}%
                        </span>
                        <span className="ml-auto">Total Res: {p.totalR.toFixed(1)} kN</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </Panel>

            {/* ── Scenario comparison cards ──────────────────────────── */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
              <ScenarioCard
                title="Calm Water"
                sub={`${vessel.condition} · no weather penalty`}
                badge={vessel.condition.toUpperCase()}
                badgeVariant={vessel.condition}
                fuel={calm.fuelDay.toFixed(1)}
                power={calm.power.toString()}
              />
              <ScenarioCard
                title="Live Conditions"
                sub={`${weather.windSpeed} kt wind · ${weather.waveHeight.toFixed(1)} m waves`}
                badge={vessel.condition.toUpperCase()}
                badgeVariant={vessel.condition}
                fuel={p.fuelDay.toFixed(1)}
                power={p.power.toString()}
              />
              <ScenarioCard
                title="Calm Water"
                sub={`${vessel.condition === "laden" ? "ballast" : "laden"} · no weather`}
                badge={(vessel.condition === "laden" ? "BALLAST" : "LADEN")}
                badgeVariant={vessel.condition === "laden" ? "ballast" : "laden"}
                fuel={calmOpposite.fuelDay.toFixed(1)}
                power={calmOpposite.power.toString()}
              />
              <ScenarioCard
                title="Live Conditions"
                sub={`${vessel.condition === "laden" ? "ballast" : "laden"} estimate`}
                badge={(vessel.condition === "laden" ? "BALLAST" : "LADEN")}
                badgeVariant={vessel.condition === "laden" ? "ballast" : "laden"}
                fuel={calcPerformance(
                  { ...vessel, condition: vessel.condition === "laden" ? "ballast" : "laden" },
                  weather
                ).fuelDay.toFixed(1)}
                power={calcPerformance(
                  { ...vessel, condition: vessel.condition === "laden" ? "ballast" : "laden" },
                  weather
                ).power.toString()}
              />
            </div>

            {/* ── Fuel chart ─────────────────────────────────────────── */}
            <Panel
              title="FUEL CONSUMPTION COMPARISON"
              icon={<Fuel className="w-4 h-4" style={{ color: "#0284c7" }} />}
              className="mb-5"
            >
              <div style={{ height: 300 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 18, right: 16, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(226,232,240,0.8)" vertical={false} />
                    <XAxis
                      dataKey="scenario"
                      tick={{ fill: "rgba(100,116,139,0.9)", fontSize: 11 }}
                      axisLine={{ stroke: "rgba(226,232,240,0.8)" }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: "rgba(100,116,139,0.9)", fontSize: 10, fontFamily: "monospace" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v} MT`}
                      label={{
                        value: "Fuel (MT/day)",
                        angle: -90,
                        position: "insideLeft",
                        offset: 12,
                        fill: "rgba(100,116,139,0.7)",
                        fontSize: 10,
                      }}
                    />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11, fontFamily: "monospace", color: "rgba(100,116,139,0.9)" }} />
                    <Bar dataKey="calm" name="Calm Water" stackId="fuel" fill="rgba(2, 132, 199, 0.75)" radius={[0, 0, 5, 5]} />
                    <Bar dataKey="weatherPenalty" name="Weather Penalty" stackId="fuel" fill="rgba(255,119,51,0.8)" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            {/* ── Bottom: WIA + AI ───────────────────────────────────── */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Weather Impact Analysis */}
              <Panel
                title="WEATHER IMPACT ANALYSIS"
                icon={<Waves className="w-4 h-4" style={{ color: "#0284c7" }} />}
              >
                <p className="text-[11px] text-[#64748b] mb-3">
                  All impacts relative to calm-water baseline at {vessel.engineLoad}% MCR.
                </p>
                <WiaRow
                  label={`Wind Effect (${weather.windSpeed} kts at ${weather.windDir}°)`}
                  pct={Math.abs(wiaWindPct).toFixed(1)}
                  positive={wiaWindPct >= 0}
                  neutral={weather.windSpeed === 0}
                />
                <WiaRow
                  label={`Wave Effect (${weather.waveHeight.toFixed(1)} m Hs)`}
                  pct={(p.speedLossPct > 0 ? (weather.waveHeight / 10) * 22 : 0).toFixed(1).replace(/^-/, "")}
                  positive
                  neutral={weather.waveHeight === 0}
                />
                <WiaRow
                  label={`Ocean Current (${weather.currentSpeed.toFixed(1)} kts at ${weather.currentDir}°)`}
                  pct={Math.abs(
                    ((Math.cos((weather.currentDir * Math.PI) / 180) * weather.currentSpeed) / 5) * 4
                  ).toFixed(1)}
                  positive={
                    Math.cos((weather.currentDir * Math.PI) / 180) >= 0
                  }
                  neutral={weather.currentSpeed === 0}
                />
                <WiaRow
                  label="Speed Loss vs Calm Water"
                  pct={wiaSpeedLoss.toFixed(1)}
                  positive={wiaSpeedLoss > 0}
                  neutral={wiaSpeedLoss === 0}
                />
              </Panel>

              {/* Expert Opinion Panel */}
              <Panel
                title="GUBERNATOR'S EXPERT OPINION"
                icon={<Bot className="w-4 h-4" style={{ color: "#0284c7" }} />}
              >
                <p className="text-[11px] text-[#64748b] mb-3">
                  Gubernator analyzes your current vessel parameters and live weather conditions to deliver actionable performance insights.
                </p>
                <button
                  onClick={requestAiAnalysis}
                  disabled={grok.loading}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-[12px] font-semibold transition-all mb-3"
                  style={{
                    background: grok.loading ? "rgba(2, 132, 199, 0.06)" : "rgba(2, 132, 199, 0.15)",
                    border: "1px solid rgba(2, 132, 199, 0.3)",
                    color: "#0284c7",
                    cursor: grok.loading ? "not-allowed" : "pointer",
                  }}
                >
                  {grok.loading ? (
                    <><Activity className="w-3.5 h-3.5 animate-pulse" /> Analyzing…</>
                  ) : (
                    <><Gauge className="w-3.5 h-3.5" /> Analyze Current State</>
                  )}
                </button>

                {grok.error && (
                  <div
                    className="flex items-start gap-2 rounded-lg p-3 text-[12px] mb-2"
                    style={{ background: "rgba(255,59,92,0.08)", border: "1px solid rgba(255,59,92,0.25)", color: "#ff3b5c" }}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                    <span>{grok.error}</span>
                  </div>
                )}

                {grok.text && !grok.error && (
                  <div
                    className="rounded-lg p-4 text-[12px] leading-relaxed"
                    style={{ background: "#f8fafc", border: "1px solid #e2e8f0", color: "#334155" }}
                  >
                    {grok.text.split("\n").map((line, i) => (
                      <p key={i} className={line.trim() === "" ? "mb-2" : "mb-1"}>
                        {line}
                      </p>
                    ))}
                  </div>
                )}

                {!grok.text && !grok.loading && !grok.error && (
                  <div
                    className="rounded-lg p-4 text-[12px] text-center"
                    style={{ background: "#f8fafc", border: "1px dashed #e2e8f0", color: "#64748b" }}
                  >
                    Click "Analyze Current State" to receive Gubernator's expert opinion on your current predictor configuration.
                  </div>
                )}
              </Panel>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Charts;
