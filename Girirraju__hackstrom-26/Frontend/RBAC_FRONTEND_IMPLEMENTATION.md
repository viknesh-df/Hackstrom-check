# Role-Based Access Control (RBAC) Implementation - Frontend

## Overview

This document describes the comprehensive role-based access control (RBAC) system implemented in the Gubernator frontend. The system provides role-specific dashboards, navigation, and permissions for three user roles:

1. **Admin** - System administrator with complete platform control
2. **Fleet Manager** - Fleet operations manager
3. **Captain** - Ship captain for vessel operations

## Architecture

### 1. Authentication Context (`src/context/AuthContext.tsx`)

Central authentication management system that handles:
- User login/signup with role selection
- Token and user data persistence
- Permission checking utilities
- Auth state management

**Key Functions:**
```typescript
useAuth() // Hook to access authentication context
login(email, password) // Sign in existing user
signup(name, email, password, role) // Create new account with role
logout() // Clear auth state
hasPermission(permission) // Check single permission
hasAnyPermission(permissions[]) // Check multiple permissions
```

### 2. Role Configuration (`src/lib/roleConfig.ts`)

Defines role structure, permissions, and navigation items:

#### Admin
- **Scope:** Global (entire system)
- **Dashboard:** `/admin/dashboard`
- **Key Permissions:**
  - `create_users`, `delete_users`, `assign_roles`
  - `view_all_vessels`, `access_all_vessel_data`
  - `configure_system_settings`, `monitor_workers_and_agents`
  - `access_logs_and_audit_trails`
- **Navigation Items:** Admin Dashboard, User Management, System Monitor, Fleet Analytics, Audit Logs, Settings

#### Fleet Manager
- **Scope:** Fleet-level (multiple vessels)
- **Dashboard:** `/fleet/dashboard`
- **Key Permissions:**
  - `view_all_vessels_in_fleet`, `track_vessel_locations`
  - `run_route_optimization`, `compare_alternative_routes`
  - `access_carbon_dashboard`, `access_esg_reports`
  - `view_ai_recommendations`
- **Navigation Items:** Fleet Dashboard, Vessel Tracking, Route Optimization, Analytics, Carbon & ESG, Alerts & Risks

#### Captain
- **Scope:** Vessel-level (single assigned vessel)
- **Dashboard:** `/captain/dashboard`
- **Key Permissions:**
  - `view_assigned_vessel_only`, `view_current_route`
  - `view_route_recommendations`, `receive_weather_alerts`
  - `view_local_weather_conditions`, `view_nearby_traffic`
  - `use_voice_commands`, `request_route_adjustments`
- **Navigation Items:** Navigation, Route Details, Weather & Traffic, Alerts, Vessel Status

### 3. Protected Routes (`src/components/ProtectedRoute.tsx`)

Components for access control:

#### ProtectedRoute
High-order component that protects routes based on role and permissions:

```typescript
<ProtectedRoute 
  requiredRole={["Admin"]} 
  requiredPermissions={["create_users"]}
>
  <AdminPanel />
</ProtectedRoute>
```

#### Permission Utilities
- `useHasPermission(permission)` - Check single permission
- `useHasAnyPermission(permissions[])` - Check multiple permissions
- `useHasRole(role)` - Check user role
- `<PermissionGate>` - Conditional render component
- `<RoleGate>` - Role-based conditional render

### 4. Type Definitions (`src/types/auth.ts`)

```typescript
type UserRole = "Admin" | "FleetManager" | "Captain"

interface UserProfile {
  id: string
  email: string
  full_name: string
  role: UserRole
  permissions: Permissions
  fleet_id?: string
  vessel_id?: string
  created_at: string
}

interface Permissions {
  user_management?: string[]
  fleet_access?: string[]
  routing_control?: string[]
  analytics?: string[]
  system_control?: string[]
  // ... etc
}
```

## User Journey

### 1. Registration (Role Selection)

```
Landing Page
    ↓
Role Selection Page (/role-selection)
    ├→ Admin
    ├→ Fleet Manager
    └→ Captain
    ↓
Registration Form (with role pre-selected)
    ↓
Dashboard (role-specific)
```

