// Role definitions
export type UserRole = "Admin" | "FleetManager" | "Captain";

// Permission types
export interface Permissions {
  user_management?: string[];
  fleet_access?: string[];
  routing_control?: string[];
  analytics?: string[];
  system_control?: string[];
  decision_support?: string[];
  intelligence_access?: string[];
  vessel_access?: string[];
  navigation_support?: string[];
  interaction?: string[];
}

// User profile
export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  permissions: Permissions;
  fleet_id?: string;
  vessel_id?: string;
  created_at: string;
}

// Auth context
export interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string, role: UserRole) => Promise<void>;
  logout: () => void;
  setRole: (role: UserRole) => void;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
}

// Role configuration
export interface RoleConfig {
  role: UserRole;
  label: string;
  description: string;
  icon: string;
  permissions: Permissions;
  defaultDashboard: string;
  navItems: NavItem[];
  scope: string;
}

// Navigation items
export interface NavItem {
  label: string;
  to: string;
  icon: string;
  requiredPermissions?: string[];
}

// Response types
export interface AuthResponse {
  access_token: string;
  user: UserProfile;
}
