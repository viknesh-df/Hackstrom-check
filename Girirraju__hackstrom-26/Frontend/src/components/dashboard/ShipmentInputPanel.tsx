import React, { startTransition, useEffect, useState } from "react";
import { Anchor, CalendarClock, MapPin, AlertCircle, ShieldAlert, ShipWheel } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import apiClient from "@/api/client";

export interface VesselProfile {
  id: number;
  name: string;
  type: string;
  max_speed_knots?: number;
  fuel_consumption_rate_mt_per_day?: number;
  deadweight_tonnage?: number;
  fuel_type?: string;
  beam_m?: number;
  draft_design_m?: number;
}

export interface ShipmentAnalysisRequest {
  departure: string;
  destination: string;
  etaDays: number;
  priority: "Low" | "Medium" | "High";
  vesselId: number;
  vesselProfile: VesselProfile;
  routingMode: string;
}

interface ShipmentInputPanelProps {
  loading: boolean;
  onSubmit: (payload: ShipmentAnalysisRequest) => void;
}

const PRIORITY_OPTIONS: Array<ShipmentAnalysisRequest["priority"]> = ["Low", "Medium", "High"];

const ShipmentInputPanel = ({ loading, onSubmit }: ShipmentInputPanelProps) => {
  const [departure, setDeparture] = useState("");
  const [destination, setDestination] = useState("");
  const [etaDays, setEtaDays] = useState("");
  const [priority, setPriority] = useState<ShipmentAnalysisRequest["priority"]>("Medium");
  const [routingMode, setRoutingMode] = useState("smart_optimized");
  const [vessels, setVessels] = useState<VesselProfile[]>([]);
  const [ports, setPorts] = useState<string[]>([]);
  const [selectedVesselId, setSelectedVesselId] = useState<number | "">("");
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [vesselError, setVesselError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const fetchInitialData = async () => {
      try {
        setVesselError(null);
        const [vesselsRes, portsRes] = await Promise.all([
          apiClient.get("/optimization/vessels"),
          apiClient.get("/optimization/ports"),
        ]);

        if (!active) return;

        const liveVessels: VesselProfile[] = vesselsRes.data || [];
        
        if (liveVessels.length === 0) {
          setVesselError("No vessels available. Check backend data.");
        }

        startTransition(() => {
          setVessels(liveVessels);
          setPorts(portsRes.data || []);
          setSelectedVesselId(liveVessels[0]?.id ?? "");
          setBackendOnline(true);
        });
      } catch (error) {
        console.error("Failed to load live shipment analysis inputs:", error);
        if (!active) return;
        setBackendOnline(false);
        setVesselError("Failed to load vessels. Check backend connection.");
      }
    };

    fetchInitialData();
    return () => {
      active = false;
    };
  }, []);

  const selectedVessel = vessels.find((vessel) => vessel.id === selectedVesselId);
  const canSubmit =
    backendOnline === true &&
    departure.trim() !== "" &&
    destination.trim() !== "" &&
    etaDays.trim() !== "" &&
    Number(etaDays) > 0 &&
    Boolean(selectedVessel);

  const handleSubmit = () => {
    if (!canSubmit || !selectedVessel) {
      if (backendOnline === false) {
        alert("Backend is offline. Please start the API server and try again.");
        return;
      }

      alert("Please complete departure, destination, ETA, and vessel selection.");
      return;
    }

    onSubmit({
      departure: departure.trim(),
      destination: destination.trim(),
      etaDays: Number(etaDays),
      priority,
      vesselId: selectedVessel.id,
      vesselProfile: selectedVessel,
      routingMode,
    });
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white/96">
      <div className="border-b border-slate-200 bg-[linear-gradient(135deg,rgba(8,47,73,0.04),rgba(14,116,144,0.08),rgba(251,191,36,0.06))] px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan-700">AI Decision Dashboard</p>
            <h3 className="mt-2 font-heading text-lg font-bold text-slate-900">Route Analysis</h3>
            <p className="mt-1 text-xs leading-5 text-slate-600">
              Live analysis uses the routing, risk, simulation, and intelligence services already running in the backend.
            </p>
          </div>
          <div className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 shadow-sm">
            {backendOnline === false ? "Backend Offline" : backendOnline === true ? "Live Services Ready" : "Checking Services"}
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <datalist id="live-ports-list">
          {ports.map((port) => (
            <option key={port} value={port} />
          ))}
        </datalist>

        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            <ShipWheel className="h-3.5 w-3.5 text-amber-600" />
            Live Routing Context
          </div>
          <p className="text-xs leading-5 text-slate-500">
            These inputs are required because delay and risk projections are calculated from a live route optimization using the selected origin, destination, and voyage parameters.
          </p>

          <div className="space-y-2">
            <Label htmlFor="departure" className="text-xs font-medium text-slate-600">Departure</Label>
            <div className="relative">
              <Anchor className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="departure"
                list="live-ports-list"
                value={departure}
                onChange={(event) => setDeparture(event.target.value)}
                placeholder="Enter a port name or latitude,longitude"
                className="h-10 border-slate-200 bg-white pl-10"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="destination" className="text-xs font-medium text-slate-600">Destination</Label>
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="destination"
                list="live-ports-list"
                value={destination}
                onChange={(event) => setDestination(event.target.value)}
                placeholder="Enter a port name or latitude,longitude"
                className="h-10 border-slate-200 bg-white pl-10"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="eta-days" className="text-xs font-medium text-slate-600">ETA Days</Label>
              <div className="relative">
                <CalendarClock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="eta-days"
                  type="number"
                  min="1"
                  step="0.5"
                  value={etaDays}
                  onChange={(event) => setEtaDays(event.target.value)}
                  className="h-10 border-slate-200 bg-white pl-10"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="priority" className="text-xs font-medium text-slate-600">Priority</Label>
              <select
                id="priority"
                title="Select shipment priority"
                value={priority}
                onChange={(event) => setPriority(event.target.value as ShipmentAnalysisRequest["priority"])}
                className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none ring-0"
              >
                {PRIORITY_OPTIONS.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="vessel" className="text-xs font-medium text-slate-600">Vessel</Label>
            {vesselError && (
              <div className="flex items-center gap-2 rounded-md bg-red-50 p-2 text-xs text-red-700">
                <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
                <span>{vesselError}</span>
              </div>
            )}
            <select
              id="vessel"
              title="Select vessel"
              value={selectedVesselId}
              onChange={(event) => setSelectedVesselId(event.target.value ? Number(event.target.value) : "")}
              className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none ring-0"
              disabled={vessels.length === 0}
            >
              <option value="">{vessels.length === 0 ? "No vessels available" : "Select vessel"}</option>
              {vessels.map((vessel) => (
                <option key={vessel.id} value={vessel.id}>
                  {vessel.name} - {vessel.type}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="routing-mode" className="text-xs font-medium text-slate-600">Routing Mode</Label>
            <select
              id="routing-mode"
              title="Select routing mode"
              value={routingMode}
              onChange={(event) => setRoutingMode(event.target.value)}
              className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none ring-0"
            >
              <option value="smart_optimized">Smart Optimized</option>
              <option value="fastest">Fastest</option>
              <option value="fuel_conserved">Fuel Conserved</option>
              <option value="co2_conserved">CO2 Conserved</option>
              <option value="cost_conserved">Cost Conserved</option>
            </select>
          </div>
        </section>

        {selectedVessel && (
          <section className="rounded-2xl border border-slate-200 bg-[linear-gradient(135deg,rgba(14,116,144,0.06),rgba(255,255,255,0.95))] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              <ShieldAlert className="h-3.5 w-3.5 text-cyan-700" />
              Vessel Profile in Use
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs text-slate-600">
              <div className="rounded-xl border border-white/70 bg-white/80 p-3">
                <p className="text-[11px] uppercase tracking-[0.14em] text-slate-400">Max Speed</p>
                <p className="mt-1 font-semibold text-slate-900">{selectedVessel.max_speed_knots ?? "—"} knots</p>
              </div>
              <div className="rounded-xl border border-white/70 bg-white/80 p-3">
                <p className="text-[11px] uppercase tracking-[0.14em] text-slate-400">DWT</p>
                <p className="mt-1 font-semibold text-slate-900">{selectedVessel.deadweight_tonnage ?? "—"}</p>
              </div>
              <div className="rounded-xl border border-white/70 bg-white/80 p-3">
                <p className="text-[11px] uppercase tracking-[0.14em] text-slate-400">Fuel Type</p>
                <p className="mt-1 font-semibold text-slate-900">{selectedVessel.fuel_type ?? "—"}</p>
              </div>
              <div className="rounded-xl border border-white/70 bg-white/80 p-3">
                <p className="text-[11px] uppercase tracking-[0.14em] text-slate-400">Burn Rate</p>
                <p className="mt-1 font-semibold text-slate-900">{selectedVessel.fuel_consumption_rate_mt_per_day ?? "—"} MT/day</p>
              </div>
            </div>
          </section>
        )}
      </div>

      <div className="border-t border-slate-200 bg-white px-4 py-4">
        <Button
          type="button"
          onClick={handleSubmit}
          disabled={loading || !canSubmit}
          className="h-11 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800"
        >
          {loading ? (
            <span className="flex items-center gap-2">
              <span className="h-3.5 w-3.5 rounded-full border-2 border-white/70 border-t-transparent animate-spin" />
              Analyzing risk...
            </span>
          ) : (
            "Analyze Risk"
          )}
        </Button>
      </div>
    </div>
  );
};

export default ShipmentInputPanel;