**Role Selection UI:**
- Visual cards for each role
- Role description and scope information
- Selected role persists through registration

### 2. Login

```
Login Page (/login)
    ↓
Authentication (email + password)
    ↓
Role-based Dashboard Redirect
    ├→ Admin → /admin/dashboard
    ├→ Fleet Manager → /fleet/dashboard
    └→ Captain → /captain/dashboard
```

### 3. Authenticated Navigation

After login, users see:
- **Role Badge** - Displayed in top nav showing current role and scope
- **Role-Specific Sidebar** - Navigation items customized per role
- **Smart Dashboard Redirect** - `/dashboard` redirects to role-specific dashboard
- **Permission-Gated Features** - Routes protected by permissions

## UI/UX Design Patterns

### 1. Role-Specific Dashboards

#### Admin Dashboard (`/admin/dashboard`)
- System-wide statistics (users, fleets, vessels, alerts)
- Worker load and queue depth monitoring
- Quick action buttons: User Management, System Settings, Worker Monitoring, Audit Logs
- Manages entire platform

#### Fleet Manager Dashboard (`/fleet/dashboard`)
- Fleet statistics (vessels, routes, fuel savings, carbon reduction)
- Vessel tracking and real-time monitoring
- Route optimization and comparison
- Carbon & ESG reporting
- Risk analysis and alerts

#### Captain Dashboard (`/captain/dashboard`)
- Vessel-specific information (location, speed, heading, ETA)
- Route progress visualization
- Current weather and traffic conditions
- Fuel level monitoring
- Active alerts and system status
- Quick action buttons: Request Route Adjustment, Voice Command, Query System

### 2. Navigation Structure

**Admin Sidebar:**
```
Admin Dashboard
User Management
System Monitor
Fleet Analytics
Audit Logs
Settings
```

**Fleet Manager Sidebar:**
```
Fleet Dashboard
Vessel Tracking
Route Optimization
Analytics
Carbon & ESG
Alerts & Risks
```

**Captain Sidebar:**
```
Navigation
Route Details
Weather & Traffic
Alerts
Vessel Status
```

### 3. Role Badge Display

Visible in top navigation showing:
- Role label (e.g., "Administrator", "Fleet Manager", "Captain")
- Scope information (global, fleet-level, vessel-level)
- Color-coded by role for quick visual identification

### 4. Permission Gates

Use anywhere in UI to conditionally render features:

```tsx
import { PermissionGate, RoleGate } from "@/components/ProtectedRoute"

// Single permission check
<PermissionGate permission="view_all_vessels">
  <VesselList />
</PermissionGate>

// Multiple permissions (any match)
<PermissionGate permission={["create_users", "delete_users"]}>
  <UserManagement />
</PermissionGate>

// Role check
<RoleGate role="Admin">
  <AdminControls />
</RoleGate>
```

## API Integration

### Authentication Endpoints

```typescript
POST /auth/signup
{
  email: string
  password: string
  full_name: string
  role: "Admin" | "FleetManager" | "Captain"
}

Response:
{
  access_token: string
  user: {
    id: string
    email: string
    full_name: string
    role: string
    fleet_id?: string
    vessel_id?: string
    created_at: string
  }
}
```

### Backend Requirements

Backend must:
1. Accept `role` parameter during signup
2. Validate role values
3. Assign appropriate permissions based on role
4. Return user role in login/signup responses
5. Protect endpoints based on permissions
6. Return 403 Forbidden for unauthorized access

## Implementation Checklist

### Backend Updates Needed

- [ ] Update signup endpoint to accept `role` parameter
- [ ] Add role-based permission assignment logic
- [ ] Validate roles: Admin, FleetManager, Captain
- [ ] Add permission middleware to protect routes
- [ ] Return user role in auth responses
- [ ] Implement role checks for sensitive operations
- [ ] Add audit logging for admin actions
- [ ] Create role-specific API endpoints

### Frontend Features

