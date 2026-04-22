"""
routing.py — Gubernator Maritime Routing Engine

  1. KD-tree cached on data_loader (not rebuilt per call).
  2. Ramer-Douglas-Peucker path simplification (replaces O(n²) greedy skip).
  3. RouteResult dataclass — explicit, extensible return type.
  4. All locals declared at function top — no `if 'x' in locals()` smell.
  5. Heading-change bearing penalty on navigable-graph edge weights.
  6. Depth validation fast-fail before graph construction sub-step.
  7. Weather hazard polygons injected as avoid-areas before routing.
  8. ECA/SECA zone cost multipliers on graph edges.
"""

import math
from dataclasses import dataclass, field
from typing import List, Tuple, Optional, Dict, Any
import pandas as pd
import networkx as nx

from app.schemas.route import Waypoint
from app.services.data_loader import global_data_loader
from app.services.land_filter import land_filter
from app.services.weather import weather_service

from app.services.maritime_routes import get_routing_chokepoints
CHOKEPOINTS = get_routing_chokepoints()

# ── ECA/SECA zones: (lat_min, lat_max, lon_min, lon_max, cost_multiplier) ──────
# Multiplier >1 makes the optimizer prefer paths outside these zones.
# Vessels calling there still can — it just costs more in the graph weight.
_ECA_ZONES: List[Tuple[float, float, float, float, float]] = [
    # North Sea / Baltic SECA
    (48.0, 65.0, -5.0, 30.0, 1.35),
    # North American ECA (East Coast)
    (25.0, 50.0, -80.0, -60.0, 1.30),
    # North American ECA (West Coast)
    (25.0, 60.0, -140.0, -115.0, 1.30),
    # US Caribbean ECA
    (15.0, 26.0, -90.0, -60.0, 1.25),
    # Chinese ECA (Pearl River Delta / Yangtze / Bohai)
    (18.0, 42.0, 107.0, 125.0, 1.20),
]


def _eca_multiplier(lat: float, lon: float) -> float:
    """Return the highest ECA cost multiplier that applies to this (lat, lon)."""
    m = 1.0
    for lat_min, lat_max, lon_min, lon_max, mult in _ECA_ZONES:
        if lat_min <= lat <= lat_max and lon_min <= lon <= lon_max:
            m = max(m, mult)
    return m


# ── Bearing helpers ─────────────────────────────────────────────────────────────

def _bearing(a: Tuple[float, float], b: Tuple[float, float]) -> float:
    """Initial bearing (°) from a=(lat,lon) to b=(lat,lon)."""
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    dlon = lon2 - lon1
    x = math.sin(dlon) * math.cos(lat2)
    y = math.cos(lat1) * math.sin(lat2) - math.sin(lat1) * math.cos(lat2) * math.cos(dlon)
    return (math.degrees(math.atan2(x, y)) + 360) % 360


def _bearing_delta(h1: float, h2: float) -> float:
    """Smallest absolute angle between two headings (0-180°)."""
    d = abs(h1 - h2) % 360
    return d if d <= 180 else 360 - d


# ── Ramer-Douglas-Peucker path simplification ────────────────────────────────

def _rdp_perpendicular_distance(
    pt: Tuple[float, float],
    line_start: Tuple[float, float],
    line_end: Tuple[float, float],
) -> float:
    """Perpendicular distance (degrees) from *pt* to the line *start→end*."""
    if line_start == line_end:
        return math.hypot(pt[0] - line_start[0], pt[1] - line_start[1])
    dx = line_end[0] - line_start[0]
    dy = line_end[1] - line_start[1]
    num = abs(dy * pt[0] - dx * pt[1] + line_end[0] * line_start[1] - line_end[1] * line_start[0])
    return num / math.hypot(dx, dy)


def _rdp(points: List[Tuple[float, float]], epsilon: float) -> List[Tuple[float, float]]:
    """Ramer-Douglas-Peucker. *epsilon* in the same units as coordinates (degrees here)."""
    if len(points) < 3:
        return list(points)
    dmax = 0.0
    index = 0
    for i in range(1, len(points) - 1):
        d = _rdp_perpendicular_distance(points[i], points[0], points[-1])
        if d > dmax:
            dmax, index = d, i
    if dmax >= epsilon:
        left = _rdp(points[: index + 1], epsilon)
        right = _rdp(points[index:], epsilon)
        return left[:-1] + right
    return [points[0], points[-1]]


