# RBAC Implementation - Quick Reference

## File Structure Overview

```
Frontend/
├── src/
│   ├── context/
│   │   └── AuthContext.tsx                 # 🔐 Auth management
│   │
│   ├── types/
│   │   └── auth.ts                        # 📝 TypeScript types
│   │
│   ├── lib/
│   │   ├── roleConfig.ts                  # ⚙️ Role definitions & config
│   │   └── iconUtils.tsx                  # 🎨 Icon mapping
│   │
│   ├── components/
│   │   ├── ProtectedRoute.tsx             # 🔒 Access control
│   │   ├── layout/
│   │   │   ├── AppLayout.tsx              # 📐 Main layout
│   │   │   └── RoleBasedSidebar.tsx       # 📍 Role-specific nav
│   │   └── shared/
│   │       └── AppNav.tsx                 # 🧭 Top navigation
│   │
│   ├── pages/
│   │   ├── RoleSelection.tsx              # 👤 Role picker
│   │   ├── AdminDashboard.tsx             # 🏛️ Admin dashboard
│   │   ├── FleetManagerDashboard.tsx      # 🚢 Fleet dashboard
│   │   ├── CaptainDashboard.tsx           # ⚓ Captain dashboard
│   │   ├── Unauthorized.tsx               # ⛔ 403 page
│   │   └── [other pages...]
│   │
│   └── App.tsx                            # ✨ Updated routing
│
└── [documentation files]
    ├── RBAC_FRONTEND_IMPLEMENTATION.md
    ├── RBAC_INTEGRATION_GUIDE.md
    ├── RBAC_UI_UX_MAPPING.md
    └── RBAC_QUICK_REFERENCE.md
```

## Core Hooks & Components

### Authentication Hook
```typescript
import { useAuth } from "@/context/AuthContext";

const { 
  user,                    // Current user profile
  isAuthenticated,         // Is user logged in
  isLoading,              // Loading state
  error,                  // Error message
  login,                  // Login function
  signup,                 // Signup function
  logout,                 // Logout function
  hasPermission,          // Check permission
  hasAnyPermission        // Check multiple
} = useAuth();
```

### Protected Route Component
```typescript
import { ProtectedRoute } from "@/components/ProtectedRoute";

<ProtectedRoute 
  requiredRole={["Admin"]}
  requiredPermissions={["create_users"]}
>
  <AdminPanel />
</ProtectedRoute>
```

### Permission Gates
```typescript
import { PermissionGate, RoleGate } from "@/components/ProtectedRoute";

// Check permission
<PermissionGate permission="view_all_vessels">
  Content here
</PermissionGate>

// Check role
<RoleGate role="Admin">
  Admin only content
</RoleGate>
```

## Permission Reference

### Admin Permissions
```
user_management:
  - create_users
  - delete_users
  - assign_roles
  - update_user_profiles

fleet_access:
  - view_all_vessels
  - view_all_routes
  - access_all_vessel_data

routing_control:
  - run_route_optimization
  - override_route_recommendations
  - access_all_route_comparisons

analytics:
  - access_all_dashboards
  - view_carbon_and_esg_reports
  - view_system_wide_metrics

system_control:
  - configure_system_settings
  - monitor_workers_and_agents
  - monitor_redis_and_queue_status
  - access_logs_and_audit_trails
```

### Fleet Manager Permissions
```
fleet_access:
  - view_all_vessels_in_fleet
  - track_vessel_locations
  - monitor_fleet_status

routing_control:
  - run_route_optimization
  - compare_alternative_routes
  - select_preferred_route

analytics:
  - access_carbon_dashboard
  - access_esg_reports
  - monitor_delay_probabilities
  - analyze_risk_factors

decision_support:
  - view_ai_recommendations
  - apply_speed_adjustments
  - approve_rerouting_strategies

intelligence_access:
  - view_weather_data
  - view_traffic_density
  - view_news_and_event_signals
```

### Captain Permissions
```
vessel_access:
  - view_assigned_vessel_only
  - view_current_route
  - view_waypoints

navigation_support:
  - view_route_recommendations
  - receive_weather_alerts
  - receive_risk_notifications
  - follow_optimized_route

interaction:
  - use_voice_commands
  - request_route_adjustments
  - query_system_for_updates

intelligence_access:
  - view_local_weather_conditions
  - view_nearby_traffic
  - view_alerts_storm_congestion_hazards
```

## Common Implementation Patterns

### Pattern 1: Redirect to Role-Specific Dashboard
```typescript
// In App.tsx
const RoleDashboardRedirect = () => {
  const { user, isLoading } = useAuth();
  
  if (isLoading) return <LoadingSpinner />;
  if (!user) return <Navigate to="/login" />;
  
  switch(user.role) {
    case "Admin": return <AdminDashboard />;
    case "FleetManager": return <FleetManagerDashboard />;
    case "Captain": return <CaptainDashboard />;
  }
};
```

### Pattern 2: Conditional Feature Rendering
```typescript
// In a component
const { hasPermission } = useAuth();

if (hasPermission("configure_system_settings")) {
  return <SystemSettings />;
}
return <FeatureDisabled />;
```

### Pattern 3: Protected Admin Route
```typescript
<Route
  path="/admin/users"
  element={
    <ProtectedRoute 
      requiredRole={["Admin"]}
      requiredPermissions={["create_users"]}
    >
      <AppLayout><UserManagement /></AppLayout>
    </ProtectedRoute>
  }
/>
```

### Pattern 4: Multi-Permission Check
```typescript
const { hasAnyPermission } = useAuth();

const canManageUsers = hasAnyPermission([
  "create_users",
  "delete_users",
  "assign_roles"
]);

if (canManageUsers) {
  return <UserManagement />;
}
```

