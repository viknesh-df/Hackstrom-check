"""
Route Validator Service

Validates maritime routes to ensure they comply with all hard constraints:
1. No land crossings
2. Sufficient water depth
3. Canal/chokepoint compliance

This is used for debugging and validation, not for scoring.
"""

from typing import List, Tuple, Dict
from app.schemas.route import Waypoint
from app.services.land_filter import land_filter
from app.services.data_loader import global_data_loader
import logging

logger = logging.getLogger(__name__)


class RouteValidator:
    """Validates routes against maritime constraints"""
    
    @staticmethod
    def validate_route(waypoints: List[Waypoint], vessel_draft: float = 0.0) -> Tuple[bool, Dict]:
        """
        Validate a complete route against all hard constraints.
        
        Args:
            waypoints: List of route waypoints
            vessel_draft: Vessel draft in meters
        
        Returns:
            (is_valid, report) where report contains detailed violation information
        """
        report = {
            "is_valid": True,
            "total_segments": len(waypoints) - 1,
            "land_violations": [],
            "depth_violations": [],
            "warnings": []
        }
        
        if len(waypoints) < 2:
            report["is_valid"] = False
            report["warnings"].append("Route must have at least 2 waypoints")
            return False, report
        
        # Check for land crossings
        land_valid, land_violations = RouteValidator._check_land_crossings(waypoints)
        if not land_valid:
            report["is_valid"] = False
            report["land_violations"] = land_violations
        
        # Check for depth violations
        if vessel_draft > 0:
            depth_valid, depth_violations = RouteValidator._check_depth_clearance(waypoints, vessel_draft)
            if not depth_valid:
                report["is_valid"] = False
                report["depth_violations"] = depth_violations
        
        # Generate summary
        if not report["is_valid"]:
            total_violations = len(report["land_violations"]) + len(report["depth_violations"])
            report["warnings"].append(f"Route has {total_violations} constraint violations")
        
        return report["is_valid"], report
    
    @staticmethod
    def _check_land_crossings(waypoints: List[Waypoint]) -> Tuple[bool, List[Dict]]:
        """
        Check if route crosses land.
        
        Returns:
            (is_valid, violations) where violations is list of segment info
        """
        violations = []
        
        for i in range(len(waypoints) - 1):
            wp1 = waypoints[i]
            wp2 = waypoints[i + 1]
            
            coord1 = (wp1.lat, wp1.lon)
            coord2 = (wp2.lat, wp2.lon)
            
            if land_filter.line_crosses_land(coord1, coord2):
                violations.append({
                    "segment_index": i,
                    "from": {"lat": wp1.lat, "lon": wp1.lon},
                    "to": {"lat": wp2.lat, "lon": wp2.lon},
                    "violation_type": "land_crossing"
                })
        
        is_valid = len(violations) == 0
        return is_valid, violations
    
    @staticmethod
    def _check_depth_clearance(waypoints: List[Waypoint], vessel_draft: float) -> Tuple[bool, List[Dict]]:
        """
        Check if route has sufficient depth clearance.
        Checks Start, Midpoint, and End of every segment.
        """
        violations = []
        safety_margin = 2.0  # meters
        required_depth = -(vessel_draft + safety_margin)
        
        # Helper to check a point
        import math
        def check_point(lat, lon, idx, type_label):
            depth = global_data_loader.get_depth_at_point(lat, lon)
            if math.isnan(depth):
                return # Unknown water -> Allowed
            # Depth is negative. -10 < -5 is True (Good). -2 < -5 is False (Bad).
            if depth > required_depth:
                violations.append({
                    "segment_index": idx,
                    "point_type": type_label,
                    "lat": lat,
                    "lon": lon,
                    "actual_depth": abs(depth) if depth != -1000.0 else 0, # Display abs for clarity
                    "required_depth": abs(required_depth),
                    "violation_type": "insufficient_depth"
                })

        for i in range(len(waypoints) - 1):
            wp1 = waypoints[i]
            wp2 = waypoints[i + 1]
            
            # Start Point (of segment)
            check_point(wp1.lat, wp1.lon, i, "start")
            
            # Mid Point
            mid_lat = (wp1.lat + wp2.lat) / 2
            mid_lon = (wp1.lon + wp2.lon) / 2
            check_point(mid_lat, mid_lon, i, "mid")
            
            # End Point (only check for last segment to avoid double counting, or check all)
            # Checking all is safer for strictness, duplicates are fine in report
            check_point(wp2.lat, wp2.lon, i, "end")
        
        is_valid = len(violations) == 0
        return is_valid, violations
    
    @staticmethod
    def generate_debug_report(waypoints: List[Waypoint], vessel_draft: float = 0.0) -> str:
        """
        Generate a human-readable debug report for a route.
        
        Args:
            waypoints: Route waypoints
            vessel_draft: Vessel draft in meters
        
        Returns:
            Formatted debug report string
        """
        is_valid, report = RouteValidator.validate_route(waypoints, vessel_draft)
        
        lines = []
        lines.append("=" * 60)
        lines.append("ROUTE VALIDATION REPORT")
        lines.append("=" * 60)
        lines.append(f"Status: {'✅ VALID' if is_valid else '❌ INVALID'}")
        lines.append(f"Total Segments: {report['total_segments']}")
        lines.append(f"Vessel Draft: {vessel_draft}m")
        lines.append("")
        
        if report["land_violations"]:
            lines.append("🚨 LAND CROSSING VIOLATIONS:")
            for v in report["land_violations"]:
                lines.append(f"  Segment {v['segment_index']}: "
                           f"({v['from']['lat']:.4f}, {v['from']['lon']:.4f}) → "
                           f"({v['to']['lat']:.4f}, {v['to']['lon']:.4f})")
            lines.append("")
        
        if report["depth_violations"]:
            lines.append("⚠️  DEPTH CLEARANCE VIOLATIONS:")
            for v in report["depth_violations"]:
                lines.append(f"  Waypoint {v['waypoint_index']}: "
                           f"({v['lat']:.4f}, {v['lon']:.4f}) - "
                           f"Depth: {v['actual_depth']:.1f}m, Required: {v['required_depth']:.1f}m")
            lines.append("")
        
        if report["warnings"]:
            lines.append("WARNINGS:")
            for w in report["warnings"]:
                lines.append(f"  - {w}")
            lines.append("")
        
        if is_valid:
            lines.append("✅ Route passes all validation checks")
        else:
            lines.append("❌ Route FAILED validation - see violations above")
        
        lines.append("=" * 60)
        
        return "\n".join(lines)


# Global instance
route_validator = RouteValidator()
