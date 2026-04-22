import React, { useState } from "react";
import { ChevronUp, ChevronDown } from "lucide-react";
import { useRouteContext } from "@/context/RouteContext";

const RouteComparisonPanel = () => {
  const { route, setRoute } = useRouteContext();
  const [collapsed, setCollapsed] = useState(false);

  const variants = route?.variants || [];
  const compareVariantIds = (route as any)?.compareVariantIds || [];

  if (variants.length === 0) return null;

  // Filter the variants to only those currently selected for comparison, or show all if none are specifically selected
  const displayVariants = compareVariantIds.length > 0 
    ? variants.filter(v => compareVariantIds.includes(v.id))
    : variants;

  return (
    <div className="bg-white/95 backdrop-blur-md border border-slate-200 shadow-card rounded-xl overflow-hidden flex flex-col w-auto min-w-[450px]">
      <div 
        className="flex items-center justify-between px-4 py-2 border-b border-slate-200 cursor-pointer bg-slate-50/50"
        onClick={() => setCollapsed(!collapsed)}
      >
        <span className="font-heading font-semibold text-sm text-slate-800">Route Comparison</span>
        <button className="text-slate-400 hover:text-slate-600 transition-colors">
          {collapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>
      
      {!collapsed && (
        <div className="p-2">
          <table className="w-full text-xs text-slate-700">
            <thead className="text-slate-500 border-b border-slate-100 uppercase bg-slate-50/50">
              <tr>
                <th className="py-2 px-3 text-left font-semibold">Route</th>
                <th className="py-2 px-3 text-right font-semibold">Distance (NM)</th>
                <th className="py-2 px-3 text-right font-semibold">ETA</th>
                <th className="py-2 px-3 text-right font-semibold">Fuel Consumption (MT)</th>
              </tr>
            </thead>
            <tbody>
              {displayVariants.map((v, idx) => {
                const isPrimary = route?.selectedVariantId === v.id;
                
                // Format ETA from hours to HH:MM assuming hours is available as v.time
                let etaStr = "—";
                if (v.time) {
                  const hrs = Math.floor(v.time);
                  const mins = Math.round((v.time - hrs) * 60);
                  etaStr = `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
                }
                
                return (
                  <tr 
                    key={v.id} 
                    className={`border-b border-slate-50 hover:bg-slate-50/80 cursor-pointer transition-colors ${isPrimary ? 'bg-indigo-50/50' : ''}`}
                    onClick={() => setRoute({ ...(route || {}), selectedVariantId: v.id } as any)}
                  >
                    <td className="py-2 px-3 font-medium flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: v.color || '#ccc' }} />
                      {v.label.replace('Variant ', '')} {isPrimary ? "(Selected)" : ""}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums">{v.distance ? v.distance.toFixed(2) : "—"}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{etaStr}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{v.fuel ? v.fuel.toFixed(2) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default RouteComparisonPanel;
