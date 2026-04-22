"""
Land Filter Service - Strict Land Exclusion

Handles land intersection checks using Natural Earth land polygons.
STRICT: buffer lines and epsilon allowances are removed.
"""

import os
import geopandas as gpd
from shapely.geometry import Point, LineString, Polygon, MultiPolygon
from shapely.strtree import STRtree
from shapely.prepared import prep
from typing import Tuple, List, Optional
import logging
import pickle

logger = logging.getLogger(__name__)

class LandFilter:
    _instance = None
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(LandFilter, cls).__new__(cls)
            cls._instance.initialized = False
        return cls._instance
    
    def __init__(self):
        if self.initialized:
            return
        self.land_polygons = None
        self.prepared_land = None
        self.spatial_index = None
        self.cache_v = "v_strict_reset_2"
        self.initialized = True

    def load_land_polygons(self):
        """Load land polygons and build index. STRICT MODE."""
        base_dir = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
        # Priority: 10m land
        land_poly_path = os.path.join(base_dir, "Dataset", "land_polygons", "ne_10m_land.shp")
        
        if not os.path.exists(land_poly_path):
             # Try 50m as fallback
             land_poly_path = os.path.join(base_dir, "Dataset", "land_polygons", "ne_50m_land.shp")

        if not os.path.exists(land_poly_path):
            logger.error("Critical: Natural Earth land polygons not found.")
            raise FileNotFoundError("Critical: Natural Earth land polygons not found at " + land_poly_path)

        cache_path = os.path.join(os.path.dirname(land_poly_path), f"land_cache_{self.cache_v}.pkl")
        
        if os.path.exists(cache_path):
            try:
                logger.info(f"Loading land filter cache from {cache_path}")
                with open(cache_path, 'rb') as f:
                    self.land_polygons = pickle.load(f)
                self.spatial_index = STRtree(self.land_polygons)
                self.prepared_land = [prep(poly) for poly in self.land_polygons]
                logger.info(f"Land filter loaded from cache: {len(self.land_polygons)} polygons")
                return
            except Exception as e:
                logger.warning(f"Failed to load cache: {e}")

        logger.info(f"Processing land shapefile: {land_poly_path}")
        try:
            gdf = gpd.read_file(land_poly_path, encoding='utf-8')
            if gdf.crs is None or gdf.crs.to_epsg() != 4326:
                gdf = gdf.to_crs(epsg=4326)
            
            # Keep all valid Natural Earth land geometries.
            # The 10m land dataset contains a small number of very large continental polygons,
            # so filtering by area incorrectly removes most of the world's landmass.
            valid_geoms = []
            for geom in gdf.geometry:
                if geom.is_valid and not geom.is_empty:
                    valid_geoms.append(geom)
            
            self.land_polygons = valid_geoms
            
            logger.info("Preparing geometries for fast queries...")
            self.prepared_land = [prep(poly) for poly in self.land_polygons]
            self.spatial_index = STRtree(self.land_polygons)
            
            with open(cache_path, 'wb') as f:
                pickle.dump(self.land_polygons, f)
            logger.info(f"Land filter initialized with {len(self.land_polygons)} valid land polygons")
        except Exception as e:
            logger.error(f"Error loading land data: {e}")
            raise

    def is_on_land(self, lat: float, lon: float) -> bool:
        if self.land_polygons is None:
            return False
        point = Point(lon, lat)
        if self.spatial_index:
            candidates = self.spatial_index.query(point)
            # STRtree.query returns indices
            for idx in candidates:
                if self.prepared_land[idx].contains(point):
                    return True
        return False

    def line_crosses_land(self, coord1: Tuple[float, float], coord2: Tuple[float, float]) -> bool:
        """
        coord: (lat, lon)
        STRICT: Checks if line intersects any land polygon.
        """
        if self.land_polygons is None:
            return False
            
        line = LineString([(coord1[1], coord1[0]), (coord2[1], coord2[0])])
        
        if self.spatial_index:
            candidates = self.spatial_index.query(line)
            for idx in candidates:
                if self.prepared_land[idx].intersects(line):
                    return True
        return False


    def get_land_coverage_stats(self):
        if self.land_polygons is None:
            return {"loaded": False}
        return {
            "loaded": True,
            "num_polygons": len(self.land_polygons),
            "cache_version": self.cache_v
        }

land_filter = LandFilter()
