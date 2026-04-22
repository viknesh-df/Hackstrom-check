"""
Role-Based Access Control (RBAC) System

Defines three roles with specific permissions:
1. Admin: Full system control
2. FleetManager: Fleet-level operations
3. Captain: Vessel-level operations
"""

from enum import Enum
from typing import Set, Dict, List
from functools import lru_cache


class RoleEnum(str, Enum):
    """Available roles in the system."""
    ADMIN = "admin"
    FLEET_MANAGER = "fleet_manager"
    CAPTAIN = "captain"


class PermissionEnum(str, Enum):
    """All available permissions in the system."""
    
    # User Management (Admin only)
    USER_CREATE = "user_create"
    USER_DELETE = "user_delete"
    USER_ASSIGN_ROLES = "user_assign_roles"
    USER_UPDATE_PROFILES = "user_update_profiles"
    
    # Fleet Access
    FLEET_VIEW_ALL_VESSELS = "fleet_view_all_vessels"
    FLEET_VIEW_OWN_VESSELS = "fleet_view_own_vessels"
    FLEET_VIEW_ALL_ROUTES = "fleet_view_all_routes"
    FLEET_ACCESS_ALL_VESSEL_DATA = "fleet_access_all_vessel_data"
    FLEET_TRACK_VESSEL_LOCATIONS = "fleet_track_vessel_locations"
    FLEET_MONITOR_FLEET_STATUS = "fleet_monitor_fleet_status"
    FLEET_VIEW_ASSIGNED_VESSEL_ONLY = "fleet_view_assigned_vessel_only"
    
    # Routing Control
    ROUTING_RUN_OPTIMIZATION = "routing_run_optimization"
    ROUTING_OVERRIDE_RECOMMENDATIONS = "routing_override_recommendations"
    ROUTING_ACCESS_ALL_ROUTE_COMPARISONS = "routing_access_all_route_comparisons"
    ROUTING_COMPARE_ALTERNATIVE_ROUTES = "routing_compare_alternative_routes"
    ROUTING_SELECT_PREFERRED_ROUTE = "routing_select_preferred_route"
    ROUTING_VIEW_RECOMMENDATIONS = "routing_view_recommendations"
    ROUTING_REQUEST_ADJUSTMENTS = "routing_request_adjustments"
    
    # Analytics & Dashboards
    ANALYTICS_ACCESS_ALL_DASHBOARDS = "analytics_access_all_dashboards"
    ANALYTICS_VIEW_CARBON_REPORTS = "analytics_view_carbon_reports"
    ANALYTICS_VIEW_ESG_REPORTS = "analytics_view_esg_reports"
    ANALYTICS_VIEW_SYSTEM_WIDE_METRICS = "analytics_view_system_wide_metrics"
    ANALYTICS_ACCESS_CARBON_DASHBOARD = "analytics_access_carbon_dashboard"
    ANALYTICS_MONITOR_DELAY_PROBABILITIES = "analytics_monitor_delay_probabilities"
    ANALYTICS_ANALYZE_RISK_FACTORS = "analytics_analyze_risk_factors"
    
    # System Control (Admin only)
    SYSTEM_CONFIGURE_SETTINGS = "system_configure_settings"
    SYSTEM_MONITOR_WORKERS = "system_monitor_workers"
    SYSTEM_MONITOR_REDIS = "system_monitor_redis"
    SYSTEM_MONITOR_QUEUE_STATUS = "system_monitor_queue_status"
    SYSTEM_ACCESS_LOGS = "system_access_logs"
    SYSTEM_ACCESS_AUDIT_TRAILS = "system_access_audit_trails"
    
    # Decision Support (Fleet Manager)
    DECISION_VIEW_AI_RECOMMENDATIONS = "decision_view_ai_recommendations"
    DECISION_APPLY_SPEED_ADJUSTMENTS = "decision_apply_speed_adjustments"
    DECISION_APPROVE_REROUTING = "decision_approve_rerouting"
    
    # Navigation Support (Captain)
    NAVIGATION_VIEW_CURRENT_ROUTE = "navigation_view_current_route"
    NAVIGATION_VIEW_WAYPOINTS = "navigation_view_waypoints"
    NAVIGATION_RECEIVE_WEATHER_ALERTS = "navigation_receive_weather_alerts"
    NAVIGATION_RECEIVE_RISK_NOTIFICATIONS = "navigation_receive_risk_notifications"
    NAVIGATION_FOLLOW_OPTIMIZED_ROUTE = "navigation_follow_optimized_route"
    NAVIGATION_USE_VOICE_COMMANDS = "navigation_use_voice_commands"
    
    # Intelligence Access
    INTELLIGENCE_VIEW_WEATHER = "intelligence_view_weather"
    INTELLIGENCE_VIEW_TRAFFIC = "intelligence_view_traffic"
    INTELLIGENCE_VIEW_NEWS_EVENTS = "intelligence_view_news_events"
    INTELLIGENCE_VIEW_LOCAL_WEATHER = "intelligence_view_local_weather"
    INTELLIGENCE_VIEW_NEARBY_TRAFFIC = "intelligence_view_nearby_traffic"
    INTELLIGENCE_VIEW_ALERTS = "intelligence_view_alerts"


