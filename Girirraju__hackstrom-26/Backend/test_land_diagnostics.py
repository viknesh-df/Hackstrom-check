#!/usr/bin/env python3
"""
Diagnostic script to analyze land filter precision
"""

from app.services.land_filter import land_filter
from shapely.geometry import Point, LineString

# Initialize land filter
print("=" * 60)
print("LAND FILTER DIAGNOSTICS")
print("=" * 60)

try:
    land_filter.load_land_polygons()
    print(f"✅ Land polygons loaded: {len(land_filter.land_polygons)} polygons")
    print()
except Exception as e:
    print(f"❌ Failed to load land filter: {e}")
    exit(1)

# Test specific points that should be water
test_points = [
    ("Atlantic Ocean (middle)", 45.0, -8.0),
    ("Atlantic Ocean (west coast)", 50.0, -5.0),
    ("Strait of Gibraltar", 35.5, -5.5),
    ("Mediterranean Sea", 40.0, 10.0),
    ("English Channel", 51.0, 0.0),
    ("Bay of Biscay", 48.0, -6.0),
    ("Strait of Malacca", 2.5, 102.0),
    ("Singapore", 1.3, 103.8),
    ("London", 51.5, -0.1),  # on land
    ("Paris", 48.8, 2.3),    # on land
]

print("TESTING INDIVIDUAL POINTS")
print("-" * 60)
for name, lat, lon in test_points:
    is_land = land_filter.is_on_land(lat, lon)
    status = "🏠 LAND" if is_land else "🌊 WATER"
    print(f"{status} | {name:30} | ({lat:6.1f}, {lon:7.1f})")

# Test line segments
print("\n" + "=" * 60)
print("TESTING LINE SEGMENTS")
print("-" * 60)

test_lines = [
    ("Atlantic crossing", (50.0, -5.0), (45.0, -8.0)),
    ("Mediterranean shipping", (35.5, -5.5), (40.0, 10.0)),
    ("Malacca Strait", (1.0, 101.0), (3.5, 103.5)),
    ("UK to France (SHORT - should cross)", (51.5, 0.0), (49.0, 2.0)),
    ("Gibraltar Strait", (36.0, -5.5), (35.5, -5.0)),
]

for name, coord1, coord2 in test_lines:
    # Test individual points
    lat1, lon1 = coord1
    lat2, lon2 = coord2
    point1_land = land_filter.is_on_land(lat1, lon1)
    point2_land = land_filter.is_on_land(lat2, lon2)
    
    # Test line
    line_crosses = land_filter.line_crosses_land((lat1, lon1), (lat2, lon2))
    
    p1_status = "🏠" if point1_land else "🌊"
    p2_status = "🏠" if point2_land else "🌊"
    line_status = "❌ CROSSES LAND" if line_crosses else "✅ SAFE"
    
    print(f"{line_status:20} | {name:30}")
    print(f"  {p1_status} ({lat1:6.1f}, {lon1:7.1f}) → {p2_status} ({lat2:6.1f}, {lon2:7.1f})")

# Analyze polygon sizes
print("\n" + "=" * 60)
print("POLYGON ANALYSIS")
print("-" * 60)

for i, poly in enumerate(land_filter.land_polygons[:5]):  # Show first 5
    bounds = poly.bounds  # (minx, miny, maxx, maxy)
    area = poly.area
    print(f"Polygon {i}: Area={area:.1f}°², Bounds: {bounds}")
    if area > 100:
        print(f"  ⚠️  Large polygon - may span multiple regions")
    
print(f"\nTotal polygons: {len(land_filter.land_polygons)}")
total_area = sum(p.area for p in land_filter.land_polygons)
print(f"Total land area: {total_area:.1f}°²")

print("\n" + "=" * 60)
print("ANALYSIS COMPLETE")
print("=" * 60)
print("""
If you see false positives (water points marked as land):
1. Natural Earth 10m resolution might be too coarse
2. Check if coastal areas are incorrectly included
3. May need to use finer resolution (1:50m → 1:10m) ✓ (already using 10m)

If you see false negatives (land points marked as water):
1. Land polygons might have gaps
2. May need to check individual polygon coverage
""")
