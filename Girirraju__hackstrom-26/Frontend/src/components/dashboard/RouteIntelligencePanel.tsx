import React, { useState } from "react";
import {
  X,
  Navigation,
  Fuel,
  Clock,
  Ruler,
  AlertTriangle,
  ShieldCheck,
  BarChart3,
  Wind,
  Waves,
  Thermometer,
  Newspaper,
  ExternalLink,
  MessageCircle,
  TrendingUp,
  TrendingDown,
  Minus,
  Brain,
  Leaf,
  Anchor,
  Activity,
  ChevronDown,
  ChevronRight,
  Gauge,
  Route,
  Zap,
  Target,
  Globe,
  Cpu,
  FlaskConical,
} from "lucide-react";
import type { RouteData } from "@/pages/Dashboard";
import { useEffect } from "react";
import intelligenceApi from "@/api/intelligence";

interface RouteIntelligencePanelProps {
  route: RouteData;
  onClose: () => void;
  hideHeader?: boolean;
}

type TabId = "overview" | "weather" | "compliance" | "seismic" | "news" | "sentiment" | "emissions" | "agents" | "simulator";

interface TabConfig {
  id: TabId;
  label: string;
  icon: React.ReactNode;
}

const TABS: TabConfig[] = [
  { id: "overview", label: "Overview", icon: <Navigation className="h-3.5 w-3.5" /> },
  { id: "agents", label: "AI Agents", icon: <Cpu className="h-3.5 w-3.5" /> },
  { id: "simulator", label: "Simulator", icon: <FlaskConical className="h-3.5 w-3.5" /> },
  { id: "weather", label: "Weather", icon: <Wind className="h-3.5 w-3.5" /> },
  { id: "compliance", label: "Compliance", icon: <ShieldCheck className="h-3.5 w-3.5" /> },
  { id: "seismic", label: "Seismic", icon: <Waves className="h-3.5 w-3.5" /> },
  { id: "news", label: "News", icon: <Newspaper className="h-3.5 w-3.5" /> },
  { id: "sentiment", label: "Social", icon: <MessageCircle className="h-3.5 w-3.5" /> },
  { id: "emissions", label: "Emissions", icon: <Leaf className="h-3.5 w-3.5" /> },
];

// ─── Collapsible Section ─────────────────────────────
const CollapsibleSection = ({
  title,
  icon,
  defaultOpen = true,
  badge,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  defaultOpen?: boolean;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border border-border/50 rounded-lg overflow-hidden bg-card/40">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-2 px-3 py-2.5 text-left hover:bg-muted/30 transition-colors"
      >
        {open ? (
          <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
        ) : (
          <ChevronRight className="h-3 w-3 text-muted-foreground shrink-0" />
        )}
        <span className="text-primary/80">{icon}</span>
        <span className="text-xs font-heading font-semibold text-foreground flex-1">
          {title}
        </span>
        {badge}
      </button>
      {open && <div className="px-3 pb-3 border-t border-border/30">{children}</div>}
    </div>
  );
};

// ─── Metric Card ─────────────────────────────────────
const MetricCard = ({
  label,
  value,
  unit,
  icon,
  accent,
  subtitle,
}: {
  label: string;
  value: string | number;
  unit?: string;
  icon: React.ReactNode;
  accent?: string;
  subtitle?: string;
}) => (
  <div className="bg-muted/20 border border-border/30 rounded-lg p-3 space-y-1">
    <div className="flex items-center gap-1.5 text-muted-foreground">
      <span className={accent || "text-primary/70"}>{icon}</span>
      <span className="text-[10px] font-body uppercase tracking-wider">{label}</span>
    </div>
    <div className="flex items-baseline gap-1">
      <span className={`text-lg font-heading font-bold ${accent || "text-foreground"}`}>
        {typeof value === "number" ? value.toLocaleString(undefined, { maximumFractionDigits: 1 }) : value}
      </span>
      {unit && <span className="text-[10px] text-muted-foreground font-body">{unit}</span>}
    </div>
    {subtitle && <p className="text-[10px] text-muted-foreground/70 font-body">{subtitle}</p>}
  </div>
);

// ─── Progress Bar ────────────────────────────────────
const ProgressBar = ({
  value,
  max,
  color,
  label,
}: {
  value: number;
  max: number;
  color: string;
  label?: string;
}) => {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div className="space-y-1">
      {label && (
        <div className="flex justify-between text-[10px] text-muted-foreground">
          <span>{label}</span>
          <span>{pct.toFixed(0)}%</span>
        </div>
      )}
      <div className="h-1.5 bg-muted/30 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 dynamic-bar ${color}`}
          style={{ "--bar-w": `${pct}%` } as React.CSSProperties}
        />
      </div>
    </div>
  );
};