# Define role-to-permissions mapping
ROLE_PERMISSIONS: Dict[RoleEnum, Set[PermissionEnum]] = {
    RoleEnum.ADMIN: {
        # User Management
        PermissionEnum.USER_CREATE,
        PermissionEnum.USER_DELETE,
        PermissionEnum.USER_ASSIGN_ROLES,
        PermissionEnum.USER_UPDATE_PROFILES,
        
        # Fleet Access
        PermissionEnum.FLEET_VIEW_ALL_VESSELS,
        PermissionEnum.FLEET_VIEW_ALL_ROUTES,
        PermissionEnum.FLEET_ACCESS_ALL_VESSEL_DATA,
        
        # Routing Control
        PermissionEnum.ROUTING_RUN_OPTIMIZATION,
        PermissionEnum.ROUTING_OVERRIDE_RECOMMENDATIONS,
        PermissionEnum.ROUTING_ACCESS_ALL_ROUTE_COMPARISONS,
        
        # Analytics
        PermissionEnum.ANALYTICS_ACCESS_ALL_DASHBOARDS,
        PermissionEnum.ANALYTICS_VIEW_CARBON_REPORTS,
        PermissionEnum.ANALYTICS_VIEW_ESG_REPORTS,
        PermissionEnum.ANALYTICS_VIEW_SYSTEM_WIDE_METRICS,
        
        # System Control
        PermissionEnum.SYSTEM_CONFIGURE_SETTINGS,
        PermissionEnum.SYSTEM_MONITOR_WORKERS,
        PermissionEnum.SYSTEM_MONITOR_REDIS,
        PermissionEnum.SYSTEM_MONITOR_QUEUE_STATUS,
        PermissionEnum.SYSTEM_ACCESS_LOGS,
        PermissionEnum.SYSTEM_ACCESS_AUDIT_TRAILS,
    },
    
    RoleEnum.FLEET_MANAGER: {
        # Fleet Access
        PermissionEnum.FLEET_VIEW_OWN_VESSELS,
        PermissionEnum.FLEET_TRACK_VESSEL_LOCATIONS,
        PermissionEnum.FLEET_MONITOR_FLEET_STATUS,
        
        # Routing Control
        PermissionEnum.ROUTING_RUN_OPTIMIZATION,
        PermissionEnum.ROUTING_COMPARE_ALTERNATIVE_ROUTES,
        PermissionEnum.ROUTING_SELECT_PREFERRED_ROUTE,
        
        # Analytics
        PermissionEnum.ANALYTICS_ACCESS_CARBON_DASHBOARD,
        PermissionEnum.ANALYTICS_VIEW_ESG_REPORTS,
        PermissionEnum.ANALYTICS_MONITOR_DELAY_PROBABILITIES,
        PermissionEnum.ANALYTICS_ANALYZE_RISK_FACTORS,
        
        # Decision Support
        PermissionEnum.DECISION_VIEW_AI_RECOMMENDATIONS,
        PermissionEnum.DECISION_APPLY_SPEED_ADJUSTMENTS,
        PermissionEnum.DECISION_APPROVE_REROUTING,
        
        # Intelligence Access
        PermissionEnum.INTELLIGENCE_VIEW_WEATHER,
        PermissionEnum.INTELLIGENCE_VIEW_TRAFFIC,
        PermissionEnum.INTELLIGENCE_VIEW_NEWS_EVENTS,
    },
    
    RoleEnum.CAPTAIN: {
        # Fleet Access
        PermissionEnum.FLEET_VIEW_ASSIGNED_VESSEL_ONLY,
        
        # Routing Control
        PermissionEnum.ROUTING_VIEW_RECOMMENDATIONS,
        PermissionEnum.ROUTING_REQUEST_ADJUSTMENTS,
        
        # Navigation Support
        PermissionEnum.NAVIGATION_VIEW_CURRENT_ROUTE,
        PermissionEnum.NAVIGATION_VIEW_WAYPOINTS,
        PermissionEnum.NAVIGATION_RECEIVE_WEATHER_ALERTS,
        PermissionEnum.NAVIGATION_RECEIVE_RISK_NOTIFICATIONS,
        PermissionEnum.NAVIGATION_FOLLOW_OPTIMIZED_ROUTE,
        PermissionEnum.NAVIGATION_USE_VOICE_COMMANDS,
        
        # Intelligence Access
        PermissionEnum.INTELLIGENCE_VIEW_LOCAL_WEATHER,
        PermissionEnum.INTELLIGENCE_VIEW_NEARBY_TRAFFIC,
        PermissionEnum.INTELLIGENCE_VIEW_ALERTS,
    },
}