- [x] Authentication Context with role support
- [x] Role-specific dashboards
- [x] Protected routes with role/permission checks
- [x] Role-based navigation sidebar
- [x] Role selection during registration
- [x] Permission checking utilities
- [x] Unauthorized access page
- [x] Role badge display in navigation
- [x] Smart dashboard redirect

## Security Considerations

1. **Token Management**
   - Stored in localStorage (consider using httpOnly cookies for production)
   - Cleared on logout
   - Validated on app initialization

2. **Permission Checking**
   - Client-side checks for UX (disable buttons, hide features)
   - Backend must enforce server-side permission checks
   - Never rely solely on client-side security

3. **Role Scope**
   - Admin: Access to all system resources
   - Fleet Manager: Access to fleet resources only
   - Captain: Access to assigned vessel only

4. **Audit Logging**
   - Admin can view audit logs
   - Track sensitive operations (user creation, role changes, route overrides)

## Testing Guide

### Role-Based Login Tests

```bash
# Test Admin Login
Email: admin@gubernator.com
Password: admin123
Expected: Redirected to /admin/dashboard

# Test Fleet Manager Login
Email: manager@gubernator.com
Password: manager123
Expected: Redirected to /fleet/dashboard

# Test Captain Login
Email: captain@gubernator.com
Password: captain123
Expected: Redirected to /captain/dashboard
```

### Permission Gate Tests

```typescript
// Should render for Admin only
<PermissionGate permission="configure_system_settings">
  <SystemSettings />
</PermissionGate>

// Should render for Fleet Manager only
<PermissionGate permission="run_route_optimization">
  <RouteOptimizer />
</PermissionGate>

// Should render for Captain only
<PermissionGate permission="request_route_adjustments">
  <RequestAdjustment />
</PermissionGate>
```

## File Structure

```
Frontend/src/
├── context/
│   └── AuthContext.tsx          # Authentication state & logic
├── components/
│   ├── ProtectedRoute.tsx       # Access control components
│   ├── layout/
│   │   ├── AppLayout.tsx        # Updated to use RoleBasedSidebar
│   │   └── RoleBasedSidebar.tsx # Role-specific navigation
│   └── shared/
│       └── AppNav.tsx           # Updated with role badge
├── pages/
│   ├── RoleSelection.tsx        # Role selection UI
│   ├── AdminDashboard.tsx       # Admin dashboard
│   ├── FleetManagerDashboard.tsx # Fleet manager dashboard
│   ├── CaptainDashboard.tsx     # Captain dashboard
│   └── Unauthorized.tsx         # Access denied page
├── lib/
│   ├── roleConfig.ts           # Role definitions & config
│   └── iconUtils.tsx           # Icon mapping utilities
├── types/
│   └── auth.ts                 # TypeScript types
└── App.tsx                      # Updated with AuthProvider & protected routes
```

## Future Enhancements

1. **Fine-grained Permissions**
   - Dynamic permission creation
   - Custom role definitions
   - Permission inheritance chains

2. **Session Management**
   - Token refresh logic
   - Session timeout handling
   - Multi-device session control

3. **Audit & Compliance**
   - Detailed audit logging
   - Role change history
   - Permission modification tracking
   - Compliance reports

4. **Role Hierarchy**
   - Role inheritance
   - Delegation capabilities
   - Temporary role elevation

5. **Advanced Features**
   - Two-factor authentication
   - SSO integration
   - SAML/OIDC support
   - API key management for different roles

## Troubleshooting

### Issue: User redirected to /login after login
**Solution:** Check if token is properly stored in localStorage and auth context is initialized

### Issue: Navigation items not showing
**Solution:** Verify role config has been updated and user's role matches expected role

### Issue: Protected route showing 403
**Solution:** Ensure user has required permission and backend is enforcing permission checks

### Issue: Role badge not displaying
**Solution:** Verify useAuth hook is called within AuthProvider and user object is populated

## Support

For questions or issues with the RBAC implementation:
1. Check role permissions in `src/lib/roleConfig.ts`
2. Verify auth context initialization in `useAuth()` hook
3. Ensure protected routes are properly wrapping components
4. Check browser console for auth-related errors