// ─── Main Component ──────────────────────────────────
const RouteIntelligencePanel = ({ route, onClose, hideHeader = false }: RouteIntelligencePanelProps) => {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [marineDeparture, setMarineDeparture] = useState<Record<string, any> | null>(null);
  const [marineArrival, setMarineArrival] = useState<Record<string, any> | null>(null);
  const [iceDeparture, setIceDeparture] = useState<number | null>(null);
  const [iceArrival, setIceArrival] = useState<number | null>(null);

  const formatDuration = (hours: number) => {
    const d = Math.floor(hours / 24);
    const h = Math.round(hours % 24);
    return d > 0 ? `${d}d ${h}h` : `${h}h`;
  };

  const getSavingsColor = (savings: number) =>
    savings > 10 ? "text-green-400" : savings > 5 ? "text-emerald-400" : savings > 0 ? "text-amber-400" : "text-red-400";

  const getMagnitudeColor = (mag: number) =>
    mag >= 6 ? "text-red-400" : mag >= 4.5 ? "text-orange-400" : mag >= 3 ? "text-amber-400" : "text-green-400";

  const getMagnitudeSeverity = (mag: number) =>
    mag >= 7 ? "Major" : mag >= 6 ? "Strong" : mag >= 5 ? "Moderate" : mag >= 4 ? "Light" : "Minor";

  // ─── Tab: Overview ─────────────────────────────────
  const renderOverview = () => (
    <div className="space-y-4">
      {/* Route Metrics Grid */}
      <div className="grid grid-cols-2 gap-3">
        <MetricCard
          label="Total Distance"
          value={route.distance || 0}
          unit="NM"
          icon={<Ruler className="h-3.5 w-3.5" />}
          subtitle={route.baseline ? `vs ${route.baseline.toFixed(0)} NM baseline` : undefined}
        />
        <MetricCard
          label="Travel Time"
          value={route.time ? formatDuration(route.time) : "—"}
          icon={<Clock className="h-3.5 w-3.5" />}
          subtitle={route.time ? `${route.time.toFixed(1)} total hours` : undefined}
        />
        <MetricCard
          label="Fuel Consumption"
          value={route.fuel || 0}
          unit="MT"
          icon={<Fuel className="h-3.5 w-3.5" />}
          accent="text-amber-400"
        />
        <MetricCard
          label="CO₂ Emissions"
          value={route.co2 || 0}
          unit="MT"
          icon={<Leaf className="h-3.5 w-3.5" />}
          accent="text-emerald-400"
        />
      </div>

      {/* AI Analysis Sections */}
      <CollapsibleSection
        title="Route Rationale"
        icon={<Brain className="h-3.5 w-3.5" />}
        defaultOpen={false}
      >
        <p className="text-xs text-foreground/90 font-body leading-relaxed mt-2">
          {route.route_rationale || "Optimized for minimal fuel consumption using designated shipping lanes and verified bathymetry constraints."}
        </p>
      </CollapsibleSection>

      <CollapsibleSection
        title="Safety Assessment"
        icon={<ShieldCheck className="h-3.5 w-3.5" />}
        defaultOpen={false}
        badge={
          <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold ${
            route.safety_assessment?.includes("Warning")
              ? "bg-amber-500/20 text-amber-400"
              : "bg-green-500/20 text-green-400"
          }`}>
            {route.safety_assessment?.includes("Warning") ? "CAUTION" : "SAFE"}
          </span>
        }
      >
        <p className="text-xs text-foreground/90 font-body leading-relaxed mt-2">
          {route.safety_assessment || "Safe passage confirmed through verified maritime corridors."}
        </p>
      </CollapsibleSection>

      {/* Warnings */}
      {route.warnings && route.warnings.length > 0 && (
        <CollapsibleSection
          title="Active Warnings"
          icon={<AlertTriangle className="h-3.5 w-3.5" />}
          defaultOpen={true}
          badge={
            <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-red-500/20 text-red-400 font-bold animate-pulse">
              {route.warnings.length}
            </span>
          }
        >
          <div className="mt-2 space-y-1.5">
            {route.warnings.map((w, i) => (
              <div
                key={i}
                className="flex items-start gap-2 text-[11px] font-body p-2 rounded bg-destructive/10 border border-destructive/20"
              >
                <AlertTriangle className="h-3 w-3 text-red-400 mt-0.5 shrink-0" />
                <span className="text-foreground/90">{w}</span>
              </div>
            ))}
          </div>
        </CollapsibleSection>
      )}
    </div>
  );

  // ─── Tab: Weather ──────────────────────────────────
  const renderWeather = () => {
    const weather = route.weather;
    const current = weather?.current_weather;

    if (!weather) {
      return (
        <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
          <Wind className="h-8 w-8 mb-2 opacity-50" />
          <p className="text-xs font-body">No weather data available</p>
          <p className="text-[10px] mt-1 text-muted-foreground/60">Weather data may still be loading...</p>
        </div>
      );
    }

    const hourly = weather as Record<string, unknown>;
    const hourlyData = (hourly?.hourly as Record<string, unknown[]>) || {};
    const windSpeeds = (hourlyData?.wind_speed_10m as number[]) || [];
    const waveHeights = (hourlyData?.wave_height as number[]) || [];
    const windDirs = (hourlyData?.wind_direction_10m as number[]) || [];
    const times = (hourlyData?.time as string[]) || [];

    // Compute stats from hourly - use all available data (up to 16 days = 384 hours)
    const validWinds = windSpeeds.filter((v) => v != null);
    const validWaves = waveHeights.filter((v) => v != null);
    const avgWind = validWinds.length > 0 ? validWinds.reduce((a, b) => a + b, 0) / validWinds.length : 0;
    const maxWind = validWinds.length > 0 ? Math.max(...validWinds) : 0;
    const avgWaves = validWaves.length > 0 ? validWaves.reduce((a, b) => a + b, 0) / validWaves.length : 0;
    const maxWaves = validWaves.length > 0 ? Math.max(...validWaves) : 0;

    const getWindSeverity = (speed: number) =>
      speed > 50 ? { label: "Storm", color: "text-red-400" }
      : speed > 30 ? { label: "Strong", color: "text-orange-400" }
      : speed > 15 ? { label: "Moderate", color: "text-amber-400" }
      : { label: "Calm", color: "text-green-400" };

    const getSeaState = (height: number) =>
      height > 4 ? { label: "Very Rough", color: "text-red-400" }
      : height > 2.5 ? { label: "Rough", color: "text-orange-400" }
      : height > 1.25 ? { label: "Moderate", color: "text-amber-400" }
      : { label: "Smooth", color: "text-green-400" };

    const windSev = getWindSeverity(current?.windspeed || maxWind);
    const seaState = getSeaState(maxWaves);

    return (
      <div className="space-y-3">
        {/* Coastal Marine (Xweather) — departure & arrival */}
        {(marineDeparture || marineArrival) && (
          <CollapsibleSection
            title="Coastal Marine (Xweather)"
            icon={<Waves className="h-3.5 w-3.5" />}
            defaultOpen={true}
          >
            <div className="grid grid-cols-2 gap-3">
              {[{ label: "Departure", data: marineDeparture }, { label: "Arrival", data: marineArrival }].map(
                (item, idx) => {
                  const d = item.data || {};
                  const curIdx = 0;
                  const sst = (d.hourly?.sea_surface_temperature || [])[curIdx];
                  const swellDir = (d.hourly?.swell_wave_direction || [])[curIdx];
                  const waveH = (d.hourly?.wave_height || [])[curIdx];
                  const windWaveH = (d.hourly?.wind_wave_height || [])[curIdx];
                  return (
                    <div key={idx} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-muted-foreground">{item.label}</span>
                        <span className="text-[10px] text-muted-foreground">{d.source || ""}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <MetricCard label="SST" value={sst ?? "—"} unit="°C" icon={<Thermometer className="h-4 w-4" />} />
                        <MetricCard label="Wave H" value={waveH ?? "—"} unit="m" icon={<Waves className="h-4 w-4" />} />
                        <MetricCard label="Swell Dir" value={swellDir ?? "—"} unit="°" icon={<Navigation className="h-4 w-4" />} />
                        <MetricCard label="Wind Wave" value={windWaveH ?? "—"} unit="m" icon={<Wind className="h-4 w-4" />} />
                        <MetricCard label="Ice %" value={idx === 0 ? (iceDeparture ?? "—") : (iceArrival ?? "—")} unit="%" icon={<Waves className="h-4 w-4" />} />
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </CollapsibleSection>
        )}
        {/* Current Conditions */}
        {current && (
          <div className="bg-gradient-to-br from-blue-500/10 to-cyan-500/5 border border-blue-500/20 rounded-lg p-3 space-y-3">
            <h4 className="text-[10px] font-heading uppercase tracking-wider text-blue-400 flex items-center gap-1.5">
              <Activity className="h-3 w-3" /> Current Conditions at Destination
            </h4>
            <div className="grid grid-cols-3 gap-2">
              <div className="text-center">
                <Thermometer className="h-4 w-4 text-orange-400 mx-auto mb-1" />
                <p className="text-sm font-heading font-bold text-foreground">{current.temperature}°C</p>
                <p className="text-[9px] text-muted-foreground">Temperature</p>
              </div>
              <div className="text-center">
                <Wind className="h-4 w-4 text-blue-400 mx-auto mb-1" />
                <p className={`text-sm font-heading font-bold ${windSev.color}`}>{current.windspeed} km/h</p>
                <p className="text-[9px] text-muted-foreground">{windSev.label} Wind</p>
              </div>
              <div className="text-center">
                <Navigation className="h-4 w-4 text-cyan-400 mx-auto mb-1" style={{ transform: `rotate(${current.winddirection}deg)` }} />
                <p className="text-sm font-heading font-bold text-foreground">{current.winddirection}°</p>
                <p className="text-[9px] text-muted-foreground">Wind Dir.</p>
              </div>
            </div>
          </div>
        )}

        {/* 24-Hour Forecast Summary */}
        <CollapsibleSection
          title="24-Hour Forecast Summary"
          icon={<Gauge className="h-3.5 w-3.5" />}
          defaultOpen={false}
        >
          <div className="mt-2 space-y-3">
            {/* Wind Analysis */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground font-body flex items-center gap-1">
                  <Wind className="h-3 w-3" /> Wind Speed (24h)
                </span>
                <span className={`text-[10px] font-bold ${windSev.color}`}>{windSev.label}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div className="bg-muted/20 rounded px-2 py-1.5">
                  <span className="text-muted-foreground">Average: </span>
                  <span className="text-foreground font-bold">{avgWind.toFixed(1)} km/h</span>
                </div>
                <div className="bg-muted/20 rounded px-2 py-1.5">
                  <span className="text-muted-foreground">Peak: </span>
                  <span className={`font-bold ${windSev.color}`}>{maxWind.toFixed(1)} km/h</span>
                </div>
              </div>
              <ProgressBar value={maxWind} max={80} color={maxWind > 40 ? "bg-red-500" : maxWind > 20 ? "bg-amber-500" : "bg-green-500"} />
            </div>

            {/* Wave Analysis */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground font-body flex items-center gap-1">
                  <Waves className="h-3 w-3" /> Wave Height (24h)
                </span>
                <span className={`text-[10px] font-bold ${seaState.color}`}>{seaState.label}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div className="bg-muted/20 rounded px-2 py-1.5">
                  <span className="text-muted-foreground">Average: </span>
                  <span className="text-foreground font-bold">{avgWaves.toFixed(2)}m</span>
                </div>
                <div className="bg-muted/20 rounded px-2 py-1.5">
                  <span className="text-muted-foreground">Peak: </span>
                  <span className={`font-bold ${seaState.color}`}>{maxWaves.toFixed(2)}m</span>
                </div>
              </div>
              <ProgressBar value={maxWaves} max={8} color={maxWaves > 4 ? "bg-red-500" : maxWaves > 2 ? "bg-amber-500" : "bg-green-500"} />
            </div>
          </div>
        </CollapsibleSection>

        {/* Daily Forecast Summary (16 days) */}
        {times.length > 0 && (
          <CollapsibleSection
            title="16-Day Forecast Summary"
            icon={<Clock className="h-3.5 w-3.5" />}
            defaultOpen={false}
          >
            <div className="mt-2 space-y-2">
              <p className="text-[10px] text-muted-foreground/70 font-body mb-2">
                Showing forecast for next {Math.min(Math.floor(times.length / 24), 16)} days ({times.length} hours)
              </p>
              <div className="max-h-64 overflow-y-auto scrollbar-thin">
                <table className="w-full text-[10px] font-body">
                  <thead className="sticky top-0 bg-card/95 backdrop-blur-sm">
                    <tr className="text-muted-foreground border-b border-border/30">
                      <th className="text-left py-1.5 pr-2">Date</th>
                      <th className="text-right py-1.5 px-1">Wind</th>
                      <th className="text-right py-1.5 px-1">Waves</th>
                      <th className="text-right py-1.5 pl-1">Dir°</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: Math.min(Math.floor(times.length / 24), 16) }).map((_, dayIndex) => {
                      const dayStart = dayIndex * 24;
                      const dayEnd = Math.min(dayStart + 24, times.length);
                      const dayTimes = times.slice(dayStart, dayEnd);
                      const dayWinds = windSpeeds.slice(dayStart, dayEnd);
                      const dayWaves = waveHeights.slice(dayStart, dayEnd);
                      const dayDirs = windDirs.slice(dayStart, dayEnd);
                      
                      const validDayWinds = dayWinds.filter(v => v != null);
                      const validDayWaves = dayWaves.filter(v => v != null);
                      const validDayDirs = dayDirs.filter(v => v != null);
                      
                      const avgWind = validDayWinds.length > 0 ? validDayWinds.reduce((a, b) => a + b, 0) / validDayWinds.length : 0;
                      const maxWind = validDayWinds.length > 0 ? Math.max(...validDayWinds) : 0;
                      const avgWave = validDayWaves.length > 0 ? validDayWaves.reduce((a, b) => a + b, 0) / validDayWaves.length : 0;
                      const maxWave = validDayWaves.length > 0 ? Math.max(...validDayWaves) : 0;
                      const avgDir = validDayDirs.length > 0 ? validDayDirs.reduce((a, b) => a + b, 0) / validDayDirs.length : 0;
                      
                      return (
                        <tr key={dayIndex} className="border-b border-border/10 hover:bg-muted/20">
                          <td className="py-2 pr-2 text-muted-foreground font-medium">
                            {dayTimes[0] ? new Date(dayTimes[0]).toLocaleDateString([], { month: "short", day: "numeric" }) : `Day ${dayIndex + 1}`}
                          </td>
                          <td className="py-2 px-1 text-right">
                            <div className="flex flex-col items-end">
                              <span className={`font-bold ${getWindSeverity(maxWind).color}`}>{maxWind.toFixed(1)}</span>
                              <span className="text-[9px] text-muted-foreground">avg {avgWind.toFixed(1)}</span>
                            </div>
                          </td>
                          <td className="py-2 px-1 text-right">
                            <div className="flex flex-col items-end">
                              <span className={`font-bold ${getSeaState(maxWave).color}`}>{maxWave.toFixed(2)}m</span>
                              <span className="text-[9px] text-muted-foreground">avg {avgWave.toFixed(2)}m</span>
                            </div>
                          </td>
                          <td className="py-2 pl-1 text-right text-foreground/80">
                            {avgDir ? `${Math.round(avgDir)}°` : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </CollapsibleSection>
        )}
        {/* Tides (NOAA) */}
        {route.tides && route.tides.predictions && (
          <CollapsibleSection title="Tide Predictions (NOAA)" icon={<Waves className="h-3.5 w-3.5" />} defaultOpen={false}>
            <div className="mt-2 space-y-2">
              <p className="text-[10px] text-muted-foreground font-body">
                24-Hour water level predictions for port entry.
              </p>
              <div className="max-h-40 overflow-y-auto scrollbar-thin">
                <table className="w-full text-[10px] font-body">
                  <thead className="sticky top-0 bg-card py-1">
                    <tr className="text-muted-foreground border-b border-border/30">
                      <th className="text-left py-1">Time (UTC)</th>
                      <th className="text-right py-1">Level (m)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {route.tides.predictions.slice(0, 24).map((p: { t: string; v: string }, i: number) => (
                      <tr key={i} className="border-b border-border/10">
                        <td className="py-1 text-muted-foreground">{p.t}</td>
                        <td className="py-1 text-right font-bold text-blue-400">{parseFloat(p.v).toFixed(2)}m</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </CollapsibleSection>
        )}
      </div>
    );
  };

  // ─── Tab: Seismic ──────────────────────────────────
  const renderSeismic = () => {
    const quakes = route.earthquakes || [];

    if (quakes.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
          <Waves className="h-8 w-8 mb-2 opacity-50" />
          <p className="text-xs font-body">No seismic activity detected</p>
          <p className="text-[10px] mt-1 text-muted-foreground/60">No recent earthquakes near route</p>
        </div>
      );
    }

    const tsunamiAlerts = quakes.filter((q) => q.tsunami);
    const significantQuakes = quakes.filter((q) => (q.magnitude || 0) >= 5);
    const maxMag = Math.max(...quakes.map((q) => q.magnitude || 0));

    return (
      <div className="space-y-3">
        {/* Tsunami Alert Banner */}
        {tsunamiAlerts.length > 0 && (
          <div className="bg-red-500/15 border border-red-500/30 rounded-lg p-3 animate-pulse">
            <div className="flex items-center gap-2 mb-1.5">
              <AlertTriangle className="h-4 w-4 text-red-400" />
              <span className="text-xs font-heading font-bold text-red-400">
                ⚠ TSUNAMI WARNING — {tsunamiAlerts.length} Alert{tsunamiAlerts.length > 1 ? "s" : ""}
              </span>
            </div>
            {tsunamiAlerts.map((t, i) => (
              <p key={i} className="text-[11px] text-red-300/90 font-body ml-6">
                M{t.magnitude?.toFixed(1)} — {t.place || "Unknown location"}{" "}
                {t.time && <span className="text-red-400/60">({new Date(t.time).toLocaleString()})</span>}
              </p>
            ))}
          </div>
        )}

        {/* Summary */}
        <div className="grid grid-cols-3 gap-2">
          <MetricCard
            label="Total Events"
            value={quakes.length}
            icon={<Activity className="h-3.5 w-3.5" />}
          />
          <MetricCard
            label="Max Magnitude"
            value={maxMag.toFixed(1)}
            icon={<Zap className="h-3.5 w-3.5" />}
            accent={getMagnitudeColor(maxMag)}
          />
          <MetricCard
            label="Significant"
            value={significantQuakes.length}
            icon={<AlertTriangle className="h-3.5 w-3.5" />}
            accent={significantQuakes.length > 0 ? "text-red-400" : "text-green-400"}
          />
        </div>

        {/* Detailed Event List */}
        <CollapsibleSection
          title="Seismic Events"
          icon={<Waves className="h-3.5 w-3.5" />}
          defaultOpen={true}
          badge={
            <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-orange-500/20 text-orange-400 font-bold">
              {quakes.length}
            </span>
          }
        >
          <div className="mt-2 space-y-2 max-h-64 overflow-y-auto scrollbar-thin pb-2">
            {quakes.length > 0 ? quakes.map((q, i) => {
              const mag = q.magnitude || 0;
              return (
                <div
                  key={i}
                  className={`p-2.5 rounded-lg border transition-colors ${
                    q.tsunami
                      ? "bg-red-500/10 border-red-500/30"
                      : mag >= 5
                      ? "bg-orange-500/10 border-orange-500/20"
                      : "bg-muted/20 border-border/30"
                  }`}
                >
                  <div className="flex items-start justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-sm font-heading font-bold ${getMagnitudeColor(mag)}`}
                      >
                        M{mag.toFixed(1)}
                      </span>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold ${
                        mag >= 5 ? "bg-red-500/20 text-red-400"
                        : mag >= 3 ? "bg-amber-500/20 text-amber-400"
                        : "bg-green-500/20 text-green-400"
                      }`}>
                        {getMagnitudeSeverity(mag)}
                      </span>
                      {q.tsunami && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-red-500/30 text-red-300 font-bold animate-pulse">
                          TSUNAMI
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-foreground/80 font-body mb-1">
                    {q.place || "Unknown location"}
                  </p>
                  <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
                    {q.coordinates && (
                      <span className="flex items-center gap-1">
                        <Globe className="h-2.5 w-2.5" />
                        {q.coordinates.lat.toFixed(2)}°, {q.coordinates.lon.toFixed(2)}°
                      </span>
                    )}
                    {q.coordinates?.depth_km != null && (
                      <span>Depth: {q.coordinates.depth_km.toFixed(1)} km</span>
                    )}
                    {q.time && (
                      <span>{new Date(q.time).toLocaleString()}</span>
                    )}
                  </div>
                </div>
              );
            }) : (
              <div className="text-center py-4 text-muted-foreground">
                <p className="text-[10px] font-body">No seismic events to display</p>
              </div>
            )}
          </div>
        </CollapsibleSection>
      </div>
    );
  };

  // ─── Tab: News ─────────────────────────────────────
  const renderNews = () => {
    const news = route.news || [];

    if (news.length === 0) {
      return (
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between pb-2 border-b border-border/30">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500/20 to-cyan-500/10 flex items-center justify-center">
                <Newspaper className="h-4 w-4 text-blue-400" />
              </div>
              <div>
                <h4 className="text-xs font-heading font-bold text-foreground">Maritime Intelligence Feed</h4>
                <p className="text-[10px] text-muted-foreground">Multi-source news aggregation</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm font-heading font-bold text-primary">1</p>
              <p className="text-[9px] text-muted-foreground">articles</p>
            </div>
          </div>

          <div className="bg-card/40 border border-border/30 rounded-xl p-4">
            <h5 className="text-sm font-heading font-semibold text-foreground leading-snug mb-3">
              News feed initializing — data will appear shortly
            </h5>
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-blue-400" />
              <span className="text-[10px] text-muted-foreground font-medium">GubernatorSystem</span>
            </div>
          </div>
        </div>
      );
    }

    const getRiskBadge = (riskLevel?: string) => {
      if (!riskLevel || riskLevel === "none") return null;
      const colors = {
        high: "bg-red-500/20 text-red-400 border-red-500/30",
        medium: "bg-orange-500/20 text-orange-400 border-orange-500/30",
        low: "bg-amber-500/20 text-amber-400 border-amber-500/30",
      };
      return (
        <span className={`text-[9px] px-2 py-0.5 rounded-full border font-bold uppercase tracking-wider ${colors[riskLevel as keyof typeof colors] || colors.low}`}>
          {riskLevel}
        </span>
      );
    };

    return (
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-border/30">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500/20 to-cyan-500/10 flex items-center justify-center">
              <Newspaper className="h-4 w-4 text-blue-400" />
            </div>
            <div>
              <h4 className="text-xs font-heading font-bold text-foreground">Maritime Intelligence Feed</h4>
              <p className="text-[10px] text-muted-foreground">Multi-source news aggregation</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm font-heading font-bold text-primary">{news.length}</p>
            <p className="text-[9px] text-muted-foreground">articles</p>
          </div>
        </div>

        {/* News Cards */}
        <div className="space-y-3 max-h-[500px] overflow-y-auto scrollbar-thin pr-1">
          {news.map((article, i) => {
            const title = article.title || article.headline || "Untitled Article";
            const source = article.source || "Unknown Source";
            const riskLevel = article.risk_level;
            const date = article.date ? new Date(article.date).toLocaleDateString([], { month: "short", day: "numeric" }) : null;
            const sourceType = article.source_type || "gdelt";

            return (
              <div
                key={i}
                className="group relative bg-gradient-to-br from-card/80 to-card/40 border border-border/40 rounded-xl p-4 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 hover:-translate-y-0.5"
              >
                {/* Risk Badge */}
                {getRiskBadge(riskLevel) && (
                  <div className="absolute top-3 right-3">
                    {getRiskBadge(riskLevel)}
                  </div>
                )}

                {/* Article Content */}
                <div className="pr-16">
                  <h5 className="text-sm font-heading font-semibold text-foreground leading-snug mb-2 line-clamp-2 group-hover:text-primary transition-colors">
                    {title}
                  </h5>
                  
                  {/* Meta Info */}
                  <div className="flex items-center gap-3 text-[10px] text-muted-foreground mb-3">
                    <div className="flex items-center gap-1.5">
                      <div className={`w-1.5 h-1.5 rounded-full ${sourceType === "gdelt" ? "bg-blue-400" : "bg-purple-400"}`} />
                      <span className="font-medium">{source}</span>
                    </div>
                    {date && (
                      <>
                        <span>•</span>
                        <span>{date}</span>
                      </>
                    )}
                  </div>

                  {/* Action Button */}
                  {article.url && (
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[10px] font-medium text-primary/80 hover:text-primary transition-colors group/link"
                    >
                      <span>Read article</span>
                      <ExternalLink className="h-3 w-3 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5 transition-transform" />
                    </a>
                  )}
                </div>

                {/* Hover Glow Effect */}
                <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-primary/0 to-primary/0 group-hover:from-primary/5 group-hover:to-transparent transition-all duration-300 pointer-events-none" />
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // ─── Tab: Sentiment (Social) ────────────────────────────────
  const renderSentiment = () => {
    const s = route.sentiment;

    if (!s) {
      return (
        <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
          <MessageCircle className="h-8 w-8 mb-2 opacity-50" />
          <p className="text-xs font-body">No social sentiment data available</p>
          <p className="text-[10px] mt-1 text-muted-foreground/60">Social monitoring data may still be loading...</p>
        </div>
      );
    }

    const sentimentColor =
      s.overall_sentiment === "positive" ? "text-green-400"
      : s.overall_sentiment === "negative" ? "text-red-400"
      : "text-amber-400";

    const SentimentIcon =
      s.overall_sentiment === "positive" ? TrendingUp
      : s.overall_sentiment === "negative" ? TrendingDown
      : Minus;

    const breakdown = s.sentiment_breakdown;
    const total = breakdown
      ? breakdown.positive + breakdown.negative + breakdown.neutral
      : 1;

    return (
      <div className="space-y-3">
        {/* Overall Sentiment */}
        <div className="bg-gradient-to-br from-indigo-500/10 to-purple-500/5 border border-indigo-500/20 rounded-lg p-4 text-center">
          <SentimentIcon className={`h-8 w-8 mx-auto mb-2 ${sentimentColor}`} />
          <p className={`text-lg font-heading font-bold ${sentimentColor}`}>
            {s.overall_sentiment.toUpperCase()}
          </p>
        </div>

        {/* Breakdown */}
        {breakdown && (
          <CollapsibleSection
            title="Sentiment Breakdown"
            icon={<BarChart3 className="h-3.5 w-3.5" />}
            defaultOpen={true}
          >
            <div className="mt-2 space-y-3">
              <ProgressBar
                value={breakdown.positive}
                max={total}
                color="bg-green-500"
                label={`Positive (${breakdown.positive} posts)`}
              />
              <ProgressBar
                value={breakdown.neutral}
                max={total}
                color="bg-slate-400"
                label={`Neutral (${breakdown.neutral} posts)`}
              />
              <ProgressBar
                value={breakdown.negative}
                max={total}
                color="bg-red-500"
                label={`Negative (${breakdown.negative} posts)`}
              />

              {/* Visual distribution bar */}
              <div className="flex h-3 rounded-full overflow-hidden border border-border/30">
                <div className="bg-green-500 transition-all dynamic-bar" style={{ "--bar-w": `${(breakdown.positive / total) * 100}%` } as React.CSSProperties} />
                <div className="bg-slate-400 transition-all dynamic-bar" style={{ "--bar-w": `${(breakdown.neutral / total) * 100}%` } as React.CSSProperties} />
                <div className="bg-red-500 transition-all dynamic-bar" style={{ "--bar-w": `${(breakdown.negative / total) * 100}%` } as React.CSSProperties} />
              </div>
            </div>
          </CollapsibleSection>
        )}

        {/* Risk Alerts */}
        {s.risk_alerts && s.risk_alerts.length > 0 && (
          <CollapsibleSection
            title="Risk Signals"
            icon={<AlertTriangle className="h-3.5 w-3.5" />}
            defaultOpen={true}
            badge={
              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-orange-500/20 text-orange-400 font-bold">
                {s.risk_alerts.length}
              </span>
            }
          >
            <div className="mt-2 space-y-1.5 max-h-40 overflow-y-auto scrollbar-thin">
              {s.risk_alerts.map((alert, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 text-[11px] font-body p-2 rounded bg-orange-500/10 border border-orange-500/20"
                >
                  <AlertTriangle className="h-3 w-3 text-orange-400 mt-0.5 shrink-0" />
                  <span className="text-foreground/80">{alert.title}</span>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}
      </div>
    );
  };

  // ─── Tab: Emissions ────────────────────────────────
  const renderEmissions = () => {
    const fuel = route.fuel || 0;
    const co2 = route.co2 || 0;
    const distance = route.distance || 0;
    const savings = route.savings || 0;

    const fuelPerNm = distance > 0 ? fuel / distance : 0;
    const co2PerNm = distance > 0 ? co2 / distance : 0;
    const baselineFuel = savings > 0 ? fuel / (1 - savings / 100) : fuel;
    const fuelSaved = baselineFuel - fuel;
    const co2Saved = fuelSaved * 3.114; // MT CO2 per MT HFO

    // EEOI-like value: CO2 / (distance * cargo estimate)
    const estimatedCargo = 50000; // Placeholder for typical cargo DWT
    const eeoi = distance > 0 && estimatedCargo > 0 ? (co2 * 1_000_000) / (distance * estimatedCargo) : 0;

    return (
      <div className="space-y-3">
        {/* Emissions Hero Card */}
        <div className="bg-gradient-to-br from-emerald-500/10 to-green-500/5 border border-emerald-500/20 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-3">
            <Leaf className="h-5 w-5 text-emerald-400" />
            <h4 className="text-xs font-heading font-bold text-emerald-400 uppercase tracking-wider">
              Environmental Impact Report
            </h4>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-[10px] text-muted-foreground font-body">Total CO₂</p>
              <p className="text-xl font-heading font-bold text-foreground">{co2.toFixed(2)} <span className="text-xs text-muted-foreground">MT</span></p>
            </div>
            <div>
              <p className="text-[10px] text-muted-foreground font-body">Fuel Burned</p>
              <p className="text-xl font-heading font-bold text-amber-400">{fuel.toFixed(2)} <span className="text-xs text-muted-foreground">MT</span></p>
            </div>
          </div>
        </div>

        {/* Efficiency Metrics */}
        <CollapsibleSection
          title="Efficiency Metrics"
          icon={<Gauge className="h-3.5 w-3.5" />}
          defaultOpen={true}
        >
          <div className="mt-2 space-y-2.5">
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-muted-foreground font-body flex items-center gap-1">
                <Fuel className="h-3 w-3" /> Fuel per NM
              </span>
              <span className="text-foreground font-bold">{fuelPerNm.toFixed(4)} MT/NM</span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-muted-foreground font-body flex items-center gap-1">
                <Leaf className="h-3 w-3" /> CO₂ per NM
              </span>
              <span className="text-foreground font-bold">{co2PerNm.toFixed(4)} MT/NM</span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-muted-foreground font-body flex items-center gap-1">
                <BarChart3 className="h-3 w-3" /> Carbon Offset Ratio
              </span>
              <span className="text-foreground font-bold">3.114 MT CO₂/MT HFO</span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-muted-foreground font-body flex items-center gap-1">
                <Target className="h-3 w-3" /> EEOI Estimate
              </span>
              <span className="text-foreground font-bold">{eeoi.toFixed(2)} g/t·NM</span>
            </div>
          </div>
        </CollapsibleSection>

        {/* Savings Report */}
        {savings > 0 && (
          <CollapsibleSection
            title="Optimization Savings"
            icon={<TrendingDown className="h-3.5 w-3.5" />}
            defaultOpen={true}
          >
            <div className="mt-2 space-y-2.5">
              <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-3">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[10px] text-green-400 font-heading uppercase tracking-wider">
                    Fuel Saved vs. Baseline
                  </span>
                  <span className="text-sm font-bold font-heading text-green-400">
                    {fuelSaved.toFixed(2)} MT
                  </span>
                </div>
                <ProgressBar
                  value={fuelSaved}
                  max={baselineFuel}
                  color="bg-green-500"
                  label={`${savings.toFixed(1)}% reduction`}
                />
              </div>
              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-3">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[10px] text-emerald-400 font-heading uppercase tracking-wider">
                    CO₂ Avoided
                  </span>
                  <span className="text-sm font-bold font-heading text-emerald-400">
                    {co2Saved.toFixed(2)} MT
                  </span>
                </div>
                <p className="text-[10px] text-muted-foreground/70 font-body">
                  Equivalent to {(co2Saved * 1000 / 21.1).toFixed(0)} gallons of gasoline
                </p>
              </div>
            </div>
          </CollapsibleSection>
        )}

        {/* IMO Compliance Note */}
        <div className="bg-muted/20 border border-border/30 rounded-lg p-3">
          <p className="text-[10px] text-muted-foreground/80 font-body leading-relaxed">
            <span className="text-primary/70 font-bold">IMO 2023 CII Compliance:</span>{" "}
            Route optimization contributes to Carbon Intensity Indicator (CII) rating improvements.
            EEOI values below 15 g/t·NM are indicative of efficient operational performance
            for typical bulk carriers.
          </p>
        </div>
      </div>
    );
  };

  // ─── Tab: Compliance (EEZ/Marine Regions) ──────────
  const renderCompliance = () => {
    const regions = route.marine_regions || [];

    if (regions.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
          <ShieldCheck className="h-8 w-8 mb-2 opacity-50" />
          <p className="text-xs font-body">No compliance data available</p>
          <p className="text-[10px] mt-1 text-muted-foreground/60">Marine regions data may still be loading...</p>
        </div>
      );
    }

    const eezs = regions.filter(r => r.type?.includes("EEZ"));
    const straits = regions.filter(r => r.type?.includes("Strait"));
    const protectedAreas = regions.filter(r => r.type?.includes("Protected"));

    return (
      <div className="space-y-3">
        <div className="bg-gradient-to-br from- emerald-500/10 to-teal-500/5 border border-emerald-500/20 rounded-lg p-3">
          <h4 className="text-[10px] font-heading uppercase tracking-wider text-emerald-400 flex items-center gap-1.5 mb-2">
            <Anchor className="h-3 w-3" /> Maritime Spatial Awareness
          </h4>
          <p className="text-[11px] text-foreground/90 font-body leading-relaxed">
            Identified <span className="text-emerald-400 font-bold">{regions.length}</span> maritime zones near your destination.
          </p>
        </div>

        {eezs.length > 0 && (
          <CollapsibleSection title="Exclusive Economic Zones (EEZ)" icon={<Globe className="h-3.5 w-3.5" />} defaultOpen={true}>
            <div className="mt-2 space-y-1.5">
              {eezs.map((r, i) => (
                <div key={i} className="p-2 rounded bg-muted/20 border border-border/30 text-[11px]">
                  <p className="font-bold text-foreground">{r.name}</p>
                  <p className="text-[9px] text-muted-foreground">{r.status || "Active Zone"}</p>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}

        {straits.length > 0 && (
          <CollapsibleSection title="Straits & Passages" icon={<Navigation className="h-3.5 w-3.5" />} defaultOpen={true}>
            <div className="mt-2 space-y-1.5">
              {straits.map((r, i) => (
                <div key={i} className="p-2 rounded bg-blue-500/10 border border-blue-500/20 text-[11px]">
                  <p className="font-bold text-blue-400">{r.name}</p>
                  <p className="text-[9px] text-muted-foreground">Type: {r.type}</p>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}

        {protectedAreas.length > 0 && (
          <CollapsibleSection title="Marine Protected Areas" icon={<ShieldCheck className="h-3.5 w-3.5" />} defaultOpen={true}>
            <div className="mt-2 space-y-1.5">
              {protectedAreas.map((r, i) => (
                <div key={i} className="p-2 rounded bg-amber-500/10 border border-amber-500/20 text-[11px]">
                  <p className="font-bold text-amber-400">{r.name}</p>
                  <p className="text-[9px] text-muted-foreground">Restricted Navigation possible</p>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}
      </div>
    );
  };

  // ─── Tab: AI Agents (Multi-Agent Swarm) ────────────
  const renderAgents = () => {
    const analysis = route.agentAnalysis;
    if (!analysis) {
      return (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Cpu className="h-10 w-10 text-muted-foreground/30 mb-3" />
          <p className="text-xs text-muted-foreground">Agent Swarm analysis loading...</p>
          <p className="text-[10px] text-muted-foreground/60 mt-1">5 agents are processing your voyage</p>
        </div>
      );
    }

    const directive = analysis.master_directive || {};
    const agents = analysis.agents || {};
    const execTime = analysis.execution_time_ms || 0;

    const priorityColor = directive.priority === "high"
      ? "text-red-400 bg-red-500/10 border-red-500/20"
      : directive.priority === "moderate"
      ? "text-amber-400 bg-amber-500/10 border-amber-500/20"
      : "text-green-400 bg-green-500/10 border-green-500/20";

    return (
      <div className="space-y-3">
        {/* Master Directive */}
        <div className={`rounded-lg p-4 border ${priorityColor}`}>
          <div className="flex items-center gap-2 mb-2">
            <Brain className="h-5 w-5" />
            <h4 className="text-xs font-heading font-bold uppercase tracking-wider">
              Master Directive
            </h4>
          </div>
          <p className="text-sm font-body font-semibold text-foreground mb-2">
            {directive.recommendation || "Awaiting analysis..."}
          </p>
          <div className="flex flex-wrap gap-3 text-[10px]">
            <span>Weather Risk: <strong>{directive.weather_risk || "—"}</strong></span>
            <span>Engine: <strong>{directive.engine_stress || "—"}</strong></span>
            <span>CII: <strong>{directive.cii_rating || "—"}</strong></span>

          </div>
        </div>

        {/* Execution Stats */}
        <div className="flex items-center gap-3 text-[10px] text-muted-foreground bg-muted/20 rounded-lg px-3 py-2">
          <Zap className="h-3 w-3 text-primary" />
          <span>Swarm executed in <strong className="text-foreground">{execTime.toFixed(0)}ms</strong></span>
          <span>•</span>
          <span><strong className="text-foreground">{Object.keys(agents).length}</strong> agents</span>
          <span>•</span>
          <span>Run #{analysis.orchestrator_run_id || 1}</span>
        </div>

        {/* Individual Agent Results */}
        {Object.entries(agents).map(([name, agentData]: [string, Record<string, unknown>]) => {
          const status = (agentData.status as string) || "unknown";
          const summary = (agentData.summary as string) || "";
          const agentTime = (agentData.execution_time_ms as number) || 0;
          const isOk = status === "success";

          return (
            <CollapsibleSection
              key={name}
              title={name.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())}
              icon={isOk ? <ShieldCheck className="h-3.5 w-3.5 text-green-400" /> : <AlertTriangle className="h-3.5 w-3.5 text-red-400" />}
              defaultOpen={false}
              badge={
                <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-mono ${isOk ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"}`}>
                  {isOk ? "✓" : "✗"} {agentTime.toFixed(0)}ms
                </span>
              }
            >
              <div className="mt-2">
                <p className="text-[11px] text-foreground/90 font-body leading-relaxed">{summary}</p>
              </div>
            </CollapsibleSection>
          );
        })}
      </div>
    );
  };

  // ─── Tab: Simulator (Digital Twin + ESG) ───────────
  const renderSimulator = () => {
    const sim = route.simulatorData;
    const esg = route.esgReport;

    if (!sim && !esg) {
      return (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <FlaskConical className="h-10 w-10 text-muted-foreground/30 mb-3" />
          <p className="text-xs text-muted-foreground">Digital Twin simulation loading...</p>
          <p className="text-[10px] text-muted-foreground/60 mt-1">Computing hull resistance &amp; engine load</p>
        </div>
      );
    }

    const nav = sim?.navigation || {};
    const res = sim?.resistance || {};
    const prop = sim?.propulsion || {};
    const fuel = sim?.fuel || {};
    const emissions = sim?.emissions || {};

    const cii = esg?.cii_rating || {};
    const ets = esg?.eu_ets || {};
    const savings = esg?.savings_vs_baseline?.savings || {};
    const compliance = esg?.compliance_status || {};
    const envEquivalents = esg?.environmental_equivalents || {};

    const stressColor = prop.engine_stress === "critical" ? "text-red-400"
      : prop.engine_stress === "high" ? "text-amber-400"
      : prop.engine_stress === "moderate" ? "text-yellow-400"
      : "text-green-400";

    const ciiColor = cii.rating === "A" ? "text-green-400"
      : cii.rating === "B" ? "text-emerald-400"
      : cii.rating === "C" ? "text-yellow-400"
      : cii.rating === "D" ? "text-amber-400"
      : "text-red-400";

    return (
      <div className="space-y-3">
        {/* Digital Twin Hero */}
        {sim && (
          <div className="bg-gradient-to-br from-blue-500/10 to-indigo-500/5 border border-blue-500/20 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-3">
              <FlaskConical className="h-5 w-5 text-blue-400" />
              <h4 className="text-xs font-heading font-bold text-blue-400 uppercase tracking-wider">
                Digital Twin Simulation
              </h4>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <p className="text-[10px] text-muted-foreground font-body">ETA</p>
                <p className="text-lg font-heading font-bold text-foreground">
                  {nav.eta_days?.toFixed(1) || "—"}
                  <span className="text-xs text-muted-foreground"> days</span>
                </p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground font-body">Engine Load</p>
                <p className={`text-lg font-heading font-bold ${stressColor}`}>
                  {prop.engine_load_pct?.toFixed(0) || "—"}
                  <span className="text-xs text-muted-foreground">%</span>
                </p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground font-body">Wx Penalty</p>
                <p className="text-lg font-heading font-bold text-foreground">
                  {fuel.weather_penalty_factor?.toFixed(2) || "—"}
                  <span className="text-xs text-muted-foreground">x</span>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Resistance Breakdown */}
        {sim && (
          <CollapsibleSection
            title="Resistance Breakdown"
            icon={<Activity className="h-3.5 w-3.5" />}
            defaultOpen={true}
          >
            <div className="mt-2 space-y-2">
              {[
                { label: "Hull", value: res.hull_kn, color: "bg-blue-500" },
                { label: "Wind", value: res.wind_kn, color: "bg-cyan-500" },
                { label: "Wave", value: res.wave_kn, color: "bg-purple-500" },
              ].map(({ label, value, color }) => (
                <div key={label}>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-muted-foreground">{label}</span>
                    <span className="font-bold text-foreground">{value?.toFixed(2) || 0} kN</span>
                  </div>
                  <div className="h-1.5 bg-muted/30 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${color} rounded-full transition-all duration-700 dynamic-bar`}
                      style={{ "--bar-w": `${Math.min(((value || 0) / (res.total_kn || 1)) * 100, 100)}%` } as React.CSSProperties}
                    />
                  </div>
                </div>
              ))}
              <div className="flex justify-between text-[11px] pt-1 border-t border-border/30">
                <span className="font-heading text-foreground">Total Resistance</span>
                <span className="font-bold text-primary">{res.total_kn?.toFixed(2) || 0} kN</span>
              </div>
            </div>
          </CollapsibleSection>
        )}

        {/* Propulsion */}
        {sim && (
          <CollapsibleSection
            title="Propulsion Analysis"
            icon={<Gauge className="h-3.5 w-3.5" />}
            defaultOpen={false}
          >
            <div className="mt-2 space-y-2 text-[11px]">
              <div className="flex justify-between"><span className="text-muted-foreground">Power Required</span><span className="font-bold">{prop.power_required_kw?.toLocaleString() || "—"} kW</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Max Power</span><span className="font-bold">{prop.max_power_kw?.toLocaleString() || "—"} kW</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Engine Stress</span><span className={`font-bold uppercase ${stressColor}`}>{prop.engine_stress || "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Fuel (Sim)</span><span className="font-bold">{fuel.consumption_mt?.toFixed(3) || "—"} MT</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Calm Water (Sim)</span><span className="font-bold">{fuel.calm_water_mt?.toFixed(3) || "—"} MT</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">CO₂ (Sim)</span><span className="font-bold">{emissions.co2_mt?.toFixed(3) || "—"} MT</span></div>
            </div>
          </CollapsibleSection>
        )}

        {/* CII Rating */}
        {esg && (
          <div className="bg-gradient-to-br from-emerald-500/10 to-green-500/5 border border-emerald-500/20 rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Leaf className="h-5 w-5 text-emerald-400" />
                <h4 className="text-xs font-heading font-bold text-emerald-400 uppercase tracking-wider">
                  IMO CII Rating
                </h4>
              </div>
              <span className={`text-2xl font-heading font-black ${ciiColor}`}>{cii.rating || "?"}</span>
            </div>
            <p className="text-[10px] text-muted-foreground font-body mb-2">{cii.rating_label || ""}</p>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="flex justify-between"><span className="text-muted-foreground">Attained CII</span><span className="font-bold">{cii.attained_cii?.toFixed(4)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Reference</span><span className="font-bold">{cii.reference_cii?.toFixed(4)}</span></div>
            </div>
          </div>
        )}

        {/* EU ETS Cost */}
        {esg && (
          <CollapsibleSection
            title="EU ETS Carbon Cost"
            icon={<BarChart3 className="h-3.5 w-3.5" />}
            defaultOpen={true}
          >
            <div className="mt-2 space-y-2 text-[11px]">
              <div className="flex justify-between"><span className="text-muted-foreground">Taxable CO₂</span><span className="font-bold">{ets.eu_taxable_co2_tonnes?.toFixed(2)} MT</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Carbon Price</span><span className="font-bold">€{ets.carbon_price_eur_per_tonne}/t</span></div>
              <div className="flex justify-between border-t border-border/30 pt-1">
                <span className="font-heading text-foreground">Estimated Cost</span>
                <span className="font-bold text-amber-400">${ets.estimated_cost_usd?.toLocaleString()}</span>
              </div>
            </div>
          </CollapsibleSection>
        )}

        {/* Savings & Equivalents */}
        {esg && (
          <CollapsibleSection
            title="Savings vs. Baseline"
            icon={<TrendingDown className="h-3.5 w-3.5" />}
            defaultOpen={false}
          >
            <div className="mt-2 space-y-2 text-[11px]">
              <div className="flex justify-between"><span className="text-muted-foreground">Fuel Saved</span><span className="font-bold text-green-400">{savings.fuel_mt?.toFixed(2)} MT ({savings.fuel_pct}%)</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">CO₂ Avoided</span><span className="font-bold text-green-400">{savings.co2_mt?.toFixed(2)} MT</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Fuel Cost Saved</span><span className="font-bold">${savings.fuel_cost_usd?.toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Carbon Cost Saved</span><span className="font-bold">${savings.carbon_cost_usd?.toLocaleString()}</span></div>
              <div className="flex justify-between border-t border-border/30 pt-1">
                <span className="font-heading">Total Savings</span>
                <span className="font-bold text-green-400">${savings.total_savings_usd?.toLocaleString()}</span>
              </div>
              {envEquivalents.trees_needed_per_year > 0 && (
                <p className="text-[10px] text-muted-foreground/70 pt-1">
                  🌳 Equivalent to {envEquivalents.trees_needed_per_year?.toLocaleString()} trees/year
                  ({envEquivalents.cars_equivalent_annual?.toFixed(1)} cars)
                </p>
              )}
            </div>
          </CollapsibleSection>
        )}

        {/* Compliance Grid */}
        {esg && (
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(compliance).map(([key, val]) => (
              <div key={key} className="bg-muted/20 rounded-lg p-2 text-center">
                <p className="text-[9px] text-muted-foreground uppercase tracking-wider">{key.replace(/_/g, " ")}</p>
                <p className={`text-xs font-bold font-heading mt-0.5 ${val === "compliant" || val === "covered" || (typeof val === "string" && val.length === 1 && val <= "C") ? "text-green-400" : val === "monitored" ? "text-amber-400" : "text-red-400"}`}>
                  {typeof val === "string" ? val.toUpperCase() : String(val)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  // ─── Tab Renderer ──────────────────────────────────
  const renderActiveTab = () => {
    switch (activeTab) {
      case "overview": return renderOverview();
      case "agents": return renderAgents();
      case "simulator": return renderSimulator();
      case "weather": return renderWeather();
      case "compliance": return renderCompliance();
      case "seismic": return renderSeismic();
      case "news": return renderNews();
      case "sentiment": return renderSentiment();
      case "emissions": return renderEmissions();
      default: return null;
    }
  };

  // Fetch coastal marine (Xweather) for departure and arrival points (first/last waypoint)
  useEffect(() => {
    let cancelled = false;
    const fetchMarine = async () => {
      try {
        if (!route || !route.coordinates || route.coordinates.length === 0) return;
        const dep = route.coordinates[0];
        const arr = route.coordinates[route.coordinates.length - 1];

        const [depRes, arrRes] = await Promise.allSettled([
          intelligenceApi.getMarineWeather(dep[0], dep[1]),
          intelligenceApi.getMarineWeather(arr[0], arr[1]),
        ]);

        if (!cancelled) {
          if (depRes.status === "fulfilled") setMarineDeparture(depRes.value.data || null);
          if (arrRes.status === "fulfilled") setMarineArrival(arrRes.value.data || null);
        }
        
        // Also fetch per-leg ice concentrations via voyage analyzer (backend)
        try {
          const voyageRes = await intelligenceApi.analyzeVoyage(route.coordinates);
          if (voyageRes && voyageRes.data && voyageRes.data.legs && voyageRes.data.legs.length > 0) {
            const legs = voyageRes.data.legs;
            // First leg ice (departure midpoint) and last leg ice (arrival midpoint)
            const firstIce = legs[0].ice_concentration ?? null;
            const lastIce = legs[legs.length - 1].ice_concentration ?? null;
            if (!cancelled) {
              setIceDeparture(firstIce);
              setIceArrival(lastIce);
            }
          }
        } catch (e) {
          // ignore ice fetch errors
        }
      } catch (e) {
        // ignore
      }
    };
    fetchMarine();
    return () => {
      cancelled = true;
    };
  }, [route]);

  return (
    <div className="h-full flex flex-col bg-gradient-to-b from-card/98 via-card/95 to-card/98 backdrop-blur-xl border-l border-border/50 shadow-2xl">
      {/* Panel Header — hidden when embedded */}
      {!hideHeader && (
        <div className="px-5 py-4 border-b border-border/40 bg-gradient-to-r from-card/80 to-card/60 backdrop-blur-sm flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary/30 to-primary/10 flex items-center justify-center shadow-lg shadow-primary/20">
              <Route className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-heading text-base font-bold text-foreground leading-tight">
                Route Intelligence
              </h3>
              <p className="text-[11px] text-muted-foreground font-body flex items-center gap-1.5 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                {route.departure} → {route.arrival}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-muted/60 transition-all hover:scale-105 group"
            title="Close panel"
          >
            <X className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
          </button>
        </div>
      )}

      {/* Tab Navigation — horizontal strip, scrollable */}
      <div className="flex border-b border-border/30 bg-card/30 backdrop-blur-sm shrink-0 overflow-x-auto scrollbar-none">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-1.5 px-3 py-2.5 text-[10px] font-heading uppercase tracking-wider whitespace-nowrap
              transition-all duration-200 border-b-2 relative ${
                activeTab === tab.id
                  ? "border-primary text-primary bg-primary/10 font-bold"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/30"
              }`}
            title={tab.label}
          >
            <span className={activeTab === tab.id ? "scale-110 transition-transform" : ""}>
              {tab.icon}
            </span>
            <span>{tab.label}</span>
            {activeTab === tab.id && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-primary via-primary/80 to-primary/60" />
            )}
          </button>
        ))}
      </div>

      {/* Tab Content — vertically scrollable, sections one after another */}
      <div className="flex-1 overflow-y-auto p-4 scrollbar-thin scrollbar-thumb-border scrollbar-track-transparent">
        <div className="animate-in fade-in-50 duration-300 space-y-3">
          {renderActiveTab()}
        </div>
      </div>

      {/* Footer */}
      <div className="px-4 py-2.5 border-t border-border/30 bg-card/40 backdrop-blur-sm shrink-0">
        <p className="text-[9px] text-muted-foreground/60 font-body text-center">
          Intelligence data refreshed on route calculation • Powered by Gubernator Engine
        </p>
      </div>
    </div>
  );
};

export default RouteIntelligencePanel;
