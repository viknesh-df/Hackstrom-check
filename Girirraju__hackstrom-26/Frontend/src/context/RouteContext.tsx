import React, { createContext, useContext, useState, useEffect } from "react";

export type Waypoint = [number, number];

type RouteState = {
  departure?: string;
  arrival?: string;
  coordinates: Waypoint[];
  distance?: number;
  fuel?: number;
  co2?: number;
  time?: number;
  warnings?: string[];
  variants?: Array<{
    id: string;
    label?: string;
    color?: string;
    coordinates: Waypoint[];
    distance?: number;
    fuel?: number;
    time?: number;
  }>;
  selectedVariantId?: string | null;
  compareVariantIds?: string[];
};

type RouteContextType = {
  route: RouteState;
  setRoute: (r: Partial<RouteState>) => void;
  clearRoute: () => void;
  selectVariant: (id: string | null) => void;
};

const defaultState: RouteState = {
  coordinates: [],
  variants: [],
  selectedVariantId: null,
  compareVariantIds: [],
};

const RouteContext = createContext<RouteContextType | undefined>(undefined);

export const RouteProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRouteState] = useState<RouteState>(() => {
    try {
      const raw = localStorage.getItem("gubernator_route_v1");
      if (!raw) return defaultState;
      const parsed: RouteState = JSON.parse(raw);
      // Discard stale route if it has no departure AND no arrival — it would
      // show a phantom route on the map with no context for the user.
      if (!parsed.departure && !parsed.arrival) {
        localStorage.removeItem("gubernator_route_v1");
        return defaultState;
      }
      return parsed;
    } catch {
      return defaultState;
    }
  });


  useEffect(() => {
    try {
      localStorage.setItem("gubernator_route_v1", JSON.stringify(route));
    } catch {
      // ignore storage errors
    }
  }, [route]);

  const setRoute = (r: Partial<RouteState>) => {
    setRouteState((prev) => ({ ...prev, ...r }));
  };

  const clearRoute = () => {
    setRouteState(defaultState);
    try {
      localStorage.removeItem("gubernator_route_v1");
    } catch {}
  };

  const selectVariant = (id: string | null) => {
    setRouteState((prev) => ({ ...prev, selectedVariantId: id }));
  };

  return (
    <RouteContext.Provider value={{ route, setRoute, clearRoute, selectVariant }}>
      {children}
    </RouteContext.Provider>
  );
};

export const useRouteContext = () => {
  const ctx = useContext(RouteContext);
  if (!ctx) {
    throw new Error("useRouteContext must be used inside RouteProvider");
  }
  return ctx;
};

export default RouteContext;

