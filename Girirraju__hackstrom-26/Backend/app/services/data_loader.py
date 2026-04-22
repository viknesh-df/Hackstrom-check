
import os
import pandas as pd
import json
import networkx as nx
from shapely.geometry import shape, Point, LineString
import xarray as xr
from typing import Dict, Any, List, Optional
import math
import numpy as np
import re
from sqlalchemy import text
from app.core.database import engine
from app.services.maritime_routes import get_corridor_geojson

class DataLoader:
    _instance = None
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(DataLoader, cls).__new__(cls)
            cls._instance.initialized = False
        return cls._instance

    def __init__(self):
        if self.initialized:
            return
            
        self.dataset_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "Dataset")
        
        self.shipping_lanes_graph = None
        self.ports_df = None
        self.fuel_efficiency_df = None
        self.ais_data_df = None
        self.bathymetry_ds = None
        self.port_performance_df = None
        self.canal_constraints_df = None
        self.imo_data_df = None
        self.country_codes_df = None
        self.subdivision_codes_df = None
        self.datasets_loaded = False
        
        self.initialized = True

    def _load_table_df(self, table_name: str):
        try:
            return pd.read_sql_query(text(f'SELECT * FROM "{table_name}"'), engine)
        except Exception:
            return None

    def _load_shipping_lanes_from_postgres(self):
        try:
            rows = pd.read_sql_query(
                text('SELECT properties, geometry FROM "shipping_lanes_geojson" ORDER BY id'),
                engine,
            )
        except Exception:
            return None

        if rows.empty:
            return None

        features = []
        for _, row in rows.iterrows():
            features.append(
                {
                    "type": "Feature",
                    "properties": row.get("properties") or {},
                    "geometry": row.get("geometry") or {},
                }
            )
        return {"type": "FeatureCollection", "features": features}

    @staticmethod
    def _column_name(df, *candidates):
        for candidate in candidates:
            if candidate in df.columns:
                return candidate
        return None

    def load_all_data(self):
        if self.datasets_loaded:
            return

        print("Loading datasets...")
        
        # CRITICAL: Load land filter FIRST before building graph
        self.load_land_filter()
        # Load Bathymetry EARLY for graph annotation
        self.load_bathymetry()
        
        self.load_shipping_lanes()
        self.load_ports()
        self.load_fuel_efficiency()
        self.load_ais_data() 
        # self.load_bathymetry() # Moved up
        self.load_port_performance()
        self.load_canal_constraints()
        self.load_geopolitical_data()
        # self.load_imo_data() # Load on demand or here
        self.datasets_loaded = True
        print("Datasets loaded successfully.")

    def ensure_core_data_loaded(self):
        """Ensure routing-critical datasets are available."""
        if not self.datasets_loaded or self.shipping_lanes_graph is None:
            self.load_all_data()

    def ensure_ports_loaded(self):
        """Ensure the World Port Index dataset is available for offline name resolution."""
        if self.ports_df is None:
            self.load_ports()
    
    def load_land_filter(self):
        """Load coastline data for land filtering"""
        from app.services.land_filter import land_filter
        
        try:
            # Land filter will auto-detect Natural Earth data or fall back to coastlines
            land_filter.load_land_polygons()
            stats = land_filter.get_land_coverage_stats()
            print(f"✅ Land filter initialized: {stats.get('num_polygons', 0)} land polygons loaded")
            print(f"   Land filtering is ENABLED for graph construction")
        except Exception as e:
            print(f"Error loading land filter: {e}")
            print("WARNING: Routing will proceed without land filtering!")

    def load_shipping_lanes(self):
        geojson_path = os.path.join(self.dataset_dir, "Shipping_Lanes_v1.geojson")
        data = self._load_shipping_lanes_from_postgres()
        if data is not None:
            print("Loading shipping lanes from PostgreSQL...")

        # Primary source: CIA World Shipping Lanes-aligned corridor dataset.
        # This keeps the routing graph in sync with maritime_routes.py.
        if data is None:
            try:
                data = get_corridor_geojson()
                print("Loading shipping lanes from CIA World Shipping Lanes corridor dataset...")
            except Exception as e:
                print(f"Warning: Failed to build CIA corridor dataset ({e}).")

        # Fallback source: local static GeoJSON file.
        if data is None:
            if not os.path.exists(geojson_path):
                print(f"Warning: Shipping lanes file not found at {geojson_path}")
                return
            print(f"Loading shipping lanes from {geojson_path}...")
            with open(geojson_path, 'r') as f:
                data = json.load(f)
        
        self.shipping_lanes_graph = nx.Graph()
        
        total_features = len(data['features'])
        edges_added = 0
        edges_filtered = 0
        
        for i, feature in enumerate(data['features']):
            geometry = feature['geometry']
            coords_list = []
            if geometry['type'] == 'MultiLineString':
                coords_list = geometry['coordinates']
            elif geometry['type'] == 'LineString':
                coords_list = [geometry['coordinates']]
            
            from app.services.land_filter import land_filter

            for line in coords_list:
                for j in range(len(line) - 1):
                    p1 = (round(line[j][0], 4), round(line[j][1], 4))
                    p2 = (round(line[j+1][0], 4), round(line[j+1][1], 4))
                    if p1 == p2: continue
                    
                    if land_filter.land_polygons and land_filter.line_crosses_land((p1[1], p1[0]), (p2[1], p2[0])):
                        edges_filtered += 1
                        continue
                        
                    dist = math.sqrt((p1[0]-p2[0])**2 + (p1[1]-p2[1])**2)
                    
                    # Pre-calculate shallowest depth
                    d1 = self.get_depth_at_point(p1[1], p1[0])
                    d2 = self.get_depth_at_point(p2[1], p2[0])
                    dm = self.get_depth_at_point((p1[1]+p2[1])/2, (p1[0]+p2[0])/2)
                    
                    # Handle NaNs: Treat as -10000 (Very Deep/Safe)
                    depths = []
                    for d in [d1, d2, dm]:
                         if math.isnan(d): depths.append(-10000.0)
                         else: depths.append(d)
                    
                    # Shallowest = Max (closest to 0)
                    shallowest = max(depths) if depths else -10000.0
                    
                    self.shipping_lanes_graph.add_edge(p1, p2, weight=dist, shallowest_depth=shallowest)
                    edges_added += 1
                 
        print(f"Graph constructed: {self.shipping_lanes_graph.number_of_nodes()} nodes, {edges_added} edges. (Filtered {edges_filtered} land-crossing edges)")

        # 3. Universal Stitcher: join components using a reasonable localized bridge radius
        # to prevent invalid ocean-spanning edges that cause erratic A* zig-zags.
        self.stitch_shipping_graph(max_dist_nm=300, iterations=3)

        # Final filtering: Keep components larger than 5 nodes
        if self.shipping_lanes_graph.number_of_nodes() > 0:
            ud_g = self.shipping_lanes_graph.to_undirected()
            comps = sorted(list(nx.connected_components(ud_g)), key=len, reverse=True)
            significant_nodes = []
            for c in comps:
                if len(c) > 5:
                    significant_nodes.extend(c)
            
            if significant_nodes:
                self.shipping_lanes_graph = self.shipping_lanes_graph.subgraph(significant_nodes).copy()
            
            final_comps = list(nx.connected_components(self.shipping_lanes_graph.to_undirected()))
            print(f"Global routing network initialized: {self.shipping_lanes_graph.number_of_nodes()} nodes, {self.shipping_lanes_graph.number_of_edges()} edges in {len(final_comps)} components.")

    def stitch_shipping_graph(self, max_dist_nm=300, iterations=3):
        """
        Progressively connects fragmented components of the shipping network.
        Ensures all components are joined into a single global network.
        """
        import numpy as np
        from scipy.spatial import cKDTree
        from app.services.land_filter import land_filter
        
        for iteration in range(iterations):
            ud_g = self.shipping_lanes_graph.to_undirected()
            comps = sorted(list(nx.connected_components(ud_g)), key=len, reverse=True)
            if len(comps) <= 1:
                break
                
            print(f"Stitching iteration {iteration+1}: {len(comps)} fragmented components...")
            
            # Anchor set is the largest component
            anchor_nodes = list(comps[0])
            anchor_coords = np.array([(n[0], n[1]) for n in anchor_nodes])
            anchor_tree = cKDTree(anchor_coords)
            
            num_stitched = 0
            max_dist_deg = max_dist_nm / 60.0
            
            # Iterate through components to find bridges
            # Removed variable epsilon - strict boolean check only
            
            # Try to connect every other component to the anchor set
            for i in range(1, len(comps)):
                comp_nodes = list(comps[i])
                sample_size = min(len(comp_nodes), 200) # Check more nodes
                sample_indices = np.linspace(0, len(comp_nodes)-1, sample_size, dtype=int)
                
                best_bridge = None
                best_dist = float('inf')
                
                for idx in sample_indices:
                    n = comp_nodes[idx]
                    # Check top 500 neighbors
                    k_neighbors = min(500, len(anchor_nodes))
                    dists, neighbor_indices = anchor_tree.query([n[0], n[1]], k=k_neighbors, distance_upper_bound=max_dist_deg)
                    
                    if isinstance(dists, (float, np.float64)):
                        dists, neighbor_indices = [dists], [neighbor_indices]
                    
                    for d, target_idx in zip(dists, neighbor_indices):
                        if d == float('inf'): continue
                        target_node = anchor_nodes[target_idx]
                        if not land_filter.line_crosses_land((n[1], n[0]), (target_node[1], target_node[0])):
                            if d < best_dist:
                                best_bridge = (n, target_node, d)
                                best_dist = d
                                break
                    if best_bridge: break
                
                if best_bridge:
                    u, v, d = best_bridge
                    
                    # Calculate depth for bridge
                    d1 = self.get_depth_at_point(u[1], u[0])
                    d2 = self.get_depth_at_point(v[1], v[0])
                    dm = self.get_depth_at_point((u[1]+v[1])/2, (u[0]+v[0])/2)
                    
                    depths = []
                    for val in [d1, d2, dm]:
                         if math.isnan(val): depths.append(-10000.0)
                         else: depths.append(val)
                    shallowest = max(depths) if depths else -10000.0

                    self.shipping_lanes_graph.add_edge(u, v, weight=d, shallowest_depth=shallowest)
                    num_stitched += 1
            
            print(f"  Iteration {iteration+1}: Added {num_stitched} bridges.")
            if num_stitched == 0:
                break # No more progress possible

        print(f"Universal Stitcher complete.")


    def _add_line_to_graph(self, coordinates):
        """Add line to graph with HARD CONSTRAINT: edges crossing land are excluded"""
        from app.services.land_filter import land_filter
        
        for i in range(len(coordinates) - 1):
            # Rounding to snap nearby points (4 decimal places ~ 11m)
            p1 = (round(coordinates[i][0], 4), round(coordinates[i][1], 4))  # (lon, lat)
            p2 = (round(coordinates[i+1][0], 4), round(coordinates[i+1][1], 4))
            
            if p1 == p2:
                continue
            
            # HARD CONSTRAINT: Check if edge crosses land
            # (Relaxed: we allow nodes to be slightly on land for harbor access, 
            # but we filter edges that significantly cross land)
            if land_filter.land_polygons and land_filter.line_crosses_land((p1[1], p1[0]), (p2[1], p2[0])):
                continue 
            
            # Edge is valid - add to graph
            dist = math.sqrt((p1[0]-p2[0])**2 + (p1[1]-p2[1])**2)
            self.shipping_lanes_graph.add_edge(p1, p2, weight=dist)

    def load_ports(self):
        table_df = self._load_table_df("ports")
        if table_df is not None and not table_df.empty:
            print("Loading ports from PostgreSQL...")
            self.ports_df = table_df
            return

        csv_path = os.path.join(self.dataset_dir, "Updated Pub 150.csv")
        if not os.path.exists(csv_path):
            print(f"Warning: Ports file not found at {csv_path}")
            return
            
        print(f"Loading ports from {csv_path}...")
        try:
             # Using 'on_bad_lines' to skip problematic lines if any
            self.ports_df = pd.read_csv(csv_path, encoding='utf-8', on_bad_lines='skip')
            # Clean up column names usually found in WPI
            # We see 'Main Port Name', 'Latitude', 'Longitude' in the file view
        except Exception as e:
            print(f"Error loading ports: {e}")

    def get_all_ports(self):
        if self.ports_df is None:
            return []
        port_name_col = self._column_name(self.ports_df, "Main Port Name", "main_port_name")
        if not port_name_col:
            return []
        port_names = self.ports_df[port_name_col].dropna().unique().tolist()
        # Filter out "Unknown" if any
        port_names = [p for p in port_names if p not in ["Unknown", "Unknown Region"]]
        return sorted(port_names)

    # Common port name aliases (query -> Main Port Name in CSV) for correct geocoding
    PORT_ALIASES = {
        "madras": "Chennai (Madras)",
        "visakhapatnam": "Vishakhapatnam",
        "vizag": "Vishakhapatnam",
        "vizagapatam": "Vishakhapatnam",
        "kolkata": "Calcutta",
        "perth": "Fremantle",  # Perth Australia → Fremantle port
    }

    @staticmethod
    def _normalize_port_name(value: str) -> str:
        value = str(value or "").strip().lower()
        value = re.sub(r"\([^)]*\)", " ", value)
        value = value.replace("&", " and ")
        value = re.sub(r"[^a-z0-9]+", " ", value)
        return re.sub(r"\s+", " ", value).strip()

    def get_port_by_name(self, name: str):
        """Resolve port name to (lat, lon) using World Port Index (Updated Pub 150) — original coordinates."""
        self.ensure_ports_loaded()
        if self.ports_df is None:
            return None
        lat_col = self._column_name(self.ports_df, "Latitude", "latitude")
        lon_col = self._column_name(self.ports_df, "Longitude", "longitude")
        if not lat_col or not lon_col:
            return None
        q = name.strip().lower()
        # Strip common prefixes/suffixes for matching (e.g. "port of singapore" -> "singapore")
        for prefix in ("port of ", "port ", "harbour of ", "harbor of "):
            if q.startswith(prefix):
                q = q[len(prefix):].strip()
                break
        for suffix in (" port", " harbour", " harbor"):
            if q.endswith(suffix):
                q = q[:-len(suffix)].strip()
                break
        # Try alias first (e.g. Visakhapatnam -> Vishakhapatnam)
        if q in self.PORT_ALIASES:
            q = self.PORT_ALIASES[q].lower()
        q_norm = self._normalize_port_name(q)

        candidate_columns = []
        main_col = self._column_name(self.ports_df, "Main Port Name", "main_port_name")
        alt_col = self._column_name(self.ports_df, "Alternate Port Name", "alternate_port_name")
        if main_col:
            candidate_columns.append(main_col)
        if alt_col:
            candidate_columns.append(alt_col)

        for col in candidate_columns:
            exact = self.ports_df[self.ports_df[col].fillna("").astype(str).str.strip().str.lower() == q]
            if not exact.empty:
                lat = float(exact.iloc[0][lat_col])
                lon = float(exact.iloc[0][lon_col])
                return (lat, lon)

        for col in candidate_columns:
            normalized = self.ports_df[col].fillna("").astype(str).map(self._normalize_port_name)
            row = self.ports_df[normalized == q_norm]
            if not row.empty:
                lat = float(row.iloc[0][lat_col])
                lon = float(row.iloc[0][lon_col])
                return (lat, lon)

        for col in candidate_columns:
            normalized = self.ports_df[col].fillna("").astype(str).map(self._normalize_port_name)
            contains = normalized.str.contains(rf"\b{re.escape(q_norm)}\b", na=False)
            row = self.ports_df[contains]
            if not row.empty:
                lat = float(row.iloc[0][lat_col])
                lon = float(row.iloc[0][lon_col])
                return (lat, lon)
        return None

    def load_fuel_efficiency(self):
        table_df = self._load_table_df("ship_fuel_efficiency")
        if table_df is not None and not table_df.empty:
            print("Loading fuel efficiency from PostgreSQL...")
            self.fuel_efficiency_df = table_df
            self.fuel_efficiency_df['consumption_per_nm'] = self.fuel_efficiency_df['fuel_consumption'] / self.fuel_efficiency_df['distance']
            self.avg_fuel_consumption = self.fuel_efficiency_df.groupby('ship_type')['consumption_per_nm'].mean().to_dict()
            return

        csv_path = os.path.join(self.dataset_dir, "Ship Fuel Efficiency.csv")
        if not os.path.exists(csv_path):
            print(f"Warning: Fuel efficiency file not found at {csv_path}")
            return

        print(f"Loading fuel efficiency from {csv_path}...")
        try:
            self.fuel_efficiency_df = pd.read_csv(csv_path)
            # CO2/Fuel ratio from data to verify Cf
            # Compute average consumption per units of distance (MT/NM)
            self.fuel_efficiency_df['consumption_per_nm'] = self.fuel_efficiency_df['fuel_consumption'] / self.fuel_efficiency_df['distance']
            self.avg_fuel_consumption = self.fuel_efficiency_df.groupby('ship_type')['consumption_per_nm'].mean().to_dict()
        except Exception as e:
            print(f"Error loading fuel efficiency: {e}")

    def get_seed_vessel_profiles(self, limit: int = 50) -> List[Dict[str, Any]]:
        """
        Build planner vessel profiles from project datasets.
        Used when the transactional vessel table is empty so the frontend still
        gets backend-backed vessel options instead of an empty dropdown.
        """
        if self.ais_data_df is None:
            self.load_ais_data()
        if self.fuel_efficiency_df is None:
            self.load_fuel_efficiency()

        if self.ais_data_df is None or self.ais_data_df.empty:
            return []

        avg_burn = None
        if self.fuel_efficiency_df is not None and not self.fuel_efficiency_df.empty:
            avg_burn = (
                self.fuel_efficiency_df.groupby("ship_type")["fuel_consumption"]
                .mean()
                .to_dict()
            )
            default_burn = float(self.fuel_efficiency_df["fuel_consumption"].mean())
        else:
            avg_burn = {}
            default_burn = 40.0

        profiles: List[Dict[str, Any]] = []
        seen_mmsi = set()

        for _, row in self.ais_data_df.iterrows():
            mmsi = str(row.get("mmsi", "")).strip()
            if not mmsi or mmsi in seen_mmsi:
                continue
            seen_mmsi.add(mmsi)

            vessel_type = str(row.get("shiptype") or "Unknown").strip() or "Unknown"
            length = float(row.get("length") or 0.0)
            beam = float(row.get("width") or 0.0)
            draft = float(row.get("draught") or 0.0)
            sog = float(row.get("sog") or 0.0)
            max_speed = sog if sog > 0 else 12.0
            max_speed = max(8.0, min(max_speed, 22.0))

            fuel_rate = avg_burn.get(vessel_type, default_burn)
            if length > 0 and beam > 0 and draft > 0:
                estimated_dwt = int(length * beam * max(draft, 1.0) * 0.30)
            else:
                estimated_dwt = 10000

            profiles.append(
                {
                    "name": f"{vessel_type} {mmsi[-4:]}",
                    "imo_number": f"DATASET-{mmsi}",
                    "type": vessel_type,
                    "length_overall_m": length or None,
                    "beam_m": beam or None,
                    "draft_design_m": draft or None,
                    "gross_tonnage": None,
                    "deadweight_tonnage": estimated_dwt,
                    "year_built": None,
                    "max_speed_knots": max_speed,
                    "fuel_consumption_rate_mt_per_day": round(float(fuel_rate), 2),
                    "engine_power_kw": None,
                    "fuel_type": "HFO",
                }
            )

            if len(profiles) >= limit:
                break

        return profiles

    def load_ais_data(self):
        table_df = self._load_table_df("ais_data")
        if table_df is not None and not table_df.empty:
            print("Loading AIS data from PostgreSQL...")
            self.ais_data_df = table_df
            return

        csv_path = os.path.join(self.dataset_dir, "AIS Data.csv")
        if not os.path.exists(csv_path):
            print(f"Warning: AIS Data file not found at {csv_path}")
            return

        print(f"Loading AIS data from {csv_path}...")
        try:
            self.ais_data_df = pd.read_csv(csv_path)
        except Exception as e:
            print(f"Error loading AIS data: {e}")

    def load_bathymetry(self):
        nc_path = os.path.join(self.dataset_dir, "Bathymetry.nc")
        if not os.path.exists(nc_path):
            print(f"Warning: Bathymetry file not found at {nc_path}")
            return
            
        print(f"Loading bathymetry from {nc_path}...")
        try:
            # Open dataset lazily, but load to memory for performance (file is <100MB)
            self.bathymetry_ds = xr.open_dataset(nc_path).load()
            print("Bathymetry loaded.")
        except Exception as e:
            print(f"Error loading bathymetry: {e}")

    def load_canal_constraints(self):
        table_df = self._load_table_df("canal_constraints")
        if table_df is not None and not table_df.empty:
            print("Loading canal constraints from PostgreSQL...")
            self.canal_constraints_df = table_df
            return

        csv_path = os.path.join(self.dataset_dir, "Canal & Chokepoint Constraint.csv")
        if not os.path.exists(csv_path):
            print(f"Warning: Canal constraint file not found at {csv_path}")
            return
            
        print(f"Loading canal constraints from {csv_path}...")
        try:
            self.canal_constraints_df = pd.read_csv(csv_path)
        except Exception as e:
            print(f"Error loading canal constraints: {e}")

    def load_geopolitical_data(self):
        c_path = os.path.join(self.dataset_dir, "Country Codes.csv")
        s_path = os.path.join(self.dataset_dir, "Subdivision Code.csv")
        
        try:
            country_df = self._load_table_df("country_codes")
            subdivision_df = self._load_table_df("subdivision_codes")
            if country_df is not None and not country_df.empty:
                self.country_codes_df = country_df
            elif os.path.exists(c_path):
                self.country_codes_df = pd.read_csv(c_path)
            if subdivision_df is not None and not subdivision_df.empty:
                self.subdivision_codes_df = subdivision_df
            elif os.path.exists(s_path):
                self.subdivision_codes_df = pd.read_csv(s_path)
        except Exception as e:
            print(f"Error loading geopolitical data: {e}")

    def load_port_performance(self):
        table_df = self._load_table_df("maritime_port_performance")
        if table_df is not None and not table_df.empty:
            print("Loading port performance from PostgreSQL...")
            self.port_performance_df = table_df
            return

        csv_path = os.path.join(self.dataset_dir, "Maritime Port Performance.csv")
        if not os.path.exists(csv_path):
            print(f"Warning: Port performance file not found at {csv_path}")
            return
            
        print(f"Loading port performance from {csv_path}...")
        try:
            self.port_performance_df = pd.read_csv(csv_path)
        except Exception as e:
            print(f"Error loading port performance: {e}")
            
    def get_port_performance(self, port_id):
        # ... existing implementation if any ...
        return None

    def get_shipping_graph(self):
        if self.shipping_lanes_graph is None:
            self.ensure_core_data_loaded()
        return self.shipping_lanes_graph

    def get_nearest_graph_node(self, lat: float, lon: float):
        if self.shipping_lanes_graph is None:
            return None
        
        nodes = list(self.shipping_lanes_graph.nodes)
        if not nodes:
            return None
            
        best_node = None
        min_dist = float('inf')
        
        # Round input to match graph prec
        rlat, rlon = round(lat, 4), round(lon, 4)
        
        for node in nodes:
            dist = (node[1] - rlat)**2 + (node[0] - rlon)**2
            if dist < min_dist:
                min_dist = dist
                best_node = node
                
        return best_node

    def get_nearest_port(self, lat: float, lon: float):
        self.ensure_ports_loaded()
        if self.ports_df is None:
            return None
        lat_col = self._column_name(self.ports_df, "Latitude", "latitude")
        lon_col = self._column_name(self.ports_df, "Longitude", "longitude")
        if not lat_col or not lon_col:
            return None
        
        # Naive search again. WPI has ~3800 ports. Fast enough.
        # Vectorized calculation with pandas would be better.
        try:
            # Calculate squared Euclidean distance to all ports
            # Assuming Latitude and Longitude columns exist
            distances = (self.ports_df[lat_col] - lat)**2 + (self.ports_df[lon_col] - lon)**2
            min_idx = distances.idxmin()
            nearest_port = self.ports_df.iloc[min_idx].to_dict()
            
            # Check if reasonably close (e.g., within 0.5 degrees ~ 30nm) to consider it "the" port
            if distances[min_idx] < 0.25: # 0.5 squared = 0.25
                return nearest_port
                
        except Exception as e:
            print(f"Error finding nearest port: {e}")
            
        return None

    def get_depth_at_point(self, lat: float, lon: float) -> float:
        if self.bathymetry_ds is None:
            return float('nan') # Treat as unknown water
        
        try:
            # Handle regional dataset bounds
            min_lat = float(self.bathymetry_ds.lat.min())
            max_lat = float(self.bathymetry_ds.lat.max())
            min_lon = float(self.bathymetry_ds.lon.min())
            max_lon = float(self.bathymetry_ds.lon.max())
            
            # Warp lon if needed (if dataset is 0-360)
            target_lon = lon
            if min_lon >= 0 and target_lon < 0:
                target_lon += 360
            elif max_lon <= 180 and target_lon > 180:
                target_lon -= 360
            
            # If point is outside the regional range, assume deep water
            if lat < min_lat or lat > max_lat or target_lon < min_lon or target_lon > max_lon:
                return float('nan')
            
            # Find nearest point
            val = self.bathymetry_ds.sel(lat=lat, lon=target_lon, method="nearest")
            
            # Try common variable names
            depth_vars = ['elevation', 'z', 'height', 'height_above_msl']
            depth = None
            
            for var in depth_vars:
                if var in val:
                    depth = float(val[var].values)
                    break
            
            if depth is None:
                # Fallback: check first variable that isn't lat/lon
                for var in list(self.bathymetry_ds.data_vars):
                    if var not in ['lat', 'lon', 'tid']:
                        depth = float(val[var].values)
                        break
            
            # If still None, look at the variable the user has (tid?)
            if depth is None and 'tid' in val:
                # If tid is the only variable, it's likely not actual bathymetry 
                # but we'll return it if it looks like a depth (unlikely)
                v = float(val['tid'].values)
                if v < 0: # Probably elevation
                    depth = v
                else: 
                    # If it's a small positive integer, it's likely a TID (Type ID)
                    # We treat it as unknown
                    return float('nan')

            return depth if depth is not None else float('nan')
        except Exception as e:
            # logger.error(f"Error getting depth at ({lat}, {lon}): {e}")
            return float('nan')


    def check_canal_constraints(self, path_points: List[tuple], vessel_profile: Dict[str, Any]) -> List[str]:
        """
        Intersects path with known canals and checks restrictions.
        Returns list of violated canal names.
        """
        if self.canal_constraints_df is None:
            return []
            
        violations = []
        # Simplified check: logic to map path to canals would be complex (polyline intersection).
        # For now, we can check if path gets close to known canal coordinates if available in CSV.
        # IF CSV doesn't have coords, we might need a mapping.
        # Assuming CSV has 'lat', 'lon' or similar for chokepoint center.
        
        # Placeholder logic:
        # 1. Iterate canals
        # 2. Check if any point in path is close to canal
        # 3. If close, check draft/beam/length
        
        # Real implementation depends on CSV structure.
        return violations

    def get_country_info(self, country_code: str):
        if self.country_codes_df is None:
            return None
        code_col = self._column_name(
            self.country_codes_df,
            "ISO_3166-1_Alpha-2",
            "iso_3166_1_alpha_2",
        )
        if not code_col:
            return None
        res = self.country_codes_df[self.country_codes_df[code_col] == country_code]
        if not res.empty:
            return res.iloc[0].to_dict()
        return None

global_data_loader = DataLoader()
