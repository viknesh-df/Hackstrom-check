import React, { useEffect, useState } from "react";
import {
  X, TrendingUp, TrendingDown, Zap, ChevronDown, ChevronUp,
  BarChart2, Cpu, Leaf, RefreshCw, AlertCircle, CheckCircle,
} from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, Legend, BarChart, Bar, Cell,
} from "recharts";
import { useRouteContext } from "@/context/RouteContext";
import intelligenceApi from "@/api/intelligence";

/* ─── Types ─────────────────────────────────────────────────────────────────── */
interface CIIYear {
  year: number;
  attained_cii: number;
  ratio: number;
  rating: string;
  co2_mt?: number;
  distance_nm?: number;
  adjusted_reference_cii?: number;
  imo_tightening_pct?: number;
  on_track?: boolean;
}

interface MLProjection {
  vessel_type: string;
  reference_cii: number;
  model: string;
  model_r2: number;
  history: CIIYear[];
  projections: CIIYear[];
  years_projected: number;
}

interface Intervention {
  id: string;
  name: string;
  category: string;
  description: string;
  capex_usd: number;
  opex_change_usd_yr: number;
  new_attained_cii: number;
  new_ratio: number;
  new_rating: string;
  co2_reduction_pct: number;
  implementation_months: number;
  achieves_target: boolean;
}

interface ReductionPlan {
  current_rating: string;
  current_ratio: number;
  current_attained_cii: number;
  target_rating: string;
  target_ratio_threshold: number;
  gap_to_target_pct: number;
  achievable: boolean;
  best_single_intervention: string | null;
  interventions: Intervention[];
}

/* ─── Helpers ────────────────────────────────────────────────────────────────── */
function ratingColor(rating: string) {
  const map: Record<string, string> = {
    A: "#00e676", B: "#76ff03", C: "#ffd740", D: "#ff6d00", E: "#ff1744",
  };
  return map[rating] ?? "#90caf9";
}

function ratingBg(rating: string) {
  const map: Record<string, string> = {
    A: "rgba(0,230,118,0.12)", B: "rgba(118,255,3,0.10)",
    C: "rgba(255,215,64,0.12)", D: "rgba(255,109,0,0.12)", E: "rgba(255,23,68,0.12)",
  };
  return map[rating] ?? "rgba(144,202,249,0.08)";
}

const USD = (v: number) =>
  v >= 1_000_000
    ? `$${(v / 1_000_000).toFixed(1)}M`
    : v >= 1000
    ? `$${(v / 1000).toFixed(0)}K`
    : `$${v.toFixed(0)}`;

/* ─── Custom chart tooltip ───────────────────────────────────────────────────── */
const ChartTip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: "#0a1628", border: "1px solid rgba(2, 132, 199, 0.2)",
      borderRadius: 8, padding: "8px 12px", fontSize: 11, color: "#c9dde8",
    }}>
      <div style={{ fontWeight: 700, marginBottom: 4 }}>{label}</div>
      {payload.map((p: any) => (
        <div key={p.dataKey} style={{ color: p.color }}>
          {p.name}: {typeof p.value === "number" ? p.value.toFixed(4) : p.value}
        </div>
      ))}
    </div>
  );
};

