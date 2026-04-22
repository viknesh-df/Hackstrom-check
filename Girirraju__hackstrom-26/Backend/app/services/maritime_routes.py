"""
Maritime Shipping Routes & Chokepoints
=======================================
Source: CIA World Shipping Lanes (ArcGIS layer 12c0789207e64714b9545ad30fca1633)
        Map-Passages-with-Shipping-Routes.pdf reference
        ArcGIS Tile Service: https://tiles.arcgis.com/tiles/nzS0F0zdNLvs7nc8/arcgis/rest/services/ShipRoutes/MapServer

This module is the single authoritative source of chokepoints and corridor
waypoints used by:
  - routing.py         (graph-based shortest-path fallback)
  - corl_engine.py     (CORL routing corridors)
  - traffic_intelligence.py (congestion forecasting)

All lat/lon coordinates are WGS-84 (EPSG:4326).
Route waypoints are defined as (lat, lon) tuples along the CIA shipping lane paths.
"""

from typing import Dict, Any, List, Tuple

# ─────────────────────────────────────────────────────────────────────────────
# CHOKEPOINTS — comprehensive knowledge base
# Source: Map-Passages-with-Shipping-Routes.pdf + IHO / BIMCO / CIA reference
# ─────────────────────────────────────────────────────────────────────────────

