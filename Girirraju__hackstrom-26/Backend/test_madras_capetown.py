#!/usr/bin/env python3
"""
Debug script for Madras to Cape Town routing issue
"""

from app.services.routing import calculate_optimized_route
from app.services.route_validator import route_validator
from app.services.data_loader import global_data_loader

# Madras (India) coordinates
madras_lat, madras_lon = 13.0, 80.3

# Cape Town (South Africa) coordinates  
capetown_lat, capetown_lon = -33.9, 18.4

print("=" * 60)
print("MADRAS TO CAPE TOWN ROUTING TEST")
print("=" * 60)
print(f"Origin: Madras ({madras_lat}, {madras_lon})")
print(f"Destination: Cape Town ({capetown_lat}, {capetown_lon})")
print()

# Load data
print("Loading datasets...")
global_data_loader.load_all_data()
print()

# Check graph connectivity
graph = global_data_loader.get_shipping_graph()
print(f"Shipping Graph: {graph.number_of_nodes()} nodes, {graph.number_of_edges()} edges")

if graph:
    ud_g = graph.to_undirected()
    comps = sorted(list(__import__('networkx').connected_components(ud_g)), key=len, reverse=True)
    print(f"Connected components: {len(comps)}")
    for i, comp in enumerate(comps[:5]):
        print(f"  Component {i}: {len(comp)} nodes")

print()
print("=" * 60)
print("CALCULATING ROUTE")
print("=" * 60)

try:
    path, distance, duration, warnings, baseline_dist, weather_impact, debug = calculate_optimized_route(
        (madras_lat, madras_lon),
        (capetown_lat, capetown_lon),
        vessel_speed=15.0,
        draft_meters=8.0
    )
    
    print(f"\n✅ Route calculated successfully")
    print(f"Waypoints: {len(path)}")
    print(f"Distance: {distance:.0f} nm")
    print(f"Baseline: {baseline_dist:.0f} nm")
    print(f"Duration: {duration:.1f} hours ({duration/24:.1f} days)")
    print(f"Ratio: {distance/baseline_dist:.2f}x baseline")
    
    print("\n📍 Route waypoints (first 10):")
    for i, wp in enumerate(path[:10]):
        print(f"  {i}: ({wp.lat:.2f}, {wp.lon:.2f})")
    
    print("\n⚠️  WARNINGS:")
    for w in warnings:
        print(f"  - {w}")
    
    print("\n" + "=" * 60)
    print("VALIDATION")
    print("=" * 60)
    is_valid, report = route_validator.validate_route(path)
    print(f"Valid: {'✅ YES' if is_valid else '❌ NO'}")
    print(f"Land violations: {len(report.get('land_violations', []))}")
    print(f"Depth violations: {len(report.get('depth_violations', []))}")
    
    if report.get('land_violations'):
        print(f"\nLand crossing segments:")
        for v in report['land_violations'][:5]:
            print(f"  Segment {v['segment_index']}: "
                  f"({v['from']['lat']:.1f}, {v['from']['lon']:.1f}) → "
                  f"({v['to']['lat']:.1f}, {v['to']['lon']:.1f})")
    
except Exception as e:
    print(f"❌ Error: {e}")
    import traceback
    traceback.print_exc()

print("\n" + "=" * 60)
print("EXPECTED ROUTE")
print("=" * 60)
print("""
Expected Madras → Cape Town route:
1. Madras (13.0°N, 80.3°E)
2. South along Indian Ocean (0°N)
3. Across Indian Ocean (~60°E, 20°S)
4. Around Cape Agulhas (34.8°S, 20°E)
5. Cape Town (33.9°S, 18.4°E)

Approximate distance: 3,500-4,500 nm
""")
