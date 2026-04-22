import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Gauge,
  Globe,
  MapPinned,
  ShieldAlert,
  Sparkles,
  TimerReset,
  Waves,
  Wind,
} from "lucide-react";
import type { ShipmentAnalysisRequest } from "@/components/dashboard/ShipmentInputPanel";
import type { RouteData } from "@/pages/Dashboard";

interface PredictiveDelayDashboardProps {
  loading: boolean;
  request: ShipmentAnalysisRequest | null;
  route: RouteData | null;
}

type RiskLevel = "LOW" | "MEDIUM" | "HIGH";

interface RecommendationItem {
  action: string;
  impact: "High" | "Medium";
}

interface IntelligenceSignal {
  label: string;
  value: string;
  tone: "neutral" | "amber" | "red";
}

interface RiskCategoryScore {
  label: string;
  score: number | null;
  note: string;
}

const clamp = (value: number, min = 0, max = 100) => Math.min(Math.max(value, min), max);
const EPSILON_HOURS = 0.05;
const MIN_DISPLAYABLE_ETA_HOURS = 0.1;
const RISK_SIGNAL_KEYWORDS = [
  "delay", "delayed", "disruption", "disrupted", "congestion", "blocked", "blockade",
  "storm", "cyclone", "typhoon", "hurricane", "tsunami", "earthquake", "hazard",
  "risk", "warning", "port", "berth", "canal", "hormuz", "suez", "piracy",
  "collision", "grounding", "spill", "strike", "ceasefire", "troop", "shipping",
  "maritime", "vessel", "freight", "logistics",
];
const NOISY_ALERT_PATTERNS = [
  "interviewing for",
  "what questions",
  "what kind of questions",
  "prepare for",
  "logistics role",
  "certification at",
  "certification",
  "approved gmdss",
  "himt",
  "fees for asia supplier payments",
  "swift fees",
  "supplier payments",
  "stuck package",
  "package in",
  "course",
  "training",
];
const INTERNAL_WARNING_PATTERNS = [
  "cii warning",
  "no path found conforming to depth constraints",
  "no safe path found matching constraints",
  "route generation aborted",
  "graph route unavailable",
  "cia corridor fallback rejected",
  "lane fallback unavailable",
  "engaging graph-search safety fallback",
  "crosses land under strict sea-only validation",
  "using cia corridor-lane fallback",
  "primary shipping-lane routing failed",
  "fallback routing failed",
];

const toTitleCase = (value: string) =>
  value
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());

const hasPositiveHours = (value?: number | null) =>
  value != null && !Number.isNaN(value) && value > EPSILON_HOURS;

const hasDisplayableEtaHours = (value?: number | null) =>
  value != null && !Number.isNaN(value) && value >= MIN_DISPLAYABLE_ETA_HOURS;

const getPrimaryEtaHours = (route: RouteData | null) => {
  if (!route) return null;
  if (hasPositiveHours(route.time)) return route.time as number;
  if (hasPositiveHours(route.eta_forecast?.expected_hours)) return route.eta_forecast?.expected_hours ?? null;
  return null;
};

const getWorstCaseEtaHours = (route: RouteData | null) => {
  if (!route) return null;
  if (hasPositiveHours(route.eta_forecast?.worst_case_hours)) return route.eta_forecast?.worst_case_hours ?? null;
  const primary = getPrimaryEtaHours(route);
  if (primary != null && hasPositiveHours(route.eta_forecast?.uncertainty_hours)) {
    return primary + (route.eta_forecast?.uncertainty_hours ?? 0);
  }
  return null;
};

const normalizeText = (value: string) => value.replace(/[^\w\s]/g, " ").toLowerCase();

const isRelevantRiskText = (value?: string | null) => {
  if (!value?.trim()) return false;
  const normalized = normalizeText(value);
  if (NOISY_ALERT_PATTERNS.some((pattern) => normalized.includes(pattern))) return false;
  return RISK_SIGNAL_KEYWORDS.some((keyword) => normalized.includes(keyword));
};