MARITIME_CHOKEPOINTS: Dict[str, Dict[str, Any]] = {
    # ── Indo-Pacific Passages ──────────────────────────────────────────────
    "Strait of Malacca": {
        "lat": 3.5, "lon": 101.5,
        "lat_range": (1.0, 7.0), "lon_range": (96.0, 105.0),
        "radius_nm": 200,
        "avg_daily_vessels": 85, "congestion_threshold": 120,
        "max_draft_m": 23.0,
        "min_width_nm": 1.5,
        "risk_factors": ["shoaling", "piracy_history", "high_density", "TSS_mandatory"],
        "description": "World's busiest chokepoint; connects Indian Ocean to South China Sea",
        "region": "Southeast Asia",
        "alternate": "Lombok Strait / Sunda Strait",
    },
    "Singapore Strait": {
        "lat": 1.2, "lon": 103.8,
        "lat_range": (0.8, 1.8), "lon_range": (103.2, 104.3),
        "radius_nm": 45,
        "avg_daily_vessels": 110, "congestion_threshold": 150,
        "max_draft_m": None,
        "min_width_nm": 1.6,
        "risk_factors": ["extreme_density", "pilotage_complexity", "TSS_mandatory", "anchorage_congestion"],
        "description": "Critical connector between Malacca Strait and South China Sea near Singapore",
        "region": "Southeast Asia",
        "alternate": "Lombok Strait",
    },
    "Lombok Strait": {
        "lat": -8.7, "lon": 115.7,
        "lat_range": (-9.5, -7.5), "lon_range": (115.0, 116.5),
        "radius_nm": 60,
        "avg_daily_vessels": 30, "congestion_threshold": 45,
        "max_draft_m": None,  # deep-water, unrestricted
        "min_width_nm": 14,
        "risk_factors": ["deep_water_alternative", "volcanic_proximity", "current_variability"],
        "description": "Deep-water alternative to Malacca for VLCCs; between Bali and Lombok",
        "region": "Indonesia",
        "alternate": "Strait of Malacca",
    },
    "Sunda Strait": {
        "lat": -6.0, "lon": 105.8,
        "lat_range": (-7.0, -5.0), "lon_range": (104.5, 106.5),
        "radius_nm": 60,
        "avg_daily_vessels": 20, "congestion_threshold": 35,
        "max_draft_m": 20.0,
        "min_width_nm": 15,
        "risk_factors": ["volcanic_proximity", "krakatoa", "shallow_sections", "piracy"],
        "description": "Between Java and Sumatra; alternative to Malacca for smaller vessels",
        "region": "Indonesia",
        "alternate": "Strait of Malacca",
    },
    "Makassar Strait": {
        "lat": -1.0, "lon": 117.5,
        "lat_range": (-5.0, 4.0), "lon_range": (116.0, 120.0),
        "radius_nm": 100,
        "avg_daily_vessels": 25, "congestion_threshold": 40,
        "max_draft_m": None,
        "min_width_nm": 40,
        "risk_factors": ["deep_water_passage", "piracy_risk", "low_traffic"],
        "description": "Between Borneo and Sulawesi; used by VLCCs from Pacific to Indian Ocean",
        "region": "Indonesia",
        "alternate": "Lombok Strait",
    },
    "Luzon Strait": {
        "lat": 20.0, "lon": 121.5,
        "lat_range": (18.0, 22.0), "lon_range": (119.0, 124.0),
        "radius_nm": 120,
        "avg_daily_vessels": 35, "congestion_threshold": 55,
        "max_draft_m": None,
        "min_width_nm": 120,
        "risk_factors": ["typhoon_corridor", "deep_water", "geopolitical_SCS"],
        "description": "Between Luzon (Philippines) and Taiwan; gateway to South China Sea",
        "region": "Western Pacific",
        "alternate": "Taiwan Strait",
    },
    "Taiwan Strait": {
        "lat": 24.5, "lon": 119.5,
        "lat_range": (22.0, 26.5), "lon_range": (118.0, 121.5),
        "radius_nm": 80,
        "avg_daily_vessels": 60, "congestion_threshold": 90,
        "max_draft_m": None,
        "min_width_nm": 80,
        "risk_factors": ["geopolitical_tension", "high_traffic", "US_China_flashpoint"],
        "description": "Separates Taiwan from mainland China; major container trade route",
        "region": "East Asia",
        "alternate": "Luzon Strait (south)", 
    },
    "Korea Strait": {
        "lat": 34.5, "lon": 129.0,
        "lat_range": (33.0, 36.0), "lon_range": (127.0, 131.0),
        "radius_nm": 100,
        "avg_daily_vessels": 45, "congestion_threshold": 65,
        "max_draft_m": None,
        "min_width_nm": 40,
        "risk_factors": ["high_traffic", "geopolitical", "fog_season"],
        "description": "Between Japan and South Korea; connects East China Sea to Sea of Japan",
        "region": "East Asia",
        "alternate": "Tsugaru Strait",
    },
    "Tsugaru Strait": {
        "lat": 41.5, "lon": 141.0,
        "lat_range": (41.0, 42.0), "lon_range": (140.0, 142.5),
        "radius_nm": 40,
        "avg_daily_vessels": 20, "congestion_threshold": 35,
        "max_draft_m": None,
        "min_width_nm": 12,
        "risk_factors": ["narrow_passage", "strong_currents", "fog"],
        "description": "Between Honshu and Hokkaido, Japan; alternative N Pacific route",
        "region": "North Pacific",
        "alternate": "Korea Strait",
    },
    # ── Middle East / Indian Ocean Passages ───────────────────────────────
    "Strait of Hormuz": {
        "lat": 26.5, "lon": 56.5,
        "lat_range": (25.5, 27.5), "lon_range": (55.0, 58.0),
        "radius_nm": 120,
        "avg_daily_vessels": 70, "congestion_threshold": 100,
        "max_draft_m": None,
        "min_width_nm": 38,
        "risk_factors": ["geopolitical_tension", "tanker_corridor", "military_transit", "Iran_threat"],
        "description": "Only sea passage between Persian Gulf and open ocean; ~20% of global oil",
        "region": "Persian Gulf",
        "alternate": "No viable alternative (strait-locked)",
    },
    "Bab el-Mandeb": {
        "lat": 12.5, "lon": 43.5,
        "lat_range": (11.5, 13.5), "lon_range": (42.5, 44.5),
        "radius_nm": 100,
        "avg_daily_vessels": 45, "congestion_threshold": 60,
        "max_draft_m": None,
        "min_width_nm": 16,
        "risk_factors": ["piracy", "Houthi_attacks", "conflict_zone", "narrow_passage"],
        "description": "Between Yemen and Djibouti; gateway to Red Sea / Suez; high risk 2024+",
        "region": "Red Sea",
        "alternate": "Cape of Good Hope",
    },
    "Mozambique Channel": {
        "lat": -17.0, "lon": 41.5,
        "lat_range": (-26.0, -10.0), "lon_range": (38.0, 48.0),
        "radius_nm": 200,
        "avg_daily_vessels": 15, "congestion_threshold": 30,
        "max_draft_m": None,
        "min_width_nm": 250,
        "risk_factors": ["piracy_history", "cyclone_corridor", "shallow_banks"],
        "description": "Between Madagascar and Mozambique; alternate route avoiding Suez risk",
        "region": "Indian Ocean",
        "alternate": "Cape of Good Hope",
    },
    # ── Mediterranean / European Passages ─────────────────────────────────
    "Suez Canal": {
        "lat": 30.5, "lon": 32.5,
        "lat_range": (29.0, 32.0), "lon_range": (32.0, 33.0),
        "radius_nm": 80,
        "avg_daily_vessels": 50, "congestion_threshold": 65,
        "max_draft_m": 20.1,
        "min_width_nm": 0.17,
        "risk_factors": ["single_lane_bottleneck", "geopolitical", "Red_Sea_conflict_impact"],
        "description": "Connects Red Sea to Mediterranean; 12% of world trade; 193km canal",
        "region": "Egypt",
        "alternate": "Cape of Good Hope",
    },
    "Strait of Gibraltar": {
        "lat": 35.9, "lon": -5.5,
        "lat_range": (35.5, 36.3), "lon_range": (-6.5, -4.5),
        "radius_nm": 80,
        "avg_daily_vessels": 110, "congestion_threshold": 150,
        "max_draft_m": None,
        "min_width_nm": 7.7,
        "risk_factors": ["high_traffic_density", "TSS_mandatory", "strong_currents", "fog"],
        "description": "Between Atlantic and Mediterranean; 7.7nm wide at narrowest",
        "region": "Mediterranean",
        "alternate": "None (landlocked sea gateway)",
    },
    "Turkish Straits (Bosphorus)": {
        "lat": 41.1, "lon": 29.0,
        "lat_range": (40.5, 41.5), "lon_range": (28.5, 29.5),
        "radius_nm": 50,
        "avg_daily_vessels": 45, "congestion_threshold": 60,
        "max_draft_m": 17.5,
        "min_width_nm": 0.4,
        "risk_factors": ["extreme_narrow_passage", "urban_proximity", "current_variability", "fog"],
        "description": "Istanbul passage; connects Black Sea to Marmara/Mediterranean; 31km",
        "region": "Turkey",
        "alternate": "Pipeline (oil only)",
    },
    "Dardanelles": {
        "lat": 40.2, "lon": 26.4,
        "lat_range": (39.9, 40.5), "lon_range": (25.9, 27.0),
        "radius_nm": 40,
        "avg_daily_vessels": 40, "congestion_threshold": 55,
        "max_draft_m": 18.0,
        "min_width_nm": 0.75,
        "risk_factors": ["narrow_passage", "high_current", "geopolitical_Turkey"],
        "description": "Connects Sea of Marmara to Aegean; Turkey controls access",
        "region": "Turkey",
        "alternate": "Bosphorus (same strait system)",
    },
    "Straits of Dover": {
        "lat": 51.0, "lon": 1.5,
        "lat_range": (50.5, 51.5), "lon_range": (0.5, 2.5),
        "radius_nm": 80,
        "avg_daily_vessels": 500, "congestion_threshold": 600,
        "max_draft_m": None,
        "min_width_nm": 18,
        "risk_factors": ["highest_traffic_density", "fog", "separation_scheme", "cross_channel_ferries"],
        "description": "World's busiest shipping lane; 500+ vessels/day; mandatory TSS",
        "region": "English Channel",
        "alternate": "North of Scotland (longer)",
    },
    "Danish Straits (Oresund)": {
        "lat": 55.8, "lon": 12.7,
        "lat_range": (55.0, 57.0), "lon_range": (10.5, 13.5),
        "radius_nm": 60,
        "avg_daily_vessels": 80, "congestion_threshold": 100,
        "max_draft_m": 8.0,
        "min_width_nm": 2.5,
        "risk_factors": ["shallow_draft_restriction", "bridge_air_clearance", "TSS"],
        "description": "Three straits (Oresund, Great Belt, Little Belt) connecting Baltic to North Sea",
        "region": "Scandinavia",
        "alternate": "Kiel Canal (shallow vessels)",
    },
    "Kiel Canal": {
        "lat": 54.2, "lon": 9.8,
        "lat_range": (53.9, 54.5), "lon_range": (9.0, 10.5),
        "radius_nm": 30,
        "avg_daily_vessels": 35, "congestion_threshold": 45,
        "max_draft_m": 9.5,
        "min_width_nm": 0.05,
        "risk_factors": ["lock_delays", "draft_beam_restriction", "size_restriction"],
        "description": "Man-made canal shortcut through Germany; saves 460km vs Danish straits",
        "region": "Germany",
        "alternate": "Danish Straits",
    },
    # ── Americas ──────────────────────────────────────────────────────────
    "Panama Canal": {
        "lat": 9.0, "lon": -79.5,
        "lat_range": (8.0, 10.0), "lon_range": (-81.0, -78.0),
        "radius_nm": 80,
        "avg_daily_vessels": 38, "congestion_threshold": 55,
        "max_draft_m": 15.2,
        "min_width_nm": 0.05,
        "risk_factors": ["drought_water_levels", "lockage_delays", "Panamax_size_restrictions"],
        "description": "Connects Caribbean to Pacific; 77km; Neopanamax locks since 2016",
        "region": "Central America",
        "alternate": "Strait of Magellan / Cape Horn",
    },
    "Strait of Magellan": {
        "lat": -53.5, "lon": -70.0,
        "lat_range": (-55.5, -52.0), "lon_range": (-74.0, -66.0),
        "radius_nm": 100,
        "avg_daily_vessels": 5, "congestion_threshold": 15,
        "max_draft_m": None,
        "min_width_nm": 1.5,
        "risk_factors": ["extreme_weather", "narrow_passage", "pilot_mandatory", "strong_variable_winds"],
        "description": "Southern tip of South America; all-Chilean-waters route; calmer than Cape Horn",
        "region": "South America",
        "alternate": "Cape Horn (open ocean)",
    },
    "Cape Horn": {
        "lat": -55.9, "lon": -67.3,
        "lat_range": (-57.0, -55.0), "lon_range": (-68.5, -65.0),
        "radius_nm": 150,
        "avg_daily_vessels": 3, "congestion_threshold": 10,
        "max_draft_m": None,
        "min_width_nm": None,
        "risk_factors": ["extreme_weather", "Southern_Ocean_storms", "ice_risk", "notorious_seas"],
        "description": "Southernmost tip; Drake Passage; used by large vessels avoiding Panama",
        "region": "South America",
        "alternate": "Panama Canal / Beagle Channel",
    },
    "Cape of Good Hope": {
        "lat": -34.4, "lon": 18.5,
        "lat_range": (-36.5, -33.0), "lon_range": (16.5, 21.0),
        "radius_nm": 150,
        "avg_daily_vessels": 25, "congestion_threshold": 40,
        "max_draft_m": None,
        "min_width_nm": None,
        "risk_factors": ["extreme_weather", "Cape_rollers", "traffic_density_increase_2024"],
        "description": "Africa's southern tip; bypass route when Suez/Bab-el-Mandeb is compromised",
        "region": "South Africa",
        "alternate": "Suez Canal (normally preferred)",
    },
    # ── Arctic / Pacific ──────────────────────────────────────────────────
    "Northwest Passage": {
        "lat": 74.0, "lon": -95.0,
        "lat_range": (68.0, 78.0), "lon_range": (-130.0, -60.0),
        "radius_nm": 200,
        "avg_daily_vessels": 2, "congestion_threshold": 8,
        "max_draft_m": None,
        "min_width_nm": None,
        "risk_factors": ["seasonal_ice", "remote_rescue", "shallow_channels", "sovereignty_dispute"],
        "description": "Canadian Arctic; becoming seasonally viable due to climate change",
        "region": "Arctic",
        "alternate": "Panama Canal",
    },
    "Northern Sea Route (NSR)": {
        "lat": 72.0, "lon": 95.0,
        "lat_range": (68.0, 78.0), "lon_range": (30.0, 180.0),
        "radius_nm": 300,
        "avg_daily_vessels": 3, "congestion_threshold": 10,
        "max_draft_m": None,
        "min_width_nm": None,
        "risk_factors": ["seasonal_ice", "icebreaker_escort_required", "Russian_sovereignty", "climate_dependency"],
        "description": "Russian Arctic route along Siberian coast; 40% shorter Europe-Asia",
        "region": "Arctic",
        "alternate": "Suez Canal",
    },
    "Bering Strait": {
        "lat": 66.0, "lon": -169.0,
        "lat_range": (65.3, 66.7), "lon_range": (-170.8, -167.5),
        "radius_nm": 70,
        "avg_daily_vessels": 8, "congestion_threshold": 16,
        "max_draft_m": None,
        "min_width_nm": 44,
        "risk_factors": ["seasonal_ice", "strong_currents", "fog", "limited_SAR_infrastructure"],
        "description": "Narrow Arctic-Pacific gateway between Alaska and Russia",
        "region": "Arctic",
        "alternate": "Aleutian passes (regional deviation only)",
    },
    "Bass Strait": {
        "lat": -39.5, "lon": 145.0,
        "lat_range": (-41.0, -38.0), "lon_range": (143.0, 148.0),
        "radius_nm": 80,
        "avg_daily_vessels": 15, "congestion_threshold": 25,
        "max_draft_m": None,
        "min_width_nm": 80,
        "risk_factors": ["strong_currents", "unpredictable_weather", "shallow_banks"],
        "description": "Between Australia and Tasmania; Australian coastal route",
        "region": "Australia",
        "alternate": "South of Tasmania",
    },
}