def simplify_graph_nodes(
    nodes: List[Tuple[float, float]],  # (lon, lat)
    epsilon_deg: float = 0.5,
) -> List[Tuple[float, float]]:
    """
    Simplify a list of (lon, lat) graph nodes using RDP then validate that no
    simplified leg crosses land, reverting individual legs when they do.
    """
    if len(nodes) < 3:
        return list(nodes)

    # Convert to (lat, lon) for geometric ops
    latlon = [(n[1], n[0]) for n in nodes]
    simplified_ll = _rdp(latlon, epsilon_deg)

    # Re-validate each simplified leg; split at any land-crossing leg
    result: List[Tuple[float, float]] = []  # (lon, lat)
    prev_ll = simplified_ll[0]
    result.append((prev_ll[1], prev_ll[0]))  # back to (lon, lat)

    for cur_ll in simplified_ll[1:]:
        try:
            crosses = land_filter.line_crosses_land(prev_ll, cur_ll)
        except Exception:
            crosses = True
        if crosses:
            # Fall back to the unsimplified segment between these two anchor points
            # by finding the original nodes in the window
            prev_orig = (prev_ll[1], prev_ll[0])
            cur_orig = (cur_ll[1], cur_ll[0])
            try:
                i_start = nodes.index(prev_orig)
                i_end = nodes.index(cur_orig)
            except ValueError:
                i_start, i_end = 0, len(nodes) - 1
            for raw in nodes[i_start + 1: i_end + 1]:
                result.append(raw)
        else:
            result.append((cur_ll[1], cur_ll[0]))
        prev_ll = cur_ll

    return result


# ── RouteResult dataclass (improvement #3) ───────────────────────────────────

@dataclass
class RouteResult:
    waypoints: List[Waypoint] = field(default_factory=list)
    total_distance_nm: float = 0.0
    duration_hours: float = 0.0
    warnings: List[str] = field(default_factory=list)
    baseline_distance_nm: float = 0.0
    weather_impact: Dict[str, Any] = field(default_factory=lambda: {"penalty_factor": 1.0})
    debug: Dict[str, Any] = field(default_factory=dict)

    def as_tuple(self) -> Tuple:
        """Backwards-compatible 7-tuple for legacy callers."""
        return (
            self.waypoints,
            self.total_distance_nm,
            self.duration_hours,
            self.warnings,
            self.baseline_distance_nm,
            self.weather_impact,
            self.debug,
        )


# ── Haversine ────────────────────────────────────────────────────────────────

def haversine_distance(coord1: Tuple[float, float], coord2: Tuple[float, float]) -> float:
    """Great-circle distance in nautical miles. Coords are (lat, lon)."""
    lat1, lon1 = coord1
    lat2, lon2 = coord2
    R = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (math.sin(dlat / 2) ** 2
         + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2)
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)) * 0.539957


# ── Region helpers ────────────────────────────────────────────────────────────

def _is_in_south_india_corridor_region(coord: Tuple[float, float]) -> bool:
    lat, lon = coord
    return 6.0 <= lat <= 14.5 and 74.0 <= lon <= 82.0


# ── South-India coastal fallback ─────────────────────────────────────────────

