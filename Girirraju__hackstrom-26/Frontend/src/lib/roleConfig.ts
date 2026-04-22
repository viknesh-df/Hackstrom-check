import { RoleConfig, Permissions } from "@/types/auth";
import {
  Shield,
  Ship,
  Users,
  BarChart3,
  Activity,
  Anchor,
  FileText,
  Settings,
  AlertCircle,
  TrendingUp,
  Navigation,
  Zap
} from "lucide-react";

// Admin role permissions
const ADMIN_PERMISSIONS: Permissions = {
  user_management: [
    "create_users",
    "delete_users",
    "assign_roles",
    "update_user_profiles"
  ],
  fleet_access: ["view_all_vessels", "view_all_routes", "access_all_vessel_data"],
  routing_control: [
    "run_route_optimization",
    "override_route_recommendations",
    "access_all_route_comparisons"
  ],
  analytics: [
    "access_all_dashboards",
    "view_carbon_and_esg_reports",
    "view_system_wide_metrics"
  ],
  system_control: [
    "configure_system_settings",
    "monitor_workers_and_agents",
    "monitor_redis_and_queue_status",
    "access_logs_and_audit_trails"
  ]
};

// Fleet Manager permissions
const FLEET_MANAGER_PERMISSIONS: Permissions = {
  fleet_access: ["view_all_vessels_in_fleet", "track_vessel_locations", "monitor_fleet_status"],
  routing_control: [
    "run_route_optimization",
    "compare_alternative_routes",
    "select_preferred_route"
  ],
  analytics: [
    "access_carbon_dashboard",
    "access_esg_reports",
    "monitor_delay_probabilities",
    "analyze_risk_factors"
  ],
  decision_support: [
    "view_ai_recommendations",
    "apply_speed_adjustments",
    "approve_rerouting_strategies"
  ],
  intelligence_access: ["view_weather_data", "view_traffic_density", "view_news_and_event_signals"]
};

// Captain permissions
const CAPTAIN_PERMISSIONS: Permissions = {
  vessel_access: ["view_assigned_vessel_only", "view_current_route", "view_waypoints"],
  navigation_support: [
    "view_route_recommendations",
    "receive_weather_alerts",
    "receive_risk_notifications",
    "follow_optimized_route"
  ],
  interaction: [
    "use_voice_commands",
    "request_route_adjustments",
    "query_system_for_updates"
  ],
  intelligence_access: [
    "view_local_weather_conditions",
    "view_nearby_traffic",
    "view_alerts_storm_congestion_hazards"
  ]
};

// Role configurations
export const ROLE_CONFIGS: Record<string, RoleConfig> = {
  Admin: {
    role: "Admin",
    label: "Administrator",
    description: "System administrator with complete control over platform operations",
    icon: "Shield",
    permissions: ADMIN_PERMISSIONS,
    defaultDashboard: "/admin/dashboard",
    scope: "global",
    navItems: [
      { label: "Admin Dashboard", to: "/admin/dashboard", icon: "LayoutDashboard" },
      { label: "User Management", to: "/admin/users", icon: "Users" },
      { label: "System Monitor", to: "/admin/system", icon: "Activity" },
      { label: "Fleet Analytics", to: "/admin/analytics", icon: "BarChart3" },
      { label: "Audit Logs", to: "/admin/logs", icon: "FileText" },
      { label: "Settings", to: "/admin/settings", icon: "Settings" }
    ]
  },

  FleetManager: {
    role: "FleetManager",
    label: "Fleet Manager",
    description: "Oversee fleet-level operations and optimize routes",
    icon: "Ship",
    permissions: FLEET_MANAGER_PERMISSIONS,
    defaultDashboard: "/fleet/dashboard",
    scope: "fleet-level",
    navItems: [
      { label: "Fleet Dashboard", to: "/fleet/dashboard", icon: "LayoutDashboard" },
      { label: "Vessel Tracking", to: "/fleet/vessels", icon: "Ship" },
      { label: "Route Optimization", to: "/fleet/routes", icon: "Navigation" },
      { label: "Analytics", to: "/fleet/analytics", icon: "BarChart3" },
      { label: "Carbon & ESG", to: "/fleet/sustainability", icon: "TrendingUp" },
      { label: "Alerts & Risks", to: "/fleet/alerts", icon: "AlertCircle" }
    ]
  },

  Captain: {
    role: "Captain",
    label: "Captain",
    description: "Execute voyage plans with real-time navigation support",
    icon: "Anchor",
    permissions: CAPTAIN_PERMISSIONS,
    defaultDashboard: "/captain/dashboard",
    scope: "vessel-level",
    navItems: [
      { label: "Navigation", to: "/captain/dashboard", icon: "Navigation" },
      { label: "Route Details", to: "/captain/route", icon: "Navigation" },
      { label: "Weather & Traffic", to: "/captain/conditions", icon: "AlertCircle" },
      { label: "Alerts", to: "/captain/alerts", icon: "Zap" },
      { label: "Vessel Status", to: "/captain/vessel", icon: "Ship" }
    ]
  }
};

// Get role config
export const getRoleConfig = (role: string): RoleConfig | undefined => {
  return ROLE_CONFIGS[role];
};

// Get role permissions
export const getRolePermissions = (role: string): Permissions => {
  const config = getRoleConfig(role);
  return config?.permissions || {};
};

// Check if user has permission
export const hasPermission = (
  userPermissions: Permissions,
  permission: string
): boolean => {
  for (const category of Object.values(userPermissions)) {
    if (Array.isArray(category) && category.includes(permission)) {
      return true;
    }
  }
  return false;
};

// Check if user has any permission
export const hasAnyPermission = (
  userPermissions: Permissions,
  permissions: string[]
): boolean => {
  return permissions.some(perm => hasPermission(userPermissions, perm));
};
