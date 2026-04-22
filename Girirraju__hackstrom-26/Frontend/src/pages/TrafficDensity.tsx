/**
 * TrafficDensity — AIS Traffic Density & Vessel Tracking Page
 *
 * Shows a live vessel-density heat-map over a user-defined bounding box,
 * with nearby vessel list and integration notes for the Risk Assessment
 * and Spatial Compliance agents.
 */
import React, { useState, useCallback } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from "recharts";
import {
  Ship, Search, RefreshCw, AlertTriangle,
  Activity, MapPin, Anchor,
} from "lucide-react";
import apiClient from "@/api/client";


// ─── Types ────────────────────────────────────────────────────────────────────

interface DensityCell {
  lat: number;
  lon: number;
  vessel_count: number;
  avg_sog: number;
  risk_score: number;
}

interface DensityData {
  bbox: { lat_min: number; lat_max: number; lon_min: number; lon_max: number };
  resolution_deg: number;
  cell_count: number;
  cells: DensityCell[];
  source: string;
  generated_at: string;
}

interface NearbyVessel {
  mmsi: number;
  ship_name: string;
  ship_type: string;
  flag: string;
  lat: number;
  lon: number;
  sog: number;
  cog: number;
  destination: string;
  last_seen: string;
}

interface NearbyData {
  vessel_count: number;
  vessels: NearbyVessel[];
  source: string;
}

// ─── Known maritime bounding boxes ────────────────────────────────────────────

const PRESETS = [
  { label: "Singapore Strait",  lat_min: 1.0,  lat_max: 1.6,  lon_min: 103.5, lon_max: 104.2 },
  { label: "English Channel",   lat_min: 50.0, lat_max: 51.5, lon_min: -2.0,  lon_max: 2.0   },
  { label: "Strait of Hormuz",  lat_min: 25.5, lat_max: 27.0, lon_min: 56.0,  lon_max: 58.5  },
  { label: "N. Atlantic Lane",  lat_min: 45.0, lat_max: 55.0, lon_min: -30.0, lon_max: -10.0 },
  { label: "Bay of Bengal",     lat_min: 8.0,  lat_max: 20.0, lon_min: 80.0,  lon_max: 95.0  },
  { label: "South China Sea",   lat_min: 5.0,  lat_max: 22.0, lon_min: 108.0, lon_max: 120.0 },
];

// ─── Risk colour helpers ───────────────────────────────────────────────────────

function riskColor(score: number): string {
  if (score >= 0.7) return "#ff3b5c";
  if (score >= 0.4) return "#ea580c";
  return "#059669";
}

function riskLabel(score: number): string {
  if (score >= 0.7) return "HIGH";
  if (score >= 0.4) return "MODERATE";
  return "LOW";
}

// ─── Sub-components ───────────────────────────────────────────────────────────

const Panel: React.FC<{ title: string; icon?: React.ReactNode; children: React.ReactNode; className?: string }> = ({
  title, icon, children, className = "",
}) => (
  <div className={`rounded-[10px] p-5 relative overflow-hidden ${className}`}
    style={{ background: "#ffffff", border: "1px solid #e2e8f0" }}>
    <div className="absolute top-0 left-0 right-0 h-px"
      style={{ background: "linear-gradient(90deg,transparent,rgba(2, 132, 199, 0.3),transparent)" }} />
    <div className="flex items-center gap-2.5 mb-4 text-[16px] tracking-[2px] text-[#0f172a]"
      style={{ fontFamily: "'Bebas Neue','Syne',sans-serif" }}>
      {icon}{title}
    </div>
    {children}
  </div>
);

const KpiCard: React.FC<{ label: string; value: string; unit: string; color?: string }> = ({
  label, value, unit, color = "#0284c7",
}) => (
  <div className="rounded-lg p-3" style={{ background: "#f8fafc", border: "1px solid #e2e8f0" }}>
    <div className="text-[10px] tracking-widest text-[#64748b] mb-1">{label}</div>
    <span className="font-mono text-[22px] font-semibold" style={{ color }}>{value}</span>
    <span className="text-[11px] text-[#64748b] ml-1">{unit}</span>
  </div>
);

// ─── Main Component ───────────────────────────────────────────────────────────