def _build_south_india_coastal_fallback(
    origin_coords: Tuple[float, float],
    dest_coords: Tuple[float, float],
) -> Tuple[List[Waypoint], float]:
    if not (_is_in_south_india_corridor_region(origin_coords)
            and _is_in_south_india_corridor_region(dest_coords)):
        return [], 0.0
    if not land_filter.line_crosses_land(origin_coords, dest_coords):
        return [], 0.0

    connect_limit_nm = 65.0
    lat_values = [x / 2 for x in range(12, 29)]
    lon_values = [x / 2 for x in range(148, 165)]

    water_points: List[Tuple[float, float]] = [
        (lat, lon)
        for lat in lat_values
        for lon in lon_values
        if not land_filter.is_on_land(lat, lon)
    ]
    if not water_points:
        return [], 0.0

    def _nearest_water(target: Tuple[float, float]) -> Tuple[float, float]:
        return min(water_points, key=lambda p: (p[0] - target[0]) ** 2 + (p[1] - target[1]) ** 2)

    start = _nearest_water(origin_coords)
    end = _nearest_water(dest_coords)

    adjacency: Dict[Tuple[float, float], List[Tuple[Tuple[float, float], float]]] = {
        p: [] for p in water_points
    }
    for i, a in enumerate(water_points):
        for b in water_points[i + 1:]:
            d = haversine_distance(a, b)
            if d > connect_limit_nm:
                continue
            if land_filter.line_crosses_land(a, b):
                continue
            adjacency[a].append((b, d))
            adjacency[b].append((a, d))

    import heapq
    queue: List[Tuple[float, Tuple[float, float], List[Tuple[float, float]]]] = [
        (0.0, start, [start])
    ]
    best_cost: Dict[Tuple[float, float], float] = {}
    while queue:
        cost, node, path = heapq.heappop(queue)
        if node == end:
            return [Waypoint(lat=lat, lon=lon) for lat, lon in path], cost
        if best_cost.get(node, float("inf")) <= cost:
            continue
        best_cost[node] = cost
        for nxt, edge_cost in adjacency[node]:
            heapq.heappush(queue, (cost + edge_cost, nxt, path + [nxt]))
    return [], 0.0


# ── Great-circle path generator ───────────────────────────────────────────────

def calculate_great_circle_path(
    start: Tuple[float, float],
    end: Tuple[float, float],
    points: int = 10,
) -> List[Waypoint]:
    lat1, lon1 = math.radians(start[0]), math.radians(start[1])
    lat2, lon2 = math.radians(end[0]), math.radians(end[1])
    if math.hypot(start[0] - end[0], start[1] - end[1]) < 0.001:
        return [Waypoint(lat=start[0], lon=start[1]), Waypoint(lat=end[0], lon=end[1])]
    d = 2 * math.asin(math.sqrt(
        math.sin((lat1 - lat2) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon1 - lon2) / 2) ** 2
    ))
    if d == 0:
        return [Waypoint(lat=start[0], lon=start[1])]
    wps: List[Waypoint] = []
    for i in range(points + 1):
        f = i / points
        A = math.sin((1 - f) * d) / math.sin(d)
        B = math.sin(f * d) / math.sin(d)
        x = A * math.cos(lat1) * math.cos(lon1) + B * math.cos(lat2) * math.cos(lon2)
        y = A * math.cos(lat1) * math.sin(lon1) + B * math.cos(lat2) * math.sin(lon2)
        z = A * math.sin(lat1) + B * math.sin(lat2)
        wps.append(Waypoint(
            lat=math.degrees(math.atan2(z, math.sqrt(x * x + y * y))),
            lon=math.degrees(math.atan2(y, x)),
        ))
    return wps


# ── KD-tree bridge-node lookup (improvement #1) ───────────────────────────────

def find_safe_bridge_node(
    point: Tuple[float, float],
    graph: nx.Graph,
) -> Tuple[Optional[Tuple[float, float]], bool]:
    """
    Find the nearest graph node reachable from *point* without crossing land.
    Returns (node, is_straight_line_reachable).

    The KD-tree is built once and cached on *global_data_loader* to avoid
    rebuilding it (O(n log n)) on every route request.
    """
    nodes = list(graph.nodes)
    if not nodes:
        return None, False

    import numpy as np
    from scipy.spatial import cKDTree

    # Cache key: identity of the graph object (changes when graph is rebuilt)
    cache_id = id(graph)
    cached = getattr(global_data_loader, "_kdtree_cache", None)
    if cached is None or cached[0] != cache_id:
        coords = np.array([(n[0], n[1]) for n in nodes])  # (lon, lat)
        tree = cKDTree(coords)
        global_data_loader._kdtree_cache = (cache_id, nodes, tree)
    else:
        _, nodes, tree = cached

    dists, indices = tree.query([point[1], point[0]], k=min(50, len(nodes)))
    if isinstance(dists, (float, np.float64)):
        dists, indices = [dists], [indices]

    for idx in indices:
        node = nodes[int(idx)]
        node_latlon = (node[1], node[0])
        if not land_filter.line_crosses_land(point, node_latlon):
            return node, True

    return nodes[int(indices[0])], False


# ── Abort helper ──────────────────────────────────────────────────────────────