const cleanWarningText = (value: string) =>
  value
    .replace(/[^\x20-\x7E]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const isDisplayableWarning = (value?: string | null) => {
  if (!value?.trim()) return false;
  const normalized = normalizeText(value);
  if (INTERNAL_WARNING_PATTERNS.some((pattern) => normalized.includes(pattern))) return false;
  if (normalized.includes("ecological exposure index")) {
    const match = normalized.match(/(\d+(?:\.\d+)?)/);
    if (match && Number(match[1]) < 0.3) return false;
  }
  return true;
};

const getNewsRelevanceScore = (
  item: RouteData["news"] extends Array<infer T> ? T : never,
  category: "political" | "logistics"
) => item?.relevance_scores?.[category] ?? 0;

const hasNewsTag = (
  item: RouteData["news"] extends Array<infer T> ? T : never,
  tag: "political" | "logistics"
) =>
  item?.relevance_tags?.includes(tag) ||
  (tag === "political" ? item?.is_political_relevant : item?.is_logistics_relevant) ||
  getNewsRelevanceScore(item, tag) >= 20;

const formatHours = (hours?: number | null) => {
  if (hours == null || Number.isNaN(hours)) return "—";
  if (hours < 24) return `${hours.toFixed(1)} hrs`;
  const days = Math.floor(hours / 24);
  const remainder = Math.round(hours % 24);
  return `${days}d ${remainder}h`;
};

const formatPercent = (value?: number | null) => {
  if (value == null || Number.isNaN(value)) return "—";
  return `${Math.round(value)}%`;
};

const resolveDelayProbability = (request: ShipmentAnalysisRequest | null, route: RouteData | null) => {
  if (!request || !route) return null;

  const etaBudgetHours = request.etaDays * 24;
  const best = route.eta_forecast?.best_case_hours;
  const worst = getWorstCaseEtaHours(route);

  if (hasPositiveHours(best) && hasPositiveHours(worst)) {
    const bestCase = best as number;
    const worstCase = worst as number;

    if (etaBudgetHours <= bestCase) return 100;
    if (etaBudgetHours >= worstCase) return 0;

    const range = worstCase - bestCase;
    if (range <= 0) return etaBudgetHours < worstCase ? 100 : 0;

    return clamp(((worstCase - etaBudgetHours) / range) * 100);
  }

  if (route.risk_score?.composite_score != null) {
    const composite = route.risk_score.composite_score;
    return clamp(composite <= 1 ? composite * 100 : composite);
  }

  const primaryEta = getPrimaryEtaHours(route);
  if (primaryEta != null) {
    return clamp((primaryEta / etaBudgetHours) * 100);
  }

  return null;
};

const resolveRiskLevel = (route: RouteData | null, probability: number | null): RiskLevel => {
  const riskFromApi = route?.risk_score?.risk_level?.toUpperCase();
  const routeFailure = route?.warnings?.some((warning) => {
    const normalized = warning.toLowerCase();
    return normalized.includes("no safe path") || normalized.includes("route generation aborted");
  });

  let derived: RiskLevel = "MEDIUM";
  if (probability != null) {
    if (probability >= 67) derived = "HIGH";
    else if (probability >= 34) derived = "MEDIUM";
    else derived = "LOW";
  }

  if (routeFailure) derived = "HIGH";

  if (riskFromApi === "HIGH" || derived === "HIGH") return "HIGH";
  if (riskFromApi === "MEDIUM" || derived === "MEDIUM") return "MEDIUM";
  return "LOW";
};

const riskTone = {
  HIGH: {
    badge: "bg-red-500/15 text-red-700 border-red-200",
    ring: "from-red-600/15 via-white to-red-100/70",
    accent: "text-red-700",
  },
  MEDIUM: {
    badge: "bg-amber-500/15 text-amber-700 border-amber-200",
    ring: "from-amber-500/15 via-white to-amber-100/70",
    accent: "text-amber-700",
  },
  LOW: {
    badge: "bg-emerald-500/15 text-emerald-700 border-emerald-200",
    ring: "from-emerald-500/15 via-white to-emerald-100/70",
    accent: "text-emerald-700",
  },
};

const buildRiskFactors = (route: RouteData | null) => {
  if (!route) return [];

  const factors = new Set<string>();

  route.warnings?.forEach((warning) => {
    const cleaned = cleanWarningText(warning);
    if (cleaned && isDisplayableWarning(cleaned)) factors.add(cleaned);
  });

  route.traffic_forecast?.chokepoint_exposures?.forEach((exposure) => {
    const label = exposure.chokepoint || "Chokepoint";
    if (exposure.congestion_factor != null) {
      factors.add(`${label} congestion factor ${exposure.congestion_factor.toFixed(2)}`);
    }
    exposure.known_risk_factors?.forEach((item) => {
      if (item?.trim()) factors.add(`${label}: ${item.trim()}`);
    });
  });

  if (route.traffic_forecast?.port_approach?.estimated_wait_hours != null) {
    const port = route.traffic_forecast.port_approach.port || route.arrival;
    factors.add(
      `${port} port approach wait is estimated at ${route.traffic_forecast.port_approach.estimated_wait_hours.toFixed(1)} hours`
    );
  }

  if (route.weather?.current_weather?.windspeed != null) {
    factors.add(`Destination wind speed is ${route.weather.current_weather.windspeed.toFixed(1)} km/h`);
  }

  if (route.environmental_assessment?.spill_exposure != null) {
    if (route.environmental_assessment.spill_exposure >= 0.3) {
      factors.add(`Ecological exposure index is ${route.environmental_assessment.spill_exposure.toFixed(2)}`);
    }
  }

  route.sentiment?.risk_alerts?.forEach((alert) => {
    if (isRelevantRiskText(alert.title)) factors.add(alert.title.trim());
  });

  return Array.from(factors).slice(0, 8);
};

const buildRecommendations = (route: RouteData | null): RecommendationItem[] => {
  if (!route) return [];

  const recommendations = new Map<string, RecommendationItem>();

  const addRecommendation = (action?: string | null, impact: RecommendationItem["impact"] = "Medium") => {
    if (!action?.trim()) return;
    recommendations.set(action.trim(), { action: action.trim(), impact });
  };

  addRecommendation(route.traffic_forecast?.port_approach?.recommendation, "High");
  addRecommendation(route.environmental_assessment?.recommendation, "Medium");

  if (route.speed_guidance?.eco_speed_knots != null) {
    addRecommendation(`Consider eco-speed at ${route.speed_guidance.eco_speed_knots.toFixed(1)} knots to reduce downstream risk`, "Medium");
  }

  if (route.speed_guidance?.recommended_speed_knots != null) {
    addRecommendation(`Maintain ${route.speed_guidance.recommended_speed_knots.toFixed(1)} knots as the recommended bridge speed`, "High");
  }

  if (route.agentAnalysis?.master_directive?.recommendation) {
    addRecommendation(String(route.agentAnalysis.master_directive.recommendation), "High");
  }

  return Array.from(recommendations.values());
};

const buildIntelligenceSignals = (route: RouteData | null): IntelligenceSignal[] => {
  if (!route) return [];

  const signals: IntelligenceSignal[] = [];
  const severeNews = (route.news || []).filter((item) => {
    const risk = (item.risk_level || "").toLowerCase();
    return (risk === "high" || risk === "elevated" || risk === "medium") && hasNewsTag(item, "logistics");
  });
  const riskAlerts = route.sentiment?.risk_alerts || [];
  const openEvents = route.events || [];
  const chokepoints = route.traffic_forecast?.chokepoint_exposures || [];

  signals.push({
    label: "Logistics disruptions",
    value: severeNews.length > 0 ? `${severeNews.length} tracked` : "No major disruption headlines",
    tone: severeNews.length > 2 ? "red" : severeNews.length > 0 ? "amber" : "neutral",
  });
  signals.push({
    label: "Market sentiment",
    value: route.sentiment?.overall_sentiment
      ? toTitleCase(route.sentiment.overall_sentiment)
      : "No sentiment signal",
    tone: route.sentiment?.overall_sentiment === "negative" ? "amber" : "neutral",
  });
  signals.push({
    label: "Political / social alerts",
    value: riskAlerts.length > 0 ? `${riskAlerts.length} relevant alerts` : "No relevant alerts",
    tone: riskAlerts.length > 0 ? "amber" : "neutral",
  });
  signals.push({
    label: "Natural hazard watch",
    value: openEvents.length > 0 ? `${openEvents.length} active events` : "No active hazards",
    tone: openEvents.length > 3 ? "red" : openEvents.length > 0 ? "amber" : "neutral",
  });
  signals.push({
    label: "Chokepoint exposure",
    value: chokepoints.length > 0 ? `${chokepoints.length} corridor checks` : "No corridor bottlenecks",
    tone: chokepoints.length > 0 ? "amber" : "neutral",
  });

  return signals;
};

const buildIntelligenceHighlights = (route: RouteData | null) => {
  if (!route) return [];

  const highlights = new Set<string>();

  (route.news || []).forEach((item) => {
    const risk = (item.risk_level || "").toLowerCase();
    const title = item.title || item.headline || "";
    if (title && (risk === "high" || risk === "elevated" || risk === "medium")) {
      highlights.add(title.trim());
    }
  });

  (route.sentiment?.risk_alerts || []).forEach((alert) => {
    if (isRelevantRiskText(alert.title)) {
      highlights.add(alert.title.trim());
    }
  });

  route.traffic_forecast?.chokepoint_exposures?.forEach((exposure) => {
    if (exposure.chokepoint && exposure.risk_level) {
      highlights.add(`${exposure.chokepoint}: ${toTitleCase(exposure.risk_level)} congestion risk`);
    }
  });

  return Array.from(highlights).slice(0, 4);
};

const toPercentScore = (value: number) => Math.round(clamp(value * 100));

const buildRiskCategoryScores = (route: RouteData | null): RiskCategoryScore[] => {
  if (!route) {
    return [];
  }

  const primaryEta = getPrimaryEtaHours(route);
  const worstEta = getWorstCaseEtaHours(route);
  const severeNews = (route.news || []).filter((item) => {
    const risk = (item.risk_level || "").toLowerCase();
    return (risk === "high" || risk === "elevated" || risk === "medium") && hasNewsTag(item, "logistics");
  });
  const politicalNews = (route.news || []).filter((item) => hasNewsTag(item, "political"));
  const politicalAlerts = (route.sentiment?.risk_alerts || []).filter((alert) => isRelevantRiskText(alert.title));
  const activeEvents = route.events || [];
  const chokepoints = route.traffic_forecast?.chokepoint_exposures || [];

  const scheduleScore =
    primaryEta != null && worstEta != null
      ? toPercentScore(Math.min(1, Math.max(0, (worstEta - primaryEta) / Math.max(worstEta, 1))))
      : route.traffic_forecast?.port_approach?.estimated_wait_hours != null
        ? Math.min(100, Math.round(route.traffic_forecast.port_approach.estimated_wait_hours * 10))
        : null;

  const politicalScore =
    politicalAlerts.length > 0 || politicalNews.length > 0
      ? Math.min(
          100,
          politicalAlerts.length * 18 +
            politicalNews.reduce((sum, item) => sum + Math.max(10, Math.round(getNewsRelevanceScore(item, "political") / 2)), 0)
        )
      : route.sentiment?.overall_sentiment === "negative"
        ? 40
        : route.sentiment?.overall_sentiment
          ? 10
          : null;

  const logisticsScore =
    severeNews.length > 0 || chokepoints.length > 0 || route.traffic_forecast?.port_approach?.estimated_wait_hours != null
      ? Math.min(
          100,
          severeNews.length * 15 +
            chokepoints.length * 20 +
            Math.round(route.traffic_forecast?.port_approach?.estimated_wait_hours || 0) * 5
        )
      : null;

  const hazardScore =
    activeEvents.length > 0
      ? Math.min(100, activeEvents.length * 15)
      : route.earthquakes && route.earthquakes.length > 0
        ? Math.min(100, route.earthquakes.length * 10)
        : null;

  return [
    {
      label: "Schedule",
      score: scheduleScore,
      note:
        primaryEta != null
          ? `ETA ${formatHours(primaryEta)}`
          : "Live ETA unavailable",
    },
    {
      label: "Political",
      score: politicalScore,
      note:
        politicalAlerts.length > 0 || politicalNews.length > 0
          ? `${politicalAlerts.length} social alerts, ${politicalNews.length} political headlines`
          : route.sentiment?.overall_sentiment
            ? `Sentiment ${toTitleCase(route.sentiment.overall_sentiment)}`
            : "No political/social signal",
    },
    {
      label: "Logistics",
      score: logisticsScore,
      note:
        severeNews.length > 0 || chokepoints.length > 0
          ? `${severeNews.length} disruption items, ${chokepoints.length} chokepoints`
          : "No logistics disruption signal",
    },
    {
      label: "Hazard",
      score: hazardScore,
      note:
        activeEvents.length > 0
          ? `${activeEvents.length} active hazard events`
          : route.earthquakes && route.earthquakes.length > 0
            ? `${route.earthquakes.length} earthquake signals`
            : "No hazard signal",
    },
  ];
};

const buildExplanation = (request: ShipmentAnalysisRequest | null, route: RouteData | null, probability: number | null, riskLevel: RiskLevel) => {
  if (!request || !route) return "";

  const primaryEta = getPrimaryEtaHours(route);
  const worstEta = getWorstCaseEtaHours(route);
  const routeFailure = route.warnings?.some((warning) => {
    const normalized = warning.toLowerCase();
    return normalized.includes("no safe path") || normalized.includes("route generation aborted");
  });

  const statements = [
    `This voyage is projected against a target ETA of ${request.etaDays} day${request.etaDays === 1 ? "" : "s"} into ${request.destination}.`,
  ];

  if (primaryEta != null) {
    statements.push(`The route engine expects ${primaryEta.toFixed(1)} hours${worstEta != null ? `, with a worst case of ${worstEta.toFixed(1)} hours.` : "."}`);
  }

  if (probability != null) {
    statements.push(`That translates to a ${Math.round(probability)}% delay probability and a ${riskLevel.toLowerCase()} operational risk profile.`);
  }

  if (routeFailure) {
    statements.push("The primary safe routing pass failed hard constraints, so fallback logic was used and the result should be treated as advisory rather than execution-ready.");
  } else if (route.tradeoff_analysis && !route.tradeoff_analysis.includes("ETA: 0.0h")) {
    statements.push(route.tradeoff_analysis);
  } else if (route.route_rationale) {
    statements.push(route.route_rationale);
  }

  return statements.join(" ");
};

const buildSimulationRows = (request: ShipmentAnalysisRequest | null, route: RouteData | null) => {
  if (!request || !route) return [];

  const rows: Array<{ scenario: string; delayHours: number | null; etaHours: number | null }> = [];
  const targetHours = request.etaDays * 24;

  const primaryEta = getPrimaryEtaHours(route);
  if (hasDisplayableEtaHours(primaryEta)) {
    rows.push({
      scenario: "Optimized route",
      etaHours: primaryEta as number,
      delayHours: (primaryEta as number) - targetHours,
    });
  }

  if (
    route.simulatorData?.navigation?.eta_days != null &&
    hasDisplayableEtaHours(Number(route.simulatorData.navigation.eta_days) * 24)
  ) {
    const simHours = Number(route.simulatorData.navigation.eta_days) * 24;
    rows.push({
      scenario: "Digital twin forecast",
      etaHours: simHours,
      delayHours: simHours - targetHours,
    });
  }

  route.variants?.forEach((variant) => {
    if (hasDisplayableEtaHours(variant.time)) {
      rows.push({
        scenario: variant.label || toTitleCase(variant.id),
        etaHours: variant.time as number,
        delayHours: (variant.time as number) - targetHours,
      });
    }
  });

  const unique = new Map<string, { scenario: string; delayHours: number | null; etaHours: number | null }>();
  rows.forEach((row) => unique.set(row.scenario, row));
  return Array.from(unique.values()).slice(0, 4);
};

const RouteOverviewCard = ({ route }: { route: RouteData | null }) => {
  if (!route) return null;

  return (
    <section className="rounded-[28px] border border-cyan-100 bg-[linear-gradient(135deg,rgba(236,254,255,0.96),rgba(255,255,255,0.98),rgba(255,247,237,0.95))] p-5 shadow-[0_20px_60px_-40px_rgba(8,145,178,0.35)]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-cyan-700">
            <MapPinned className="h-3.5 w-3.5" />
            Route Display
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-slate-900">
            <span className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold shadow-sm">
              {route.departure}
            </span>
            <span className="text-cyan-600">
              <ArrowRight className="h-4 w-4" />
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold shadow-sm">
              {route.arrival}
            </span>
          </div>
        </div>
        <div className="grid gap-2 text-right sm:text-left">
          <p className="text-[11px] uppercase tracking-[0.18em] text-slate-400">Selected corridor</p>
          <p className="text-base font-bold text-slate-900">{route.departure} to {route.arrival}</p>
        </div>
      </div>
    </section>
  );
};

const SectionCard = ({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) => (
  <section className="rounded-[24px] border border-slate-200 bg-white/96 p-5 shadow-[0_20px_60px_-40px_rgba(15,23,42,0.35)]">
    <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-700">{icon}</span>
      {title}
    </div>
    {children}
  </section>
);

const DelayPredictionCard = ({ probability, riskLevel, route }: { probability: number | null; riskLevel: RiskLevel; route: RouteData | null }) => {
  const tone = riskTone[riskLevel];

  return (
    <section className={`rounded-[28px] border border-slate-200 bg-[linear-gradient(135deg,rgba(255,255,255,0.98),rgba(248,250,252,0.96))] p-6 shadow-[0_30px_80px_-42px_rgba(15,23,42,0.42)]`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-slate-500">Delay Prediction Card</p>
          <h2 className="mt-2 font-heading text-2xl font-bold text-slate-950">Decision Summary</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">
            Live route optimization, ETA forecast, and simulation data are combined here to estimate shipment delay exposure.
          </p>
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-[0.22em] ${tone.badge}`}>
          {riskLevel} Risk
        </span>
      </div>

      <div className={`mt-6 grid gap-4 rounded-[24px] bg-gradient-to-br p-5 ${tone.ring} md:grid-cols-[1.3fr,1fr]`}>
        <div className="rounded-[22px] border border-white/70 bg-white/90 p-5">
          <p className="text-sm font-medium text-slate-500">Delay Probability</p>
          <div className="mt-3 flex items-end gap-3">
            <span className={`font-heading text-6xl font-black tracking-tight ${tone.accent}`}>
              {probability == null ? "—" : Math.round(probability)}
            </span>
            <span className="pb-2 text-lg font-semibold text-slate-500">%</span>
          </div>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Expected transit: {formatHours(getPrimaryEtaHours(route))}.
            {" "}
            Worst case: {formatHours(getWorstCaseEtaHours(route))}.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1">
          <div className="rounded-[22px] border border-white/70 bg-white/85 p-4">
            <p className="text-[11px] uppercase tracking-[0.18em] text-slate-400">Confidence</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{formatPercent(route?.eta_forecast?.confidence_pct)}</p>
          </div>
          <div className="rounded-[22px] border border-white/70 bg-white/85 p-4">
            <p className="text-[11px] uppercase tracking-[0.18em] text-slate-400">Composite Risk</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {route?.risk_score?.composite_score == null
                ? "—"
                : route.risk_score.composite_score <= 1
                  ? route.risk_score.composite_score.toFixed(2)
                  : clamp(route.risk_score.composite_score).toFixed(0)}
            </p>
          </div>
          <div className="rounded-[22px] border border-white/70 bg-white/85 p-4">
            <p className="text-[11px] uppercase tracking-[0.18em] text-slate-400">Port Wait</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {route?.traffic_forecast?.port_approach?.estimated_wait_hours != null
                ? `${route.traffic_forecast.port_approach.estimated_wait_hours.toFixed(1)} h`
                : "—"}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

const RiskFactorsList = ({ factors }: { factors: string[] }) => (
  <SectionCard title="Risk Factors" icon={<AlertTriangle className="h-4 w-4" />}>
    {factors.length === 0 ? (
      <p className="text-sm text-slate-500">Risk factors will appear here once the live route analysis returns.</p>
    ) : (
      <ul className="space-y-3">
        {factors.map((factor) => (
          <li key={factor} className="flex items-start gap-3 rounded-2xl border border-amber-100 bg-amber-50/70 p-3 text-sm leading-6 text-slate-700">
            <span className="mt-1 text-amber-600">⚠️</span>
            <span>{factor}</span>
          </li>
        ))}
      </ul>
    )}
  </SectionCard>
);

const signalToneClasses: Record<IntelligenceSignal["tone"], string> = {
  neutral: "border-slate-200 bg-slate-50/80 text-slate-700",
  amber: "border-amber-200 bg-amber-50/80 text-amber-800",
  red: "border-red-200 bg-red-50/80 text-red-800",
};

const scoreTone = (score: number | null) => {
  if (score == null) return "bg-slate-200";
  if (score >= 70) return "bg-red-500";
  if (score >= 40) return "bg-amber-500";
  return "bg-emerald-500";
};

const SupplyChainRiskBrief = ({ route }: { route: RouteData | null }) => {
  const signals = buildIntelligenceSignals(route);
  const highlights = buildIntelligenceHighlights(route);
  const categories = buildRiskCategoryScores(route);

  return (
    <SectionCard title="Supply Chain Risk Brief" icon={<Globe className="h-4 w-4" />}>
      <p className="mb-4 text-sm leading-6 text-slate-600">
        This is a lightweight integration of external risk intelligence into the current dashboard. It summarizes
        logistics, geopolitical, and hazard signals using your existing live feeds without adding Azure-specific dependencies.
      </p>
      <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {categories.map((category) => (
          <div key={category.label} className="rounded-2xl border border-slate-200 bg-white/85 p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">{category.label}</p>
              <span className="text-sm font-bold text-slate-900">
                {category.score == null ? "—" : `${category.score}%`}
              </span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all ${scoreTone(category.score)}`}
                style={{ width: `${category.score ?? 0}%` }}
              />
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-500">{category.note}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {signals.map((signal) => (
          <div key={signal.label} className={`rounded-2xl border p-4 ${signalToneClasses[signal.tone]}`}>
            <p className="text-[11px] uppercase tracking-[0.18em] opacity-70">{signal.label}</p>
            <p className="mt-2 text-sm font-semibold">{signal.value}</p>
          </div>
        ))}
      </div>
      <div className="mt-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">Current highlights</p>
        {highlights.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No high-signal external risk highlights are active for this route.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {highlights.map((item) => (
              <li key={item} className="rounded-2xl border border-slate-200 bg-white/80 p-3 text-sm leading-6 text-slate-700">
                {item}
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionCard>
  );
};

const RecommendedActions = ({ actions }: { actions: RecommendationItem[] }) => (
  <SectionCard title="Recommended Actions" icon={<Sparkles className="h-4 w-4" />}>
    {actions.length === 0 ? (
      <p className="text-sm text-slate-500">Recommendations are waiting on live optimization and agent outputs.</p>
    ) : (
      <div className="space-y-3">
        {actions.map((item) => (
          <div key={item.action} className="rounded-2xl border border-cyan-100 bg-cyan-50/70 p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-medium leading-6 text-slate-800">🚀 {item.action}</p>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${item.impact === "High" ? "bg-slate-900 text-white" : "bg-white text-slate-700 border border-slate-200"}`}>
                Impact: {item.impact}
              </span>
            </div>
          </div>
        ))}
      </div>
    )}
  </SectionCard>
);

const ExplanationBox = ({ text }: { text: string }) => (
  <SectionCard title="Explanation" icon={<ShieldAlert className="h-4 w-4" />}>
    <p className="text-sm leading-7 text-slate-700">{text || "The live explanation will appear here after analysis completes."}</p>
  </SectionCard>
);

const SimulationPanel = ({ rows }: { rows: Array<{ scenario: string; delayHours: number | null; etaHours: number | null }> }) => (
  <SectionCard title="Simulation" icon={<TimerReset className="h-4 w-4" />}>
    {rows.length === 0 ? (
      <p className="text-sm text-slate-500">Scenario simulation data is not available yet.</p>
    ) : (
      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.scenario} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">{row.scenario}</p>
              <p className="mt-1 text-xs text-slate-500">Projected ETA: {formatHours(row.etaHours)}</p>
            </div>
            <div className={`text-right text-sm font-semibold ${row.delayHours != null && row.delayHours > 0 ? "text-red-700" : "text-emerald-700"}`}>
              {row.delayHours == null ? "—" : `${Math.abs(row.delayHours).toFixed(1)} hrs ${row.delayHours > 0 ? "late" : "buffer"}`}
            </div>
          </div>
        ))}
      </div>
    )}
  </SectionCard>
);

const OperationalSignals = ({ route }: { route: RouteData | null }) => {
  const destinationWind = route?.weather?.current_weather?.windspeed;
  const environmentalGrade = route?.environmental_grade ?? route?.environmental_assessment?.environmental_grade;
  const chokepoints = route?.traffic_forecast?.chokepoint_exposures ?? [];
  const recommendedSpeed = route?.speed_guidance?.recommended_speed_knots;

  const cards = [
    {
      label: "Destination Wind",
      icon: <Wind className="h-3.5 w-3.5" />,
      value: destinationWind != null ? `${destinationWind.toFixed(1)} km/h` : "Pending feed",
      note: destinationWind != null ? "Live arrival weather snapshot" : "Weather service has not returned a destination snapshot yet",
    },
    {
      label: "Environmental Grade",
      icon: <Waves className="h-3.5 w-3.5" />,
      value: environmentalGrade ?? "Pending assessment",
      note: environmentalGrade ? "Current voyage efficiency and compliance grade" : "Environmental model is still evaluating this corridor",
    },
    {
      label: "Chokepoints",
      icon: <Globe className="h-3.5 w-3.5" />,
      value: chokepoints.length > 0 ? `${chokepoints.length}` : "Clear",
      note: chokepoints.length > 0 ? "Constrained corridors under active watch" : "No chokepoint bottlenecks detected on this route",
    },
    {
      label: "Recommended Speed",
      icon: <ArrowRight className="h-3.5 w-3.5" />,
      value: recommendedSpeed != null ? `${recommendedSpeed.toFixed(1)} kts` : "Pending guidance",
      note: recommendedSpeed != null ? "Bridge speed target from the optimizer" : "Speed guidance will appear after route optimization finishes",
    },
  ];

  return (
    <SectionCard title="Operational Signals" icon={<Gauge className="h-4 w-4" />}>
      <div className="grid gap-3 md:grid-cols-2">
        {cards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-slate-400">
              {card.icon}
              {card.label}
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{card.value}</p>
            <p className="mt-2 text-xs leading-5 text-slate-500">{card.note}</p>
          </div>
        ))}
      </div>
    </SectionCard>
  );
};

const EmptyState = () => (
  <div className="rounded-[28px] border border-dashed border-slate-300 bg-white/80 p-8 text-center shadow-[0_20px_60px_-40px_rgba(15,23,42,0.35)]">
    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500">Predictive Delay & Risk Dashboard</p>
    <h2 className="mt-3 font-heading text-2xl font-bold text-slate-900">Run a live shipment analysis</h2>
    <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-slate-600">
      Enter shipment details on the left, then the dashboard will answer whether the shipment is likely to be delayed, why it is at risk, and what action is recommended.
    </p>
  </div>
);

const PredictiveDelayDashboard = ({ loading, request, route }: PredictiveDelayDashboardProps) => {
  if (!request && !loading) {
    return <EmptyState />;
  }

  const probability = resolveDelayProbability(request, route);
  const riskLevel = resolveRiskLevel(route, probability);
  const factors = buildRiskFactors(route);
  const recommendations = buildRecommendations(route);
  const explanation = buildExplanation(request, route, probability, riskLevel);
  const simulationRows = buildSimulationRows(request, route);

  return (
    <div className="space-y-5">
      <RouteOverviewCard route={route} />
      <DelayPredictionCard probability={probability} riskLevel={riskLevel} route={route} />
      <SupplyChainRiskBrief route={route} />
      <RiskFactorsList factors={factors} />
      <RecommendedActions actions={recommendations} />
      <ExplanationBox text={explanation} />
      <SimulationPanel rows={simulationRows} />
      <OperationalSignals route={route} />
    </div>
  );
};

export default PredictiveDelayDashboard;