const TrafficDensity: React.FC = () => {
  const [bbox, setBbox] = useState({
    lat_min: 1.0, lat_max: 1.6, lon_min: 103.5, lon_max: 104.2,
  });
  const [resolution, setResolution] = useState(0.5);
  const [density, setDensity] = useState<DensityData | null>(null);
  const [nearby, setNearby] = useState<NearbyData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const centerLat = (bbox.lat_min + bbox.lat_max) / 2;
      const centerLon = (bbox.lon_min + bbox.lon_max) / 2;

      const [densityRes, nearbyRes] = await Promise.allSettled([
        apiClient.get("/aisdb/density", {
          params: {
            lat_min: bbox.lat_min, lat_max: bbox.lat_max,
            lon_min: bbox.lon_min, lon_max: bbox.lon_max,
            resolution,
          },
        }),
        apiClient.get("/aisdb/vessels/nearby", {
          params: { lat: centerLat, lon: centerLon, radius_deg: 2.0, limit: 50 },
        }),
      ]);

      if (densityRes.status === "fulfilled") setDensity(densityRes.value.data);
      if (nearbyRes.status === "fulfilled") setNearby(nearbyRes.value.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to fetch AIS data");
    } finally {
      setLoading(false);
    }
  }, [bbox, resolution]);

  const applyPreset = (p: typeof PRESETS[0]) => {
    setBbox({ lat_min: p.lat_min, lat_max: p.lat_max, lon_min: p.lon_min, lon_max: p.lon_max });
  };

  // Top-10 busiest cells for the bar chart
  const topCells = density
    ? [...density.cells].sort((a, b) => b.vessel_count - a.vessel_count).slice(0, 10)
    : [];

  const totalVessels = density ? density.cells.reduce((s, c) => s + c.vessel_count, 0) : 0;
  const maxDensity = density ? Math.max(...density.cells.map((c) => c.vessel_count), 1) : 1;
  const avgRisk = density && density.cells.length
    ? density.cells.reduce((s, c) => s + c.risk_score, 0) / density.cells.length
    : 0;

  // Nearby vessel count: prefer the authoritative vessel_count, but always fallback to the
  // actual array length so the display never reads 0 when vessels are present.
  const liveVesselCount = nearby
    ? (nearby.vessel_count > 0 ? nearby.vessel_count : nearby.vessels?.length ?? 0)
    : 0;


  return (
    <div
      className="min-h-screen flex flex-col"
      style={{
        background: "#f8fafc",
        backgroundImage: "linear-gradient(rgba(2, 132, 199, 0.018) 1px, transparent 1px), linear-gradient(90deg, rgba(2, 132, 199, 0.018) 1px, transparent 1px)",
        backgroundSize: "48px 48px",
        fontFamily: "'Syne','Inter',sans-serif",
        fontSize: "13px",
        color: "#334155",
      }}
    >


      <div className="relative z-10 flex-1 max-w-[1280px] w-full mx-auto px-6 pb-16 pt-6">

        {/* Title */}
        <div className="mb-6">
          <h1 className="text-[28px] tracking-[4px] text-[#0f172a]"
            style={{ fontFamily: "'Bebas Neue','Syne',sans-serif", textShadow: "0 0 30px rgba(2, 132, 199, 0.15)" }}>
            AIS TRAFFIC DENSITY
          </h1>
        </div>

        {/* Controls */}
        <Panel title="BOUNDING BOX SELECTOR" icon={<MapPin className="w-4 h-4" style={{ color: "#0284c7" }} />} className="mb-5">
          {/* Presets */}
          <div className="flex flex-wrap gap-2 mb-4">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => applyPreset(p)}
                className="px-3 py-1.5 rounded text-[11px] font-semibold transition-all"
                style={{
                  background: "rgba(2, 132, 199, 0.07)",
                  border: "1px solid rgba(2, 132, 199, 0.2)",
                  color: "#4a8aaa",
                }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "#0284c7"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = "#4a8aaa"; }}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Manual inputs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            {(["lat_min", "lat_max", "lon_min", "lon_max"] as const).map((field) => (
              <div key={field}>
                <label
                  htmlFor={`bbox-${field}`}
                  className="block text-[10px] tracking-widest text-[#64748b] mb-1"
                >
                  {field.replace("_", " ").toUpperCase()}
                </label>
                <input
                  id={`bbox-${field}`}
                  type="number"
                  step="0.1"
                  value={bbox[field]}
                  onChange={(e) => setBbox((prev) => ({ ...prev, [field]: parseFloat(e.target.value) || 0 }))}
                  className="w-full rounded px-2 py-1.5 text-[12px] font-mono outline-none"
                  style={{ background: "#f8fafc", border: "1px solid #e2e8f0", color: "#0f172a", caretColor: "#0284c7" }}
                />
              </div>
            ))}
          </div>

          {/* Resolution + fetch button */}
          <div className="flex items-center gap-4">
            <div className="flex flex-col gap-1 flex-1">
              <div className="flex justify-between text-[11px]">
                <span style={{ color: "#64748b" }}>Grid Resolution</span>
                <span className="font-mono" style={{ color: "#0284c7" }}>{resolution}°</span>
              </div>
              <input
                type="range" min={0.1} max={2.0} step={0.1}
                value={resolution}
                aria-label="Grid resolution in degrees"
                onChange={(e) => setResolution(parseFloat(e.target.value))}
                className="w-full h-[3px] bg-[#e2e8f0] rounded-sm cursor-pointer accent-[#0284c7]"
              />
            </div>
            <button
              onClick={fetchData}
              disabled={loading}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-[12px] font-bold transition-all"
              style={{
                background: loading ? "rgba(2, 132, 199, 0.06)" : "rgba(2, 132, 199, 0.18)",
                border: "1px solid rgba(2, 132, 199, 0.35)",
                color: loading ? "#94a3b8" : "#0284c7",
                cursor: loading ? "not-allowed" : "pointer",
              }}
            >
              {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              {loading ? "Loading…" : "Fetch AIS Data"}
            </button>
          </div>
        </Panel>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-2 rounded-lg px-4 py-2.5 mb-4 text-[12px]"
            style={{ background: "rgba(255,59,92,0.08)", border: "1px solid rgba(255,59,92,0.25)", color: "#ff3b5c" }}>
            <AlertTriangle className="w-3.5 h-3.5" />{error}
          </div>
        )}

        {/* Results */}
        {density && (
          <>

            {/* KPI row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
              <KpiCard label="TOTAL VESSELS" value={totalVessels.toLocaleString()} unit="(estimated)" color="#0284c7" />
              <KpiCard label="GRID CELLS" value={density.cell_count.toString()} unit="cells" />
              <KpiCard label="PEAK DENSITY" value={maxDensity.toString()} unit="vessels/cell" color="#ea580c" />
              <KpiCard label="AVG ZONE RISK" value={(avgRisk * 100).toFixed(0)} unit="%" color={riskColor(avgRisk)} />
            </div>

            {/* Bar chart of top 10 cells */}
            <Panel title="TOP 10 BUSIEST GRID CELLS"
              icon={<Activity className="w-4 h-4" style={{ color: "#0284c7" }} />} className="mb-5">
              <div style={{ height: 280 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topCells} margin={{ top: 10, right: 10, left: 0, bottom: 50 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(26,48,72,0.5)" vertical={false} />
                    <XAxis
                      dataKey={(c: DensityCell) => `${c.lat.toFixed(1)},${c.lon.toFixed(1)}`}
                      tick={{ fill: "rgba(74,106,128,0.8)", fontSize: 9, fontFamily: "monospace" }}
                      axisLine={false} tickLine={false} angle={-35} textAnchor="end"
                    />
                    <YAxis
                      tick={{ fill: "rgba(74,106,128,0.8)", fontSize: 9, fontFamily: "monospace" }}
                      axisLine={false} tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: 8, fontSize: 11 }}
                      formatter={(v: number, n: string) => [v, n === "vessel_count" ? "Vessels" : n]}
                    />
                    <Bar dataKey="vessel_count" name="vessel_count" radius={[4, 4, 0, 0]}>
                      {topCells.map((entry, i) => (
                        <Cell key={i} fill={riskColor(entry.risk_score)} opacity={0.85} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex gap-4 mt-2 text-[10px] font-mono">
                <span><span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: "#059669" }} />Low Risk</span>
                <span><span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: "#ea580c" }} />Moderate</span>
                <span><span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: "#ff3b5c" }} />High Risk</span>
              </div>
            </Panel>

            {/* All cells heatmap table */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
              {/* Density table */}
              <Panel title="DENSITY GRID" icon={<Ship className="w-4 h-4" style={{ color: "#0284c7" }} />}>
                <div className="overflow-y-auto" style={{ maxHeight: 320 }}>
                  <table className="w-full text-[11px] font-mono">
                    <thead>
                      <tr style={{ borderBottom: "1px solid #e2e8f0", color: "#64748b" }}>
                        <th className="text-left pb-2 pr-3">LAT</th>
                        <th className="text-left pb-2 pr-3">LON</th>
                        <th className="text-right pb-2 pr-3">VESSELS</th>
                        <th className="text-right pb-2 pr-3">AVG SOG</th>
                        <th className="text-right pb-2">RISK</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...density.cells]
                        .sort((a, b) => b.vessel_count - a.vessel_count)
                        .slice(0, 40)
                        .map((cell, i) => (
                          <tr key={i} style={{ borderBottom: "1px solid rgba(22,34,54,0.6)" }}>
                            <td className="py-1 pr-3">{cell.lat.toFixed(3)}</td>
                            <td className="py-1 pr-3">{cell.lon.toFixed(3)}</td>
                            <td className="py-1 pr-3 text-right" style={{ color: "#0284c7" }}>{cell.vessel_count}</td>
                            <td className="py-1 pr-3 text-right">{cell.avg_sog} kt</td>
                            <td className="py-1 text-right font-bold" style={{ color: riskColor(cell.risk_score) }}>
                              {riskLabel(cell.risk_score)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </Panel>

              {/* Nearby vessels */}
              {nearby && (
                <Panel
                  title="NEARBY VESSELS"
                  icon={<Anchor className="w-4 h-4" style={{ color: "#0284c7" }} />}
                >

                  {liveVesselCount === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                      <Ship className="w-8 h-8 mb-2" style={{ color: "#cbd5e1" }} />
                      <p className="text-[11px] text-[#64748b]">No vessels found in this area</p>
                      <p className="text-[10px] text-[#94a3b8] mt-1">Try a wider radius or different location</p>
                    </div>
                  ) : (
                    <div className="overflow-y-auto" style={{ maxHeight: 280 }}>
                      {nearby.vessels.slice(0, 30).map((v, i) => (
                        <div
                          key={i}
                          className="py-2.5"
                          style={{ borderBottom: "1px solid rgba(22,34,54,0.6)" }}
                        >
                          <div className="flex justify-between items-start gap-2">
                            <div className="min-w-0">
                              <span className="text-[12px] font-semibold text-[#0f172a] truncate block">
                                {v.ship_name || `VESSEL ${v.mmsi}`}
                              </span>
                              <span className="text-[9px] text-[#94a3b8] font-mono">MMSI {v.mmsi}</span>
                            </div>
                            <div className="flex flex-col items-end flex-shrink-0">
                              <span className="text-[11px] font-mono font-bold" style={{ color: "#0284c7" }}>
                                {v.sog} kt
                              </span>
                              <span className="text-[9px] text-[#64748b]">
                                {v.cog != null ? `${v.cog.toFixed(0)}°` : ""}
                              </span>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-[10px] text-[#64748b]">
                            <span className="flex items-center gap-1"><Ship className="w-3 h-3" /> {v.ship_type || "Unknown"}</span>
                            {v.flag && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {v.flag}</span>}
                            {v.destination && (
                              <span className="ml-auto truncate max-w-[120px]">→ {v.destination}</span>
                            )}
                          </div>
                          {v.last_seen && (
                            <div className="text-[9px] text-[#94a3b8] mt-0.5 font-mono">
                              last seen {new Date(v.last_seen).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </Panel>
              )}
            </div>

            {/* Agent integration notice */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl p-4 text-[12px]"
                style={{ background: "rgba(255,119,51,0.06)", border: "1px solid rgba(255,119,51,0.2)" }}>
                <div className="font-bold text-[#ea580c] mb-1.5 tracking-wide text-[11px]">⚡ RISK ASSESSMENT AGENT</div>
                <p className="text-[#334155] leading-relaxed">
                  This density data feeds the <strong>Risk Assessment Agent</strong> as congestion scores per
                  waypoint. High-density corridors (risk &gt; 0.7) increase the agent's composite risk and trigger
                  alternate route recommendations.
                </p>
              </div>
              <div className="rounded-xl p-4 text-[12px]"
                style={{ background: "rgba(167,139,250,0.06)", border: "1px solid rgba(167,139,250,0.2)" }}>
                <div className="font-bold mb-1.5 tracking-wide text-[11px]" style={{ color: "#a78bfa" }}>🛡 SPATIAL COMPLIANCE AGENT</div>
                <p className="text-[#334155] leading-relaxed">
                  Zone-level vessel counts from AISdb power the <strong>Spatial Compliance Agent</strong> to flag
                  EEZ and MPA congestion, helping captains avoid heavily trafficked protected areas.
                </p>
              </div>
            </div>
          </>
        )}

        {/* Empty state */}
        {!density && !loading && (
          <div className="flex flex-col items-center justify-center rounded-xl py-16"
            style={{ background: "#ffffff", border: "1px dashed #e2e8f0" }}>
            <Ship className="w-12 h-12 mb-3" style={{ color: "#cbd5e1" }} />
            <p className="text-[#64748b] text-[13px] mb-1">Select a preset or enter a bounding box and click Fetch AIS Data</p>
            <p className="text-[11px] text-[#94a3b8]">Data sourced from AISdb (SQLite / TimescaleDB backend)</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default TrafficDensity;
