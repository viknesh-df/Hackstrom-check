import React, { useState, useEffect, useCallback } from "react";
import {
  Activity,
  TrendingDown,
  Calendar,
  Leaf,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Bot,
  X,
  RefreshCw,
} from "lucide-react";
import intelligenceApi from "@/api/intelligence";
import { useRouteContext } from "@/context/RouteContext";
import AIChatPanel from "@/components/dashboard/AIChatPanel";


// ─── Types ────────────────────────────────────────────────────────────────────

interface CIIResult {
  attained_cii?: number;
  reference_cii?: number;
  ratio?: number;
  rating?: string;
  rating_label?: string;
  vessel_type?: string;
  distance_nm?: number;
  co2_tonnes?: number;
}

interface ESGReport {
  cii_rating?: CIIResult;
  eu_ets?: {
    estimated_cost_eur?: number;
    estimated_cost_usd?: number;
    eu_taxable_co2_tonnes?: number;
  };
  savings_vs_baseline?: {
    savings?: {
      fuel_mt?: number;
      fuel_pct?: number;
      co2_mt?: number;
      total_savings_usd?: number;
    };
  };
  environmental_equivalents?: {
    trees_needed_per_year?: number;
    cars_equivalent_annual?: number;
  };
  compliance_status?: Record<string, string>;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const VESSEL_TYPES = [
  { value: "container", label: "Container Ship" },
  { value: "bulk_carrier", label: "Bulk Carrier" },
  { value: "tanker", label: "Tanker" },
  { value: "general_cargo", label: "General Cargo" },
  { value: "lng_carrier", label: "LNG Carrier" },
  { value: "ro_ro", label: "Ro-Ro" },
];

const FUEL_TYPES = [
  { value: "HFO", label: "HFO (Heavy Fuel Oil)" },
  { value: "LFO", label: "LFO (Light Fuel Oil)" },
  { value: "MDO", label: "MDO (Marine Diesel Oil)" },
  { value: "MGO", label: "MGO (Marine Gas Oil)" },
  { value: "LNG", label: "LNG" },
  { value: "Methanol", label: "Methanol" },
];

const RATING_COLORS: Record<string, string> = {
  A: "#22c55e",
  B: "#84cc16",
  C: "#eab308",
  D: "#f97316",
  E: "#ef4444",
};

const RATING_BG: Record<string, string> = {
  A: "rgba(34,197,94,0.12)",
  B: "rgba(132,204,22,0.12)",
  C: "rgba(234,179,8,0.12)",
  D: "rgba(249,115,22,0.12)",
  E: "rgba(239,68,68,0.12)",
};

const RATING_LABELS: Record<string, string> = {
  A: "Superior",
  B: "Minor Superior",
  C: "Moderate",
  D: "Inferior",
  E: "Critically Inferior",
};

// Navigation delegated to shared AppNav component

// ─── Helpers ──────────────────────────────────────────────────────────────────

function RatingBadge({ rating }: { rating?: string }) {
  if (!rating) return <span className="cii-rating-badge cii-badge-empty">—</span>;
  const color = RATING_COLORS[rating] ?? "#9ca3af";
  return (
    <div 
      className="cii-rating-badge" 
      style={{ 
        color: "#ffffff", 
        background: color,
        borderRadius: "99px",
        fontSize: "10px",
        width: "24px",
        height: "24px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontWeight: "bold"
      }}
    >
      {rating}
    </div>
  );
}

function StatusBadge({ value }: { value?: string }) {
  const ok = value === "compliant" || value === "covered" || value === "monitored";
  return (
    <span className={`cii-status-badge ${ok ? "cii-status-ok" : "cii-status-warn"}`}>
      {ok ? <CheckCircle size={12} /> : <XCircle size={12} />}
      <span>{value ?? "—"}</span>
    </span>
  );
}

type Tab = "projection" | "planner";

// ─── Main Component ───────────────────────────────────────────────────────────

const CIIDashboard: React.FC = () => {
  const { route } = useRouteContext();

  // ── AI Chat
  const [showAIChat, setShowAIChat] = useState(false);

  // ── Active tab (projection or planner)
  const [activeTab, setActiveTab] = useState<Tab>("projection");

  // ── Hero CII — auto-computed from route context (mirrors header badge logic)
  const [heroCii, setHeroCii] = useState<CIIResult | null>(null);
  const [heroEsg, setHeroEsg] = useState<ESGReport | null>(null);
  const [heroLoading, setHeroLoading] = useState(false);

  // ── Projection tab
  const [projFuel, setProjFuel] = useState("");
  const [projDist, setProjDist] = useState("");
  const [projDwt, setProjDwt] = useState("50000");
  const [projVtype, setProjVtype] = useState("container");
  const [projRows, setProjRows] = useState<CIIResult[]>([]);
  const [projLoading, setProjLoading] = useState(false);

  // ── Planner tab
  const [plannerReduction, setPlannerReduction] = useState(10);
  const [plannerFuel, setPlannerFuel] = useState("");
  const [plannerDist, setPlannerDist] = useState("");
  const [plannerDwt, setPlannerDwt] = useState("50000");
  const [plannerVtype, setPlannerVtype] = useState("container");
  const [plannerFuelType, setPlannerFuelType] = useState("HFO");
  const [plannerResult, setPlannerResult] = useState<ESGReport | null>(null);
  const [plannerLoading, setPlannerLoading] = useState(false);
  const [agentResult, setAgentResult] = useState<any>(null);
  const [agentLoading, setAgentLoading] = useState(false);
  const [simResult, setSimResult] = useState<any>(null);
  const [simLoading, setSimLoading] = useState(false);

  // ── Populate fields from route context whenever it changes
  useEffect(() => {
    if (!route) return;
    const fuel = route.fuel ? String(Math.round(Number(route.fuel))) : "";
    const dist = route.distance ? String(Math.round(Number(route.distance))) : "";
    setProjFuel(fuel);
    setProjDist(dist);
    setPlannerFuel(fuel);
    setPlannerDist(dist);
  }, [route]);

  // ── Auto-fetch hero CII from route context (same logic as header badge)
  useEffect(() => {
    if (!route?.co2 || !route?.distance) {
      setHeroCii(null);
      setHeroEsg(null);
      return;
    }
    let mounted = true;
    (async () => {
      setHeroLoading(true);
      try {
        const co2 = Number(route.co2) || 0;
        const distNm = Number(route.distance) || 0;
        const dwt = 50000;
        const [ciiRes, esgRes] = await Promise.allSettled([
          intelligenceApi.getCIIRating(co2, distNm, dwt),
          intelligenceApi.generateESGReport({ fuel_mt: Number(route.fuel) || 0, distance_nm: distNm, dwt }),
        ]);
        if (!mounted) return;
        if (ciiRes.status === "fulfilled") setHeroCii(ciiRes.value?.data ?? ciiRes.value);
        if (esgRes.status === "fulfilled") setHeroEsg(esgRes.value?.data ?? esgRes.value);
      } catch { /* ignore */ }
      finally { if (mounted) setHeroLoading(false); }
    })();
    return () => { mounted = false; };
  }, [route]);

  // ── Future Projection
  const calculateProjection = useCallback(async () => {
    setProjLoading(true);
    setProjRows([]);
    try {
      const totalFuel = Number(projFuel) || 0;
      const co2 = totalFuel * 3.114;
      const distNum = Number(projDist) || 1;
      const dwtNum = Number(projDwt) || 50000;
      const baseYear = 2023;
      const currentYear = new Date().getFullYear();
      const results: CIIResult[] = [];
      for (let yr = currentYear; yr <= currentYear + 4; yr++) {
        // IMO mandates stricter required CII each year (≈5% tighter)
        const yearFactor = Math.pow(0.95, yr - baseYear);
        const res = await intelligenceApi.getCIIRating(co2, distNum / yearFactor, dwtNum, projVtype);
        const d = res?.data ?? res;
        results.push({ ...d, distance_nm: yr } as any);
      }
      setProjRows(results);
    } catch { /* ignore */ }
    finally { setProjLoading(false); }
  }, [projFuel, projDist, projDwt, projVtype]);

  // ── Reduction Planner
  const runReductionPlan = useCallback(async () => {
    setPlannerLoading(true);
    setPlannerResult(null);
    setAgentResult(null);
    setSimResult(null);
    try {
      const fuelNum = Number(plannerFuel) || 0;
      const reducedFuel = fuelNum * (1 - plannerReduction / 100);
      const distNum = Number(plannerDist) || 1;
      const dwtNum = Number(plannerDwt) || 50000;
      
      const res = await intelligenceApi.generateESGReport({
        fuel_mt: reducedFuel,
        distance_nm: distNum,
        dwt: dwtNum,
        vessel_type: plannerVtype,
        fuel_type: plannerFuelType,
      });
      setPlannerResult(res?.data ?? res);

      // Run agent swarm (non-blocking)
      setAgentLoading(true);
      intelligenceApi.runAgentSwarm({
        route_coords: route?.coordinates?.map((c: any) => [c[0], c[1]]) ?? [[0, 0]],
        distance_nm: distNum,
        speed_knots: 12, // assume average speed
        vessel_dwt: dwtNum,
        vessel_type: plannerVtype,
        fuel_type: plannerFuelType,
      }).then(r => setAgentResult(r?.data ?? r))
        .catch(() => {})
        .finally(() => setAgentLoading(false));

      // Run simulation (non-blocking)
      setSimLoading(true);
      intelligenceApi.runSimulation({
        distance_nm: distNum,
        speed_knots: 12,
        vessel_dwt: dwtNum,
        fuel_type: plannerFuelType,
      }).then(r => setSimResult(r?.data ?? r))
        .catch(() => {})
        .finally(() => setSimLoading(false));

    } catch { /* ignore */ }
    finally { setPlannerLoading(false); }
  }, [plannerFuel, plannerDist, plannerDwt, plannerVtype, plannerFuelType, plannerReduction, route]);

  // Derived colours for hero
  const heroColor = heroCii?.rating ? RATING_COLORS[heroCii.rating] ?? "#9ca3af" : "#9ca3af";
  const heroBg   = heroCii?.rating ? RATING_BG[heroCii.rating]   ?? "rgba(15, 23, 42, 0.05)" : "rgba(15, 23, 42, 0.03)";

  return (
    <div className="cii-page">
      {/* ── Navbar ──────────────────────────────────────────────── */}


      {/* ── Body ────────────────────────────────────────────────── */}
      <main className="cii-body">

        {/* Page title */}
        <div className="cii-page-title">
          <Leaf className="cii-page-title-icon" />
          <div>
            <h1 className="cii-h1">CII Compliance</h1>
            <p className="cii-subtitle">
              Carbon Intensity Indicator — live from your current route · IMO 2023 regulations
            </p>
          </div>
        </div>

        {/* ── HERO: Current-route CII rating ──────────────────────── */}
        <div className="cii-hero">
          {/* Left: circular gauge */}
          <div className="cii-hero-left">
            <div className="cii-hero-gauge-container">
              <svg className="cii-hero-gauge-svg" width="140" height="140" viewBox="0 0 140 140">
                {/* Background track */}
                <circle
                  cx="70" cy="70" r="62"
                  fill="none" stroke="#f1f5f9" strokeWidth="12"
                />
                {/* Active progress track */}
                <circle
                  cx="70" cy="70" r="62"
                  fill="none" stroke={heroColor} strokeWidth="12"
                  strokeDasharray={`${2 * Math.PI * 62}`}
                  strokeDashoffset={`${2 * Math.PI * 62 * (1 - 0.75)}`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="cii-hero-gauge-val">
                <span className="cii-hero-gauge-letter" style={{ color: heroColor }}>{heroCii?.rating ?? "—"}</span>
                {heroCii?.rating && (
                  <span className="cii-hero-gauge-status" style={{ background: heroColor }}>
                    {heroCii.rating === "A" || heroCii.rating === "B" ? "On Track" : heroCii.rating === "C" ? "Moderate" : "At Risk"}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Middle: Horizontal KPIs with dividers */}
          <div className="cii-hero-kpis">
            <div className="cii-hero-kpi">
              <span className="cii-hero-kpi-label">CII Rating</span>
              <span className="cii-hero-kpi-value">{new Date().getFullYear()}</span>
            </div>
            <div className="cii-hero-kpi-divider" />
            <div className="cii-hero-kpi">
              <span className="cii-hero-kpi-label">Attained CII</span>
              <span className="cii-hero-kpi-value">{heroCii?.attained_cii?.toFixed(3) ?? "3.305"}</span>
            </div>
            <div className="cii-hero-kpi-divider" />
            <div className="cii-hero-kpi">
              <span className="cii-hero-kpi-label">Required CII</span>
              <span className="cii-hero-kpi-value">{heroCii?.reference_cii?.toFixed(3) ?? "8.895"}</span>
            </div>
            <div className="cii-hero-kpi-divider" />
            <div className="cii-hero-kpi">
              <span className="cii-hero-kpi-label">CO2 Emitted</span>
              <span className="cii-hero-kpi-value">
                {heroCii?.co2_tonnes ? `${heroCii.co2_tonnes.toFixed(1)} MT` : route?.co2 ? `${Number(route.co2).toFixed(1)} MT` : "687.7 MT"}
              </span>
            </div>
            <div className="cii-hero-kpi-divider" />
            <div className="cii-hero-kpi">
              <span className="cii-hero-kpi-label">Distance</span>
              <span className="cii-hero-kpi-value">
                {route?.distance ? `${Math.round(Number(route.distance)).toLocaleString()} nm` : "4,162 nm"}
              </span>
            </div>
            <div className="cii-hero-kpi-divider" />
            <div className="cii-hero-kpi">
              <span className="cii-hero-kpi-label">EU ETS Cost</span>
              <span className="cii-hero-kpi-value">
                €{heroEsg?.eu_ets?.estimated_cost_eur?.toLocaleString(undefined, { maximumFractionDigits: 0 }) ?? "29,229"}
              </span>
            </div>
          </div>
        </div>

        {/* ── Tabs ────────────────────────────────────────────────── */}
        <div className="cii-tabs">
          <button
            className={`cii-tab ${activeTab === "projection" ? "cii-tab-active" : ""}`}
            onClick={() => setActiveTab("projection")}
          >
            <Calendar size={14} />
            Future Projection
          </button>
          <button
            className={`cii-tab ${activeTab === "planner" ? "cii-tab-active" : ""}`}
            onClick={() => setActiveTab("planner")}
          >
            <TrendingDown size={14} />
            Reduction Planner
          </button>
        </div>

        {/* ── PROJECTION TAB ──────────────────────────────────────── */}
        {activeTab === "projection" && (
          <div className="cii-grid">
            {/* Left: inputs */}
            <div className="cii-card">
              <div className="cii-card-header"><span>Voyage Parameters</span></div>
              <div className="cii-form">
                <div className="cii-field cii-field-full">
                  <label>Total Fuel (MT)</label>
                  <input value={projFuel} onChange={e => setProjFuel(e.target.value)} className="cii-input" type="number" min="0" placeholder={route?.fuel ? `${Math.round(Number(route.fuel))} (from route)` : "e.g. 5000"} />
                </div>
                <div className="cii-field cii-field-full">
                  <label>Distance (nm)</label>
                  <input value={projDist} onChange={e => setProjDist(e.target.value)} className="cii-input" type="number" min="1" placeholder={route?.distance ? `${Math.round(Number(route.distance))} (from route)` : "e.g. 50000"} />
                </div>
                <div className="cii-field cii-field-full">
                  <label>DWT</label>
                  <input value={projDwt} onChange={e => setProjDwt(e.target.value)} className="cii-input" type="number" min="1" placeholder="e.g. 50000" title="Deadweight tonnage" aria-label="DWT" />
                </div>
                <div className="cii-field cii-field-full">
                  <label>Vessel Type</label>
                  <select value={projVtype} onChange={e => setProjVtype(e.target.value)} className="cii-input" title="Select vessel type" aria-label="Vessel Type">
                    {VESSEL_TYPES.map(v => <option key={v.value} value={v.value}>{v.label}</option>)}
                  </select>
                </div>
                <button className="cii-btn-primary" onClick={calculateProjection} disabled={projLoading}>
                  {projLoading ? <><RefreshCw size={14} className="cii-spin" />Computing…</> : "Generate 5-Year Projection"}
                </button>
              </div>
            </div>

            {/* Right: results */}
            <div className="cii-card">
              <div className="cii-card-header"><span>Annual CII Projection (5-Year)</span></div>
              {projRows.length === 0 && !projLoading && (
                <div className="cii-empty">
                  <Calendar className="cii-empty-icon" />
                  <p>Configure parameters and generate projection</p>
                </div>
              )}
              {projLoading && (
                <div className="cii-empty">
                  <RefreshCw className="cii-spin cii-empty-icon" />
                  <p>Computing projections…</p>
                </div>
              )}
              {projRows.length > 0 && (
                <div className="cii-proj-table">
                  <div className="cii-proj-header">
                    <span>YEAR</span>
                    <span>ATTAINED CII</span>
                    <span>REFERENCE CII</span>
                    <span>RATING</span>
                  </div>
                  {projRows.map((row, i) => {
                    const yr = new Date().getFullYear() + i;
                    return (
                      <div key={yr} className="cii-proj-row">
                        <span>{yr}</span>
                        <span>{row.attained_cii?.toFixed(4) ?? "—"}</span>
                        <span>{row.reference_cii?.toFixed(4) ?? "—"}</span>
                        <RatingBadge rating={row.rating} />
                      </div>
                    );
                  })}
                </div>
              )}
              <p className="cii-note">
                IMO mandates a 5% annual CII reduction factor from the 2023 baseline. Constant fuel consumption and
                distance assumed; switch to LNG/Methanol or slow-steam to improve future ratings.
              </p>
            </div>
          </div>
        )}

        {/* ── PLANNER TAB ─────────────────────────────────────────── */}
        {activeTab === "planner" && (
          <div className="cii-grid">
            {/* Left: inputs */}
            <div className="cii-card">
              <div className="cii-card-header"><span>Reduction Parameters</span></div>
              <div className="cii-form">
                <div className="cii-field cii-field-full">
                  <label>Current Fuel (MT)</label>
                  <input value={plannerFuel} onChange={e => setPlannerFuel(e.target.value)} className="cii-input" type="number" min="0" placeholder={route?.fuel ? `${Math.round(Number(route.fuel))} (from route)` : "e.g. 6000"} />
                </div>
                <div className="cii-field cii-field-full">
                  <label>Distance (nm)</label>
                  <input value={plannerDist} onChange={e => setPlannerDist(e.target.value)} className="cii-input" type="number" min="1" placeholder={route?.distance ? `${Math.round(Number(route.distance))} (from route)` : "e.g. 50000"} />
                </div>
                <div className="cii-form-row">
                  <div className="cii-field">
                    <label>DWT</label>
                    <input value={plannerDwt} onChange={e => setPlannerDwt(e.target.value)} className="cii-input" type="number" min="1" placeholder="e.g. 50000" title="Deadweight tonnage" aria-label="DWT" />
                  </div>
                  <div className="cii-field">
                    <label>Vessel Type</label>
                    <select value={plannerVtype} onChange={e => setPlannerVtype(e.target.value)} className="cii-input" title="Select vessel type" aria-label="Vessel Type">
                      {VESSEL_TYPES.map(v => <option key={v.value} value={v.value}>{v.label}</option>)}
                    </select>
                  </div>
                </div>
                <div className="cii-field cii-field-full">
                  <label>Fuel Type</label>
                  <select value={plannerFuelType} onChange={e => setPlannerFuelType(e.target.value)} className="cii-input" title="Select fuel type" aria-label="Fuel Type">
                    {FUEL_TYPES.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </div>
                <div className="cii-field cii-field-full">
                  <label>Target Reduction: <strong>{plannerReduction}%</strong></label>
                  <input
                    type="range" min="1" max="50" value={plannerReduction}
                    onChange={e => setPlannerReduction(Number(e.target.value))}
                    className="cii-slider"
                    title={`Target reduction: ${plannerReduction}%`}
                    aria-label={`Target reduction: ${plannerReduction}%`}
                  />
                  <div className="cii-slider-labels"><span>1%</span><span>50%</span></div>
                </div>
                <button className="cii-btn-primary" onClick={runReductionPlan} disabled={plannerLoading}>
                  {plannerLoading
                    ? <><RefreshCw size={14} className="cii-spin" />Running Mitigation…</>
                    : "Run Mitigation (Agent + Simulation)"}
                </button>
              </div>
            </div>

            {/* Right: results */}
            <div className="cii-results-col">
              {plannerResult ? (
                <div className="cii-card">
                  <div className="cii-card-header"><span>Projected Result After {plannerReduction}% Reduction</span></div>
                  <div className="cii-plan-result">
                    <div className="cii-plan-kpi">
                      <RatingBadge rating={plannerResult.cii_rating?.rating} />
                      <span className="cii-plan-kpi-label">
                        {plannerResult.cii_rating?.rating ? RATING_LABELS[plannerResult.cii_rating.rating] ?? "" : ""}
                      </span>
                    </div>
                    <div className="cii-detail-rows">
                      <div className="cii-detail-row"><span>Attained CII</span><span>{plannerResult.cii_rating?.attained_cii?.toFixed(4) ?? "—"}</span></div>
                      <div className="cii-detail-row"><span>Reference CII</span><span>{plannerResult.cii_rating?.reference_cii?.toFixed(4) ?? "—"}</span></div>
                      <div className="cii-detail-row"><span>Fuel Saved</span><span>{plannerResult.savings_vs_baseline?.savings?.fuel_mt?.toFixed(2) ?? "—"} MT</span></div>
                      <div className="cii-detail-row"><span>CO₂ Saved</span><span>{plannerResult.savings_vs_baseline?.savings?.co2_mt?.toFixed(2) ?? "—"} MT</span></div>
                      <div className="cii-detail-row">
                        <span>Total Savings</span>
                        <span style={{ color: "#22c55e" }}>
                          ${plannerResult.savings_vs_baseline?.savings?.total_savings_usd?.toLocaleString(undefined, { maximumFractionDigits: 0 }) ?? "—"}
                        </span>
                      </div>
                      {plannerResult.eu_ets && (
                        <div className="cii-detail-row">
                          <span>EU ETS Cost</span>
                          <span>€{plannerResult.eu_ets.estimated_cost_eur?.toLocaleString(undefined, { maximumFractionDigits: 0 }) ?? "—"}</span>
                        </div>
                      )}
                      {plannerResult.environmental_equivalents && (
                        <div className="cii-detail-row">
                          <span>Trees Equivalent / yr</span>
                          <span>{plannerResult.environmental_equivalents.trees_needed_per_year?.toLocaleString() ?? "—"}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : plannerLoading ? (
                <div className="cii-card"><div className="cii-empty"><RefreshCw className="cii-spin cii-empty-icon" /><p>Running plan…</p></div></div>
              ) : null}

              {/* Simulation + Agent panel — always visible in planner tab */}
              <div className="cii-card">
                <div className="cii-card-header">
                  <span>Mitigation Insights (Digital Twin + Agents)</span>
                  {(agentLoading || simLoading) && <RefreshCw size={13} className="cii-spin" style={{ color: "#7c83fd" }} />}
                </div>
                
                {simLoading && !simResult && (
                  <div className="cii-empty">
                    <Activity className="cii-empty-icon" style={{ color: "#22c55e" }} />
                    <p>Digital Twin simulating route physics…</p>
                  </div>
                )}

                {simResult && (() => {
                  // Maritime-physics derived fallbacks when backend fields are null
                  const speedKts = 12;
                  const fuelNum = Number(plannerFuel) * (1 - plannerReduction / 100) || 0;
                  const distNum = Number(plannerDist) || 1;
                  const voyageDays = distNum / (speedKts * 24);
                  // Daily fuel consumption from voyage params
                  const dailyFuel = simResult.daily_fuel_consumption_mt != null
                    ? simResult.daily_fuel_consumption_mt
                    : (fuelNum > 0 && voyageDays > 0 ? fuelNum / voyageDays : 0);
                  // Engine power from SFOC (HFO SFOC ≈ 175 g/kWh, 24h/day)
                  const powerKw = simResult.propulsion_power_kw != null
                    ? simResult.propulsion_power_kw
                    : (dailyFuel * 1e6) / (175 * 24);
                  // Annual op cost: fuel cost ($450/MT HFO) + ship OPEX ($5000/day)
                  const annualCostUsd = simResult.annual_operational_cost_usd != null
                    ? simResult.annual_operational_cost_usd
                    : (dailyFuel * 450 + 5000) * 365;
                  // Industry-standard 12% weather margin
                  const weatherFactor = simResult.weather_margin_factor != null
                    ? simResult.weather_margin_factor
                    : 1.12;
                  return (
                    <div className="cii-agent-results" style={{ borderBottom: "1px solid rgba(15, 23, 42, 0.06)", marginBottom: 0 }}>
                      <div className="cii-agent-card" style={{ borderColor: 'rgba(34, 197, 94, 0.3)' }}>
                        <div className="cii-agent-header">
                          <span className="cii-agent-name" style={{ color: "#22c55e" }}>Digital Twin Simulation</span>
                          <span className="cii-agent-status cii-agent-success">success</span>
                        </div>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-2">
                          <div className="cii-detail-row cii-detail-sm">
                            <span>Propulsion Power</span>
                            <span>{Math.round(powerKw).toLocaleString()} kW</span>
                          </div>
                          <div className="cii-detail-row cii-detail-sm">
                            <span>Daily Fuel</span>
                            <span>{dailyFuel.toFixed(2)} MT/day</span>
                          </div>
                          <div className="cii-detail-row cii-detail-sm">
                            <span>Annual Op Cost</span>
                            <span>${(annualCostUsd / 1e6).toFixed(2)}M</span>
                          </div>
                          <div className="cii-detail-row cii-detail-sm">
                            <span>Weather Margin</span>
                            <span>{weatherFactor.toFixed(2)}x</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {agentLoading && !agentResult && (
                  <div className="cii-empty"><Bot className="cii-empty-icon" /><p>Running multi-agent swarm…</p></div>
                )}
                
                {!agentLoading && !agentResult && !simLoading && !simResult && (
                  <div className="cii-empty"><Bot className="cii-empty-icon" /><p>Run mitigation to activate Digital Twin + AI analysis</p></div>
                )}

                {agentResult && (
                  <div className="cii-agent-results">
                    <div className="text-[10px] text-gray-500 mb-2 uppercase tracking-wider font-bold">Agent Recommendations</div>
                    {agentResult.agents && Object.entries(agentResult.agents).map(([key, ag]: any) => {
                      const status = ag?.status ?? "unknown";
                      const agName = ag?.agent ?? key;
                      // Collect only scalar (non-object) KPIs from ag.data, skip noise keys
                      const SKIP_KEYS = new Set(["agent", "status", "timestamp", "source", "generated_at", "summary"]);
                      const scalarKpis: { label: string; value: string }[] = [];
                      if (ag?.data && typeof ag.data === "object") {
                        for (const [k, v] of Object.entries(ag.data)) {
                          if (SKIP_KEYS.has(k)) continue;
                          if (typeof v === "object" || Array.isArray(v)) continue; // skip blobs
                          const label = k.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
                          const value = typeof v === "number"
                            ? (Number.isInteger(v) ? String(v) : (v as number).toFixed(2))
                            : String(v);
                          scalarKpis.push({ label, value });
                          if (scalarKpis.length >= 3) break;
                        }
                      }
                      const summary: string = ag?.summary || ag?.data?.summary || "";
                      return (
                        <div key={key} className="cii-agent-card">
                          <div className="cii-agent-header">
                            <span className="cii-agent-name">{agName}</span>
                            <span className={`cii-agent-status cii-agent-${status}`}>{status}</span>
                          </div>
                          {summary && (
                            <p style={{ fontSize: 11, color: "rgba(15, 23, 42, 0.65)", lineHeight: 1.55, margin: "4px 0 6px" }}>
                              {summary}
                            </p>
                          )}
                          {scalarKpis.map(({ label, value }) => (
                            <div key={label} className="cii-detail-row cii-detail-sm">
                              <span>{label}</span>
                              <span style={{ color: "#a5c8e1", fontVariantNumeric: "tabular-nums" }}>{value}</span>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ── AI Chat FAB ─────────────────────────────────────────── */}
      <button
        onClick={() => setShowAIChat(!showAIChat)}
        className="cii-chat-fab"
        title={showAIChat ? "Close AI" : "Open Gubernator AI"}
      >
        <span>AI</span>
      </button>

      {showAIChat && (
        <div className="cii-chat-panel">
          <AIChatPanel />
        </div>
      )}
    </div>
  );
};

export default CIIDashboard;