@lru_cache(maxsize=128)
def get_role_permissions(role: RoleEnum) -> Set[PermissionEnum]:
    """Get all permissions for a given role."""
    return ROLE_PERMISSIONS.get(role, set())


def has_permission(role: RoleEnum, permission: PermissionEnum) -> bool:
    """Check if a role has a specific permission."""
    permissions = get_role_permissions(role)
    return permission in permissions


def has_any_permission(role: RoleEnum, permissions: List[PermissionEnum]) -> bool:
    """Check if a role has any of the specified permissions."""
    role_permissions = get_role_permissions(role)
    return any(perm in role_permissions for perm in permissions)


def has_all_permissions(role: RoleEnum, permissions: List[PermissionEnum]) -> bool:
    """Check if a role has all of the specified permissions."""
    role_permissions = get_role_permissions(role)
    return all(perm in role_permissions for perm in permissions)


# Role descriptions
ROLE_DESCRIPTIONS = {
    RoleEnum.ADMIN: {
        "title": "Administrator",
        "description": "The Admin is the highest authority in the system with complete control "
                      "over platform operations, user management, system configuration, and monitoring.",
        "scope": "Global (entire system)",
        "restrictions": "None (full access)",
    },
    RoleEnum.FLEET_MANAGER: {
        "title": "Fleet Manager",
        "description": "Responsible for overseeing fleet-level operations, optimizing routes, "
                      "managing costs, and ensuring compliance.",
        "scope": "Fleet-level (multiple vessels)",
        "restrictions": "Cannot manage users, modify system configuration, or access system-level logs",
    },
    RoleEnum.CAPTAIN: {
        "title": "Captain",
        "description": "Responsible for executing voyage plans at the vessel level. Receives "
                      "real-time recommendations, alerts, and navigation support.",
        "scope": "Vessel-level (single assigned vessel)",
        "restrictions": "Cannot access other vessels, run fleet-level analytics, or modify routes globally",
    },
}
