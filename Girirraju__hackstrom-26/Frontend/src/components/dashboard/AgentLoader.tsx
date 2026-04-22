import React, { useState, useEffect } from "react";
import { Cpu, CheckCircle2, Circle, Loader2, CloudRain, Activity, Anchor, Leaf } from "lucide-react";

const AGENTS = [
  { id: "weather", name: "Meteorological Intelligence Agent", icon: CloudRain },
  { id: "seismic", name: "Seismic & Hazard Agent", icon: Activity },
  { id: "spatial", name: "Spatial Compliance Agent", icon: Anchor },
  { id: "cii", name: "Carbon Intensity (CII) Agent", icon: Leaf },
  { id: "routing", name: "Vessel Routing Engine", icon: Cpu }
];

const AgentLoader = () => {
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    // We want to simulate stepping through agents until all are loaded.
    // If the actual backend returns faster, the component unmounts naturally when isCalculating becomes false.
    let currentStep = 0;
    
    // Create a generic interval that steps up every ~800ms
    const interval = setInterval(() => {
      currentStep++;
      if (currentStep < AGENTS.length) {
        setActiveStep(currentStep);
      } else {
        // Stop incrementing if we completed all
        clearInterval(interval);
      }
    }, 2400);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="absolute inset-0 z-[2000] flex items-center justify-center pointer-events-auto">
      {/* Heavy Backdrop */}
      <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" />
      
      {/* Modal */}
      <div className="relative bg-card border border-primary/20 shadow-2xl rounded-2xl p-8 w-[450px] max-w-full overflow-hidden">
        {/* Glow effect */}
        <div className="absolute -top-10 -left-10 w-40 h-40 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-accent/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col items-center mb-8 relative z-10">
          <div className="relative mb-4">
            <div className="absolute inset-0 bg-primary/20 blur-xl rounded-full" />
            <Cpu className="h-10 w-10 text-primary animate-pulse relative z-10" />
          </div>
          <h3 className="text-xl font-heading font-bold text-foreground uppercase tracking-wider">
            Gubernator System
          </h3>
          <p className="text-xs text-muted-foreground uppercase tracking-widest mt-1 text-center">
            Orchestrating Multi-Agent Framework
          </p>
        </div>

        <div className="space-y-3 relative z-10">
          {AGENTS.map((agent, idx) => {
            const isCompleted = idx < activeStep;
            const isCurrent = idx === activeStep;
            
            const Icon = agent.icon;
            
            return (
              <div 
                key={agent.id}
                className={`flex items-center gap-4 p-3 rounded-lg border transition-all duration-300 ${
                  isCurrent ? "bg-primary/5 border-primary/30 shadow-[0_0_15px_rgba(30,144,255,0.15)] scale-105" : 
                  isCompleted ? "bg-card border-border/50 opacity-80" : "bg-card/50 border-transparent opacity-40"
                }`}
              >
                <div className={`flex-shrink-0 ${isCurrent ? "text-primary" : isCompleted ? "text-green-400" : "text-muted-foreground"}`}>
                  <Icon className="w-5 h-5" />
                </div>
                
                <div className="flex-1 min-w-0">
                  <h4 className={`text-sm font-semibold truncate ${isCurrent ? "text-foreground" : "text-foreground/80"}`}>
                    {agent.name}
                  </h4>
                  <p className="text-[10px] uppercase tracking-wider font-mono mt-0.5">
                    {isCompleted ? (
                      <span className="text-green-400">Agent Output Rendered</span>
                    ) : isCurrent ? (
                      <span className="text-primary animate-pulse">Initializing Agent...</span>
                    ) : (
                      <span className="text-muted-foreground">Pending Sequence</span>
                    )}
                  </p>
                </div>
                
                <div className="flex-shrink-0">
                  {isCompleted ? (
                    <CheckCircle2 className="w-5 h-5 text-green-400" />
                  ) : isCurrent ? (
                    <Loader2 className="w-5 h-5 text-primary animate-spin" />
                  ) : (
                    <Circle className="w-5 h-5 text-muted-foreground" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default AgentLoader;