## Backend Integration Checklist

### Required Changes
- [ ] Accept `role` in `/auth/signup` endpoint
- [ ] Return `role` in auth responses
- [ ] Assign permissions based on role
- [ ] Add permission middleware
- [ ] Protect endpoints with role checks
- [ ] Return 403 for unauthorized access
- [ ] Implement role validation

### Backend Endpoints Needed

#### Auth
```
POST /auth/signup    - With role parameter
POST /auth/login     - Return role in response
```

#### Admin
```
GET  /admin/stats           - System statistics
GET  /admin/users           - List users
POST /admin/users           - Create user
DELETE /admin/users/{id}    - Delete user
GET  /admin/system          - System monitoring
GET  /admin/analytics       - System analytics
GET  /admin/logs            - Audit logs
```

#### Fleet Manager
```
GET  /fleet/stats           - Fleet statistics
GET  /fleet/vessels         - Fleet vessels
GET  /fleet/routes          - Fleet routes
POST /fleet/routes/optimize - Optimize routes
GET  /fleet/analytics       - Fleet analytics
GET  /fleet/sustainability  - Carbon reports
GET  /fleet/alerts          - Fleet alerts
```

#### Captain
```
GET  /captain/vessel-status  - Vessel status
GET  /captain/route          - Current route
GET  /captain/weather        - Local weather
GET  /captain/traffic        - Nearby traffic
GET  /captain/alerts         - Vessel alerts
```

## Testing Scenarios

### Test Admin Flow
```bash
# Register as Admin
POST /auth/signup
{
  "email": "admin@test.com",
  "password": "admin123",
  "full_name": "Admin User",
  "role": "Admin"
}

# Should have access to:
✓ /admin/dashboard
✓ /admin/users
✓ /admin/system
✗ /fleet/dashboard (403)
✗ /captain/dashboard (403)
```

### Test Fleet Manager Flow
```bash
# Register as Fleet Manager
POST /auth/signup
{
  "email": "manager@test.com",
  "password": "manager123",
  "full_name": "Manager User",
  "role": "FleetManager"
}

# Should have access to:
✓ /fleet/dashboard
✓ /fleet/vessels
✓ /fleet/routes
✗ /admin/dashboard (403)
✗ /captain/dashboard (403)
```

### Test Captain Flow
```bash
# Register as Captain
POST /auth/signup
{
  "email": "captain@test.com",
  "password": "captain123",
  "full_name": "Captain User",
  "role": "Captain"
}

# Should have access to:
✓ /captain/dashboard
✓ /captain/route
✓ /captain/vessel
✗ /admin/dashboard (403)
✗ /fleet/dashboard (403)
```

## Debugging Tips

### Check Auth State
```typescript
// In browser console
const auth = useAuth(); // Only works in React component
console.log(auth.user);
console.log(auth.isAuthenticated);
console.log(localStorage.getItem("user_role"));
```

### Verify Token
```javascript
// In browser console
console.log(localStorage.getItem("token"));
```

### Test Permission
```typescript
// In a component
const { hasPermission } = useAuth();
console.log(hasPermission("view_all_vessels"));
```

### Check Role Config
```typescript
// In a component
import { getRoleConfig } from "@/lib/roleConfig";
const config = getRoleConfig("Admin");
console.log(config);
```

## Troubleshooting

| Issue | Cause | Solution |
|-------|-------|----------|
| Can't access dashboard after login | Token not saved | Check localStorage in console |
| Role not updating | Auth context not re-rendering | Ensure AuthProvider wraps app |
| 403 on protected route | Missing permission | Check backend permission assignment |
| Navigation not showing items | getRoleConfig returns undefined | Verify role value exactly matches |
| Permission check always false | Permissions not in user object | Ensure backend returns permissions |
| Redirect loop | Infinite redirects | Check ProtectedRoute setup |

## Environment Variables

Frontend (`.env`):
```env
VITE_API_URL=http://localhost:8000
VITE_API_TIMEOUT=30000
```

Backend (`.env`):
```env
JWT_SECRET_KEY=your-secret-key
JWT_ALGORITHM=HS256
JWT_EXPIRATION_HOURS=24
ALLOWED_ROLES=Admin,FleetManager,Captain
```

## Performance Tips

1. **Memoize Permission Checks**
   ```typescript
   const canView = useMemo(() => 
     hasPermission("view_all_vessels"), 
     [user]
   );
   ```

2. **Lazy Load Dashboards**
   ```typescript
   const AdminDashboard = lazy(() => 
     import("./AdminDashboard")
   );
   ```

3. **Cache Role Config**
   ```typescript
   const roleConfig = useMemo(() => 
     getRoleConfig(user?.role), 
     [user?.role]
   );
   ```

## Security Notes

⚠️ **Always enforce permissions on backend!**
- Client-side checks are for UX only
- Never trust client-side authorization
- Always validate on server

✅ **Best Practices**
- Use JWT tokens with expiration
- Clear tokens on logout
- Implement CORS properly
- Use HTTPS in production
- Hash passwords before sending
- Add rate limiting on auth endpoints
- Implement audit logging for sensitive actions

## Resources

- [Auth Context Implementation](src/context/AuthContext.tsx)
- [Role Configuration](src/lib/roleConfig.ts)
- [Protected Routes](src/components/ProtectedRoute.tsx)
- [Full Implementation Guide](RBAC_FRONTEND_IMPLEMENTATION.md)
- [Integration Guide](RBAC_INTEGRATION_GUIDE.md)
- [UI/UX Mapping](RBAC_UI_UX_MAPPING.md)
