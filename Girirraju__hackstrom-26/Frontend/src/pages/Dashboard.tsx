import React, { useState, useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { addLeafletProtocolSupport, omProtocol } from "@openmeteo/weather-map-layer";
import ShipmentInputPanel, { type ShipmentAnalysisRequest } from "@/components/dashboard/ShipmentInputPanel";
import RouteComparisonPanel from "@/components/dashboard/RouteComparisonPanel";
import PredictiveDelayDashboard from "@/components/dashboard/PredictiveDelayDashboard";
import RouteIntelligencePanel from "@/components/dashboard/RouteIntelligencePanel";
import AgentLoader from "@/components/dashboard/AgentLoader";

import DashboardHeader from "@/components/dashboard/DashboardHeader";
import AIChatPanel from "@/components/dashboard/AIChatPanel";
import AnalyticsPanel from "@/components/dashboard/AnalyticsPanel";

import { useRouteContext } from "@/context/RouteContext";
import apiClient from "@/api/client";
import intelligenceApi from "@/api/intelligence";
import { Bot, X, Map, BarChart2 } from "lucide-react";

interface WeatherData {
  current_weather?: {
    temperature: number;
    windspeed: number;
    winddirection: number;
  };
}

interface NewsItem {
  title?: string;
  headline?: string;
  url?: string;
  source?: string;
  risk_level?: string;
  date?: string;
  source_type?: string;
  relevance_tags?: string[];
  relevance_scores?: {
    maritime?: number;
    logistics?: number;
    political?: number;
  };
  is_maritime_relevant?: boolean;
  is_logistics_relevant?: boolean;
  is_political_relevant?: boolean;
}

interface NaturalEvent {
  title: string;
}

interface EarthquakeMapData {
  magnitude?: number;
  coordinates?: {
    lat: number;
    lon: number;
    depth_km?: number;
  };
  place?: string;
  tsunami?: boolean;
  time?: string;
}

interface SentimentData {
  overall_sentiment: string;
  overall_score: number;
  sentiment_breakdown?: {
    positive: number;
    negative: number;
    neutral: number;
  };
  risk_alerts?: { title: string }[];
}

interface Waypoint {
  lat: number;
  lon: number;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface RouteData {
  departure: string;
  arrival: string;
  coordinates: [number, number][];
  distance?: number;
  fuel?: number;
  co2?: number;
  time?: number;
  warnings?: string[];
  weather?: WeatherData | null;
  news?: NewsItem[];
  events?: NaturalEvent[];
  earthquakes?: EarthquakeMapData[];
  sentiment?: SentimentData | null;
  baseline?: number;
  savings?: number;
  route_rationale?: string;
  safety_assessment?: string;
  tradeoff_analysis?: string;
  marine_regions?: Array<{ name?: string; type?: string; status?: string }>;
  tides?: { predictions?: Array<{ t: string; v: string }> };
  agentAnalysis?: Record<string, any> | null;
  simulatorData?: Record<string, any> | null;
  esgReport?: Record<string, any> | null;
  variants?: Array<{ id: string; label: string; color: string; coordinates: [number, number][]; distance?: number; fuel?: number; time?: number }>;
  selectedVariantId?: string | null;
  compareVariantIds?: string[];

  // ── CORL Architecture Fields (Sections 6–9) ──────────────────────
  corl_policy_metadata?: Record<string, any> | null;
  speed_guidance?: {
    min_speed_knots?: number;
    max_speed_knots?: number;
    recommended_speed_knots?: number;
    eco_speed_knots?: number;
  } | null;
  eta_forecast?: {
    best_case_hours?: number;
    expected_hours?: number;
    worst_case_hours?: number;
    uncertainty_hours?: number;
    confidence_pct?: number;
    distance_nm?: number;
    recommended_speed_knots?: number;
  } | null;
  risk_score?: {
    composite_score?: number;
    risk_level?: string;
    components?: Record<string, number>;
    traffic_congestion_factor?: number;
  } | null;
  environmental_assessment?: {
    total_fuel_mt?: number;
    total_co2_mt?: number;
    cii_grade?: string;
    eexi_status?: string;
    spill_exposure?: number;
    environmental_grade?: string;
    recommendation?: string;
  } | null;
  traffic_forecast?: {
    congestion_level?: string;
    max_congestion_factor?: number;
    chokepoint_exposures?: Array<{
      chokepoint?: string;
      distance_nm?: number;
      eta_hours?: number;
      predicted_vessels?: number;
      congestion_factor?: number;
      risk_level?: string;
      known_risk_factors?: string[];
    }>;
    port_approach?: {
      port?: string;
      status?: string;
      estimated_wait_hours?: number;
      congestion_percentage?: number;
      recommendation?: string;
    };
  } | null;
  environmental_grade?: string | null;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const Dashboard = () => {
  const [selectedRoute, setSelectedRoute] = useState<RouteData | null>(null);
  const [analysisRequest, setAnalysisRequest] = useState<ShipmentAnalysisRequest | null>(null);
  const [showIntelligence, setShowIntelligence] = useState(false);
  const [showAIChat, setShowAIChat] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [isCalculating, setIsCalculating] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // "intelligence" = RouteIntelligencePanel tabs, "delay" = PredictiveDelayDashboard
  const [intelligenceTab, setIntelligenceTab] = useState<"intelligence" | "delay">("intelligence");
  const mapRef = useRef<L.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  const vesselMarkerRef = useRef<L.Marker | null>(null);
  const quakeMarkersRef = useRef<L.LayerGroup | null>(null);
  const layersControlRef = useRef<L.Control.Layers | null>(null);
  const rawPolylineRef = useRef<L.Polyline | null>(null);
  const simplifiedPolylineRef = useRef<L.Polyline | null>(null);
  const velocityLayerRef = useRef<any | null>(null);
  const variantPolylinesRef = useRef<L.Polyline<any>[] | null>(null);
  const variantMarkersRef = useRef<L.Marker<any>[] | null>(null);
  const aisVesselLayerRef = useRef<L.LayerGroup | null>(null);
  const departureMarkerRef = useRef<L.Marker | null>(null);
  const arrivalMarkerRef = useRef<L.Marker | null>(null);
  const [showAisVessels, setShowAisVessels] = useState(true);
  const [aisVesselCount, setAisVesselCount] = useState(0);
  const { route: ctxRoute, setRoute: setCtxRoute } = useRouteContext();

  // ─── Alternate Route Overlay (voice-triggered, never overwrites main route) ──
  const alternatePolylineRef = useRef<L.Polyline | null>(null);
  const alternateHazardsLayerRef = useRef<L.LayerGroup | null>(null);
  const [alternateRouteInfo, setAlternateRouteInfo] = useState<{
    reasoning: string;
    hazardSummary: string;
    distanceNm: number;
    timeHours: number;
    originalDistanceNm: number;
  } | null>(null);

  // ─── Captain Voice Mode ────────────────────────────────────────────────────
  type VoicePhase = "idle" | "wake" | "listening" | "thinking" | "speaking";
  const [voicePhase, setVoicePhase] = useState<VoicePhase>("idle");
  const voicePhaseRef = useRef<VoicePhase>("idle");
  const syncVoicePhase = (p: VoicePhase) => { setVoicePhase(p); voicePhaseRef.current = p; };
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [voiceReply, setVoiceReply] = useState("");
  const recognitionRef = useRef<any>(null);
  const wakeRecognitionRef = useRef<any>(null);
  const isSpeakingRef = useRef(false);
  // Ambient wake controls (require explicit user gesture to enable in many browsers)
  const [wakeEnabled, setWakeEnabled] = useState(false);
  const wakeEnabledRef = useRef(false);  // mirror of wakeEnabled for use inside closures
  const wakeStartingRef = useRef(false);
  const commandListeningStoppedRef = useRef(false);

  /**
   * Strip everything that sounds wrong when read aloud:
   * XML/HTML tags, markdown, code blocks, bullet symbols, URLs, function-call
   * artifacts, and extra whitespace — leaving plain readable prose.
   */
  const cleanForSpeech = (raw: string): string => {
    let t = raw;
    // Remove XML / HTML tags (tool call blocks, <antml_function_calls>, etc.)
    t = t.replace(/<[^>]*>/g, " ");
    // Remove markdown code fences and inline code
    t = t.replace(/```[\s\S]*?```/g, "");
    t = t.replace(/`[^`]*`/g, "");
    // Remove markdown headings
    t = t.replace(/^#{1,6}\s+/gm, "");
    // Remove bold / italic markers
    t = t.replace(/\*{1,3}([^*]+)\*{1,3}/g, "$1");
    t = t.replace(/_{1,3}([^_]+)_{1,3}/g, "$1");
    // Remove markdown bullet / numbered list markers
    t = t.replace(/^\s*[-*•]\s+/gm, "");
    t = t.replace(/^\s*\d+\.\s+/gm, "");
    // Remove URLs
    t = t.replace(/https?:\/\/\S+/g, "");
    // Remove leftover JSON-like fragments (e.g. {"key": "value"})
    t = t.replace(/\{[^}]{0,200}\}/g, "");
    t = t.replace(/\[[^\]]{0,200}\]/g, "");
    // Collapse multiple spaces / newlines into single space
    t = t.replace(/\s{2,}/g, " ").trim();
    // Remove any standalone punctuation artifacts
    t = t.replace(/^\s*[,.:;|]+\s*/gm, "");
    return t.trim();
  };

  /** Speak a message using the browser TTS engine, then call onEnd. */
  const speak = (text: string, onEnd?: () => void) => {
    if (!window.speechSynthesis) { onEnd?.(); return; }
    window.speechSynthesis.cancel();

    const cleaned = cleanForSpeech(text);
    if (!cleaned) { onEnd?.(); return; }

    isSpeakingRef.current = true;
    const utt = new SpeechSynthesisUtterance(cleaned);
    utt.lang = "en-US";
    utt.rate = 0.88;   // slightly slower = more authoritative
    utt.pitch = 0.95;  // slightly lower = calmer, deeper
    utt.volume = 1;

    // Pick the most natural-sounding voice available
    const getVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      return (
        voices.find((v) => /Google US English/i.test(v.name)) ||
        voices.find((v) => /Google UK English Male/i.test(v.name)) ||
        voices.find((v) => /Daniel/i.test(v.name)) ||
        voices.find((v) => /Alex/i.test(v.name)) ||
        voices.find((v) => v.lang === "en-US" && !v.localService) ||
        voices.find((v) => v.lang === "en-US") ||
        voices.find((v) => v.lang.startsWith("en")) ||
        null
      );
    };

    const assignVoiceAndSpeak = () => {
      const voice = getVoice();
      if (voice) utt.voice = voice;

      utt.onend = () => { isSpeakingRef.current = false; clearInterval(keepAlive); onEnd?.(); };
      utt.onerror = () => { isSpeakingRef.current = false; clearInterval(keepAlive); onEnd?.(); };

      window.speechSynthesis.speak(utt);

      // Chrome bug workaround: speechSynthesis silently pauses on long utterances.
      // Calling resume() every 10 s keeps it alive without affecting short ones.
      const keepAlive = setInterval(() => {
        if (!window.speechSynthesis.speaking) { clearInterval(keepAlive); return; }
        window.speechSynthesis.pause();
        window.speechSynthesis.resume();
      }, 10000);
    };

    // Voices may not be loaded yet on first call — wait for them if needed
    if (window.speechSynthesis.getVoices().length > 0) {
      assignVoiceAndSpeak();
    } else {
      window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.onvoiceschanged = null;
        assignVoiceAndSpeak();
      };
    }
  };

  /**
   * Draw the voice-requested ALTERNATE route as a separate overlay.
   * The original route in ctxRoute is NEVER modified.
   *
   * The reasoning panel is shown FIRST (before map drawing) so the captain
   * always gets feedback even if the polyline drawing fails.
   */
  const applyReroute = async (
    origin: string,
    destination: string,
    vesselId: number,
    avoidAreas: any[],
    reasoning: string,
  ) => {
    // Build hazard summary from avoid_areas labels up-front
    const hazardSummary = avoidAreas.length > 0
      ? avoidAreas
          .map((a: any) => a.reason ?? "Hazard zone")
          .filter((v, i, arr) => arr.indexOf(v) === i)
          .join(", ")
      : "Reported hazard";

    // Show the reasoning panel immediately — before any async work
    setAlternateRouteInfo({
      reasoning,
      hazardSummary,
      distanceNm: 0,
      timeHours: 0,
      originalDistanceNm: ctxRoute?.distance || 0,
    });

    try {
      const res = await apiClient.post("/optimization/calculate", {
        vessel_id: vesselId,
        origin,
        destination,
        optimization_strategy: "safest",
        avoid_areas: avoidAreas.map((a: any) => ({
          lat: a.lat, lon: a.lon, radius_nm: a.radius_nm ?? 150,
        })),
      });
      const data = res.data;

      // Prefer direct waypoints; fall back to the first variant if waypoints are empty
      let wps: any[] = data.waypoints || [];
      if (wps.length === 0 && data.variants?.length > 0) {
        wps = data.variants[0].waypoints || [];
      }
      const coords: [number, number][] = wps.map((w: any) => [w.lat, w.lon]);

      // Update panel with real route stats now that we have them
      setAlternateRouteInfo({
        reasoning,
        hazardSummary,
        distanceNm: data.total_distance_nm || 0,
        timeHours: data.travel_time_hours || 0,
        originalDistanceNm: ctxRoute?.distance || 0,
      });

      // Draw polyline only if the map is ready and we have coordinates
      if (!mapRef.current || coords.length === 0) return;

      // Clear any previous alternate overlay before drawing a new one
      if (alternatePolylineRef.current) {
        try { alternatePolylineRef.current.remove(); } catch {}
        alternatePolylineRef.current = null;
      }
      if (alternateHazardsLayerRef.current) {
        try { alternateHazardsLayerRef.current.remove(); } catch {}
        alternateHazardsLayerRef.current = null;
      }

      // Draw alternate route in vivid amber dashed style
      alternatePolylineRef.current = L.polyline(coords, {
        color: "#f59e0b",
        weight: 5,
        opacity: 1,
        dashArray: "12, 6",
      }).addTo(mapRef.current);
      try { mapRef.current.fitBounds(alternatePolylineRef.current.getBounds(), { padding: [60, 60] }); } catch {}

      // Draw avoidance-zone circles into a dedicated layer group
      if (avoidAreas.length > 0) {
        const hazardLayer = L.layerGroup();
        avoidAreas.forEach((a: any) => {
          const radiusM = (a.radius_nm ?? 150) * 1852;
          L.circle([a.lat, a.lon], {
            radius: radiusM,
            color: "#ef4444",
            fillColor: "#ef4444",
            fillOpacity: 0.12,
            weight: 2,
            dashArray: "6,4",
          })
            .bindPopup(`<b><span style="color:#eab308;">⚠</span> Hazard Zone</b><br/>${a.reason ?? "Exclusion area"}`)
            .addTo(hazardLayer);
        });
        hazardLayer.addTo(mapRef.current);
        alternateHazardsLayerRef.current = hazardLayer;
      }
    } catch (e) {
      console.warn("Voice reroute map drawing failed:", e);
      // Panel already visible with reasoning — no need to do anything else
    }
  };

  /** Remove the voice-triggered alternate route overlay and hide the reasoning panel. */
  const dismissAlternateRoute = () => {
    if (alternatePolylineRef.current) {
      try { alternatePolylineRef.current.remove(); } catch {}
      alternatePolylineRef.current = null;
    }
    if (alternateHazardsLayerRef.current) {
      try { alternateHazardsLayerRef.current.remove(); } catch {}
      alternateHazardsLayerRef.current = null;
    }
    setAlternateRouteInfo(null);
  };

  /**
   * Check mic permission without opening then immediately closing a stream.
   * Uses the Permissions API when available (avoids the grab-then-release
   * race that was causing Chrome to throw "aborted" on the very next
   * SpeechRecognition.start() call).
   */
  const checkMicPermission = async (): Promise<boolean> => {
    try {
      if (navigator.permissions) {
        const status = await navigator.permissions.query({ name: "microphone" as PermissionName });
        if (status.state === "granted") return true;
        if (status.state === "denied") return false;
      }
      // "prompt" state or no Permissions API — open the stream briefly to trigger the browser prompt
      if (!navigator.mediaDevices?.getUserMedia) return false;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      return true;
    } catch (e) {
      console.warn("Mic access denied or unavailable", e);
      return false;
    }
  };

  /** Spawn a fresh SpeechRecognition instance and attach wake-word handlers. */
  const spawnWakeRecognizer = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    const wake = new SR();
    wakeRecognitionRef.current = wake;
    wake.continuous = true;
    wake.interimResults = true;
    wake.lang = "en-US";

    wake.onresult = (ev: any) => {
      const text = Array.from(ev.results)
        .map((r: any) => r[0].transcript)
        .join(" ")
        .toLowerCase();
      if (/hey\s+gubernator|gubernator\s+wake/i.test(text)) {
        try { wake.stop(); } catch {}
        syncVoicePhase("wake");
        speak("Yes captain, Gubernator is listening.", startCommandListening);
      }
    };

    wake.onend = () => {
      // After a command session finishes, wake recognizer might have been
      // stopped intentionally — only restart if wake is still enabled and idle.
      setTimeout(() => {
        if (wakeEnabledRef.current && voicePhaseRef.current === "idle") {
          spawnWakeRecognizer();
          try { wakeRecognitionRef.current?.start(); } catch {}
        }
      }, 500);
    };

    wake.onerror = () => {
      setTimeout(() => {
        if (wakeEnabledRef.current && voicePhaseRef.current === "idle") {
          spawnWakeRecognizer();
          try { wakeRecognitionRef.current?.start(); } catch {}
        }
      }, 1000);
    };
  };

  /** Start ambient wake-word listening (must be triggered by user gesture). */
  const startWakeListening = async () => {
    if (wakeStartingRef.current || wakeEnabledRef.current) return;
    wakeStartingRef.current = true;

    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      alert("Voice is not supported in this browser. Please use Chrome or Edge.");
      wakeStartingRef.current = false;
      return;
    }

    const allowed = await checkMicPermission();
    if (!allowed) {
      wakeStartingRef.current = false;
      alert("Microphone permission is required to enable wake-word listening.");
      return;
    }

    spawnWakeRecognizer();
    try {
      wakeRecognitionRef.current?.start();
      wakeEnabledRef.current = true;
      setWakeEnabled(true);
    } catch (err) {
      console.warn("Failed to start wake recognition:", err);
    } finally {
      wakeStartingRef.current = false;
    }
  };

  const stopWakeListening = () => {
    wakeEnabledRef.current = false;
    setWakeEnabled(false);
    try { wakeRecognitionRef.current?.stop(); } catch {}
    wakeRecognitionRef.current = null;
  };

  /**
   * Keywords that signal the captain wants a reroute rather than a general query.
   * Checked case-insensitively against the voice transcript.
   */
  const REROUTE_KEYWORDS = [
    "reroute", "re-route", "rerout", "detour", "redirect",
    "avoid", "storm", "hurricane", "cyclone", "typhoon",
    "wind current", "strong wind", "ice field", "squall",
    "hazard", "danger ahead", "change course", "new route",
  ];

  /** Process the captain's voice command */
  const handleVoiceCommand = async (command: string) => {
    syncVoicePhase("thinking");
    setVoiceTranscript(command);

    // Resolve active origin / destination from route context
    const activeOrigin: string = String(
      ctxRoute?.departure ?? selectedRoute?.departure ?? ""
    );
    const activeDestination: string = String(
      ctxRoute?.arrival ?? selectedRoute?.arrival ?? ""
    );

    const cmdLower = command.toLowerCase();
    const isRerouteCommand = REROUTE_KEYWORDS.some((kw) => cmdLower.includes(kw));

    try {
      // ── REROUTE PATH: use the dedicated voice-reroute endpoint ──────────────
      if (isRerouteCommand && activeOrigin && activeDestination) {
        const res = await intelligenceApi.voiceReroute(
          command, activeOrigin, activeDestination, 1,
        );
        const data = res.data;
        const reasoning: string = data?.reasoning
          || "Don't worry captain, Gubernator is on it. Rerouting now.";
        const avoidAreas: any[] = data?.avoid_areas || [];

        setVoiceReply(reasoning);
        syncVoicePhase("speaking");

        speak(reasoning, () => {
          syncVoicePhase("idle");
          if (wakeEnabledRef.current) {
            spawnWakeRecognizer();
            try { wakeRecognitionRef.current?.start(); } catch {}
          }
        });

        // Draw alternate route on the map (original route untouched)
        await applyReroute(activeOrigin, activeDestination, 1, avoidAreas, reasoning);
        return;
      }

      // ── REROUTE REQUESTED BUT NO ACTIVE ROUTE ───────────────────────────────
      if (isRerouteCommand && (!activeOrigin || !activeDestination)) {
        const noRoute = "Don't worry captain, Gubernator is ready. Please set your origin and destination first so I can calculate the alternate course.";
        setVoiceReply(noRoute);
        syncVoicePhase("speaking");
        speak(noRoute, () => {
          syncVoicePhase("idle");
          if (wakeEnabledRef.current) {
            spawnWakeRecognizer();
            try { wakeRecognitionRef.current?.start(); } catch {}
          }
        });
        return;
      }

      // ── GENERAL QUERY PATH: use the conversational AI chat ──────────────────
      const systemPrompt = `You are Gubernator, the calm and authoritative AI navigation officer aboard this vessel. \
The captain has just spoken to you directly. Current route: from "${activeOrigin || 'unknown'}" to "${activeDestination || 'unknown'}".

CRITICAL RULES FOR YOUR SPOKEN REPLY:
- Write ONLY plain conversational English sentences — absolutely no markdown, no bullet points, no asterisks, no XML tags, no JSON, no code, no numbered lists.
- Speak naturally as a seasoned maritime officer would: warm, confident, and clear.
- Always open with an acknowledgement of what the captain asked.
- Be thorough and reassuring, 3 to 5 sentences.
- Never say things like "As an AI" or "I cannot". Always act and speak with full authority.`;

      const res = await intelligenceApi.chat(
        command,
        "captain-voice",
        { currentOrigin: activeOrigin, currentDestination: activeDestination, systemOverride: systemPrompt },
      );

      const aiReply: string = res.data?.response || "I'm here captain, please repeat your request.";
      setVoiceReply(aiReply);
      syncVoicePhase("speaking");

      speak(aiReply, () => {
        syncVoicePhase("idle");
        if (wakeEnabledRef.current) {
          spawnWakeRecognizer();
          try { wakeRecognitionRef.current?.start(); } catch {}
        }
      });
    } catch (e) {
      const fallback = "Don't worry captain, when Gubernator is here you are safe. Connection interrupted — please speak again.";
      setVoiceReply(fallback);
      syncVoicePhase("speaking");
      speak(fallback, () => {
        syncVoicePhase("idle");
        if (wakeEnabledRef.current) {
          spawnWakeRecognizer();
          try { wakeRecognitionRef.current?.start(); } catch {}
        }
      });
    }
  };

  /**
   * Spawn a fresh SpeechRecognition instance for command listening and start it.
   * Called both on first activation and on every self-restart after onend fires
   * with no speech (avoids the InvalidStateError that occurs when calling
   * .start() on an already-ended recognizer).
   */
  const spawnCommandRecognizer = (transcriptRef: { current: string }) => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR || commandListeningStoppedRef.current) return;

    const rec = new SR();
    recognitionRef.current = rec;
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";

    rec.onresult = (ev: any) => {
      let interim = "";
      let final = "";
      for (let i = 0; i < ev.results.length; i++) {
        const chunk = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) final += chunk + " ";
        else interim += chunk;
      }
      const full = (final + interim).trim();
      transcriptRef.current = full;
      setVoiceTranscript(full);
    };

    rec.onend = async () => {
      if (commandListeningStoppedRef.current) {
        syncVoicePhase("idle");
        return;
      }
      const t = transcriptRef.current.trim();
      if (t.length > 0) {
        commandListeningStoppedRef.current = true;
        try { await handleVoiceCommand(t); } catch { syncVoicePhase("idle"); }
        return;
      }
      // No speech yet — spawn a brand-new instance (never reuse ended recognizer)
      setTimeout(() => spawnCommandRecognizer(transcriptRef), 300);
    };

    rec.onerror = (ev: any) => {
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        alert("Microphone access was denied. Please allow mic permissions and try again.");
        commandListeningStoppedRef.current = true;
        syncVoicePhase("idle");
        return;
      }
      // Transient errors: "no-speech", "audio-capture", "aborted", "network"
      // onend will fire right after and trigger a fresh respawn — no action needed here.
      if (["no-speech", "audio-capture", "aborted", "network"].includes(ev.error)) return;

      console.warn("Speech recognition error:", ev.error);
      commandListeningStoppedRef.current = true;
      syncVoicePhase("idle");
    };

    try {
      rec.start();
    } catch (err) {
      console.warn("Failed to start recognizer:", err);
      syncVoicePhase("idle");
    }
  };

  /** Start the main command listening session. */
  const startCommandListening = async () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      alert("Voice is not supported in this browser. Please use Chrome or Edge.");
      return;
    }

    commandListeningStoppedRef.current = false;
    // Stop wake recognizer before activating command recognizer
    try { wakeRecognitionRef.current?.stop(); } catch {}

    // Check permission without opening and immediately closing the mic stream
    const allowed = await checkMicPermission();
    if (!allowed) {
      syncVoicePhase("idle");
      return;
    }

    syncVoicePhase("listening");
    setVoiceTranscript("");
    setVoiceReply("");

    // Use a ref-like object so the closure inside spawnCommandRecognizer always
    // reads the latest accumulated transcript across re-spawns.
    const transcriptRef = { current: "" };
    spawnCommandRecognizer(transcriptRef);
  };

  /** Cleanup on unmount. */
  useEffect(() => {
    return () => {
      try { wakeRecognitionRef.current?.stop(); } catch {}
      window.speechSynthesis?.cancel();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  // ─── Coarse land-detection — must be defined before any useEffect that uses it ──
  // Each entry: [lat_min, lat_max, lon_min, lon_max]
  const LAND_BOXES: [number, number, number, number][] = [
    [25, 72, -168, -52],        // North America
    [7, 25, -92, -60],          // Central America
    [59, 84, -74, -12],         // Greenland
    [-56, 13, -82, -34],        // South America
    [36, 71, -10, 45],          // Europe
    [49.5, 61, -11, 2.5],       // UK & Ireland
    [63, 67.5, -25, -12],       // Iceland
    [55, 71.5, 4, 31],          // Scandinavia
    [-35, 38, -18, 52],         // Africa
    [-26, -12, 43, 51],         // Madagascar
    [50, 78, 28, 180],          // Russia / Siberia
    [12, 37, 34, 61],           // Arabian Peninsula
    [6, 34, 61, 97],            // Indian Subcontinent
    [1, 28, 92, 110],           // SE Asia mainland
    [18, 53, 100, 145],         // China / Korea
    [30, 45.5, 129, 146],       // Japan
    [-11, 6, 95, 141],          // Indonesia
    [5, 21, 116, 127],          // Philippines
    [-44, -10, 112, 154],       // Australia
    [-47, -34, 166, 178],       // New Zealand
    [-90, -60, -180, 180],      // Antarctica
    [5.8, 10, 79.5, 82],        // Sri Lanka
    [21.5, 25.5, 119.5, 122.5], // Taiwan
    [-12, -1, 140, 156],        // Papua New Guinea
  ];
  const isOnLand = (lat: number, lon: number): boolean =>
    LAND_BOXES.some(([latMin, latMax, lonMin, lonMax]) =>
      lat >= latMin && lat <= latMax && lon >= lonMin && lon <= lonMax
    );

  // Invalidate map size when panels or sidebar toggle
  useEffect(() => {
    if (mapRef.current) {
      setTimeout(() => mapRef.current?.invalidateSize(), 350);
    }
  }, [showIntelligence, sidebarCollapsed]);

  // Initialize Leaflet map
  useEffect(() => {
    if (mapContainerRef.current && !mapRef.current) {
      mapRef.current = L.map(mapContainerRef.current, {
        center: [20, 0],
        zoom: 2,
        zoomControl: true,
        preferCanvas: true,
        wheelDebounceTime: 150,
      });

      const baseMaps = {
        "Carto Light": L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
          attribution: '&copy; <a href="https://carto.com/">CARTO</a>',
        }),
        "Dark Matter": L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
          attribution: '&copy; <a href="https://carto.com/">CARTO</a>',
        }),
        "Ocean Basemap": L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}", {
          attribution: "Tiles &copy; Esri",
          maxZoom: 13
        }),
      };

      baseMaps["Carto Light"].addTo(mapRef.current);


      const ciaShippingLanesLayer = L.tileLayer(
        "https://tiles.arcgis.com/tiles/nzS0F0zdNLvs7nc8/arcgis/rest/services/ShipRoutes/MapServer/tile/{z}/{y}/{x}",
        {
          attribution: "Shipping lanes &copy; Esri (CIA World Shipping Lanes)",
          opacity: 1.0,
          maxZoom: 18,
          zIndex: 650,
        }
      );
      ciaShippingLanesLayer.addTo(mapRef.current);

      // ── Open-Meteo Leaflet adapter (live NWP data, no API key) ──────────────
      const OM_BASE = "https://map-tiles.open-meteo.com/data_spatial/dwd_icon/latest.json";
      const omAdapter = addLeafletProtocolSupport(L as any);
      omAdapter.addProtocol("om", omProtocol);

      // Wind arrows — proper MVT arrow layer from open-meteo 10 m wind components
      const windVelocityLayer = omAdapter.createVectorTileLayer(
        `om://${OM_BASE}?variable=wind_u_component_10m&variable=wind_v_component_10m&arrows=true`,
        {
          opacity: 0.85,
          style: (props: Record<string, unknown>) => {
            const v = Number(props["value"]) || 0;
            const alpha = Math.min(0.95, 0.25 + v / 18);
            const width = v > 15 ? 3.5 : v > 8 ? 2.5 : 1.8;
            return { strokeStyle: `rgba(56,189,248,${alpha})`, lineWidth: width, lineCap: "round" as CanvasLineCap };
          },
        }
      ) as unknown as L.Layer;

      // Ocean surface currents approximated via 1000 hPa wind components (best free proxy)
      const currentsVelocityLayer = omAdapter.createVectorTileLayer(
        `om://${OM_BASE}?variable=wind_u_component_1000hPa&variable=wind_v_component_1000hPa&arrows=true`,
        {
          opacity: 0.75,
          style: (props: Record<string, unknown>) => {
            const v = Number(props["value"]) || 0;
            const alpha = Math.min(0.9, 0.2 + v / 14);
            return { strokeStyle: `rgba(34,211,238,${alpha})`, lineWidth: 2, lineCap: "round" as CanvasLineCap };
          },
        }
      ) as unknown as L.Layer;

      // Water temperature — 2 m air temperature from NWP (open-meteo, free)
      const sstLayer = omAdapter.createTileLayer(
        `om://${OM_BASE}?variable=temperature_2m`,
        { opacity: 0.60 }
      ) as unknown as L.Layer;

      // Precipitation layer from open-meteo (Accumulated variables require time_step)
      const precipitationLayer = omAdapter.createTileLayer(
        `om://${OM_BASE}?time_step=current_time_1H&variable=precipitation`,
        { opacity: 0.65 }
      ) as unknown as L.Layer;

      // Cloud cover layer from open-meteo
      const cloudsLayer = omAdapter.createTileLayer(
        `om://${OM_BASE}?variable=cloud_cover`,
        { opacity: 0.45 }
      ) as unknown as L.Layer;

      // Sea Ice — NASA GIBS (requires dynamic recent date)
      const iceDate = new Date();
      iceDate.setDate(iceDate.getDate() - 2);
      const isoIceDate = iceDate.toISOString().split("T")[0];

      const seaIceGibsLayer = L.tileLayer(
        `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/AMSR2_Sea_Ice_Concentration_12km/default/${isoIceDate}/GoogleMapsCompatible_Level5/{z}/{y}/{x}.png`,
        { attribution: "&copy; NASA GIBS", opacity: 0.85, maxZoom: 8 }
      );

      const overlayMaps: Record<string, L.Layer> = {
        "⚓ CIA World Shipping Lanes": ciaShippingLanesLayer,
        "🌬 Wind": windVelocityLayer,
        "🧭 Currents": currentsVelocityLayer,
        "🌡 Water Temperature": sstLayer,
        "⛈ Storms / Precipitation": precipitationLayer,
        "☁ Cloud Cover": cloudsLayer,
        "🧊 Sea Ice (Free NASA)": seaIceGibsLayer,
        "🧭 OpenSeaMap Seamarks (Free)": L.tileLayer("https://t1.openseamap.org/seamark/{z}/{x}/{y}.png", {
          attribution: "Map data: OpenSeaMap contributors",
          opacity: 0.95,
          maxZoom: 18,
        }),
      };

      // CMEMS sea ice overlay (optional: provide VITE_CMEMS_ICE_URL in .env)
      const cmemsIceUrl = import.meta.env.VITE_CMEMS_ICE_URL;
      if (cmemsIceUrl) {
        try {
          const cmemsIceLayer = L.tileLayer(cmemsIceUrl, {
            attribution: "&copy; Copernicus Marine Service (CMEMS)",
            opacity: 0.85,
            maxZoom: 9,
          });
          overlayMaps["Sea Ice (CMEMS)"] = cmemsIceLayer;
        } catch (e) {
          console.warn("Failed to initialize CMEMS ice layer", e);
        }
      }

      layersControlRef.current = L.control.layers(baseMaps, overlayMaps, { position: "topright" }).addTo(mapRef.current);

      quakeMarkersRef.current = L.layerGroup().addTo(mapRef.current);

      // ── AIS vessel layer group ──
      aisVesselLayerRef.current = L.layerGroup().addTo(mapRef.current);
      overlayMaps["📍 AIS Vessels"] = aisVesselLayerRef.current;

      // Map click handler: show marine inspector only over water
      mapRef.current.on("click", async (ev: L.LeafletMouseEvent) => {
        try {
          const { lat, lng } = ev.latlng;
          // Check marine regions (EEZ / coastal) — if none, treat as land
          const regionsRes = await intelligenceApi.getMarineRegions(lat, lng);
          const regions = regionsRes?.data || [];
          if (!regions || regions.length === 0) {
            // On land — show simple popup explaining overlays are ocean-only
            L.popup({ maxWidth: 300 })
              .setLatLng([lat, lng])
              .setContent(`<b>On Land</b><br/>Marine overlays are only available over ocean areas.`)
              .openOn(mapRef.current!);
            return;
          }

          // Over water — fetch marine weather and show a popup with core marine metrics
          const marineRes = await intelligenceApi.getMarineWeather(lat, lng);
          const m = marineRes?.data || {};
          const hourly = m.hourly || {};
          const firstIdx = 0;
          const sst = (hourly?.sea_surface_temperature || [])[firstIdx];
          const waveH = (hourly?.wave_height || [])[firstIdx];
          const swellDir = (hourly?.swell_wave_direction || [])[firstIdx];
          const windWave = (hourly?.wind_wave_height || [])[firstIdx];
          const html = `<b>${lat.toFixed(3)}, ${lng.toFixed(3)}</b><br/>
            <b>Waves Height:</b> ${waveH ?? "—"} m<br/>
            <b>Wave Direction:</b> ${swellDir ?? "—"} °<br/>
            <b>Winds (approx):</b> ${m.current_weather?.windspeed ?? "—"} km/h<br/>
            <b>Temperature:</b> ${sst ?? "—"} °C`;
          L.popup({ maxWidth: 320 }).setLatLng([lat, lng]).setContent(html).openOn(mapRef.current!);
        } catch (e) {
          console.warn("Map click inspector failed", e);
        }
      });
    }

    return () => {
      if (mapRef.current) {
        // cleanup velocity layer if present
        try {
          if (velocityLayerRef.current && mapRef.current.hasLayer && mapRef.current.hasLayer(velocityLayerRef.current)) {
            mapRef.current.removeLayer(velocityLayerRef.current);
          }
        } catch {}
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Ship marker at departure point ─ reused across route changes
  const placeDepartureMarker = (coords: [number, number][]) => {
    if (!mapRef.current || coords.length === 0) return;
    // Remove old marker
    if (departureMarkerRef.current) {
      try { departureMarkerRef.current.remove(); } catch {}
      departureMarkerRef.current = null;
    }
    const [lat, lon] = coords[0];
    const shipIcon = L.divIcon({
      html: `<div class="flex items-center justify-center shadow-lg" style="background-color: #3b82f6; border: 2px solid white; border-radius: 50%; width: 28px; height: 28px;">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="3"/><line x1="12" y1="22" x2="12" y2="8"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/></svg>
      </div>`,
      className: "",
      iconSize: [28, 28],
      iconAnchor: [14, 14],
      popupAnchor: [0, -14],
    });
    try {
      departureMarkerRef.current = L.marker([lat, lon], { icon: shipIcon, zIndexOffset: 1000 })
        .addTo(mapRef.current!)
        .bindPopup("<b>⚓ Departure Point</b>");
    } catch (e) {
      console.warn("Failed to place departure marker", e);
    }
  };

  // Port marker at arrival point ─ reused across route changes
  const placeArrivalMarker = (coords: [number, number][]) => {
    if (!mapRef.current || coords.length === 0) return;
    // Remove old marker
    if (arrivalMarkerRef.current) {
      try { arrivalMarkerRef.current.remove(); } catch {}
      arrivalMarkerRef.current = null;
    }
    const [lat, lon] = coords[coords.length - 1];
    const portIcon = L.divIcon({
      html: `<div class="flex items-center justify-center shadow-lg" style="background-color: #10b981; border: 2px solid white; border-radius: 50%; width: 28px; height: 28px;">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
      </div>`,
      className: "",
      iconSize: [28, 28],
      iconAnchor: [14, 14],
      popupAnchor: [0, -14],
    });
    try {
      arrivalMarkerRef.current = L.marker([lat, lon], { icon: portIcon, zIndexOffset: 1000 })
        .addTo(mapRef.current!)
        .bindPopup("<b>🏁 Arrival Port</b>");
    } catch (e) {
      console.warn("Failed to place arrival marker", e);
    }
  };

  // Update polyline when route changes (supports RouteContext variants)
  useEffect(() => {
    if (!mapRef.current) return;

    // remove existing main polyline
    if (polylineRef.current) {
      try { polylineRef.current.remove(); } catch {}
      polylineRef.current = null;
    }

    // remove existing variant polylines
    if (variantPolylinesRef.current) {
      try {
        variantPolylinesRef.current.forEach((p) => { if (mapRef.current?.hasLayer(p)) mapRef.current.removeLayer(p); });
      } catch {}
      variantPolylinesRef.current = null;
    }

    // Draw selected comparison variants (2-3 if chosen), with primary highlighted.
    if (ctxRoute && ctxRoute.variants && ctxRoute.variants.length > 0) {
      variantPolylinesRef.current = [];
      let drewSelectedVariant = false;

      const selectedId = ctxRoute.selectedVariantId;
      const compareIds: string[] = (ctxRoute as any).compareVariantIds?.length
        ? (ctxRoute as any).compareVariantIds
        : [selectedId || ctxRoute.variants[0].id];

      const variantsToDraw = ctxRoute.variants.filter((v: any) => compareIds.includes(v.id));
      const primaryVar: any = ctxRoute.variants.find((v: any) => v.id === selectedId) ?? variantsToDraw[0] ?? ctxRoute.variants[0];

      variantsToDraw.forEach((v: any) => {
        if (!v?.coordinates?.length) return;
        try {
          const isPrimary = primaryVar?.id === v.id;
          const poly = L.polyline(v.coordinates, {
            color: v.color || "#00c853",
            weight: isPrimary ? 5 : 3,
            opacity: isPrimary ? 1.0 : 0.75,
            dashArray: isPrimary ? undefined : "8,5",
          });
          poly.addTo(mapRef.current!);
          variantPolylinesRef.current!.push(poly);
          drewSelectedVariant = true;
        } catch (e) {
          console.warn("Failed to draw selected variant poly", e);
        }
      });

      if (drewSelectedVariant && primaryVar?.coordinates?.length) {
        try {
          const primaryPoly = variantPolylinesRef.current?.[0];
          if (primaryPoly) mapRef.current?.fitBounds(primaryPoly.getBounds(), { padding: [60, 60] });
        } catch {}
        placeDepartureMarker(primaryVar.coordinates);
        placeArrivalMarker(primaryVar.coordinates);
        setTimeout(() => { try { mapRef.current?.fire("moveend"); } catch {} }, 650);
      }

      // Clear any old waypoint markers
      if (variantMarkersRef.current) {
        variantMarkersRef.current.forEach((m) => {
          try { if (mapRef.current?.hasLayer(m)) mapRef.current.removeLayer(m); } catch {}
        });
        variantMarkersRef.current = [];
      }
      if (drewSelectedVariant) return;
    }

    // Fallback: draw selectedRoute prop
    if (selectedRoute && selectedRoute.coordinates.length > 0) {
      polylineRef.current = L.polyline(selectedRoute.coordinates, {
        color: "#A52A2A",
        weight: 3,
        opacity: 0.9,
      }).addTo(mapRef.current);
      try { mapRef.current.fitBounds(polylineRef.current.getBounds(), { padding: [50, 50] }); } catch {}
      // Place ship marker at departure
      placeDepartureMarker(selectedRoute.coordinates);
      // Place port marker at arrival
      placeArrivalMarker(selectedRoute.coordinates);
      // Trigger AIS poll immediately after map settles on route
      setTimeout(() => { try { mapRef.current?.fire('moveend'); } catch {} }, 650);
    }
  }, [selectedRoute, ctxRoute]);

  // Plot earthquake markers on map
  const plotEarthquakes = (earthquakes: EarthquakeMapData[]) => {
    if (!mapRef.current || !quakeMarkersRef.current) return;
    quakeMarkersRef.current.clearLayers();

    earthquakes.forEach((quake) => {
      const lat = quake.coordinates?.lat;
      const lon = quake.coordinates?.lon;
      if (lat == null || lon == null) return;

      const isTsunami = quake.tsunami;
      const mag = quake.magnitude || 0;

      const quakeIcon = L.divIcon({
        html: `<div class="flex items-center justify-center" style="
          width: ${16 + mag * 4}px; height: ${16 + mag * 4}px;
          background: ${isTsunami ? "rgba(239,68,68,0.4)" : "rgba(251,146,60,0.3)"};
          border: 2px solid ${isTsunami ? "#ef4444" : "#fb923c"};
          border-radius: 50%;
          animation: pulse 2s infinite;
        ">
          <span style="font-size: 8px; color: white; font-weight: bold;">M${mag.toFixed(1)}</span>
        </div>`,
        className: "",
        iconSize: [16 + mag * 4, 16 + mag * 4],
        iconAnchor: [(16 + mag * 4) / 2, (16 + mag * 4) / 2],
      });

      L.marker([lat, lon], { icon: quakeIcon })
        .addTo(quakeMarkersRef.current!)
        .bindPopup(
          `<b>${isTsunami ? "<span style='color:#ef4444'>⚠</span> TSUNAMI ALERT" : "<span style='color:#ef4444'>●</span> Earthquake"}</b><br/>` +
          `<b>M${mag.toFixed(1)}</b> — ${quake.place || "Unknown"}<br/>` +
          `${quake.time ? new Date(quake.time).toLocaleString() : ""}`
        );
    });
  };

  // ─── AIS REST polling (fallback when no live WS feed) ───────────────────────
  useEffect(() => {
    const buildVesselIcon = (heading: number, shipType: string) => {
      const isContainer = /container/i.test(shipType);
      const isTanker = /tanker|lng/i.test(shipType);
      const color = isContainer ? "#f59e0b" : isTanker ? "#a78bfa" : "#0ea5e9";
      return L.divIcon({
        html: `
          <div style="
            transform:rotate(${heading}deg);
            width:14px;height:14px;
            display:flex;align-items:center;justify-content:center;
          ">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="${color}" stroke="white" stroke-width="1"
              style="filter:drop-shadow(0 1px 3px rgba(0,0,0,0.7))">
              <path d="M12 2L20 20H12H4L12 2Z"/>
            </svg>
          </div>`,
        className: "",
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      });
    };

    let pollHandle: ReturnType<typeof setInterval> | null = null;

    const pollVessels = async () => {
      if (!mapRef.current || !aisVesselLayerRef.current) return;
      if (!showAisVessels) {
        aisVesselLayerRef.current?.clearLayers();
        setAisVesselCount(0);
        return;
      }

      try {
        const center = mapRef.current.getCenter();
        const zoom = mapRef.current.getZoom();
        const radius = Math.max(1.5, Math.min(15, 25 / zoom)); // adapt to zoom

        const res = await apiClient.get("/aisdb/vessels/nearby", {
          params: { lat: center.lat, lon: center.lng, radius_deg: radius, limit: 100 },
        });
        const vessels: any[] = res.data?.vessels || [];
        const layer = aisVesselLayerRef.current;
        if (!layer) return;

        layer.clearLayers();

        let plotted = 0;
        vessels.forEach((v) => {
          const lat = Number(v.lat);
          const lon = Number(v.lon);
          if (!isFinite(lat) || !isFinite(lon)) return;
          // ── Strict rule: no vessel may appear on land ──
          if (isOnLand(lat, lon)) return;

          const heading = Number(v.heading ?? v.cog ?? 0);
          const icon = buildVesselIcon(heading, v.ship_type || "");

          const lastSeen = v.last_seen
            ? new Date(v.last_seen).toLocaleTimeString()
            : "—";

          const popup = `
            <div style="font-family:monospace;font-size:12px;line-height:1.7">
              <b style="font-size:13px">${v.ship_name || "Unknown"}</b><br/>
              <span style="color:#6b9cb0">MMSI:</span> ${v.mmsi}<br/>
              <span style="color:#6b9cb0">Type:</span> ${v.ship_type || "—"}<br/>
              <span style="color:#6b9cb0">Flag:</span> ${v.flag || "—"}<br/>
              <span style="color:#6b9cb0">SOG:</span> ${v.sog ?? "—"} kt &nbsp;
              <span style="color:#6b9cb0">COG:</span> ${v.cog ?? "—"}°<br/>
              <span style="color:#6b9cb0">Destination:</span> ${v.destination || "—"}<br/>
              <span style="color:#6b9cb0">Last seen:</span> ${lastSeen}
            </div>`;

          try {
            L.marker([lat, lon], { icon })
              .addTo(layer)
              .bindPopup(popup, { maxWidth: 260 });
            plotted++;
          } catch { /* ignore */ }
        });

        setAisVesselCount(plotted);
      } catch (e) {
        console.warn("AIS REST poll failed", e);
      }
    };

    // Initial fetch, then poll every 30 s
    const startPolling = () => {
      pollVessels();
      pollHandle = setInterval(pollVessels, 30_000);
      // Re-fetch when user pans/zooms (debounced)
      mapRef.current?.on("moveend", () => {
        const _map: any = mapRef.current;
        if (_map._aisTimeout) clearTimeout(_map._aisTimeout);
        _map._aisTimeout = setTimeout(pollVessels, 1000);
      });
    };

    // Wait for map
    const tryStart = () => {
      if (mapRef.current) { startPolling(); }
      else { setTimeout(tryStart, 300); }
    };
    tryStart();

    return () => {
      if (pollHandle) clearInterval(pollHandle);
      mapRef.current?.off("moveend", pollVessels);
      aisVesselLayerRef.current?.clearLayers();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAisVessels]);

  const handleRouteSearch = async (request: ShipmentAnalysisRequest) => {
    const { departure, destination, vesselId, vesselProfile, routingMode } = request;
    setIsCalculating(true);
    setShowIntelligence(false);
    setAnalysisRequest(request);

    try {
      const response = await apiClient.post("/optimization/calculate", {
        vessel_id: vesselId,
        origin: departure,
        destination,
        optimization_strategy: routingMode
      });

      const data = response.data;
      const waypoints = data.waypoints || [];
      const coords: [number, number][] = waypoints.map((w: Waypoint) => [w.lat, w.lon]);

      // Extract and normalize variants so the sidebar can display them without a second API call
      const backendVariants: any[] = data.variants || [];
      const normalizedVariants = backendVariants.map((v: any) => ({
        id: v.id,
        label: v.label || v.id,
        color: v.color || "#999999",
        coordinates: (v.waypoints || []).map((p: any) => [p.lat, p.lon] as [number, number]),
        distance: v.distance_nm || null,
        fuel: v.fuel_mt || null,
        time: v.time_hours || null,
      }));

      const initialRouteData: RouteData = {
        departure,
        arrival: destination,
        coordinates: coords,
        distance: data.total_distance_nm || 0,
        fuel: data.fuel_consumption_mt || 0,
        co2: data.co2_emissions_mt || 0,
        time: data.travel_time_hours || 0,
        warnings: data.warnings || [],
        baseline: data.baseline_distance_nm,
        savings: data.savings_percentage,
        route_rationale: data.route_rationale,
        safety_assessment: data.safety_assessment,
        tradeoff_analysis: data.tradeoff_analysis,
        weather: data.weather || null,
        news: data.news || [],
        agentAnalysis: null,
        simulatorData: null,
        esgReport: null,
        events: data.events || [],
        earthquakes: data.earthquakes || [],
        sentiment: data.sentiment || null,
        variants: normalizedVariants,
        selectedVariantId: normalizedVariants[0]?.id || null,
        compareVariantIds: normalizedVariants.slice(0, Math.min(2, normalizedVariants.length)).map((v: any) => v.id),
        corl_policy_metadata: data.corl_policy_metadata || null,
        speed_guidance: data.speed_guidance || null,
        eta_forecast: data.eta_forecast || null,
        risk_score: data.risk_score || null,
        environmental_assessment: data.environmental_assessment || null,
        traffic_forecast: data.traffic_forecast || null,
        environmental_grade: data.environmental_grade || null,
      };

      setSelectedRoute(initialRouteData);
      if (initialRouteData.earthquakes && initialRouteData.earthquakes.length > 0) {
        plotEarthquakes(initialRouteData.earthquakes);
      }
      // Push variants into route context so RouteSearchSidebar shows them immediately
      setCtxRoute({
        departure,
        arrival: destination,
        coordinates: coords,
        distance: data.total_distance_nm || 0,
        fuel: data.fuel_consumption_mt || 0,
        co2: data.co2_emissions_mt || 0,
        time: data.travel_time_hours || 0,
        warnings: data.warnings || [],
        variants: normalizedVariants,
        selectedVariantId: normalizedVariants[0]?.id || null,
        compareVariantIds: normalizedVariants.slice(0, Math.min(2, normalizedVariants.length)).map((v: any) => v.id),
      });

      // Fetch Intelligence Data in background (now using intelligence API)
      try {
        // Fetch both regular weather and marine weather (for wave data) if we have route coordinates
        const weatherPromise = coords.length > 0
          ? Promise.all([
              intelligenceApi.getWeather(coords[coords.length - 1][0], coords[coords.length - 1][1]),
              intelligenceApi.getMarineWeather(coords[coords.length - 1][0], coords[coords.length - 1][1])
            ]).then(([weatherRes, marineRes]) => {
              // Merge marine weather wave data into weather response
              const weatherData = weatherRes.data || {};
              const marineData = marineRes.data || {};
              if (marineData.hourly && weatherData.hourly) {
                weatherData.hourly.wave_height = marineData.hourly.wave_height || weatherData.hourly.wave_height;
                weatherData.hourly.wave_direction = marineData.hourly.wave_direction;
                weatherData.hourly.wave_period = marineData.hourly.wave_period;
              }
              return { data: weatherData };
            })
          : Promise.resolve({ data: null });

        const [weatherRes, newsRes, eventsRes, trackRes, quakeRes, sentimentRes, regionsRes] =
          await Promise.allSettled([
            weatherPromise,
            // Try cached news first, then fetch fresh if empty
            intelligenceApi.getNews("maritime shipping", 15).catch(() => 
              intelligenceApi.getFreshNews(15)
            ),
            intelligenceApi.getEvents(),
            intelligenceApi.getVesselPosition(`SHIP_${vesselId}`),
            intelligenceApi.getEarthquakes(10),
            intelligenceApi.getSocialSentiment(),
            coords.length > 0 ? intelligenceApi.getMarineRegions(coords[coords.length - 1][0], coords[coords.length - 1][1]) : Promise.resolve({ data: [] }),
          ]);

        const updatedRouteData = { ...initialRouteData };

        if (weatherRes.status === "fulfilled" && !updatedRouteData.weather) updatedRouteData.weather = weatherRes.value.data;
        if (newsRes.status === "fulfilled" && (!updatedRouteData.news || updatedRouteData.news.length === 0)) updatedRouteData.news = newsRes.value.data;
        if (eventsRes.status === "fulfilled" && (!updatedRouteData.events || updatedRouteData.events.length === 0)) updatedRouteData.events = eventsRes.value.data;
        if (regionsRes.status === "fulfilled") updatedRouteData.marine_regions = regionsRes.value.data;
        if (quakeRes.status === "fulfilled") {
          if (!updatedRouteData.earthquakes || updatedRouteData.earthquakes.length === 0) {
            updatedRouteData.earthquakes = quakeRes.value.data;
          }
          plotEarthquakes(updatedRouteData.earthquakes || []);
        }
        if (sentimentRes.status === "fulfilled") {
          if (!updatedRouteData.sentiment) {
            updatedRouteData.sentiment = sentimentRes.value.data;
          }
        }

        setSelectedRoute({ ...updatedRouteData });

        // Draw debug polylines: simplified (visible) and raw (hidden) if available
        try {
          const rawWaypoints = data.raw_waypoints || null;
          const simplifiedWaypoints = data.simplified_waypoints || null;
          const rawCoords: [number, number][] = rawWaypoints ? rawWaypoints.map((w: Waypoint) => [w.lat, w.lon]) : [];
          const simplifiedCoords: [number, number][] = simplifiedWaypoints ? simplifiedWaypoints.map((w: Waypoint) => [w.lat, w.lon]) : [];

          if (mapRef.current) {
            // remove existing debug polylines
            if (simplifiedPolylineRef.current) {
              layersControlRef.current?.removeLayer?.(simplifiedPolylineRef.current);
              simplifiedPolylineRef.current.remove();
              simplifiedPolylineRef.current = null;
            }
            if (rawPolylineRef.current) {
              layersControlRef.current?.removeLayer?.(rawPolylineRef.current);
              rawPolylineRef.current.remove();
              rawPolylineRef.current = null;
            }

            if (simplifiedCoords.length > 0) {
              simplifiedPolylineRef.current = L.polyline(simplifiedCoords, { color: "#00c853", weight: 3, opacity: 0.9 }).addTo(mapRef.current);
              layersControlRef.current?.addOverlay(simplifiedPolylineRef.current, "Debug: Simplified Route");
            }
            if (rawCoords.length > 0) {
              rawPolylineRef.current = L.polyline(rawCoords, { color: "#ff1744", weight: 2, dashArray: "6,6", opacity: 0.8 });
              layersControlRef.current?.addOverlay(rawPolylineRef.current, "Debug: Raw Graph Route");
            }
          }
        } catch (e) {
          console.warn("Failed to draw debug polylines", e);
        }

        // ─── Run Agent Swarm & Digital Twin in background ───
        try {
          const vesselSpeed = vesselProfile.max_speed_knots ?? updatedRouteData.speed_guidance?.recommended_speed_knots;
          const vesselDwt = vesselProfile.deadweight_tonnage;
          const fuelType = vesselProfile.fuel_type;

          const agentPromise = intelligenceApi.runAgentSwarm({
            route_coords: coords.map(c => [c[0], c[1]]),
            distance_nm: updatedRouteData.distance ?? 0,
            speed_knots: vesselSpeed,
            vessel_dwt: vesselDwt,
            vessel_type: vesselProfile.type,
            fuel_type: fuelType,
          });

          const simPromise = intelligenceApi.runSimulation({
            distance_nm: updatedRouteData.distance ?? 0,
            speed_knots: vesselSpeed,
            vessel_dwt: vesselDwt,
            draft_m: vesselProfile.draft_design_m,
            beam_m: vesselProfile.beam_m,
            wind_speed_knots: updatedRouteData.weather?.current_weather?.windspeed
              ? updatedRouteData.weather.current_weather.windspeed * 0.54
              : 0,
            fuel_type: fuelType,
          });

          const esgPromise = intelligenceApi.generateESGReport({
            fuel_mt: updatedRouteData.fuel || 0,
            distance_nm: updatedRouteData.distance ?? 0,
            dwt: vesselDwt,
            vessel_type: vesselProfile.type,
            fuel_type: fuelType,
          });

          const [agentRes, simRes, esgRes] = await Promise.allSettled([
            agentPromise, simPromise, esgPromise,
          ]);

          const agenticRouteData = { ...updatedRouteData };
          if (agentRes.status === "fulfilled") agenticRouteData.agentAnalysis = agentRes.value.data;
          if (simRes.status === "fulfilled") agenticRouteData.simulatorData = simRes.value.data;
          if (esgRes.status === "fulfilled") agenticRouteData.esgReport = esgRes.value.data;
          setSelectedRoute(agenticRouteData);
        } catch (agentErr) {
          console.warn("Agent swarm / simulator background fetch failed:", agentErr);
        }

        // Add Vessel Live Marker
        if (mapRef.current && trackRes.status === "fulfilled" && trackRes.value.data) {
          if (vesselMarkerRef.current) vesselMarkerRef.current.remove();

          const pos = trackRes.value.data.position;
          if (pos && typeof pos.lat === "number" && typeof pos.lon === "number") {
            const vesselIcon = L.divIcon({
              html: `<div style="background:hsl(0,59%,41%);padding:6px;border-radius:50%;border:2px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.5);">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3">
                  <circle cx="12" cy="12" r="10"/>
                  <path d="M12 2L12 22"/>
                  <path d="M2 12L22 12"/>
                </svg>
              </div>`,
              className: "",
              iconSize: [32, 32],
              iconAnchor: [16, 16],
            });

            vesselMarkerRef.current = L.marker([pos.lat, pos.lon], { icon: vesselIcon })
              .addTo(mapRef.current)
              .bindPopup(`<b>Live Tracking:</b> IMO_${vesselId}`)
              .openPopup();

            mapRef.current.setView([pos.lat, pos.lon], 4);
          }
        }
      } catch (intelligenceError) {
        console.error("Background intelligence fetch failed:", intelligenceError);
      }

      setIsCalculating(false);
      setIntelligenceTab("intelligence");
      setShowIntelligence(true);
    } catch (error: unknown) {
      console.error("Route optimization failed:", error);
      const axiosErr = error as { response?: { data?: { detail?: string }; status?: number }; message?: string };
      const detail = axiosErr?.response?.data?.detail || axiosErr?.message || "Unknown error";
      const status = axiosErr?.response?.status;
      alert(
        `Route calculation failed${status ? ` (${status})` : ""}: ${detail}\n\nPlease check input formats (e.g. '34.0,-118.0') or ensure backend is running.`
      );
      setIsCalculating(false);
    }
  };

  return (
    <div className="w-full h-full flex flex-col overflow-hidden relative bg-transparent">
      {/* Invisible logic components */}
      <DashboardHeader onOpenAnalytics={() => setShowAnalytics(true)} />

      {/* Main Container */}
      <div className="flex-1 relative overflow-hidden">
        
        {/* Map Container */}
        <div className="absolute inset-0 z-0 map-container">
          <div ref={mapContainerRef} className="w-full h-full" />
        </div>

        {/* Floating Route Search Panel (Replacing flex column) */}
        {!sidebarCollapsed && (
          <div className="absolute top-4 left-4 z-[1001] w-80 shadow-card bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200 overflow-hidden max-h-[calc(100%-32px)] flex flex-col">
          <div className="flex items-center justify-between px-4 py-2 border-b border-slate-200 bg-slate-50/50">
            <h3 className="font-heading font-semibold text-sm text-slate-800">Route Analysis</h3>
            <button onClick={() => setSidebarCollapsed(true)} className="text-slate-400 hover:text-slate-600 transition-colors">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
          </div>
            <ShipmentInputPanel loading={isCalculating} onSubmit={handleRouteSearch} />
          </div>
        )}

        {/* Re-open Sidebar Button */}
        {sidebarCollapsed && (
          <button
            onClick={() => setSidebarCollapsed(false)}
            title="Open Route Search"
            className="absolute left-4 top-4 z-[1001] flex items-center justify-center p-3 rounded-full bg-white shadow-card border border-slate-200 text-slate-600 hover:text-slate-900 transition-all hover:scale-105"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 12h18M3 6h18M3 18h18"/></svg>
          </button>
        )}

        {/* Route Comparison Table floating at bottom center */}
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-[1001]">
          <RouteComparisonPanel />
        </div>


        {/* AIS Vessels toggle button */}
          <button
            onClick={() => setShowAisVessels((v) => !v)}
            title={showAisVessels ? "Hide AIS vessels" : "Show AIS vessels"}
            className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] flex items-center gap-2
              px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all select-none"
            style={{
              background: showAisVessels ? "rgba(14,165,233,0.85)" : "rgba(255,255,255,0.85)",
              border: `1px solid ${showAisVessels ? "#0ea5e9" : "rgba(15, 23, 42, 0.1)"}`,
              color: showAisVessels ? "#fff" : "#64748b",
              backdropFilter: "blur(6px)",
              boxShadow: showAisVessels ? "0 0 16px rgba(14,165,233,0.35)" : "none",
            }}
          >
            <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor">
              <path d="M12 2L20 20H12H4L12 2Z"/>
            </svg>
            {showAisVessels ? `AIS Vessels ON (${aisVesselCount})` : "AIS Vessels OFF"}
          </button>

          {/* Calculating spinner — full screen takeover inside map container */}
          {isCalculating && <AgentLoader />}

          {/* Analytics Panel */}
          {showAnalytics && (
            <AnalyticsPanel onClose={() => setShowAnalytics(false)} />
          )}

        {/* Route Intelligence Panel — right side, full height */}
        {showIntelligence && selectedRoute && (
          <div className="absolute right-4 top-4 z-[1001] h-[calc(100%-32px)] w-[min(52rem,calc(100%-20rem))] overflow-hidden rounded-[28px] border border-slate-200/80 bg-white/95 shadow-[0_32px_100px_-48px_rgba(15,23,42,0.5)] backdrop-blur-xl animate-in slide-in-from-right-5 duration-300">
            <div className="flex h-full flex-col">
              {/* Panel header with route info + close */}
              <div className="flex items-center justify-between border-b border-slate-200 bg-[linear-gradient(135deg,rgba(8,47,73,0.04),rgba(14,116,144,0.08),rgba(251,191,36,0.06))] px-6 py-3 shrink-0">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-700">Route Intelligence</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-slate-900">
                    <span className="rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-sm font-semibold shadow-sm">
                      {selectedRoute.departure}
                    </span>
                    <span className="text-cyan-600 font-bold">→</span>
                    <span className="rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-sm font-semibold shadow-sm">
                      {selectedRoute.arrival}
                    </span>
                    {selectedRoute.distance && (
                      <span className="text-[11px] text-slate-500 font-medium">{selectedRoute.distance.toFixed(0)} NM</span>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => setShowIntelligence(false)}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-slate-300 hover:text-slate-900 transition-colors"
                >
                  Close
                </button>
              </div>

              {/* Tab switcher */}
              <div className="flex border-b border-slate-200 bg-slate-50/80 shrink-0">
                <button
                  onClick={() => setIntelligenceTab("intelligence")}
                  className={`flex items-center gap-2 px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider border-b-2 transition-all ${
                    intelligenceTab === "intelligence"
                      ? "border-cyan-500 text-cyan-700 bg-white"
                      : "border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Map className="h-3.5 w-3.5" />
                  Route Analysis
                </button>
                <button
                  onClick={() => setIntelligenceTab("delay")}
                  className={`flex items-center gap-2 px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider border-b-2 transition-all ${
                    intelligenceTab === "delay"
                      ? "border-cyan-500 text-cyan-700 bg-white"
                      : "border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <BarChart2 className="h-3.5 w-3.5" />
                  Delay &amp; Risk
                </button>
              </div>

              {/* Tab content */}
              <div className="flex-1 overflow-hidden">
                {intelligenceTab === "intelligence" ? (
                  <RouteIntelligencePanel
                    route={selectedRoute}
                    onClose={() => setShowIntelligence(false)}
                    hideHeader={true}
                  />
                ) : (
                  <div className="h-full overflow-y-auto bg-[radial-gradient(circle_at_top,rgba(14,116,144,0.08),transparent_40%),linear-gradient(180deg,#f8fafc_0%,#eef2f7_100%)] p-5">
                    <PredictiveDelayDashboard
                      loading={isCalculating}
                      request={analysisRequest}
                      route={selectedRoute}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════
          FIXED-POSITION FLOATING UI
          Rendered outside all map/panel containers so nothing
          clips or z-index-blocks them.
          ══════════════════════════════════════════════════════ */}
      {(() => {
        const phaseColors: Record<string, string> = {
          idle:      "rgba(14,165,233,0.9)",
          wake:      "rgba(234,179,8,0.9)",
          listening: "rgba(34,197,94,0.9)",
          thinking:  "rgba(168,85,247,0.9)",
          speaking:  "rgba(249,115,22,0.9)",
        };
        const phaseLabels: Record<string, string> = {
          idle:      "Captain Mode",
          wake:      "Awake…",
          listening: "Listening…",
          thinking:  "Analyzing…",
          speaking:  "Speaking",
        };
        const isVoiceActive = voicePhase !== "idle";
        // When intelligence panel is open shift FABs left so they don't overlap
        const fabRight = showIntelligence ? "calc(min(52rem, 100vw - 20rem) + 36px)" : "20px";
        const voiceColor = phaseColors[voicePhase] ?? phaseColors.idle;

        const stopVoice = () => {
          try { commandListeningStoppedRef.current = true; } catch {}
          try { recognitionRef.current?.stop(); } catch {}
          window.speechSynthesis?.cancel();
          syncVoicePhase("idle");
        };
        const toggleVoice = () => {
          if (isVoiceActive) { stopVoice(); return; }
          startCommandListening();
        };
        const toggleChat = (e: React.MouseEvent) => {
          e.stopPropagation();
          setShowAIChat(v => !v);
        };

        return (
          <>
            {/* ── FAB row: Voice + Chat side-by-side ── */}
            <div
              style={{
                position: "fixed",
                bottom: 24,
                right: fabRight,
                transition: "right 0.3s ease",
                display: "flex",
                flexDirection: "row",
                alignItems: "flex-end",
                gap: 14,
                zIndex: 9000,
                userSelect: "none",
                pointerEvents: "auto",
              }}
            >
              {/* ── Voice orb ── */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5 }}>
                <button
                  id="captain-voice-btn"
                  onClick={toggleVoice}
                  title="Captain Voice — click to speak"
                  style={{
                    width: 54, height: 54, borderRadius: "50%",
                    border: "none", cursor: "pointer",
                    background: voiceColor,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    boxShadow: isVoiceActive
                      ? `0 0 0 10px ${voiceColor.replace("0.9", "0.18")}, 0 4px 20px rgba(0,0,0,0.55)`
                      : "0 4px 14px rgba(0,0,0,0.5)",
                    transition: "background 0.25s, box-shadow 0.25s",
                    animation: isVoiceActive ? "pulse 1.4s ease-in-out infinite" : "none",
                  }}
                >
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"
                       stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="2" width="6" height="11" rx="3"/>
                    <path d="M5 10a7 7 0 0 0 14 0"/>
                    <line x1="12" y1="17" x2="12" y2="21"/>
                    <line x1="8" y1="21" x2="16" y2="21"/>
                  </svg>
                </button>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                  <span style={{
                    fontSize: 9, fontWeight: 700, color: "rgba(15, 23, 42, 0.8)",
                    letterSpacing: "0.05em", textShadow: "0 1px 8px rgba(0,0,0,0.95)",
                    textAlign: "center", whiteSpace: "nowrap",
                  }}>
                    {phaseLabels[voicePhase]}
                  </span>
                  {!wakeEnabled ? (
                    <button
                      onClick={(e) => { e.stopPropagation(); startWakeListening(); }}
                      style={{ fontSize: 10, padding: "4px 6px", borderRadius: 6, border: "none", cursor: "pointer", background: "rgba(15, 23, 42, 0.06)", color: "#fff" }}
                    >
                      Enable Wake
                    </button>
                  ) : (
                    <button
                      onClick={(e) => { e.stopPropagation(); stopWakeListening(); }}
                      style={{ fontSize: 10, padding: "4px 6px", borderRadius: 6, border: "none", cursor: "pointer", background: "rgba(15, 23, 42, 0.06)", color: "#fff" }}
                    >
                      Wake ON
                    </button>
                  )}
                </div>
              </div>

              {/* ── Chat orb ── */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5 }}>
                <button
                  id="ai-chat-fab-btn"
                  onClick={toggleChat}
                  title={showAIChat ? "Close AI Chat" : "Open Gubernator AI Chat"}
                  style={{
                    width: 54, height: 54, borderRadius: "50%",
                    border: "none", cursor: "pointer",
                    background: showAIChat ? "rgba(70,70,90,0.95)" : "rgba(99,102,241,0.95)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    boxShadow: showAIChat
                      ? "0 4px 14px rgba(0,0,0,0.5)"
                      : "0 0 20px rgba(99,102,241,0.55), 0 4px 14px rgba(0,0,0,0.5)",
                    transition: "background 0.25s, box-shadow 0.25s",
                  }}
                >
                  {showAIChat
                    ? <X style={{ width: 20, height: 20, color: "white" }} />
                    : <Bot style={{ width: 20, height: 20, color: "white" }} />}
                </button>
                <span style={{
                  fontSize: 9, fontWeight: 700, color: "rgba(15, 23, 42, 0.8)",
                  letterSpacing: "0.05em", textShadow: "0 1px 8px rgba(0,0,0,0.95)",
                  textAlign: "center", whiteSpace: "nowrap",
                }}>
                  {showAIChat ? "Close Chat" : "AI Chat"}
                </span>
              </div>
            </div>

            {/* ── Voice overlay panel ── */}
            {isVoiceActive && (
              <div style={{
                position: "fixed",
                bottom: 100,
                right: fabRight,
                transition: "right 0.3s ease",
                zIndex: 9001,
                width: 320,
                borderRadius: 16,
                overflow: "hidden",
                background: "rgba(255,255,255,0.96)",
                border: `1.5px solid ${voiceColor}`,
                boxShadow: `0 12px 48px rgba(0,0,0,0.8), 0 0 0 1px ${voiceColor.replace("0.9","0.1")}`,
                backdropFilter: "blur(24px)",
              }}>
                <div style={{ padding: "10px 14px", borderBottom: "1px solid rgba(15, 23, 42, 0.08)", display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: voiceColor, boxShadow: `0 0 8px ${voiceColor}`, animation: "pulse 1s infinite" }} />
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#fff", letterSpacing: "0.06em", textTransform: "uppercase" }}>Gubernator Bridge</span>
                  <button onClick={stopVoice} style={{ marginLeft: "auto", color: "rgba(15, 23, 42, 0.4)", fontSize: 20, lineHeight: 1, background: "none", border: "none", cursor: "pointer" }}>×</button>
                </div>
                {voiceTranscript && (
                  <div style={{ padding: "10px 14px", borderBottom: "1px solid rgba(15, 23, 42, 0.06)" }}>
                    <div style={{ fontSize: 10, color: "rgba(15, 23, 42, 0.35)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.08em" }}>Captain</div>
                    <div id="gub-voice-transcript" style={{ fontSize: 13, color: "rgba(15, 23, 42, 0.9)", fontStyle: "italic", lineHeight: 1.5 }}>{voiceTranscript}</div>
                  </div>
                )}
                {voiceReply && (
                  <div style={{ padding: "10px 14px" }}>
                    <div style={{ fontSize: 10, color: phaseColors.speaking, marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.08em" }}>⚓ Gubernator</div>
                    <div style={{ fontSize: 13, color: "rgba(15, 23, 42, 0.85)", lineHeight: 1.6 }}>{voiceReply}</div>
                  </div>
                )}
                {voicePhase === "thinking" && !voiceReply && (
                  <div style={{ padding: 14, display: "flex", gap: 6, justifyContent: "center" }}>
                    {[0, 1, 2].map(i => (
                      <div key={i} style={{ width: 8, height: 8, borderRadius: "50%", background: phaseColors.thinking, animation: `pulse 1s ease-in-out ${i * 0.2}s infinite` }} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ── Alternate Route Reasoning Panel ── */}
            {alternateRouteInfo && (
              <div
                style={{
                  position: "fixed",
                  bottom: 100,
                  left: 24,
                  zIndex: 9002,
                  width: 380,
                  borderRadius: 14,
                  background: "rgba(255,255,255,0.97)",
                  borderLeft: "4px solid #f59e0b",
                  border: "1px solid rgba(245,158,11,0.45)",
                  borderLeftWidth: 4,
                  boxShadow: "0 8px 32px rgba(0,0,0,0.55)",
                  overflow: "hidden",
                  fontFamily: "inherit",
                }}
                className="animate-in slide-in-from-bottom-4 duration-300"
              >
                {/* Header */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", borderBottom: "1px solid rgba(245,158,11,0.2)", background: "rgba(245,158,11,0.08)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 15 }}>↪</span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#f59e0b", letterSpacing: "0.08em", textTransform: "uppercase" }}>Alternate Route Suggested</span>
                  </div>
                  <button
                    onClick={dismissAlternateRoute}
                    style={{ color: "rgba(15, 23, 42, 0.4)", fontSize: 18, lineHeight: 1, background: "none", border: "none", cursor: "pointer", padding: "0 2px" }}
                    title="Dismiss alternate route"
                  >×</button>
                </div>

                {/* Hazard label */}
                <div style={{ padding: "8px 14px 4px", borderBottom: "1px solid rgba(15, 23, 42, 0.06)" }}>
                  <span style={{ fontSize: 10, color: "#ef4444", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>• Hazard avoided: </span>
                  <span style={{ fontSize: 12, color: "rgba(15, 23, 42, 0.8)" }}>{alternateRouteInfo.hazardSummary}</span>
                </div>

                {/* AI Reasoning */}
                <div style={{ padding: "10px 14px", borderBottom: "1px solid rgba(15, 23, 42, 0.06)" }}>
                  <div style={{ fontSize: 10, color: "rgba(15, 23, 42, 0.35)", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.08em" }}>Why this route was preferred</div>
                  <div style={{ fontSize: 12, color: "rgba(15, 23, 42, 0.82)", lineHeight: 1.65, fontStyle: "italic" }}>
                    "{alternateRouteInfo.reasoning}"
                  </div>
                </div>

                {/* Stats */}
                <div style={{ padding: "8px 14px 12px", display: "flex", flexWrap: "wrap", gap: "6px 16px" }}>
                  {alternateRouteInfo.originalDistanceNm > 0 && (
                    <div style={{ fontSize: 11, color: "rgba(15, 23, 42, 0.55)" }}>
                      <span style={{ color: "rgba(15, 23, 42, 0.35)" }}>Original: </span>
                      <span style={{ color: "rgba(15, 23, 42, 0.75)" }}>{Math.round(alternateRouteInfo.originalDistanceNm).toLocaleString()} nm</span>
                    </div>
                  )}
                  <div style={{ fontSize: 11, color: "rgba(15, 23, 42, 0.55)" }}>
                    <span style={{ color: "rgba(15, 23, 42, 0.35)" }}>Alternate: </span>
                    <span style={{ color: "#f59e0b", fontWeight: 600 }}>{Math.round(alternateRouteInfo.distanceNm).toLocaleString()} nm</span>
                    {alternateRouteInfo.originalDistanceNm > 0 && alternateRouteInfo.distanceNm > alternateRouteInfo.originalDistanceNm && (
                      <span style={{ color: "#fb923c", marginLeft: 4 }}>
                        (+{Math.round(alternateRouteInfo.distanceNm - alternateRouteInfo.originalDistanceNm).toLocaleString()} nm)
                      </span>
                    )}
                  </div>
                  {alternateRouteInfo.timeHours > 0 && (
                    <div style={{ fontSize: 11, color: "rgba(15, 23, 42, 0.55)" }}>
                      <span style={{ color: "rgba(15, 23, 42, 0.35)" }}>ETA: </span>
                      <span style={{ color: "rgba(15, 23, 42, 0.75)" }}>~{alternateRouteInfo.timeHours.toFixed(1)} h</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── AI Chat panel ── */}
            {showAIChat && (
              <div
                style={{
                  position: "fixed",
                  bottom: 100,
                  right: fabRight,
                  transition: "right 0.3s ease",
                  zIndex: 9001,
                  width: 380,
                  height: 500,
                  borderRadius: 14,
                  overflow: "hidden",
                }}
                className="shadow-2xl border border-border animate-in slide-in-from-bottom-4 duration-300"
                onClick={(e) => e.stopPropagation()}
              >
                <AIChatPanel />
              </div>
            )}
          </>
        );
      })()}
    </div>
  );
};


export default Dashboard;