/* ─── Main Component ─────────────────────────────────────────────────────────── */
export default function AnalyticsPanel({ onClose }: { onClose: () => void }) {
  const { route } = useRouteContext();
  const [activeTab, setActiveTab] = useState<"cii" | "projection" | "plan">("cii");

  /* CII state */
  const [loadingCii, setLoadingCii] = useState(false);
  const [rating, setRating] = useState<string | null>(null);
  const [attainedCii, setAttainedCii] = useState<number | null>(null);
  const [requiredCii, setRequiredCii] = useState<number | null>(null);

  /* ML Projection state */
  const [loadingProj, setLoadingProj] = useState(false);
  const [projection, setProjection] = useState<MLProjection | null>(null);
  const [projError, setProjError] = useState<string | null>(null);

  /* Reduction Plan state */
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [plan, setPlan] = useState<ReductionPlan | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [expandedAction, setExpandedAction] = useState<string | null>(null);
  const [targetRating, setTargetRating] = useState<"A" | "B" | "C">("B");

  /* ── Fetch current CII ──────────────────────────────────────────────────── */
  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!route?.co2 || !route?.distance) {
        setRating(null); setAttainedCii(null); setRequiredCii(null);
        return;
      }
      setLoadingCii(true);
      try {
        const co2 = Number(route.co2) || 0;
        const distanceNm = Number(route.distance) || 0;
        const res = await intelligenceApi.getCIIRating(co2, distanceNm, 50000);
        const data = res?.data ?? res;
        if (!mounted) return;
        setRating(data?.rating ?? null);
        setAttainedCii(typeof data?.attained_cii === "number" ? data.attained_cii : null);
        setRequiredCii(typeof data?.reference_cii === "number" ? data.reference_cii : null);
      } catch { /* ignore */ } finally {
        if (mounted) setLoadingCii(false);
      }
    })();
    return () => { mounted = false; };
  }, [route]);

  /* ── Fetch ML Projection ─────────────────────────────────────────────────── */
  const fetchProjection = async () => {
    if (!route?.co2 || !route?.distance) return;
    setLoadingProj(true);
    setProjError(null);
    try {
      const res = await intelligenceApi.getMLProjection({
        co2_tonnes: Number(route.co2) || 0,
        distance_nm: Number(route.distance) || 0,
        dwt: 50000,
        vessel_type: "container",
        fuel_type: "HFO",
        years_ahead: 5,
        speed_knots: 14,
      });
      setProjection(res.data);
    } catch (e: any) {
      setProjError(e?.message ?? "Projection failed");
    } finally {
      setLoadingProj(false);
    }
  };

  /* ── Fetch Reduction Plan ────────────────────────────────────────────────── */
  const fetchPlan = async () => {
    if (!route?.co2 || !route?.distance) return;
    setLoadingPlan(true);
    setPlanError(null);
    try {
      const res = await intelligenceApi.getReductionPlan({
        co2_tonnes: Number(route.co2) || 0,
        distance_nm: Number(route.distance) || 0,
        dwt: 50000,
        vessel_type: "container",
        fuel_type: "HFO",
        current_speed_knots: 14,
        target_rating: targetRating,
      });
      setPlan(res.data);
    } catch (e: any) {
      setPlanError(e?.message ?? "Reduction plan failed");
    } finally {
      setLoadingPlan(false);
    }
  };

  /* ── Auto-fetch when switching tabs ─────────────────────────────────────── */
  useEffect(() => {
    if (activeTab === "projection" && !projection && route?.co2) fetchProjection();
    if (activeTab === "plan" && !plan && route?.co2) fetchPlan();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  /* ── Chart data for projection ───────────────────────────────────────────── */
  const chartData = projection
    ? [
        ...projection.history.map((h) => ({
          year: h.year,
          attained: h.attained_cii,
          ref: projection.reference_cii,
          type: "history",
          rating: h.rating,
        })),
        ...projection.projections.map((p) => ({
          year: p.year,
          projected: p.attained_cii,
          adjRef: p.adjusted_reference_cii,
          type: "projection",
          rating: p.rating,
        })),
      ]
    : [];

  /* ── Bar chart for interventions ─────────────────────────────────────────── */
  const interventionBars = plan?.interventions.slice(0, 6).map((i) => ({
    name: i.name.length > 22 ? i.name.slice(0, 22) + "…" : i.name,
    fullName: i.name,
    co2Reduction: i.co2_reduction_pct,
    newRatio: i.new_ratio,
    achieves: i.achieves_target,
    rating: i.new_rating,
    id: i.id,
  })) ?? [];

  const noRoute = !route?.co2;

  return (
    <div
      className="absolute bottom-20 z-[1100] right-6 w-[560px] h-[620px] rounded-2xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom-5 duration-300"
      onClick={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      style={{
        background: "linear-gradient(160deg, #060e1e 0%, #09172c 100%)",
        border: "1px solid rgba(2, 132, 199, 0.18)",
        boxShadow: "0 24px 64px rgba(0,0,0,0.7), 0 0 0 1px rgba(2, 132, 199, 0.06)",
      }}
    >
      {/* ── Header ── */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "14px 18px", borderBottom: "1px solid rgba(2, 132, 199, 0.1)",
        background: "rgba(2, 132, 199, 0.03)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Cpu size={16} style={{ color: "#0284c7" }} />
          <span style={{
            fontFamily: "'Bebas Neue','Syne',sans-serif",
            fontSize: 17, letterSpacing: 3, color: "#0f172a",
          }}>
            ANALYTICS — CII &amp; ML INTELLIGENCE
          </span>
        </div>
        <button onClick={onClose} aria-label="Close analytics"
          style={{ color: "rgba(15, 23, 42, 0.4)", cursor: "pointer", padding: 4 }}
          className="hover:text-white transition-colors">
          <X size={16} />
        </button>
      </div>

      {/* ── Tab bar ── */}
      <div style={{
        display: "flex", borderBottom: "1px solid rgba(2, 132, 199, 0.08)",
        background: "rgba(0,0,0,0.2)",
      }}>
        {([
          { id: "cii", label: "CII Rating", icon: <BarChart2 size={13} /> },
          { id: "projection", label: "ML Projection", icon: <TrendingUp size={13} /> },
          { id: "plan", label: "Reduction Planner", icon: <Leaf size={13} /> },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              flex: 1, padding: "10px 0", fontSize: 11, fontWeight: 600,
              borderBottom: activeTab === tab.id ? "2px solid #0284c7" : "2px solid transparent",
              color: activeTab === tab.id ? "#0284c7" : "rgba(15, 23, 42, 0.35)",
              background: "transparent", cursor: "pointer", letterSpacing: "0.06em",
              display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
              transition: "color 0.2s",
            }}
          >
            {tab.icon}{tab.label.toUpperCase()}
          </button>
        ))}
      </div>

      {/* ── Content ── */}
      <div style={{ height: "calc(100% - 106px)", overflowY: "auto", padding: "16px 18px" }}>

        {noRoute && (
          <div style={{
            textAlign: "center", padding: "40px 0", color: "rgba(15, 23, 42, 0.25)", fontSize: 13,
          }}>
            <BarChart2 size={36} style={{ margin: "0 auto 12px", opacity: 0.2 }} />
            No route selected.<br />
            <span style={{ fontSize: 11 }}>Calculate a route first to unlock ML analytics.</span>
          </div>
        )}

        {/* ━━━━━━━━━━━━━━━━━━ TAB: CII Rating ━━━━━━━━━━━━━━━━━━ */}
        {!noRoute && activeTab === "cii" && (
          <div>
            {loadingCii ? (
              <div style={{ color: "rgba(15, 23, 42, 0.3)", fontSize: 12 }}>Computing CII…</div>
            ) : (
              <>
                {/* Rating badge */}
                <div style={{
                  display: "flex", alignItems: "center", gap: 20, marginBottom: 20,
                  padding: "16px 18px", borderRadius: 12,
                  background: ratingBg(rating ?? ""),
                  border: `1px solid ${ratingColor(rating ?? "")}30`,
                }}>
                  <div style={{
                    width: 64, height: 64, borderRadius: "50%",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    background: ratingBg(rating ?? ""),
                    border: `2px solid ${ratingColor(rating ?? "")}`,
                    fontSize: 30, fontWeight: 900, color: ratingColor(rating ?? ""),
                    fontFamily: "'Bebas Neue', sans-serif", letterSpacing: 2,
                  }}>
                    {rating ?? "—"}
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: "rgba(15, 23, 42, 0.4)", marginBottom: 4 }}>
                      IMO CII RATING — CURRENT VOYAGE
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 700, color: "#0f172a" }}>
                      {attainedCii ? attainedCii.toFixed(4) : "—"}
                      <span style={{ fontSize: 11, color: "rgba(15, 23, 42, 0.3)", marginLeft: 6 }}>
                        gCO₂ / (DWT·nm)
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: "rgba(15, 23, 42, 0.35)", marginTop: 4 }}>
                      Reference (IMO 2023): {requiredCii ? requiredCii.toFixed(4) : "—"}
                    </div>
                  </div>
                </div>

                {/* Metric cards */}
                {[
                  {
                    label: "Ratio vs Reference",
                    value: attainedCii && requiredCii ? (attainedCii / requiredCii).toFixed(3) : "—",
                    sub: "< 0.86 = Rating A",
                    color: attainedCii && requiredCii && attainedCii / requiredCii < 0.86 ? "#00e676" : "#ffd740",
                  },
                  {
                    label: "CO₂ Intensity",
                    value: route.co2 ? `${Number(route.co2).toFixed(1)} t` : "—",
                    sub: "Voyage total",
                    color: "#0284c7",
                  },
                  {
                    label: "Route Distance",
                    value: route.distance ? `${Number(route.distance).toFixed(0)} nm` : "—",
                    sub: "Nautical miles",
                    color: "#a78bfa",
                  },
                ].map((m) => (
                  <div key={m.label} style={{
                    display: "flex", justifyContent: "space-between", alignItems: "center",
                    padding: "10px 14px", borderRadius: 8, marginBottom: 8,
                    background: "rgba(15, 23, 42, 0.03)", border: "1px solid rgba(15, 23, 42, 0.06)",
                  }}>
                    <div>
                      <div style={{ fontSize: 10, color: "rgba(15, 23, 42, 0.35)", marginBottom: 2 }}>{m.label}</div>
                      <div style={{ fontSize: 11, color: "rgba(15, 23, 42, 0.4)" }}>{m.sub}</div>
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: m.color, fontFamily: "monospace" }}>
                      {m.value}
                    </div>
                  </div>
                ))}

                <div style={{
                  marginTop: 12, padding: "10px 14px", borderRadius: 8, fontSize: 11,
                  background: "rgba(2, 132, 199, 0.05)", border: "1px solid rgba(2, 132, 199, 0.12)",
                  color: "rgba(15, 23, 42, 0.4)", lineHeight: 1.7,
                }}>
                  💡 Switch to <strong style={{ color: "#0284c7" }}>ML Projection</strong> to see AI-powered CII trajectory
                  and <strong style={{ color: "#00e676" }}>Reduction Planner</strong> for ranked decarbonization strategies.
                </div>
              </>
            )}
          </div>
        )}

        {/* ━━━━━━━━━━━━━━━━━━ TAB: ML PROJECTION ━━━━━━━━━━━━━━━━━━ */}
        {!noRoute && activeTab === "projection" && (
          <div>
            {loadingProj && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#0284c7", fontSize: 12 }}>
                <RefreshCw size={14} style={{ animation: "spin 1s linear infinite" }} />
                Running polynomial regression model…
              </div>
            )}
            {projError && !loadingProj && (
              <div style={{ color: "#ff6b6b", fontSize: 12, marginBottom: 12 }}>
                <AlertCircle size={12} style={{ display: "inline", marginRight: 4 }} />
                {projError}
                <button onClick={fetchProjection} style={{ marginLeft: 8, color: "#0284c7", cursor: "pointer", fontSize: 11 }}>
                  Retry
                </button>
              </div>
            )}
            {!projection && !loadingProj && !projError && (
              <button onClick={fetchProjection} style={{
                padding: "10px 20px", borderRadius: 8, fontSize: 12, fontWeight: 700,
                background: "rgba(2, 132, 199, 0.15)", border: "1px solid rgba(2, 132, 199, 0.3)",
                color: "#0284c7", cursor: "pointer",
              }}>
                <TrendingUp size={13} style={{ display: "inline", marginRight: 6 }} />
                Run ML Projection
              </button>
            )}

            {projection && !loadingProj && (
              <>
                {/* Model info */}
                <div style={{
                  display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap",
                }}>
                  {[
                    { label: "MODEL", value: "Poly Regression (deg 2)" },
                    { label: "R² SCORE", value: `${(projection.model_r2 * 100).toFixed(1)}%` },
                    { label: "HORIZON", value: `${projection.years_projected} yrs` },
                  ].map((b) => (
                    <div key={b.label} style={{
                      padding: "6px 12px", borderRadius: 6, fontSize: 10, fontWeight: 700,
                      background: "rgba(2, 132, 199, 0.07)", border: "1px solid rgba(2, 132, 199, 0.15)",
                      color: "#6ab4cc", letterSpacing: "0.07em",
                    }}>
                      {b.label}: <span style={{ color: "#0284c7" }}>{b.value}</span>
                    </div>
                  ))}
                  <button onClick={fetchProjection} style={{
                    padding: "6px 10px", borderRadius: 6, fontSize: 10, background: "transparent",
                    border: "1px solid rgba(15, 23, 42, 0.1)", color: "rgba(15, 23, 42, 0.3)",
                    cursor: "pointer", display: "flex", alignItems: "center", gap: 4,
                  }}>
                    <RefreshCw size={10} /> Refresh
                  </button>
                </div>

                {/* Chart */}
                <div style={{ height: 220, marginBottom: 16 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(15, 23, 42, 0.04)" />
                      <XAxis dataKey="year" tick={{ fill: "rgba(15, 23, 42, 0.3)", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "rgba(15, 23, 42, 0.3)", fontSize: 9 }} axisLine={false} tickLine={false} />
                      <Tooltip content={<ChartTip />} />
                      <Legend wrapperStyle={{ fontSize: 10, color: "rgba(15, 23, 42, 0.4)" }} />
                      <ReferenceLine y={projection.reference_cii} stroke="rgba(255,215,64,0.4)" strokeDasharray="4 4" label="" />
                      <Line dataKey="attained" name="Attained CII" stroke="#0284c7" dot={{ r: 3, fill: "#0284c7" }} strokeWidth={2} connectNulls />
                      <Line dataKey="projected" name="ML Projected" stroke="#a78bfa" strokeDasharray="5 4" dot={{ r: 3 }} strokeWidth={2} connectNulls />
                      <Line dataKey="ref" name="2023 Reference" stroke="rgba(255,215,64,0.5)" dot={false} strokeWidth={1} connectNulls />
                      <Line dataKey="adjRef" name="Tightened Ref" stroke="rgba(255,109,0,0.55)" strokeDasharray="3 3" dot={false} strokeWidth={1} connectNulls />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {/* Projection table */}
                <div style={{ fontSize: 11 }}>
                  <div style={{
                    display: "grid", gridTemplateColumns: "1fr 1.4fr 1fr 1fr 1fr",
                    color: "rgba(15, 23, 42, 0.3)", fontSize: 9, fontWeight: 700,
                    letterSpacing: "0.07em", padding: "0 6px 8px", borderBottom: "1px solid rgba(15, 23, 42, 0.06)",
                    marginBottom: 6,
                  }}>
                    <span>YEAR</span><span>ATTAINED CII</span><span>RATIO</span><span>RATING</span><span>IMO ADJ.</span>
                  </div>
                  {projection.projections.map((p) => (
                    <div key={p.year} style={{
                      display: "grid", gridTemplateColumns: "1fr 1.4fr 1fr 1fr 1fr",
                      padding: "7px 6px", borderRadius: 6, marginBottom: 2,
                      background: p.on_track ? "rgba(0,230,118,0.04)" : "rgba(255,23,68,0.04)",
                      border: `1px solid ${p.on_track ? "rgba(0,230,118,0.1)" : "rgba(255,23,68,0.1)"}`,
                    }}>
                      <span style={{ color: "#c9dde8", fontWeight: 700 }}>{p.year}</span>
                      <span style={{ color: "#0284c7", fontFamily: "monospace" }}>{p.attained_cii.toFixed(4)}</span>
                      <span style={{ color: "rgba(15, 23, 42, 0.5)", fontFamily: "monospace" }}>{p.ratio.toFixed(3)}</span>
                      <span style={{
                        fontWeight: 700, color: ratingColor(p.rating),
                        padding: "1px 6px", borderRadius: 4, background: ratingBg(p.rating),
                        display: "inline-block",
                      }}>{p.rating}</span>
                      <span style={{ color: "rgba(15, 23, 42, 0.35)", fontSize: 10 }}>
                        {p.on_track
                          ? <><CheckCircle size={9} style={{ display: "inline", color: "#00e676", marginRight: 2 }} />OK</>
                          : <><AlertCircle size={9} style={{ display: "inline", color: "#ff1744", marginRight: 2 }} />Risk</>}
                        {" "}−{p.imo_tightening_pct}%
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* ━━━━━━━━━━━━━━━━━━ TAB: REDUCTION PLANNER ━━━━━━━━━━━━━━━━━━ */}
        {!noRoute && activeTab === "plan" && (
          <div>
            {/* Controls */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
              <div style={{ fontSize: 11, color: "rgba(15, 23, 42, 0.4)" }}>Target Rating:</div>
              {(["A", "B", "C"] as const).map((r) => (
                <button key={r} onClick={() => { setTargetRating(r); setPlan(null); }}
                  style={{
                    padding: "4px 12px", borderRadius: 6, fontSize: 11, fontWeight: 700,
                    background: targetRating === r ? ratingBg(r) : "transparent",
                    border: `1px solid ${targetRating === r ? ratingColor(r) : "rgba(15, 23, 42, 0.1)"}`,
                    color: targetRating === r ? ratingColor(r) : "rgba(15, 23, 42, 0.3)",
                    cursor: "pointer", transition: "all 0.2s",
                  }}>
                  {r}
                </button>
              ))}
              <button onClick={fetchPlan} disabled={loadingPlan}
                style={{
                  padding: "4px 14px", borderRadius: 6, fontSize: 11, fontWeight: 700,
                  background: loadingPlan ? "rgba(2, 132, 199, 0.05)" : "rgba(2, 132, 199, 0.15)",
                  border: "1px solid rgba(2, 132, 199, 0.3)", color: "#0284c7",
                  cursor: loadingPlan ? "not-allowed" : "pointer",
                  display: "flex", alignItems: "center", gap: 5,
                }}>
                {loadingPlan
                  ? <><RefreshCw size={11} style={{ animation: "spin 1s linear infinite" }} /> Running…</>
                  : <><Zap size={11} /> {plan ? "Refresh" : "Generate Plan"}</>}
              </button>
            </div>

            {planError && !loadingPlan && (
              <div style={{ color: "#ff6b6b", fontSize: 12, marginBottom: 12 }}>
                <AlertCircle size={12} style={{ display: "inline", marginRight: 4 }} />{planError}
              </div>
            )}

            {plan && !loadingPlan && (
              <>
                {/* Summary header */}
                <div style={{
                  display: "flex", gap: 10, marginBottom: 14, flexWrap: "wrap",
                }}>
                  {[
                    { label: "CURRENT", value: plan.current_rating, color: ratingColor(plan.current_rating) },
                    { label: "TARGET", value: plan.target_rating, color: ratingColor(plan.target_rating) },
                    {
                      label: "GAP",
                      value: plan.gap_to_target_pct > 0 ? `+${plan.gap_to_target_pct.toFixed(1)}%` : `${plan.gap_to_target_pct.toFixed(1)}%`,
                      color: plan.gap_to_target_pct > 0 ? "#ff6d00" : "#00e676",
                    },
                    {
                      label: "STATUS",
                      value: plan.achievable ? "Achievable" : "Challenging",
                      color: plan.achievable ? "#00e676" : "#ffd740",
                    },
                  ].map((b) => (
                    <div key={b.label} style={{
                      flex: 1, minWidth: 80, padding: "8px 10px", borderRadius: 8, textAlign: "center",
                      background: "rgba(15, 23, 42, 0.03)", border: "1px solid rgba(15, 23, 42, 0.07)",
                    }}>
                      <div style={{ fontSize: 9, color: "rgba(15, 23, 42, 0.3)", letterSpacing: "0.08em", marginBottom: 4 }}>{b.label}</div>
                      <div style={{ fontSize: 16, fontWeight: 900, color: b.color, fontFamily: "monospace" }}>{b.value}</div>
                    </div>
                  ))}
                </div>

                {/* Mini bar chart */}
                <div style={{ height: 140, marginBottom: 14 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={interventionBars} margin={{ top: 4, right: 4, left: -20, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(15, 23, 42, 0.04)" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: "rgba(15, 23, 42, 0.25)", fontSize: 8 }}
                        axisLine={false} tickLine={false} angle={-25} textAnchor="end" />
                      <YAxis tick={{ fill: "rgba(15, 23, 42, 0.25)", fontSize: 9 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ background: "#0a1628", border: "1px solid #e2e8f0", fontSize: 10 }}
                        formatter={(v: number) => [`${v.toFixed(1)}%`, "CO₂ Reduction"]} />
                      <Bar dataKey="co2Reduction" name="CO₂ Reduction %" radius={[3, 3, 0, 0]}>
                        {interventionBars.map((entry, i) => (
                          <Cell key={i} fill={entry.achieves ? "#00e676" : "#0284c7"} opacity={0.8} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Intervention cards */}
                <div style={{ fontSize: 11 }}>
                  {plan.interventions.map((item) => {
                    const expanded = expandedAction === item.id;
                    return (
                      <div key={item.id} style={{
                        borderRadius: 8, marginBottom: 7, overflow: "hidden",
                        border: `1px solid ${item.achieves_target ? "rgba(0,230,118,0.2)" : "rgba(15, 23, 42, 0.07)"}`,
                        background: item.achieves_target ? "rgba(0,230,118,0.04)" : "rgba(15, 23, 42, 0.02)",
                      }}>
                        <button
                          onClick={() => setExpandedAction(expanded ? null : item.id)}
                          style={{
                            width: "100%", padding: "9px 12px", background: "transparent",
                            display: "flex", alignItems: "center", justifyContent: "space-between",
                            cursor: "pointer",
                          }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            {item.achieves_target
                              ? <CheckCircle size={12} style={{ color: "#00e676", flexShrink: 0 }} />
                              : <TrendingDown size={12} style={{ color: "#ff6d00", flexShrink: 0 }} />}
                            <span style={{ fontWeight: 700, color: "#c9dde8" }}>{item.name}</span>
                            <span style={{
                              fontSize: 9, padding: "2px 6px", borderRadius: 4,
                              background: "rgba(2, 132, 199, 0.1)", color: "#6ab4cc", letterSpacing: "0.05em",
                            }}>{item.category}</span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <span style={{
                              fontWeight: 900, fontSize: 13, color: ratingColor(item.new_rating),
                              fontFamily: "monospace",
                            }}>{item.new_rating}</span>
                            <span style={{ color: "#00e676", fontSize: 11 }}>
                              −{item.co2_reduction_pct.toFixed(1)}%
                            </span>
                            {expanded ? <ChevronUp size={12} style={{ color: "rgba(15, 23, 42, 0.3)" }} />
                              : <ChevronDown size={12} style={{ color: "rgba(15, 23, 42, 0.3)" }} />}
                          </div>
                        </button>
                        {expanded && (
                          <div style={{
                            padding: "0 12px 12px", borderTop: "1px solid rgba(15, 23, 42, 0.05)",
                            display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10,
                          }}>
                            <div style={{ gridColumn: "1/-1", color: "rgba(15, 23, 42, 0.4)", fontSize: 11, paddingTop: 8, lineHeight: 1.6 }}>
                              {item.description}
                            </div>
                            {[
                              { label: "CapEx", value: item.capex_usd === 0 ? "No cost" : USD(item.capex_usd), color: "#ffd740" },
                              { label: "Annual OpEx Δ", value: USD(item.opex_change_usd_yr), color: item.opex_change_usd_yr < 0 ? "#00e676" : "#ff6d00" },
                              { label: "New CII", value: item.new_attained_cii.toFixed(4), color: "#0284c7" },
                              { label: "Implementation", value: item.implementation_months === 0 ? "Immediate" : `${item.implementation_months} months`, color: "#a78bfa" },
                            ].map((f) => (
                              <div key={f.label} style={{
                                padding: "6px 10px", borderRadius: 6,
                                background: "rgba(15, 23, 42, 0.03)", border: "1px solid rgba(15, 23, 42, 0.06)",
                              }}>
                                <div style={{ fontSize: 9, color: "rgba(15, 23, 42, 0.3)", marginBottom: 3, letterSpacing: "0.06em" }}>{f.label}</div>
                                <div style={{ fontSize: 12, fontWeight: 700, color: f.color, fontFamily: "monospace" }}>{f.value}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {!plan && !loadingPlan && !planError && (
              <div style={{ color: "rgba(15, 23, 42, 0.2)", fontSize: 12, textAlign: "center", paddingTop: 40 }}>
                <Leaf size={32} style={{ margin: "0 auto 12px", opacity: 0.2 }} />
                Select a target rating and click <strong style={{ color: "#0284c7" }}>Generate Plan</strong> to get
                AI-ranked decarbonization strategies.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
