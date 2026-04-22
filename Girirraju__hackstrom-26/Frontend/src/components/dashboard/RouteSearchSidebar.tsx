import React, { useState, useEffect } from "react";
import { MapPin, Navigation, Anchor, Search, ChevronRight, AlertTriangle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import apiClient from "@/api/client";
import intelligenceApi from "@/api/intelligence";
import { useRouteContext } from "@/context/RouteContext";

interface Vessel {
  id: number;
  name: string;
  type: string;
}

interface RouteSearchSidebarProps {
  onSearch: (departure: string, arrival: string, vesselId: number, routingMode: string) => void;
}

const RouteSearchSidebar = ({ onSearch }: RouteSearchSidebarProps) => {
  const { route, setRoute, clearRoute } = useRouteContext();
  const [departure, setDeparture] = useState(route?.departure ?? "");
  const [arrival, setArrival] = useState(route?.arrival ?? "");
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [ports, setPorts] = useState<string[]>([]);
  const [selectedVesselId, setSelectedVesselId] = useState<number | "">("" );
  const [routingMode, setRoutingMode] = useState<string>("smart_optimized");
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null); // null = checking

  // Variants come from route context (set by Dashboard after optimization)
  const variants: any[] = route?.variants || [];
  const compareVariantIds: string[] = (route as any)?.compareVariantIds || [];

  useEffect(() => {
    if (variants.length > 0 && compareVariantIds.length === 0) {
      const initial = variants.slice(0, Math.min(2, variants.length)).map((v) => v.id);
      setRoute({
        ...(route || {}),
        selectedVariantId: initial[0] || variants[0].id,
        compareVariantIds: initial,
      } as any);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variants.length]);

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        const [vesselsRes, portsRes] = await Promise.all([
          apiClient.get("/optimization/vessels"),
          apiClient.get("/optimization/ports"),
        ]);
        setVessels(vesselsRes.data);
        if (vesselsRes.data.length > 0) setSelectedVesselId(vesselsRes.data[0].id);
        setPorts(portsRes.data);
        setBackendOnline(true);
      } catch (error) {
        console.error("Failed to fetch initial data:", error);
        setBackendOnline(false);
      }
    };
    fetchInitialData();
  }, []);

  const resolveLocation = async (s: string): Promise<[number, number] | null> => {
    const raw = s.trim();
    const parts = raw.split(",");
    if (parts.length === 2) {
      const a = parseFloat(parts[0]);
      const b = parseFloat(parts[1]);
      if (!isNaN(a) && !isNaN(b)) return [a, b];
    }
    try {
      const res = await intelligenceApi.geocode(raw);
      if (res?.data?.lat != null && res?.data?.lon != null) {
        return [Number(res.data.lat), Number(res.data.lon)];
      }
    } catch { /* ignore */ }
    return null;
  };

  // "Optimise Route" — delegates to Dashboard's handleRouteSearch which fetches
  // variants, intelligence data, and opens the RouteIntelligencePanel.
  const canOptimise = departure.trim() !== "" && arrival.trim() !== "" && selectedVesselId !== "" && backendOnline === true;

  const handleOptimise = () => {
    if (!canOptimise) {
      if (backendOnline === false) {
        alert("Backend is offline. Please start the server and try again.");
      } else {
        alert("Please provide departure, arrival and select a vessel.");
      }
      return;
    }
    setIsOptimizing(true);
    try {
      onSearch(departure, arrival, Number(selectedVesselId), routingMode);
    } finally {
      setTimeout(() => setIsOptimizing(false), 800);
    }
  };

  const handleClearRoute = () => {
    clearRoute();
    setDeparture("");
    setArrival("");
  };

  return (
    <div className="flex flex-col overflow-hidden h-full">

      {/* ── Form ── */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">

        {/* Port datalist (hidden) */}
        <datalist id="ports-list">
          {ports.map((p, idx) => <option key={idx} value={p} />)}
        </datalist>

        {/* Departure */}
        <div className="space-y-1.5">
          <Label htmlFor="departure" className="text-xs font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-primary" />
            Departure
          </Label>
          <Input
            id="departure"
            type="text"
            list="ports-list"
            value={departure}
            onChange={(e) => setDeparture(e.target.value)}
            placeholder="Port name or lat,lon"
            className="h-9 text-sm bg-sidebar-accent/60 border-sidebar-border placeholder:text-muted-foreground/50"
          />
        </div>

        {/* Arrival */}
        <div className="space-y-1.5">
          <Label htmlFor="arrival" className="text-xs font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-emerald-500" />
            Arrival
          </Label>
          <Input
            id="arrival"
            type="text"
            list="ports-list"
            value={arrival}
            onChange={(e) => setArrival(e.target.value)}
            placeholder="Port name or lat,lon"
            className="h-9 text-sm bg-sidebar-accent/60 border-sidebar-border placeholder:text-muted-foreground/50"
          />
        </div>

        {/* Vessel */}
        <div className="space-y-1.5">
          <Label htmlFor="vessel" className="text-xs font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
            <Anchor className="h-3.5 w-3.5 text-primary" />
            Vessel
          </Label>
          <select
            id="vessel"
            title="Select a vessel"
            className="flex h-9 w-full rounded-md border border-sidebar-border bg-sidebar-accent/60 px-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            value={selectedVesselId}
            onChange={(e) => setSelectedVesselId(Number(e.target.value))}
          >
            <option value="">Select vessel…</option>
            {vessels.map((v) => (
              <option key={v.id} value={v.id}>{v.name} — {v.type}</option>
            ))}
          </select>
        </div>

        {/* Routing Mode */}
        <div className="space-y-1.5">
          <Label htmlFor="routingMode" className="text-xs font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
            <Navigation className="h-3.5 w-3.5 text-primary" />
            Routing Mode
          </Label>
          <select
            id="routingMode"
            title="Select routing mode"
            className="flex h-9 w-full rounded-md border border-sidebar-border bg-sidebar-accent/60 px-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            value={routingMode}
            onChange={(e) => setRoutingMode(e.target.value)}
          >
            <option value="smart_optimized">Smart Optimized Route</option>
            <option value="fastest">Fastest Route</option>
            <option value="fuel_conserved">Fuel Conserved Route</option>
            <option value="co2_conserved">CO2 Conserved Route</option>
            <option value="cost_conserved">Cost Conserved Route</option>
          </select>
        </div>

        {backendOnline === false && (
          <div className="rounded-md bg-destructive/10 border border-destructive/30 px-3 py-2 text-[11px] text-destructive flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span><strong>Backend offline.</strong> Start the server&nbsp;(<code>uvicorn app.main:app --reload --port 8000</code>) then refresh.</span>
          </div>
        )}

        {/* Divider */}
        <div className="border-t border-sidebar-border" />

        {/* Action button */}
        <div>
          <Button
            type="button"
            className="w-full h-9 text-sm font-semibold"
            onClick={handleOptimise}
            disabled={isOptimizing || !canOptimise}
            title={!departure || !arrival ? "Enter departure and arrival first" : backendOnline === false ? "Backend offline" : undefined}
          >
            {isOptimizing ? (
              <span className="flex items-center gap-2"><span className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />Optimising…</span>
            ) : (
              <span className="flex items-center gap-2"><Search className="h-3.5 w-3.5" />Optimise Route</span>
            )}
          </Button>
        </div>

        {(route?.coordinates?.length ?? 0) > 0 && (
          <button
            onClick={handleClearRoute}
            className="w-full text-[11px] text-muted-foreground hover:text-destructive flex items-center justify-center gap-1 transition-colors py-1"
          >
            <X className="h-3 w-3" /> Clear current route
          </button>
        )}

      </div>

      {/* ── Footer hint ── */}
      <div className="px-4 py-3 border-t border-sidebar-border bg-sidebar-accent/20">
        <p className="text-[10px] text-muted-foreground leading-relaxed">
          Enter a port name or <span className="text-foreground/60 font-mono">lat,lon</span>. Use <em>Sample</em> for marine data, or <em>Optimise</em> for AI-computed variants.
        </p>
      </div>
    </div>
  );
};

export default RouteSearchSidebar;