# ─────────────────────────────────────────────────────────────────────────────
# MAJOR SHIPPING CORRIDORS
# Based on CIA World Shipping Lanes (ArcGIS 12c0789207e64714b9545ad30fca1633)
# Each corridor is a list of (lat, lon) waypoints defining the lane centerline
# ─────────────────────────────────────────────────────────────────────────────

SHIPPING_CORRIDORS: Dict[str, Dict[str, Any]] = {
    # ── Europe ↔ Asia (via Suez Canal) ──────────────────────────────────
    "europe_asia_suez": {
        "name": "Europe – Asia (Suez Canal Route)",
        "type": "primary",
        "description": "Main container/tanker route between NW Europe and Asia via Suez-Red Sea-Indian Ocean",
        "annual_vessels": 17000,
        "waypoints": [
            (51.5, 0.5),       # Thames Estuary / Dover
            (48.5, -6.0),      # Bay of Biscay west
            (43.5, -5.0),      # N Iberian coast
            (36.8, -5.5),      # Strait of Gibraltar
            (35.9, -1.0),      # W Mediterranean
            (37.5, 5.0),       # Algerian coast
            (36.0, 11.5),      # Tunisia
            (32.3, 22.0),      # Libya
            (31.5, 29.5),      # Alexandria approach
            (30.5, 32.5),      # Suez Canal (N)
            (28.0, 33.5),      # Gulf of Suez
            (20.0, 38.5),      # Red Sea (N)
            (15.0, 41.5),      # Red Sea (S)
            (12.5, 43.5),      # Bab el-Mandeb
            (11.0, 48.5),      # Gulf of Aden
            (10.0, 55.0),      # Horn of Africa
            (8.0, 60.0),       # Arabian Sea
            (6.5, 68.0),       # Indian Ocean (NW)
            (5.0, 75.0),       # Indian Ocean (central)
            (3.5, 80.0),       # Sri Lanka approach
            (2.0, 89.0),       # Bay of Bengal south
            (1.5, 101.5),      # Strait of Malacca (S)
            (3.5, 104.0),      # Singapore
            (10.0, 109.5),     # South China Sea
            (20.0, 114.5),     # Hong Kong approach
            (22.5, 121.0),     # Taiwan Strait S
            (31.0, 122.0),     # Shanghai approach
            (35.0, 129.5),     # Korea Strait
        ],
    },
    # ── Europe ↔ Asia (Cape of Good Hope) ───────────────────────────────
    "europe_asia_cape": {
        "name": "Europe – Asia (Cape of Good Hope Route)",
        "type": "primary",
        "description": "Full bypass of Suez via Cape of Good Hope; increasingly used 2024 (Houthi attacks)",
        "annual_vessels": 5000,
        "waypoints": [
            (51.5, 0.5),       # Thames / Dover
            (48.5, -6.0),      # Bay of Biscay
            (43.5, -10.5),     # NW Iberian offshore
            (36.0, -14.0),     # NE Atlantic off Morocco
            (30.0, -18.0),     # Canary Islands area
            (20.0, -20.0),     # W Africa coast
            (10.0, -18.0),     # Guinea Gulf approach
            (0.0, -5.0),       # Gulf of Guinea
            (-10.0, 5.0),      # West Central Africa
            (-20.0, 12.0),     # Angola offshore
            (-30.0, 15.0),     # South Africa W approach
            (-34.4, 18.5),     # Cape of Good Hope
            (-36.0, 24.0),     # S Africa S coast
            (-30.0, 33.0),     # S Africa E approach
            (-24.0, 37.0),     # Mozambique crossing
            (-17.0, 41.5),     # Mozambique Channel
            (-10.0, 46.5),     # N Mozambique
            (-1.0, 55.0),      # Comoros / Seychelles area
            (6.0, 62.0),       # Arabian Sea S
            (8.0, 72.0),       # Arabian Sea central
            (7.0, 78.0),       # Sri Lanka south
            (3.5, 101.5),      # Malacca approach
            (1.0, 104.0),      # Singapore
            (10.0, 110.0),     # South China Sea
            (21.0, 114.5),     # Hong Kong
            (31.0, 122.0),     # Shanghai
        ],
    },
    # ── Trans-Pacific (North) ─────────────────────────────────────────
    "trans_pacific_north": {
        "name": "Trans-Pacific (Northern Great Circle)",
        "type": "primary",
        "description": "USA/Canada West Coast to Japan/Korea via northern great circle",
        "annual_vessels": 8000,
        "waypoints": [
            (37.8, -122.5),    # San Francisco
            (40.0, -128.0),    # California offshore
            (44.0, -135.0),    # Pacific N offset
            (48.0, -145.0),    # N Pacific great circle
            (50.0, -155.0),    # Aleutian approach W
            (50.5, -165.0),    # Aleutian Islands area
            (49.0, -170.0),    # Pacific crossing
            (44.0, 170.0),     # International Date Line
            (40.0, 160.0),     # NW Pacific
            (37.0, 142.0),     # Japan E coast approach
            (35.5, 140.0),     # Tokyo Bay
        ],
    },
    "trans_pacific_north_la": {
        "name": "Trans-Pacific (LA – Japan/China)",
        "type": "primary",
        "description": "Los Angeles to East Asia via N Pacific great circle",
        "annual_vessels": 12000,
        "waypoints": [
            (33.7, -118.3),    # Los Angeles
            (35.0, -125.0),    # CA offshore
            (37.0, -135.0),    # N Pacific start
            (40.0, -145.0),    # Great circle route
            (43.0, -155.0),    # Midpoint
            (45.0, -165.0),    # W Pacific heading
            (44.0, -175.0),    # Near Aleutians
            (42.0, 175.0),     # IDL crossing
            (38.0, 165.0),     # NW Pacific
            (34.0, 140.0),     # Japan S coast
            (32.0, 129.0),     # Korea Strait
            (30.0, 122.5),     # E China Sea
            (22.0, 114.2),     # Hong Kong
            (22.0, 121.0),     # Taiwan Strait
            (31.0, 122.0),     # Shanghai
        ],
    },
    # ── Trans-Atlantic ─────────────────────────────────────────────────
    "trans_atlantic_north": {
        "name": "Trans-Atlantic (Northern Route)",
        "type": "primary",
        "description": "North America East Coast to Northern Europe via North Atlantic",
        "annual_vessels": 7000,
        "waypoints": [
            (40.7, -74.0),     # New York
            (41.0, -68.0),     # Cape Cod
            (43.0, -55.0),     # Grand Banks
            (46.0, -42.0),     # N Atlantic midpoint
            (50.0, -30.0),     # Transatlantic W
            (52.0, -20.0),     # Near Iceland S
            (53.0, -10.0),     # Ireland W coast
            (51.5, -3.0),      # Bristol Channel
            (51.2, 0.5),       # Thames
        ],
    },
    "trans_atlantic_south": {
        "name": "Trans-Atlantic (Southern / Trade Wind Route)",
        "type": "primary",
        "description": "S Atlantic crossing; Brazil to West Africa",
        "annual_vessels": 3000,
        "waypoints": [
            (-23.0, -43.0),    # Rio de Janeiro
            (-20.0, -36.0),    # S Atlantic W
            (-15.0, -25.0),    # Mid-S Atlantic
            (-8.0, -15.0),     # St. Helena area
            (-2.0, -5.0),      # Equatorial crossing
            (2.0, 5.0),        # Gulf of Guinea
            (6.0, 2.0),        # Benin / Nigeria
        ],
    },
    # ── Indian Ocean Routes ─────────────────────────────────────────────
    "indian_ocean_main": {
        "name": "Indian Ocean Main Route (Arabian Sea – Bay of Bengal)",
        "type": "primary",
        "description": "Main Indian Ocean corridor connecting Middle East, South Asia, and SE Asia",
        "annual_vessels": 9000,
        "waypoints": [
            (26.5, 56.5),      # Strait of Hormuz
            (22.0, 60.0),      # Oman Sea
            (19.0, 64.0),      # W Indian Ocean
            (15.0, 68.0),      # Arabian Sea W-E
            (12.0, 73.0),      # India W coast
            (9.0, 76.5),       # Kerala coast
            (7.0, 78.5),       # Sri Lanka approach
            (5.5, 80.5),       # Sri Lanka S
            (4.0, 85.0),       # Bay of Bengal entrance
            (5.0, 93.0),       # Andaman Sea
            (5.5, 98.0),       # N Malacca approach
            (3.5, 101.5),      # Malacca Strait
        ],
    },
    "persian_gulf_export": {
        "name": "Persian Gulf Oil Export Route",
        "type": "primary",
        "description": "VLCC tanker route from Persian Gulf oil terminals to world markets",
        "annual_vessels": 15000,
        "waypoints": [
            (27.0, 49.0),      # Ras Tanura / Saudi terminal
            (26.5, 53.0),      # Persian Gulf central
            (26.5, 56.5),      # Strait of Hormuz
            (24.0, 60.0),      # Gulf of Oman
            (18.0, 62.0),      # Arabian Sea NW
            (12.5, 43.5),      # Bab el-Mandeb (Red Sea route)
        ],
    },
    # ── South America Routes ────────────────────────────────────────────
    "south_america_east_europe": {
        "name": "South America (East) – Europe",
        "type": "primary",
        "description": "Brazil / River Plate to Europe via NE Atlantic",
        "annual_vessels": 4000,
        "waypoints": [
            (-34.6, -58.4),    # Buenos Aires
            (-33.0, -51.0),    # Uruguay offshore
            (-25.0, -44.0),    # S Brazil
            (-15.0, -37.0),    # S Atlantic NE
            (-5.0, -32.0),     # Equatorial W Atlantic
            (5.0, -24.0),      # ITCZ crossing
            (15.0, -18.0),     # Cape Verde approach
            (25.0, -18.0),     # Canaries N
            (36.0, -10.0),     # Portugal approach
            (38.7, -9.2),      # Lisbon
            (44.0, -10.0),     # Bay of Biscay
            (48.5, -6.0),      # N Biscay
            (51.5, 0.5),       # Dover
        ],
    },
    "south_america_west_asia": {
        "name": "South America (West) – Asia (via Panama)",
        "type": "primary",
        "description": "Chile/Peru to Asia via Panama Canal",
        "annual_vessels": 3500,
        "waypoints": [
            (-33.5, -71.6),    # Valparaiso
            (-25.0, -75.0),    # Chile offshore
            (-10.0, -78.0),    # Peru
            (0.0, -80.0),      # Ecuador
            (6.0, -80.0),      # Colombia
            (9.0, -79.5),      # Panama Canal
            (9.5, -79.0),      # Caribbean side
            (12.0, -75.0),     # Caribbean
            (20.0, -68.0),     # Greater Antilles
            (25.0, -60.0),     # E Caribbean
            (27.0, -55.0),     # Subtropical Atlantic
            (32.0, -45.0),     # N Atlantic
            (38.0, -30.0),     # Mid-Atlantic
            (43.0, -20.0),     # Azores area
            (48.0, -10.0),     # Bay of Biscay
            (51.5, 0.5),       # Dover
        ],
    },
    # ── Australia Routes ─────────────────────────────────────────────────
    "australia_asia": {
        "name": "Australia – Asia (Iron Ore / LNG)",
        "type": "primary",
        "description": "W Australia Pilbara iron ore and LNG to East Asia",
        "annual_vessels": 6000,
        "waypoints": [
            (-20.0, 117.5),    # Port Hedland / Karratha
            (-16.0, 118.0),    # NW Australia
            (-12.0, 120.0),    # Timor Sea
            (-9.0, 123.0),     # Timor Sea
            (-8.7, 115.7),     # Lombok Strait
            (-6.0, 110.0),     # Java Sea
            (1.0, 108.0),      # South China Sea S
            (5.0, 109.0),      # S China Sea approach
            (10.0, 113.5),     # Central SCS
            (18.0, 115.0),     # N South China Sea
            (22.0, 114.2),     # Hong Kong
            (30.0, 122.5),     # E China Sea
            (33.0, 128.0),     # Korea Strait
            (35.0, 129.5),     # Busan
        ],
    },
    "australia_europe": {
        "name": "Australia – Europe (via Suez)",
        "type": "primary",
        "description": "E Australia to Europe via Indian Ocean and Suez Canal",
        "annual_vessels": 2500,
        "waypoints": [
            (-33.9, 151.2),    # Sydney
            (-35.0, 145.0),    # Bass Strait approach
            (-39.5, 144.0),    # Bass Strait
            (-37.0, 135.0),    # Great Australian Bight
            (-31.5, 115.0),    # Fremantle / Perth
            (-25.0, 110.0),    # W Australia offshore
            (-15.0, 106.0),    # Indian Ocean NW
            (-5.0, 95.0),      # Indian Ocean central
            (5.0, 80.0),       # Sri Lanka south
            (8.0, 70.0),       # Arabian Sea
            (12.5, 43.5),      # Bab el-Mandeb
            (20.0, 38.5),      # Red Sea
            (30.5, 32.5),      # Suez Canal
            (36.0, 11.5),      # Med central
            (36.8, -5.5),      # Gibraltar
            (48.5, -6.0),      # Bay of Biscay
            (51.5, 0.5),       # Dover
        ],
    },
    # ── Arctic Routes (emerging) ─────────────────────────────────────────
    "northern_sea_route": {
        "name": "Northern Sea Route (NSR / Arctic Bridge)",
        "type": "emerging",
        "description": "Russia NSR along Siberian coast; ~14,000km vs 21,000km via Suez",
        "annual_vessels": 35,
        "waypoints": [
            (60.0, 28.0),      # Baltic / Gulf of Finland
            (70.0, 30.0),      # Barents Sea W
            (74.0, 40.0),      # Barents Sea
            (75.5, 65.0),      # Novaya Zemlya area
            (74.0, 80.0),      # Kara Sea
            (72.0, 100.0),     # Kara-Laptev area
            (74.0, 120.0),     # Laptev Sea
            (72.5, 140.0),     # E Siberian Sea
            (70.0, 160.0),     # E Siberian Sea E
            (66.0, 170.0),     # Bering Strait approach
            (66.0, -168.0),    # Bering Strait
            (58.0, -153.0),    # Gulf of Alaska
            (50.0, -128.0),    # Pacific NW
        ],
    },
}


