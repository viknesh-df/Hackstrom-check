import React, { useState, useCallback, useRef, useEffect, useMemo } from "react";
import {
  AlertTriangle,
  Upload, RefreshCw, Zap,
  X, ChevronRight, Activity, BarChart3,
} from "lucide-react";

import {
  LineChart, Line, BarChart, Bar, ScatterChart, Scatter, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
  ReferenceLine,
} from "recharts";

// ─── Types ────────────────────────────────────────────────────────────────────
interface ParsedRow {
  timestamp?: string;
  speed?: number;
  rpm?: number;
  fuelHfo?: number;
  fuelMgo?: number;
  event?: string;
  [key: string]: any;
}

interface ColumnMap {
  timestamp: string;
  speed: string;
  rpm: string;
  fuelHfo: string;
  fuelMgo: string;
  event: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────
// Navigation delegated to shared AppNav component

const FIELD_DEFS = [
  { key: "timestamp", label: "Timestamp",    required: true },
  { key: "speed",     label: "Speed (kts)",  required: true },
  { key: "rpm",       label: "RPM",          required: true },
  { key: "fuelHfo",   label: "Fuel HFO (MT)",required: false },
  { key: "fuelMgo",   label: "Fuel MGO (MT)",required: false },
  { key: "event",     label: "Event Type",   required: false },
] as const;

const EVENT_COLORS: Record<string, string> = {
  NOON:           "#2d9cdb",
  OTHER:          "#6b7a8d",
  EOSP:           "#f0a500",
  SOSP:           "#e05a5a",
  ALL_CLEAR:      "#0ff4c6",
  ALL_FAST:       "#27e06e",
  DROP_ANCHOR:    "#9b59b6",
  ANCHOR_AWEIGH:  "#e67e22",
  NOON_DRIFTING:  "#4a6a8a",
};

// ─── Sample data generator ────────────────────────────────────────────────────
function generateSampleData(): ParsedRow[] {
  const events = ["NOON","NOON","NOON","EOSP","SOSP","ALL_CLEAR","ANCHOR_AWEIGH","NOON_DRIFTING"];
  return Array.from({ length: 300 }, (_, i) => {
    const d = new Date(2025, 6, 24);
    d.setHours(d.getHours() + i * 6);
    const rpm = Math.round(50 + Math.random() * 30 + Math.sin(i / 15) * 10);
    const speed = parseFloat((rpm * 0.18 + (Math.random() - 0.5) * 1.5).toFixed(1));
    return {
      timestamp: d.toISOString().split("T")[0],
      speed,
      rpm,
      fuelHfo: parseFloat((Math.random() * 22 + 2).toFixed(2)),
      fuelMgo: parseFloat((Math.random() * 5 + 0.5).toFixed(2)),
      event: events[Math.floor(Math.random() * events.length)],
    };
  });
}

// ─── Auto-detect column names ────────────────────────────────────────────────
function autoDetect(columns: string[]): ColumnMap {
  const patterns: Record<keyof ColumnMap, RegExp[]> = {
    timestamp: [/date/i, /time/i, /datetime/i, /timestamp/i, /dt/i],
    speed:     [/speed/i, /stw/i, /sog/i, /knot/i, /kts/i, /vel/i],
    rpm:       [/rpm/i, /rev/i, /rotation/i, /engine.*speed/i, /shaft/i],
    fuelHfo:   [/hfo/i, /heavy/i],
    fuelMgo:   [/mgo/i, /marine.*gas/i, /distillate/i],
    event:     [/event/i, /type/i, /status/i, /mode/i],
  };
  const map: any = {};
  (Object.keys(patterns) as (keyof ColumnMap)[]).forEach(field => {
    const pats = patterns[field];
    const col = columns.find(c => pats.some(p => p.test(c)));
    map[field] = col ?? "__none__";
  });
  return map;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function avg(arr: number[]): number {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}
function histogram(arr: number[], binSize: number): { bin: string; count: number }[] {
  if (!arr.length) return [];
  const mn = Math.floor(Math.min(...arr) / binSize) * binSize;
  const mx = Math.ceil(Math.max(...arr) / binSize) * binSize;
  const bins = [];
  for (let b = mn; b < mx; b += binSize) {
    bins.push({ bin: `${b}-${b + binSize}`, count: arr.filter(v => v >= b && v < b + binSize).length });
  }
  return bins;
}

// Chart tooltip style
const TOOLTIP_STYLE = {
  contentStyle: { background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "8px", fontSize: "12px" },
  labelStyle: { color: "#64748b" },
  itemStyle: { color: "#334155" },
};

// ─── Sub-components ───────────────────────────────────────────────────────────
const UTCClock: React.FC = () => {
  const [time, setTime] = useState("");
  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setTime(`${String(d.getUTCHours()).padStart(2,"0")}:${String(d.getUTCMinutes()).padStart(2,"0")}:${String(d.getUTCSeconds()).padStart(2,"0")} UTC`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="el-clock">{time}</span>;
};

const KPICard: React.FC<{ label: string; value: string | number; unit: string; sub?: string; accent?: string }> =
  ({ label, value, unit, sub, accent = "#0ff4c6" }) => (
  <div className="el-kpi-card" style={{ "--kpi-accent": accent } as any}>
    <div className="el-kpi-label">{label}</div>
    <div className="el-kpi-val">{value}</div>
    <div className="el-kpi-unit" style={{ color: accent }}>{unit}</div>
    {sub && <div className="el-kpi-sub">{sub}</div>}
  </div>
);

// ─── Main Component ───────────────────────────────────────────────────────────
const EngineLog: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState("Analytics");
  const [isDragOver, setIsDragOver] = useState(false);
  const [isDemoData, setIsDemoData] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  // Raw + mapped data
  const [rawData, setRawData]       = useState<Record<string, any>[]>([]);
  const [rawCols, setRawCols]       = useState<string[]>([]);
  const [colMap, setColMap]         = useState<ColumnMap | null>(null);
  const [pendingMap, setPendingMap] = useState<ColumnMap | null>(null);
  const [parsedData, setParsedData] = useState<ParsedRow[]>([]);
  const [filtered, setFiltered]     = useState<ParsedRow[]>([]);

  // Filters
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo,   setDateTo]   = useState("");
  const [minSpeed, setMinSpeed] = useState("");

  // ── Parse row using column map ────────────────────────────────────────────
  const applyColMap = useCallback((rows: Record<string, any>[], map: ColumnMap): ParsedRow[] =>
    rows.map(r => ({
      timestamp: map.timestamp !== "__none__" ? r[map.timestamp] : undefined,
      speed:     map.speed     !== "__none__" ? parseFloat(r[map.speed])   || undefined : undefined,
      rpm:       map.rpm       !== "__none__" ? parseFloat(r[map.rpm])     || undefined : undefined,
      fuelHfo:   map.fuelHfo   !== "__none__" ? parseFloat(r[map.fuelHfo]) || undefined : undefined,
      fuelMgo:   map.fuelMgo   !== "__none__" ? parseFloat(r[map.fuelMgo]) || undefined : undefined,
      event:     map.event     !== "__none__" ? String(r[map.event] ?? "").toUpperCase() : undefined,
    })),
  []);

  // ── File parsing ─────────────────────────────────────────────────────────────
  const handleFile = useCallback(async (file: File) => {
    setParseError(null);
    const ext = file.name.split(".").pop()?.toLowerCase();

    if (ext === "json") {
      try {
        const text = await file.text();
        const json = JSON.parse(text);
        const rows = Array.isArray(json) ? json : (json.data ?? []);
        if (!rows.length) { setParseError("JSON file contains no records."); return; }
        const cols = Object.keys(rows[0]);
        setRawData(rows);
        setRawCols(cols);
        setPendingMap(autoDetect(cols));
        setActiveTab("Mapper");
      } catch { setParseError("Invalid JSON file."); }
    } else {
      // CSV via PapaParse (loaded dynamically from CDN or use the npm package we'll import)
      try {
        const text = await file.text();
        // Simple CSV parser (PapaParse not in package.json, do manual split)
        const lines = text.trim().split(/\r?\n/);
        if (lines.length < 2) { setParseError("CSV has no data rows."); return; }
        const headers = lines[0].split(",").map(h => h.trim().replace(/^"|"$/g, ""));
        const rows = lines.slice(1).map(line => {
          const vals = line.split(",").map(v => v.trim().replace(/^"|"$/g, ""));
          return Object.fromEntries(headers.map((h, i) => [h, vals[i] ?? ""]));
        }).filter(r => Object.values(r).some(v => v !== ""));
        if (!rows.length) { setParseError("CSV contains no data rows."); return; }
        setRawData(rows);
        setRawCols(headers);
        setPendingMap(autoDetect(headers));
        setActiveTab("Mapper");
      } catch { setParseError("Failed to parse CSV file."); }
    }
  }, []);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = "";
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  // ── Apply mapping ─────────────────────────────────────────────────────────
  const applyMapping = () => {
    if (!pendingMap || !rawData.length) return;
    if (pendingMap.speed === "__none__" || pendingMap.rpm === "__none__") {
      setParseError("Speed and RPM columns are required.");
      return;
    }
    const rows = applyColMap(rawData, pendingMap);
    setColMap(pendingMap);
    setParsedData(rows);
    setFiltered(rows);
    setIsDemoData(false);
    setActiveTab("Analytics");
  };

  // ── Load sample data ──────────────────────────────────────────────────────
  const loadSample = () => {
    const rows = generateSampleData();
    setParsedData(rows);
    setFiltered(rows);
    setIsDemoData(true);
    setParseError(null);
    setRawData([]);
    setColMap(null);
    setPendingMap(null);
    setActiveTab("Analytics");
  };

  // ── Filters ───────────────────────────────────────────────────────────────
  const applyFilters = () => {
    let f = [...parsedData];
    if (dateFrom) f = f.filter(r => (r.timestamp ?? "") >= dateFrom);
    if (dateTo)   f = f.filter(r => (r.timestamp ?? "") <= dateTo);
    const ms = parseFloat(minSpeed);
    if (!isNaN(ms)) f = f.filter(r => (r.speed ?? 0) >= ms);
    setFiltered(f);
  };

  const resetFilters = () => {
    setDateFrom(""); setDateTo(""); setMinSpeed("");
    setFiltered([...parsedData]);
  };

  // ── Derived chart data ────────────────────────────────────────────────────
  const hasData = filtered.length > 0;

  const fuelData = useMemo(() => {
    // Downsample to 60 points
    const step = Math.max(1, Math.ceil(filtered.length / 60));
    return filtered.filter((_, i) => i % step === 0).map(r => ({
      date:    r.timestamp ?? "",
      hfo:     r.fuelHfo ?? 0,
      mgo:     r.fuelMgo ?? 0,
    }));
  }, [filtered]);

  const speedData = useMemo(() => {
    const step = Math.max(1, Math.ceil(filtered.length / 80));
    return filtered.filter((_, i) => i % step === 0).map(r => ({
      date:  r.timestamp ?? "",
      speed: r.speed ?? 0,
    }));
  }, [filtered]);

  const rpmHist = useMemo(() =>
    histogram(filtered.map(r => r.rpm!).filter(Boolean), 10),
  [filtered]);

  const scatterData = useMemo(() =>
    filtered.slice(0, 500)
      .filter(r => r.speed !== undefined && r.rpm !== undefined)
      .map(r => ({ x: r.rpm!, y: r.speed! })),
  [filtered]);

  const eventData = useMemo(() => {
    const counts: Record<string, number> = {};
    filtered.forEach(r => {
      if (r.event) counts[r.event] = (counts[r.event] ?? 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({
      name, value, color: EVENT_COLORS[name] ?? "#64748b",
    }));
  }, [filtered]);

  const kpis = useMemo(() => {
    const speeds  = filtered.map(r => r.speed!).filter(Boolean);
    const rpms    = filtered.map(r => r.rpm!).filter(Boolean);
    const hfos    = filtered.map(r => r.fuelHfo!).filter(Boolean);
    const mgos    = filtered.map(r => r.fuelMgo!).filter(Boolean);
    const totalFuel = hfos.reduce((a, b) => a + b, 0) + mgos.reduce((a, b) => a + b, 0);
    const ts = filtered.map(r => r.timestamp ?? "").filter(Boolean).sort();
    return {
      entries:  filtered.length,
      dateRange: ts.length ? `${ts[0]} — ${ts[ts.length - 1]}` : "—",
      avgRpm:   Math.round(avg(rpms)) || "—",
      avgSpeed: speeds.length ? avg(speeds).toFixed(1) : "—",
      totalFuel: totalFuel ? totalFuel.toFixed(1) : "—",
    };
  }, [filtered]);

  return (
    <div className="el-page">
      {/* ── Animated BG ──────────────────────────────────────────────────── */}
      <div className="el-bg">
        <div className="el-bg-grid" />
        <div className="el-bg-radial" />
        <div className="el-bg-scan" />
      </div>

      {/* ── Navbar ──────────────────────────────────────────────── */}


      {/* ── Sub-bar ──────────────────────────────────────────────────────── */}
      <div className="el-subbar">
        {["Upload", "Mapper", "Analytics"].map(tab => (
          <button
            key={tab}
            className={`el-sub-tab ${activeTab === tab ? "active" : ""}`}
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </button>
        ))}

        {hasData && !isDemoData && (
          <div className="el-demo-badge" style={{ borderColor: "rgba(15,244,198,0.3)", color: "#0ff4c6" }}>
            {filtered.length} rows loaded
          </div>
        )}
      </div>

      <main className="el-main">
        {/* ── Error Banner ─────────────────────────────────────────────── */}
        {parseError && (
          <div className="el-error-banner">
            <AlertTriangle size={14} />
            {parseError}
            <button onClick={() => setParseError(null)} className="el-error-close" title="Dismiss error" aria-label="Dismiss error"><X size={12} /></button>
          </div>
        )}

        {/* ═══════════════════════════════════════ UPLOAD TAB */}
        {activeTab === "Upload" && (
          <div className="el-upload-wrap">
            <div
              className={`el-dropzone ${isDragOver ? "drag-over" : ""}`}
              onDragOver={e => { e.preventDefault(); setIsDragOver(true); }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={onDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="el-dropzone-icon">📂</div>
              <h2>DROP YOUR ENGINE LOG</h2>
              <p>Accepts CSV or JSON — any column schema. Auto-detection included.</p>
              <button className="el-upload-btn" onClick={e => { e.stopPropagation(); fileInputRef.current?.click(); }}>
                SELECT FILE
              </button>
              <input ref={fileInputRef} type="file" accept=".csv,.json" className="el-file-input-hidden" title="Upload engine log file" aria-label="Upload engine log file" onChange={onFileChange} />
            </div>

            <div className="el-or-divider"><span>or</span></div>

            <div className="el-sample-card">
              <div>
                <div className="el-sample-title">Simulated Fleet Data</div>
                <div className="el-sample-desc">300 entries · NOON + event logs · RPM &amp; speed · HFO &amp; MGO</div>
              </div>
              <button className="el-sample-btn" onClick={loadSample}>
                ▶ LOAD SAMPLE DATA
              </button>
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════ MAPPER TAB */}
        {activeTab === "Mapper" && (
          <div className="el-mapper-wrap">
            <div className="el-mapper-header">
              <span className="el-mapper-title">// COLUMN MAPPING</span>
              <span className="el-mapper-sub">Auto-detected from "{rawCols.length}" columns — adjust as needed</span>
            </div>
            <div className="el-mapper-grid">
              {FIELD_DEFS.map(fd => (
                <div key={fd.key} className="el-mapper-field">
                  <label>
                    {fd.label}
                    {fd.required
                      ? <span className="el-req"> *</span>
                      : <span className="el-opt"> (optional)</span>}
                  </label>
                  <select
                    value={pendingMap?.[fd.key] ?? "__none__"}
                    onChange={e => setPendingMap(p => ({ ...p!, [fd.key]: e.target.value }))}
                    className="el-mapper-select"
                    title={`Map column for ${fd.label}`}
                    aria-label={`Map column for ${fd.label}`}
                  >
                    <option value="__none__">— none —</option>
                    {rawCols.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              ))}
            </div>
            <button className="el-apply-btn" onClick={applyMapping}>
              APPLY &amp; RENDER DASHBOARD <ChevronRight size={14} />
            </button>
          </div>
        )}

        {/* ═══════════════════════════════════════ ANALYTICS TAB */}
        {activeTab === "Analytics" && (
          <>
            {!hasData ? (
              <div className="el-empty">
                <div className="flex justify-center mb-4 text-[#2a4a6a]"><Activity size={48} /></div>
                <h3>NO DATA LOADED</h3>
                <p>Upload your engine log CSV or JSON,<br />or load sample data to explore the dashboard.</p>
                <div className="el-empty-actions">
                  <button className="el-upload-btn el-upload-btn-sm" onClick={() => setActiveTab("Upload")}>
                    UPLOAD FILE
                  </button>
                  <button className="el-sample-btn" onClick={loadSample}>▶ LOAD SAMPLE</button>
                </div>
              </div>
            ) : (
              <>
                {/* KPI Row */}
                <div className="el-kpi-row">
                  <KPICard label="Total Entries"  value={kpis.entries.toLocaleString()} unit="RECORDS"     sub="Voyage log"    accent="#0ff4c6" />
                  <KPICard label="Date Range"      value={kpis.dateRange}               unit="PERIOD"       sub="Full voyage"   accent="#2d9cdb" />
                  <KPICard label="Avg RPM at Sea"  value={kpis.avgRpm}                  unit="REV / MIN"    sub="NOON entries"  accent="#f0a500" />
                  <KPICard label="Avg Speed STW"   value={kpis.avgSpeed}                unit="KNOTS"        sub="Sea passages"  accent="#0ff4c6" />
                  <KPICard label="Total Fuel"      value={kpis.totalFuel}               unit="METRIC TONS"  sub="HFO + MGO"     accent="#ff4b6e" />
                </div>

                {/* Calibration Banner */}
                <div className="el-cal-band">
                  <div>
                    <div className="el-cal-title">Vessel Calibration</div>
                    <div className="el-cal-sub">Calibrate vessel model using engine log NOON entries (speed, fuel, power)</div>
                  </div>
                  <button className="el-cal-btn">
                    <Zap size={13} />
                    Calibrate from Engine Log
                  </button>
                </div>

                {/* Filters */}
                <div className="el-filter-bar">
                  <span className="el-filter-label">DATE RANGE:</span>
                  <input type="date" className="el-filter-input" title="Filter from date" aria-label="Filter from date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
                  <span className="el-filter-label">TO</span>
                  <input type="date" className="el-filter-input" title="Filter to date" aria-label="Filter to date" value={dateTo} onChange={e => setDateTo(e.target.value)} />
                  <span className="el-filter-label">MIN SPEED:</span>
                  <input type="number" className="el-filter-input el-filter-input-narrow" placeholder="0" title="Minimum speed filter" aria-label="Minimum speed filter" value={minSpeed} onChange={e => setMinSpeed(e.target.value)} />
                  <button className="el-filter-btn" onClick={applyFilters}>FILTER</button>
                  <button className="el-filter-btn el-filter-btn-reset" onClick={resetFilters}>RESET</button>
                </div>

                {/* Charts Row 1: Speed Timeline (full width) */}
                <div className="el-chart-panel el-chart-full">
                  <div className="el-chart-header">
                    <span className="el-chart-title">// SPEED THROUGH WATER — TIMELINE</span>
                    <span className="el-badge el-badge-teal">STW / KTS</span>
                  </div>
                  <div className="el-chart-legend">
                    <span className="el-legend-dot el-dot-teal" />
                    <span>Speed STW</span>
                    <span className="el-legend-dot el-dot-amber el-dot-line" />
                    <span>Service Speed 12kts</span>
                  </div>
                  <ResponsiveContainer width="100%" height={200}>
                    <LineChart data={speedData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(226,232,240,0.9)" vertical={false} />
                      <XAxis dataKey="date" stroke="#2a4a6a" fontSize={9} tickLine={false} axisLine={false} tick={{ fontFamily: "monospace" }} />
                      <YAxis stroke="#2a4a6a" fontSize={9} tickLine={false} axisLine={false} domain={[0, 18]} tick={{ fontFamily: "monospace" }} />
                      <Tooltip {...TOOLTIP_STYLE} formatter={(v: any) => [`${Number(v).toFixed(1)} kts`, "Speed"]} />
                      <ReferenceLine y={12} stroke="#f0a500" strokeDasharray="5 4" strokeOpacity={0.5} />
                      <Line type="monotone" dataKey="speed" stroke="#0ff4c6" strokeWidth={1.5} dot={false} activeDot={{ r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {/* Charts Row 2: RPM Timeline (full width) */}
                <div className="el-chart-panel el-chart-full">
                  <div className="el-chart-header">
                    <span className="el-chart-title">// FUEL CONSUMPTION — TIMELINE</span>
                    <span className="el-badge el-badge-amber">MT / DAY</span>
                  </div>
                  <div className="el-chart-legend">
                    <span className="el-legend-dot el-dot-blue" />
                    <span>HFO</span>
                    <span className="el-legend-dot el-dot-teal" />
                    <span>MGO</span>
                  </div>
                  <ResponsiveContainer width="100%" height={200}>
                    <LineChart data={fuelData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(226,232,240,0.9)" vertical={false} />
                      <XAxis dataKey="date" stroke="#2a4a6a" fontSize={9} tickLine={false} axisLine={false} tick={{ fontFamily: "monospace" }} />
                      <YAxis stroke="#2a4a6a" fontSize={9} tickLine={false} axisLine={false} unit=" MT" tick={{ fontFamily: "monospace" }} />
                      <Tooltip {...TOOLTIP_STYLE} />
                      <Line type="monotone" dataKey="hfo" stroke="#2d9cdb" strokeWidth={1.5} dot={{ r: 2, fill: "#2d9cdb" }} activeDot={{ r: 4 }} name="HFO" />
                      <Line type="monotone" dataKey="mgo" stroke="#0ff4c6" strokeWidth={1.5} dot={{ r: 2, fill: "#0ff4c6" }} activeDot={{ r: 4 }} name="MGO" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {/* Charts Row 3: RPM Hist + Speed vs RPM scatter */}
                <div className="el-charts-half">
                  <div className="el-chart-panel">
                    <div className="el-chart-header">
                      <span className="el-chart-title">// RPM DISTRIBUTION</span>
                      <span className="el-badge el-badge-teal">HISTOGRAM</span>
                    </div>
                    <ResponsiveContainer width="100%" height={240}>
                      <BarChart data={rpmHist}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(226,232,240,0.9)" vertical={false} />
                        <XAxis dataKey="bin" stroke="#2a4a6a" fontSize={9} tickLine={false} axisLine={false} tick={{ fontFamily: "monospace" }} />
                        <YAxis stroke="#2a4a6a" fontSize={9} tickLine={false} axisLine={false} tick={{ fontFamily: "monospace" }} />
                        <Tooltip {...TOOLTIP_STYLE} cursor={{ fill: "rgba(15,244,198,0.04)" }} formatter={(v: any) => [v, "Count"]} />
                        <Bar dataKey="count" radius={[3, 3, 0, 0]}>
                          {rpmHist.map((_, i) => (
                            <Cell key={i} fill={`rgba(15,244,198,${0.2 + i * 0.08})`} stroke="#0ff4c6" strokeWidth={0.5} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="el-chart-panel">
                    <div className="el-chart-header">
                      <span className="el-chart-title">// SPEED vs RPM</span>
                      <span className="el-badge el-badge-blue">CORRELATION</span>
                    </div>
                    <ResponsiveContainer width="100%" height={240}>
                      <ScatterChart>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(226,232,240,0.9)" />
                        <XAxis dataKey="x" name="RPM" stroke="#2a4a6a" fontSize={9} tickLine={false} axisLine={false} label={{ value: "RPM", position: "insideBottom", fill: "#2a4a6a", fontSize: 9, fontFamily: "monospace" }} tick={{ fontFamily: "monospace" }} />
                        <YAxis dataKey="y" name="Speed" stroke="#2a4a6a" fontSize={9} tickLine={false} axisLine={false} label={{ value: "kts", angle: -90, position: "insideLeft", fill: "#2a4a6a", fontSize: 9, fontFamily: "monospace" }} tick={{ fontFamily: "monospace" }} />
                        <Tooltip {...TOOLTIP_STYLE} cursor={{ strokeDasharray: "3 3" }} formatter={(v: any, name: string) => [name === "x" ? `${v} RPM` : `${Number(v).toFixed(1)} kts`, name === "x" ? "RPM" : "Speed"]} />
                        <Scatter data={scatterData} fill="rgba(45,156,219,0.5)" />
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Charts Row 4: Event breakdown (donut + table) */}
                {eventData.length > 0 && (
                  <div className="el-chart-panel el-chart-full">
                    <div className="el-chart-header">
                      <span className="el-chart-title">// EVENT BREAKDOWN</span>
                      <span className="el-badge el-badge-blue">{filtered.length} TOTAL</span>
                    </div>
                    <div className="el-event-layout">
                      <div className="el-donut-wrap">
                        <ResponsiveContainer width={200} height={200}>
                          <PieChart>
                            <Pie data={eventData} cx="50%" cy="50%" innerRadius={55} outerRadius={80} paddingAngle={3} dataKey="value">
                              {eventData.map((entry, i) => (
                                <Cell key={i} fill={entry.color} stroke="#ffffff" strokeWidth={2} />
                              ))}
                            </Pie>
                            <Tooltip {...TOOLTIP_STYLE} formatter={(v: any, _: any, { payload }: any) => [`${v} (${((v / filtered.length) * 100).toFixed(1)}%)`, payload.name]} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="el-event-list">
                        {eventData.sort((a, b) => b.value - a.value).map(ev => {
                          const pct = (ev.value / filtered.length * 100);
                          return (
                            <div key={ev.name} className="el-event-row">
                              <div className="el-event-dot" style={{ background: ev.color }} />
                              <div className="el-event-name">{ev.name}</div>
                              <div className="el-event-count">{ev.value}</div>
                              <div className="el-event-bar">
                                <div className="el-event-fill" style={{ width: `${pct}%`, background: ev.color }} />{/* color is dynamic—must stay inline */}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* ═══════════════════════════════════════ PERFORMANCE TAB */}
        {activeTab === "Performance" && (
          <div className="el-empty">
            <div className="flex justify-center mb-4 text-[#2a4a6a]"><BarChart3 size={48} /></div>
            <h3>PERFORMANCE ANALYSIS</h3>
            <p>Coming soon — vessel performance curves, speed-power analysis, and hull fouling detection.</p>
          </div>
        )}
      </main>
    </div>
  );
};

export default EngineLog;