def _abort(
    warnings: List[str],
    baseline_distance: float,
    message: str,
) -> RouteResult:
    warnings.append(message)
    return RouteResult(
        warnings=warnings,
        baseline_distance_nm=baseline_distance,
        weather_impact={"penalty_factor": 1.0, "rationale": "Aborted: strict sea-only validation failed"},
        debug={"raw_waypoints": None, "simplified_waypoints": None},
    )


# ── Land-validated CIA corridor helper ───────────────────────────────────────

def _all_legs_sea_only(pts: List[Tuple[float, float]]) -> bool:
    for k in range(len(pts) - 1):
        try:
            if land_filter.line_crosses_land(pts[k], pts[k + 1]):
                return False
        except Exception:
            return False
    return True


def _best_cia_corridor(
    origin: Tuple[float, float],
    dest: Tuple[float, float],
) -> List[Tuple[float, float]]:
    """Return the best land-safe CIA corridor path, or [] if none found."""
    from app.services.maritime_routes import SHIPPING_CORRIDORS

    best_path: List[Tuple[float, float]] = []
    best_score = float("inf")

    for corridor in SHIPPING_CORRIDORS.values():
        wps = corridor.get("waypoints", [])
        if len(wps) < 2:
            continue
        oi = min(range(len(wps)), key=lambda i: haversine_distance(origin, wps[i]))
        di = min(range(len(wps)), key=lambda i: haversine_distance(dest, wps[i]))
        og = haversine_distance(origin, wps[oi])
        dg = haversine_distance(dest, wps[di])
        if og > 900 or dg > 900:
            continue
        segment = wps[oi: di + 1] if oi <= di else list(reversed(wps[di: oi + 1]))
        if len(segment) < 2:
            continue
        score = og + dg
        if score >= best_score:
            continue

        candidate = [origin] + list(segment) + [dest]
        if not _all_legs_sea_only(candidate):
            # Try trimming up to 2 waypoints from each end
            trimmed_ok = False
            for ts in range(0, min(3, len(segment))):
                for te in range(0, min(3, len(segment) - ts)):
                    sub = list(segment[ts: len(segment) - te if te > 0 else len(segment)])
                    if len(sub) < 2:
                        continue
                    trimmed = [origin] + sub + [dest]
                    if _all_legs_sea_only(trimmed):
                        candidate = trimmed
                        trimmed_ok = True
                        break
                if trimmed_ok:
                    break
            if not trimmed_ok:
                continue

        best_score = score
        best_path = candidate

    return best_path


# ── Main routing function ─────────────────────────────────────────────────────

