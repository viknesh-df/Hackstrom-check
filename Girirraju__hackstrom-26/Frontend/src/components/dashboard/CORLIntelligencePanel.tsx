/**
 * CORL Intelligence Panel
 * =======================
 * Visualises Conservative Offline RL routing intelligence:
 *   - CORL policy metadata (behavior support, constraint status)
 *   - Speed guidance band (min / recommended / eco / max)
 *   - Probabilistic ETA forecast with confidence intervals
 *   - Composite risk score breakdown
 *   - Traffic & chokepoint intelligence
 *   - Environmental assessment (emissions, spill risk, grade)
 */

import React, { useState } from "react";
import {
  Brain,
  Gauge,
  Clock,
  Shield,
  ShieldCheck,
  ShieldAlert,
  Leaf,
  Waves,
  Activity,
  Zap,
  TrendingDown,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Anchor,
  Globe,
  BarChart3,
  Target,
  Navigation,
  Cpu,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────

interface SpeedGuidance {
  min_speed_knots?: number;
  max_speed_knots?: number;
  recommended_speed_knots?: number;
  eco_speed_knots?: number;
}

interface ETAForecast {
  best_case_hours?: number;
  expected_hours?: number;
  worst_case_hours?: number;
  uncertainty_hours?: number;
  confidence_pct?: number;
  distance_nm?: number;
  recommended_speed_knots?: number;
}

interface RiskScore {
  composite_score?: number;
  risk_level?: string;
  components?: {
    weather_risk?: number;
    traffic_risk?: number;
    ecological_risk?: number;
    hazard_proximity_risk?: number;
  };
  traffic_congestion_factor?: number;
}

interface ChokePointExposure {
  chokepoint?: string;
  distance_nm?: number;
  eta_hours?: number;
  predicted_vessels?: number;
  congestion_factor?: number;
  risk_level?: string;
  known_risk_factors?: string[];
}

interface TrafficForecast {
  congestion_level?: string;
  max_congestion_factor?: number;
  chokepoint_exposures?: ChokePointExposure[];
  port_approach?: {
    port?: string;
    status?: string;
    estimated_wait_hours?: number;
    congestion_percentage?: number;
    recommendation?: string;
  };
}

interface EnvAssessment {
  total_fuel_mt?: number;
  total_co2_mt?: number;
  cii_grade?: string;
  eexi_status?: string;
  spill_exposure?: number;
  environmental_grade?: string;
  recommendation?: string;
}

interface CORLPolicyMeta {
  behavior_support_score?: number;
  constraint_active?: boolean;
  policy_type?: string;
  safety_envelope?: string;
  autonomous_control?: boolean;
}

interface CORLIntelligencePanelProps {
  speedGuidance?: SpeedGuidance;
  etaForecast?: ETAForecast;
  riskScore?: RiskScore;
  trafficForecast?: TrafficForecast;
  environmentalAssessment?: EnvAssessment;
  policyMetadata?: CORLPolicyMeta;
  environmentalGrade?: string;
}

// ─── Helper components ────────────────────────────────

const Section = ({
  title,
  icon,
  children,
  defaultOpen = true,
  badge,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  badge?: React.ReactNode;
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-border/40 rounded-xl overflow-hidden bg-card/30 backdrop-blur-sm">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-2 px-3 py-2.5 text-left hover:bg-muted/20 transition-colors"
      >
        {open ? (
          <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
        ) : (
          <ChevronRight className="h-3 w-3 text-muted-foreground shrink-0" />
        )}
        <span className="text-cyan-400/80">{icon}</span>
        <span className="text-xs font-heading font-semibold text-foreground flex-1">{title}</span>
        {badge}
      </button>
      {open && <div className="px-3 pb-3 border-t border-border/20">{children}</div>}
    </div>
  );
};

const Chip = ({
  label,
  color = "cyan",
}: {
  label: string;
  color?: "cyan" | "green" | "amber" | "red" | "purple";
}) => {
  const palettes = {
    cyan: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
    green: "bg-green-500/15 text-green-400 border-green-500/30",
    amber: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    red: "bg-red-500/15 text-red-400 border-red-500/30",
    purple: "bg-purple-500/15 text-purple-400 border-purple-500/30",
  };
  return (
    <span
      className={`text-[9px] px-1.5 py-0.5 rounded-full border font-bold uppercase tracking-wider ${palettes[color]}`}
    >
      {label}
    </span>
  );
};

const ScoreBar = ({
  label,
  value,
  max = 1,
  color,
}: {
  label: string;
  value: number;
  max?: number;
  color: string;
}) => {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[10px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="text-foreground font-bold">{(value * 100).toFixed(0)}%</span>
      </div>
      <div className="h-1.5 bg-muted/30 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

// ─── Grade badge ──────────────────────────────────────
const GradeBadge = ({ grade }: { grade?: string }) => {
  const configs: Record<string, { bg: string; text: string }> = {
    "A+": { bg: "from-emerald-500 to-green-500", text: "text-white" },
    A: { bg: "from-green-500 to-teal-500", text: "text-white" },
    B: { bg: "from-teal-500 to-cyan-500", text: "text-white" },
    C: { bg: "from-amber-500 to-yellow-500", text: "text-black" },
    D: { bg: "from-orange-500 to-red-500", text: "text-white" },
    E: { bg: "from-red-600 to-rose-700", text: "text-white" },
  };
  const cfg = configs[grade || "C"] || configs["C"];
  return (
    <div
      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${cfg.bg} flex items-center justify-center shadow-lg`}
    >
      <span className={`text-lg font-heading font-black ${cfg.text}`}>{grade || "?"}</span>
    </div>
  );
};

// ─── Risk Level Chip ──────────────────────────────────
const riskColor = (level?: string): "cyan" | "green" | "amber" | "red" => {
  if (level === "critical" || level === "high") return "red";
  if (level === "moderate") return "amber";
  if (level === "low" || level === "clear") return "green";
  return "cyan";
};

// ─── Main Panel ───────────────────────────────────────

const CORLIntelligencePanel: React.FC<CORLIntelligencePanelProps> = ({
  speedGuidance,
  etaForecast,
  riskScore,
  trafficForecast,
  environmentalAssessment,
  policyMetadata,
  environmentalGrade,
}) => {
  if (
    !speedGuidance &&
    !etaForecast &&
    !riskScore &&
    !trafficForecast &&
    !environmentalAssessment
  ) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-muted-foreground gap-3">
        <div className="relative">
          <Brain className="h-10 w-10 opacity-30" />
          <div className="absolute inset-0 bg-cyan-500/20 rounded-full blur-xl animate-pulse" />
        </div>
        <div className="text-center">
          <p className="text-sm font-heading font-semibold mb-1">CORL Intelligence Pending</p>
          <p className="text-[11px] text-muted-foreground/70">
            Calculate a route to activate Conservative Offline RL advisory
          </p>
        </div>
      </div>
    );
  }

  const riskLevel = riskScore?.risk_level || "unknown";
  const support = policyMetadata?.behavior_support_score ?? 0.8;
  const supportPct = Math.round(support * 100);

  return (
    <div className="space-y-3">

      {/* ── Policy Status Banner ───────────────────────────── */}
      <div className="bg-gradient-to-r from-cyan-500/10 via-blue-500/10 to-purple-500/5 border border-cyan-500/20 rounded-xl p-3">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-cyan-500/20 flex items-center justify-center">
              <Cpu className="h-3.5 w-3.5 text-cyan-400" />
            </div>
            <div>
              <p className="text-xs font-heading font-bold text-foreground">Conservative Offline RL</p>
              <p className="text-[10px] text-muted-foreground">Behavior Cloning + CQL Penalization</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-lg font-heading font-black text-cyan-400">{supportPct}%</p>
            <p className="text-[9px] text-muted-foreground">Behavior Support</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Chip label="Advisory Only" color="cyan" />
          <Chip label="No Autonomous Control" color="purple" />
          {policyMetadata?.safety_envelope === "validated" && (
            <Chip label="Safety Validated" color="green" />
          )}
          {policyMetadata?.constraint_active && <Chip label="Constraints Active" color="amber" />}
        </div>
      </div>

      {/* ── Speed Guidance ─────────────────────────────────── */}
      {speedGuidance && (
        <Section title="Speed Advisory Guidance" icon={<Gauge className="h-3.5 w-3.5" />}>
          <div className="mt-3 space-y-3">
            {/* Speed band visual */}
            <div className="relative h-8 rounded-lg overflow-hidden bg-muted/20 border border-border/30">
              {(() => {
                const lo = speedGuidance.min_speed_knots ?? 10;
                const hi = speedGuidance.max_speed_knots ?? 20;
                const rec = speedGuidance.recommended_speed_knots ?? 14;
                const eco = speedGuidance.eco_speed_knots ?? 12;
                const range = hi - lo || 1;
                const recPct = ((rec - lo) / range) * 100;
                const ecoPct = ((eco - lo) / range) * 100;
                return (
                  <>
                    <div
                      className="absolute inset-y-0 left-0 right-0 bg-gradient-to-r from-green-500/20 via-cyan-500/20 to-amber-500/20"
                      style={{ left: "0%", right: "0%" }}
                    />
                    {/* Eco marker */}
                    <div
                      className="absolute inset-y-0 w-0.5 bg-green-400"
                      style={{ left: `${ecoPct}%` }}
                    />
                    {/* Recommended marker */}
                    <div
                      className="absolute inset-y-0 w-1 bg-cyan-400 rounded-sm"
                      style={{ left: `${recPct}%` }}
                    />
                    <div className="absolute inset-0 flex items-center justify-between px-2 text-[10px] font-bold">
                      <span className="text-muted-foreground">{lo} kts</span>
                      <span className="text-cyan-300">{rec} kts rec.</span>
                      <span className="text-muted-foreground">{hi} kts</span>
                    </div>
                  </>
                );
              })()}
            </div>
            {/* Speed cards */}
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: "Eco Speed", value: speedGuidance.eco_speed_knots, color: "text-green-400", icon: <Leaf className="h-3 w-3" /> },
                { label: "Min Speed", value: speedGuidance.min_speed_knots, color: "text-amber-400", icon: <TrendingDown className="h-3 w-3" /> },
                { label: "Recommended", value: speedGuidance.recommended_speed_knots, color: "text-cyan-400", icon: <Target className="h-3 w-3" /> },
                { label: "Max Allowed", value: speedGuidance.max_speed_knots, color: "text-red-400", icon: <TrendingUp className="h-3 w-3" /> },
              ].map((s) => (
                <div
                  key={s.label}
                  className="bg-muted/20 border border-border/30 rounded-lg p-2.5"
                >
                  <div className={`flex items-center gap-1 ${s.color} mb-1`}>
                    {s.icon}
                    <span className="text-[9px] uppercase tracking-wider">{s.label}</span>
                  </div>
                  <p className={`text-base font-heading font-black ${s.color}`}>
                    {s.value?.toFixed(1) ?? "—"}{" "}
                    <span className="text-[10px] font-normal text-muted-foreground">kts</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </Section>
      )}

      {/* ── Probabilistic ETA ──────────────────────────────── */}
      {etaForecast && (
        <Section title="Probabilistic ETA Forecast" icon={<Clock className="h-3.5 w-3.5" />}>
          <div className="mt-3 space-y-3">
            {/* ETA timeline */}
            <div className="relative">
              <div className="flex items-end justify-between gap-1 h-16">
                {[
                  {
                    label: "Best Case",
                    hours: etaForecast.best_case_hours,
                    color: "bg-green-500/60",
                    textColor: "text-green-400",
                    height: "60%",
                  },
                  {
                    label: "Expected",
                    hours: etaForecast.expected_hours,
                    color: "bg-cyan-500/80",
                    textColor: "text-cyan-400",
                    height: "80%",
                  },
                  {
                    label: "Worst Case",
                    hours: etaForecast.worst_case_hours,
                    color: "bg-red-500/60",
                    textColor: "text-red-400",
                    height: "100%",
                  },
                ].map((item) => {
                  const d = Math.floor((item.hours ?? 0) / 24);
                  const h = Math.round((item.hours ?? 0) % 24);
                  const label = d > 0 ? `${d}d ${h}h` : `${h}h`;
                  return (
                    <div key={item.label} className="flex-1 flex flex-col items-center gap-1">
                      <p className={`text-[10px] font-bold ${item.textColor}`}>{label}</p>
                      <div
                        className={`w-full rounded-t-sm ${item.color}`}
                        style={{ height: item.height }}
                      />
                      <p className="text-[9px] text-muted-foreground text-center leading-tight">
                        {item.label}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
            {/* Confidence & uncertainty */}
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-muted/20 border border-border/30 rounded-lg p-2.5 text-center">
                <p className="text-lg font-heading font-black text-cyan-400">
                  {etaForecast.confidence_pct?.toFixed(0) ?? "—"}%
                </p>
                <p className="text-[9px] text-muted-foreground">Confidence</p>
              </div>
              <div className="bg-muted/20 border border-border/30 rounded-lg p-2.5 text-center">
                <p className="text-lg font-heading font-black text-amber-400">
                  ±{etaForecast.uncertainty_hours?.toFixed(1) ?? "—"}h
                </p>
                <p className="text-[9px] text-muted-foreground">Uncertainty</p>
              </div>
            </div>
            {etaForecast.distance_nm && (
              <p className="text-[10px] text-muted-foreground text-center">
                {etaForecast.distance_nm.toFixed(0)} NM at {etaForecast.recommended_speed_knots?.toFixed(1)} kts
              </p>
            )}
          </div>
        </Section>
      )}

      {/* ── Composite Risk ─────────────────────────────────── */}
      {riskScore && (
        <Section
          title="Composite Risk Assessment"
          icon={<Shield className="h-3.5 w-3.5" />}
          badge={<Chip label={riskLevel} color={riskColor(riskLevel)} />}
        >
          <div className="mt-3 space-y-3">
            {/* Overall score ring */}
            <div className="flex items-center gap-4">
              <div className="relative w-14 h-14 shrink-0">
                <svg viewBox="0 0 56 56" className="w-full h-full -rotate-90">
                  <circle
                    cx="28"
                    cy="28"
                    r="22"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="5"
                    className="text-muted/30"
                  />
                  <circle
                    cx="28"
                    cy="28"
                    r="22"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="5"
                    strokeDasharray={`${2 * Math.PI * 22}`}
                    strokeDashoffset={`${2 * Math.PI * 22 * (1 - (riskScore.composite_score ?? 0))}`}
                    strokeLinecap="round"
                    className={
                      (riskScore.composite_score ?? 0) > 0.5
                        ? "text-red-400"
                        : (riskScore.composite_score ?? 0) > 0.25
                        ? "text-amber-400"
                        : "text-green-400"
                    }
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-xs font-heading font-black text-foreground">
                    {((riskScore.composite_score ?? 0) * 100).toFixed(0)}
                  </span>
                </div>
              </div>
              <div className="flex-1 space-y-2">
                {riskScore.components &&
                  Object.entries(riskScore.components).map(([k, v]) => (
                    <ScoreBar
                      key={k}
                      label={k.replace(/_/g, " ").replace("risk", "").trim()}
                      value={v ?? 0}
                      color={
                        (v ?? 0) > 0.5 ? "bg-red-500" : (v ?? 0) > 0.25 ? "bg-amber-500" : "bg-green-500"
                      }
                    />
                  ))}
              </div>
            </div>
            {riskScore.traffic_congestion_factor != null && (
              <div className="bg-muted/10 rounded-lg p-2 border border-border/20">
                <ScoreBar
                  label="Traffic Congestion Factor"
                  value={riskScore.traffic_congestion_factor}
                  color={
                    riskScore.traffic_congestion_factor > 0.7
                      ? "bg-red-500"
                      : riskScore.traffic_congestion_factor > 0.4
                      ? "bg-amber-500"
                      : "bg-green-500"
                  }
                />
              </div>
            )}
          </div>
        </Section>
      )}

      {/* ── Traffic Forecast ───────────────────────────────── */}
      {trafficForecast && (
        <Section
          title="Traffic & Chokepoint Intelligence"
          icon={<Navigation className="h-3.5 w-3.5" />}
          badge={
            <Chip
              label={trafficForecast.congestion_level ?? "unknown"}
              color={riskColor(trafficForecast.congestion_level)}
            />
          }
        >
          <div className="mt-2 space-y-2">
            {/* Chokepoints */}
            {(trafficForecast.chokepoint_exposures?.length ?? 0) > 0 ? (
              <div className="space-y-2">
                <p className="text-[10px] text-muted-foreground font-body">
                  {trafficForecast.chokepoint_exposures?.length} chokepoint(s) on route
                </p>
                {trafficForecast.chokepoint_exposures?.slice(0, 4).map((cp, i) => (
                  <div
                    key={i}
                    className={`rounded-lg border p-2.5 ${
                      cp.risk_level === "critical" || cp.risk_level === "high"
                        ? "border-red-500/30 bg-red-500/5"
                        : cp.risk_level === "moderate"
                        ? "border-amber-500/30 bg-amber-500/5"
                        : "border-border/30 bg-muted/10"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-heading font-semibold text-foreground">
                        {cp.chokepoint}
                      </span>
                      <Chip label={cp.risk_level ?? "?"} color={riskColor(cp.risk_level)} />
                    </div>
                    <div className="flex gap-3 text-[10px] text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Globe className="h-2.5 w-2.5" />
                        {cp.distance_nm?.toFixed(0)} NM
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-2.5 w-2.5" />
                        ETA +{cp.eta_hours?.toFixed(1)}h
                      </span>
                      <span className="flex items-center gap-1">
                        <Activity className="h-2.5 w-2.5" />
                        {cp.predicted_vessels?.toFixed(0)} vessels
                      </span>
                    </div>
                    {cp.known_risk_factors && cp.known_risk_factors.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {cp.known_risk_factors.slice(0, 3).map((f) => (
                          <span
                            key={f}
                            className="text-[9px] bg-muted/30 text-muted-foreground px-1 py-0.5 rounded"
                          >
                            {f.replace(/_/g, " ")}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2 py-3 text-green-400">
                <CheckCircle2 className="h-4 w-4" />
                <span className="text-xs font-body">No major chokepoints on route corridor</span>
              </div>
            )}

            {/* Port approach */}
            {trafficForecast.port_approach && (
              <div
                className={`rounded-lg border p-2.5 ${
                  trafficForecast.port_approach.status === "congested"
                    ? "border-red-500/30 bg-red-500/5"
                    : trafficForecast.port_approach.status === "busy"
                    ? "border-amber-500/30 bg-amber-500/5"
                    : "border-border/30 bg-muted/10"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5">
                    <Anchor className="h-3 w-3 text-muted-foreground" />
                    <span className="text-[11px] font-heading font-semibold text-foreground">
                      {trafficForecast.port_approach.port || "Destination Port"}
                    </span>
                  </div>
                  <Chip
                    label={trafficForecast.port_approach.status ?? "unknown"}
                    color={riskColor(trafficForecast.port_approach.status === "clear" ? "low" : trafficForecast.port_approach.status)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  <div className="text-center">
                    <p className="text-base font-heading font-black text-amber-400">
                      ~{trafficForecast.port_approach.estimated_wait_hours?.toFixed(1)}h
                    </p>
                    <p className="text-[9px] text-muted-foreground">Est. Wait</p>
                  </div>
                  <div className="text-center">
                    <p className="text-base font-heading font-black text-foreground">
                      {trafficForecast.port_approach.congestion_percentage}%
                    </p>
                    <p className="text-[9px] text-muted-foreground">Port Load</p>
                  </div>
                </div>
                {trafficForecast.port_approach.recommendation && (
                  <p className="text-[10px] text-muted-foreground/80 mt-1.5 font-body">
                    {trafficForecast.port_approach.recommendation}
                  </p>
                )}
              </div>
            )}
          </div>
        </Section>
      )}

      {/* ── Environmental Assessment ───────────────────────── */}
      {environmentalAssessment && (
        <Section
          title="Environmental Assessment"
          icon={<Leaf className="h-3.5 w-3.5" />}
          badge={
            environmentalGrade ? (
              <span
                className={`text-[9px] px-1.5 py-0.5 rounded-full font-black border ${
                  environmentalGrade === "A+" || environmentalGrade === "A"
                    ? "bg-green-500/15 text-green-400 border-green-500/30"
                    : environmentalGrade === "B"
                    ? "bg-teal-500/15 text-teal-400 border-teal-500/30"
                    : environmentalGrade === "C"
                    ? "bg-amber-500/15 text-amber-400 border-amber-500/30"
                    : "bg-red-500/15 text-red-400 border-red-500/30"
                }`}
              >
                Grade {environmentalGrade}
              </span>
            ) : undefined
          }
        >
          <div className="mt-3 space-y-3">
            <div className="flex items-center gap-3">
              <GradeBadge grade={environmentalGrade} />
              <div className="flex-1">
                <p className="text-xs font-body text-foreground/80 leading-relaxed">
                  {environmentalAssessment.recommendation || "Environmental assessment complete."}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                {
                  label: "Total Fuel",
                  value: `${environmentalAssessment.total_fuel_mt?.toFixed(1) ?? "—"} MT`,
                  icon: <BarChart3 className="h-3 w-3" />,
                  color: "text-amber-400",
                },
                {
                  label: "CO₂ Emitted",
                  value: `${environmentalAssessment.total_co2_mt?.toFixed(1) ?? "—"} MT`,
                  icon: <Leaf className="h-3 w-3" />,
                  color: "text-emerald-400",
                },
                {
                  label: "CII Grade",
                  value: environmentalAssessment.cii_grade ?? "?",
                  icon: <Target className="h-3 w-3" />,
                  color:
                    environmentalAssessment.cii_grade === "A" || environmentalAssessment.cii_grade === "B"
                      ? "text-green-400"
                      : environmentalAssessment.cii_grade === "C"
                      ? "text-amber-400"
                      : "text-red-400",
                },
                {
                  label: "EEXI Status",
                  value:
                    environmentalAssessment.eexi_status === "compliant" ? "Compliant ✓" : "Non-compliant ✗",
                  icon:
                    environmentalAssessment.eexi_status === "compliant" ? (
                      <ShieldCheck className="h-3 w-3" />
                    ) : (
                      <ShieldAlert className="h-3 w-3" />
                    ),
                  color:
                    environmentalAssessment.eexi_status === "compliant"
                      ? "text-green-400"
                      : "text-red-400",
                },
              ].map((m) => (
                <div
                  key={m.label}
                  className="bg-muted/20 border border-border/30 rounded-lg p-2.5 space-y-1"
                >
                  <div className={`flex items-center gap-1 ${m.color}`}>
                    {m.icon}
                    <span className="text-[9px] uppercase tracking-wider">{m.label}</span>
                  </div>
                  <p className={`text-sm font-heading font-bold ${m.color}`}>{m.value}</p>
                </div>
              ))}
            </div>

            {/* Spill Exposure */}
            {environmentalAssessment.spill_exposure != null && (
              <div className="space-y-1">
                <ScoreBar
                  label="Oil Spill Exposure Index"
                  value={environmentalAssessment.spill_exposure}
                  color={
                    environmentalAssessment.spill_exposure > 0.5
                      ? "bg-red-500"
                      : environmentalAssessment.spill_exposure > 0.25
                      ? "bg-amber-500"
                      : "bg-green-500"
                  }
                />
                <p className="text-[9px] text-muted-foreground/60">
                  Probabilistic exposure — based on incident density, vessel type & ecological zones
                </p>
              </div>
            )}
          </div>
        </Section>
      )}

      {/* ── Safety Principles Footer ───────────────────────── */}
      <div className="border border-cyan-500/15 rounded-xl p-3 bg-cyan-500/5">
        <div className="flex items-center gap-2 mb-2">
          <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
          <span className="text-[10px] font-heading font-semibold text-cyan-400 uppercase tracking-wide">
            CORL Safety Principles
          </span>
        </div>
        <ul className="space-y-1">
          {[
            "Ships never serve as experimentation environments",
            "Offline training only — historical + validated data",
            "Deterministic safety constraints override AI optimization",
            "Human operator retains full navigational authority",
          ].map((p) => (
            <li key={p} className="flex items-start gap-1.5 text-[10px] text-muted-foreground font-body">
              <CheckCircle2 className="h-3 w-3 text-green-400 mt-0.5 shrink-0" />
              <span>{p}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default CORLIntelligencePanel;
