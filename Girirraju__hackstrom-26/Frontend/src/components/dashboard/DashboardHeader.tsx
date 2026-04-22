import { useEffect, useState } from "react";
import { useRouteContext } from "@/context/RouteContext";
import intelligenceApi from "@/api/intelligence";
import AppNav from "@/components/shared/AppNav";

const DashboardHeader = ({ onOpenAnalytics }: { onOpenAnalytics?: () => void }) => {
  const { route } = useRouteContext();
  const [ciiRating, setCiiRating] = useState<string | null>(null);
  const [attainedCii, setAttainedCii] = useState<number | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  useEffect(() => {
    if (!route || !route.co2 || !route.distance) {
      setCiiRating(null);
      setAttainedCii(null);
      return;
    }
    let mounted = true;
    (async () => {
      setAnalyticsLoading(true);
      try {
        const co2 = Number(route.co2) || 0;
        const distanceNm = Number(route.distance) || 0;
        const dwtFallback = 50000;
        const res = await intelligenceApi.getCIIRating(co2, distanceNm, dwtFallback);
        const data = res?.data ?? res;
        if (!mounted) return;
        const rating = data?.rating ?? null;
        const attained = data?.attained_cii;
        setCiiRating(rating);
        setAttainedCii(typeof attained === "number" ? attained : null);
        if (rating === "D" || rating === "E") {
          Promise.allSettled([
            intelligenceApi.runAgentSwarm({
              route_coords: (route.coordinates || []).map((c: any) => [c[0], c[1]]),
              distance_nm: distanceNm,
              speed_knots: 12,
              vessel_dwt: dwtFallback,
            }),
            intelligenceApi.runSimulation({
              distance_nm: distanceNm,
              speed_knots: 12,
              vessel_dwt: dwtFallback,
            }),
          ]).catch(() => {});
        }
      } catch {
        setCiiRating(null);
        setAttainedCii(null);
      } finally {
        if (mounted) setAnalyticsLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [route]);

  return null;
};

export default DashboardHeader;