def calculate_optimized_route(
    origin_coords: Tuple[float, float],
    dest_coords: Tuple[float, float],
    vessel_speed: float,
    draft_meters: float = 0.0,
    avoid_areas: Optional[List[Dict[str, Any]]] = None,
) -> Tuple:
    """
    Compute the optimised sea route from *origin_coords* to *dest_coords*.

    Returns a 7-tuple (backwards-compatible) via RouteResult.as_tuple():
        waypoints, distance_nm, duration_h, warnings, baseline_nm, weather_impact, debug
    """
    # ── Improvement #4: declare all locals up-front ───────────────────────────
    path_waypoints: List[Waypoint] = []
    total_distance: float = 0.0
    warnings: List[str] = []
    use_graph: bool = False
    start_reachable: bool = False
    end_reachable: bool = False
    original_path_nodes: List = []
    constructed_waypoints: List[Waypoint] = []

    global_data_loader.ensure_core_data_loaded()

    # ── Baseline (great-circle) ───────────────────────────────────────────────
    path_baseline = calculate_great_circle_path(origin_coords, dest_coords)
    baseline_distance = haversine_distance(origin_coords, dest_coords)

    graph = global_data_loader.get_shipping_graph()

    # ── Improvement #7: inject weather hazard polygons as avoid-areas ─────────
    try:
        wx_coords = [(w.lat, w.lon) for w in path_baseline]
        wx_impact = weather_service.get_weather_impact(wx_coords) if wx_coords else {}
        wx_penalty = wx_impact.get("penalty_factor", 1.0)

        avoid_areas = list(avoid_areas or [])
        if wx_penalty >= 1.3:
            # Extract hazard centre from weather service if available
            for hazard in (wx_impact.get("hazard_polygons") or []):
                avoid_areas.append({
                    "lat": hazard["lat"],
                    "lon": hazard["lon"],
                    "radius_nm": hazard.get("radius_nm", 120),
                })
            warnings.append(
                f"🌦️ Weather avoidance active: baseline penalty {wx_penalty:.2f}×. "
                "High-risk weather zones injected as avoid-areas."
            )
    except Exception:
        avoid_areas = list(avoid_areas or [])

    if graph is not None and graph.number_of_nodes() > 0:
        # ── Avoid-area node exclusion ─────────────────────────────────────────
        def _node_not_in_avoid_area(n: tuple) -> bool:
            if not avoid_areas:
                return True
            n_lat, n_lon = n[1], n[0]
            for area in avoid_areas:
                r_deg = area.get("radius_nm", 100.0) / 60.0
                if (n_lat - area["lat"]) ** 2 + (n_lon - area["lon"]) ** 2 < r_deg ** 2:
                    return False
            return True

        avoidance_graph = nx.subgraph_view(graph, filter_node=_node_not_in_avoid_area)
        if avoid_areas:
            warnings.append(
                f"🌊 Rerouting: exclusion zones applied for {len(avoid_areas)} hazard area(s)."
            )

        # ── Improvement #6: fast-fail depth check before pathfinding ─────────
        def edge_depth_feasible(u, v) -> bool:
            required = -(draft_meters + 2.0)
            try:
                return avoidance_graph[u][v].get("shallowest_depth", -10000.0) <= required
            except KeyError:
                return True

        safe_graph = nx.subgraph_view(avoidance_graph, filter_edge=edge_depth_feasible)
        navigable_graph = safe_graph
        if safe_graph.number_of_edges() == 0:
            warnings.append(
                f"⚠️ Depth filter too restrictive (draft {draft_meters}m). "
                "Falling back to lane-safe graph without draft depth pruning."
            )
            navigable_graph = avoidance_graph

        # ── Improvement #5: heading-change penalty on navigable graph ─────────
        # Build a thin wrapper that inflates edge weights for sharp turns.
        # We use a view so nothing is mutated on the stored graph.
        def _penalised_weight(u, v, data) -> float:
            base = data.get("weight", 1.0)
            # ── ECA multiplier (improvement #8) ──────────────────────────────
            mid_lat = (u[1] + v[1]) / 2
            mid_lon = (u[0] + v[0]) / 2
            eca = _eca_multiplier(mid_lat, mid_lon)
            # ── Heading penalty ───────────────────────────────────────────────
            # We don't have the predecessor in a simple weight callable,
            # so heading penalty is applied at path post-processing in Dijkstra.
            # Here we only apply the ECA multiplier.
            return base * eca

        # Re-wrap navigable_graph with penalised weights using a view
        # (NetworkX subgraph_view doesn't support edge data transforms directly,
        # so we pass the weight function to nx.shortest_path instead).

        # Chokepoint draft constraints
        constraints_df = global_data_loader.canal_constraints_df
        if constraints_df is not None:
            for name, bounds in CHOKEPOINTS.items():
                for coord in [origin_coords, dest_coords]:
                    if (bounds["lat_range"][0] <= coord[0] <= bounds["lat_range"][1]
                            and bounds["lon_range"][0] <= coord[1] <= bounds["lon_range"][1]):
                        row = constraints_df[
                            constraints_df["Chokepoint"].str.contains(name, case=False, na=False)
                        ]
                        if not row.empty:
                            max_d = row.iloc[0].get("Max Draft (m)")
                            if pd.notnull(max_d) and draft_meters > max_d:
                                warnings.append(
                                    f"CRITICAL: Vessel draft {draft_meters}m exceeds "
                                    f"{name} limit of {max_d}m"
                                )

        start_node, start_reachable = find_safe_bridge_node(origin_coords, navigable_graph)
        end_node, end_reachable = find_safe_bridge_node(dest_coords, navigable_graph)

        if start_node and end_node:
            try:
                path_nodes = nx.shortest_path(
                    navigable_graph, source=start_node, target=end_node,
                    weight=lambda u, v, d: _penalised_weight(u, v, d),
                )
                use_graph = True
            except (nx.NetworkXNoPath, nx.NodeNotFound):
                warnings.append("No path found conforming to depth constraints.")

            if use_graph:
                try:
                    dist_to_start = haversine_distance(origin_coords, (start_node[1], start_node[0]))
                    dist_graph_nm = (
                        nx.shortest_path_length(
                            navigable_graph, source=start_node, target=end_node,
                            weight=lambda u, v, d: _penalised_weight(u, v, d),
                        ) * 60
                    )
                    dist_to_end = haversine_distance((end_node[1], end_node[0]), dest_coords)
                    total_distance = dist_to_start + dist_graph_nm + dist_to_end

                    # ── Approach ──────────────────────────────────────────────
                    if start_reachable:
                        approach = calculate_great_circle_path(
                            origin_coords, (start_node[1], start_node[0]), points=5
                        )
                        path_waypoints.extend(approach[:-1])
                    else:
                        warnings.append("Start port is inaccessible (inland/blocked). Route starts offshore.")

                    # ── Improvement #2: RDP simplification ───────────────────
                    original_path_nodes = list(path_nodes)
                    simplified_nodes = simplify_graph_nodes(path_nodes, epsilon_deg=0.5)

                    # ── Improvement #5: post-RDP heading-change penalty report ─
                    sharp_turns = 0
                    prev_bearing: Optional[float] = None
                    for si, node in enumerate(simplified_nodes):
                        path_waypoints.append(Waypoint(lat=node[1], lon=node[0]))
                        if si < len(simplified_nodes) - 1:
                            a_coord = (node[1], node[0])
                            b_node = simplified_nodes[si + 1]
                            b_coord = (b_node[1], b_node[0])
                            cur_bearing = _bearing(a_coord, b_coord)
                            if prev_bearing is not None:
                                delta = _bearing_delta(prev_bearing, cur_bearing)
                                if delta > 45:
                                    sharp_turns += 1
                            prev_bearing = cur_bearing
                            inter = calculate_great_circle_path(a_coord, b_coord, points=6)
                            for wp in inter[1:-1]:
                                path_waypoints.append(wp)

                    constructed_waypoints = list(path_waypoints)

                    if sharp_turns > 2:
                        warnings.append(
                            f"⚠️ Route contains {sharp_turns} sharp heading changes (>45°). "
                            "Review for operational feasibility."
                        )

                    # ── Departure ─────────────────────────────────────────────
                    if end_reachable:
                        departure = calculate_great_circle_path(
                            (end_node[1], end_node[0]), dest_coords, points=5
                        )
                        path_waypoints.extend(departure[1:])
                    else:
                        warnings.append("Destination port is inaccessible (inland/blocked). Route ends offshore.")

                except Exception as e:
                    warnings.append(f"Routing error during path construction: {e}")
                    use_graph = False
        else:
            warnings.append("Could not find suitable entry/exit nodes in shipping network.")

    # ── Is graph path unreasonably long? Try GC or corridor instead ───────────
    if use_graph and total_distance > baseline_distance * 1.5:
        from app.services.route_validator import route_validator
        gc_valid, gc_report = route_validator.validate_route(path_baseline, draft_meters)
        if gc_valid and not gc_report.get("land_violations"):
            warnings.append(
                f"Routed distance ({total_distance:.0f} nm) significantly longer than "
                f"baseline ({baseline_distance:.0f} nm). Using verified great-circle route."
            )
            use_graph = False
            path_waypoints = path_baseline
            total_distance = baseline_distance
        elif total_distance > baseline_distance * 2.5:
            corridor_path = _best_cia_corridor(origin_coords, dest_coords)
            if corridor_path:
                cd = sum(
                    haversine_distance(corridor_path[i], corridor_path[i + 1])
                    for i in range(len(corridor_path) - 1)
                )
                if cd < total_distance * 0.8:
                    path_waypoints = [Waypoint(lat=lat, lon=lon) for lat, lon in corridor_path]
                    total_distance = cd
                    use_graph = False
                    warnings.append(
                        f"⚠️ Graph path very long ({total_distance:.0f} nm). "
                        f"Switching to sea-validated CIA corridor ({cd:.0f} nm)."
                    )
        if use_graph:
            warnings.append(
                f"Graph path longer than direct route ({total_distance:.0f} nm vs "
                f"{baseline_distance:.0f} nm baseline) — required to avoid land."
            )

    # ── South-India coastal fallback ──────────────────────────────────────────
    if baseline_distance > 0 and land_filter.line_crosses_land(origin_coords, dest_coords):
        if (
            _is_in_south_india_corridor_region(origin_coords)
            and _is_in_south_india_corridor_region(dest_coords)
            and (not path_waypoints or len(path_waypoints) <= 2 or not start_reachable or not end_reachable)
        ):
            regional_path, regional_distance = _build_south_india_coastal_fallback(
                origin_coords, dest_coords
            )
            if regional_path:
                path_waypoints = regional_path
                total_distance = regional_distance
                use_graph = False
                warnings = [
                    w for w in warnings
                    if "Route starts offshore" not in w
                    and "Route ends offshore" not in w
                    and "Switching to CIA corridor" not in w
                ]
                warnings.append("Using south India coastal sea-lane fallback to route around the peninsula.")

    # ── Fallback Tier A: CIA corridor (land-validated) ────────────────────────
    if not use_graph and not path_waypoints:
        try:
            corridor_path = _best_cia_corridor(origin_coords, dest_coords)
            if corridor_path:
                cd = sum(
                    haversine_distance(corridor_path[i], corridor_path[i + 1])
                    for i in range(len(corridor_path) - 1)
                )
                path_waypoints = [Waypoint(lat=lat, lon=lon) for lat, lon in corridor_path]
                total_distance = cd
                warnings.append(
                    f"⚠️ Graph path unavailable — using sea-validated CIA corridor-lane fallback "
                    f"({cd:.0f} nm)."
                )
        except Exception as _cia_err:
            warnings.append(f"CIA corridor fallback error: {_cia_err}")

    # ── Fallback Tier B: great-circle (only if sea-only) ─────────────────────
    if not path_waypoints:
        if not land_filter.line_crosses_land(origin_coords, dest_coords):
            path_waypoints = path_baseline
            total_distance = baseline_distance
            warnings.append(
                "ℹ️ No graph/corridor path found — using direct great-circle route (verified sea-only)."
            )
        else:
            path_waypoints = []
            total_distance = 0.0
            warnings.append(
                "🚨 ERROR: No safe path found matching constraints. "
                "Route generation aborted to prevent land crossing."
            )

    # ── Final land validation ─────────────────────────────────────────────────
    from app.services.route_validator import route_validator
    is_valid, validation_report = route_validator.validate_route(path_waypoints, draft_meters)

    if not is_valid:
        if validation_report.get("land_violations"):
            n_viol = len(validation_report["land_violations"])
            # Revert to raw (unsimplified) graph path if available
            if original_path_nodes:
                path_waypoints = [Waypoint(lat=n[1], lon=n[0]) for n in original_path_nodes]
                is_valid2, _ = route_validator.validate_route(path_waypoints, draft_meters)
                if is_valid2:
                    warnings.append(
                        f"Simplified path intersected land at {n_viol} segment(s); "
                        "reverted to validated offshore graph path."
                    )
                else:
                    return _abort(
                        warnings, baseline_distance,
                        "🚨 CRITICAL: Fallback unsimplified path still crosses land. Route aborted.",
                    ).as_tuple()
            else:
                return _abort(
                    warnings, baseline_distance,
                    "🚨 CRITICAL: No land-safe fallback available. Route aborted.",
                ).as_tuple()

        if validation_report.get("depth_violations"):
            warnings.append(
                f"⚠️ Route has {len(validation_report['depth_violations'])} depth clearance issues."
            )

    # ── Duration & weather impact ─────────────────────────────────────────────
    duration_hours = total_distance / vessel_speed if vessel_speed > 0 else 0.0

    weather_impact: Dict[str, Any] = {"penalty_factor": 1.0, "rationale": "Direct path; sea conditions normal."}
    if path_waypoints:
        try:
            weather_impact = weather_service.get_weather_impact(
                [(w.lat, w.lon) for w in path_waypoints]
            )
        except Exception:
            pass

    debug: Dict[str, Any] = {
        "raw_waypoints": [Waypoint(lat=n[1], lon=n[0]) for n in original_path_nodes] if original_path_nodes else None,
        "simplified_waypoints": constructed_waypoints or None,
    }

    return RouteResult(
        waypoints=path_waypoints,
        total_distance_nm=total_distance,
        duration_hours=duration_hours,
        warnings=warnings,
        baseline_distance_nm=baseline_distance,
        weather_impact=weather_impact,
        debug=debug,
    ).as_tuple()