# ─────────────────────────────────────────────────────────────────────────────
# Helper: Get chokepoints as a flat dict suitable for routing.py / traffic_intelligence.py
# ─────────────────────────────────────────────────────────────────────────────

def get_routing_chokepoints() -> Dict[str, Dict[str, Any]]:
    """Return chokepoints in the format used by routing.py (lat_range / lon_range)."""
    out = {}
    for name, cp in MARITIME_CHOKEPOINTS.items():
        out[name] = {
            "lat_range": cp["lat_range"],
            "lon_range": cp["lon_range"],
        }
    return out


def get_traffic_chokepoints() -> Dict[str, Dict[str, Any]]:
    """Return chokepoints in the format used by traffic_intelligence.py."""
    out = {}
    for name, cp in MARITIME_CHOKEPOINTS.items():
        out[name] = {
            "lat": cp["lat"],
            "lon": cp["lon"],
            "radius_nm": cp["radius_nm"],
            "avg_daily_vessels": cp["avg_daily_vessels"],
            "congestion_threshold": cp["congestion_threshold"],
            "risk_factors": cp["risk_factors"],
        }
    return out


def get_arcgis_tile_url() -> str:
    """
    ArcGIS tile service URL for CIA World Shipping Lanes.
    Item ID: 12c0789207e64714b9545ad30fca1633
    Service: https://tiles.arcgis.com/tiles/nzS0F0zdNLvs7nc8/arcgis/rest/services/ShipRoutes/MapServer
    Use in Leaflet: L.tileLayer(get_arcgis_tile_url(), {...})
    """
    return "https://tiles.arcgis.com/tiles/nzS0F0zdNLvs7nc8/arcgis/rest/services/ShipRoutes/MapServer/tile/{z}/{y}/{x}"


def get_corridor_geojson() -> dict:
    """
    Build a GeoJSON FeatureCollection from SHIPPING_CORRIDORS.
    Suitable for generating/replacing Shipping_Lanes_v1.geojson.
    """
    features = []
    for corridor_id, corridor in SHIPPING_CORRIDORS.items():
        coordinates = [[lon, lat] for lat, lon in corridor["waypoints"]]
        feature = {
            "type": "Feature",
            "properties": {
                "id": corridor_id,
                "name": corridor["name"],
                "type": corridor["type"],
                "description": corridor["description"],
                "annual_vessels": corridor.get("annual_vessels", 0),
            },
            "geometry": {
                "type": "LineString",
                "coordinates": coordinates,
            },
        }
        features.append(feature)
    return {
        "type": "FeatureCollection",
        "name": "CIA_Maritime_Shipping_Lanes",
        "crs": {
            "type": "name",
            "properties": {"name": "urn:ogc:def:crs:OGC:1.3:CRS84"}
        },
        "features": features,
    }
