# Frontend RBAC Integration Guide

## Quick Start

### 1. Install Dependencies (Already Present)

The frontend uses:
- React with TypeScript
- React Router for navigation
- Tanstack React Query for data fetching
- Lucide React for icons

### 2. Update Backend Endpoints

The frontend expects these authenticated endpoints:

#### Authentication Endpoints

**POST `/auth/signup`**
```json
Request:
{
  "email": "user@example.com",
  "password": "secure_password",
  "full_name": "John Doe",
  "role": "Admin|FleetManager|Captain"
}

Response:
{
  "access_token": "jwt_token_here",
  "user": {
    "id": "user_id",
    "email": "user@example.com",
    "full_name": "John Doe",
    "role": "Admin",
    "fleet_id": "fleet_id",
    "vessel_id": "vessel_id",
    "created_at": "2024-01-01T00:00:00Z"
  }
}
```

**POST `/auth/login`**
```json
Request:
{
  "username": "user@example.com",
  "password": "secure_password"
}

Response: Same as signup
```

#### Admin Endpoints

**GET `/admin/stats`**
```json
Response:
{
  "total_users": 150,
  "active_fleets": 10,
  "active_vessels": 45,
  "system_alerts": 5,
  "worker_load": 65,
  "queue_depth": 23
}
```

#### Fleet Manager Endpoints

**GET `/fleet/stats`**
```json
Response:
{
  "total_vessels": 15,
  "vessels_in_transit": 12,
  "routes_optimized": 8,
  "avg_fuel_savings": 12.5,
  "carbon_reduction": 18.3,
  "pending_alerts": 2
}
```

#### Captain Endpoints

**GET `/captain/vessel-status`**
```json
Response:
{
  "vessel_name": "MV Gubernator",
  "vessel_imo": "1234567",
  "current_location": "40.7128°N, 74.0060°W",
  "speed": 18.5,
  "heading": 245,
  "eta": "2024-01-15 14:30",
  "fuel_level": 75,
  "weather_condition": "Fair",
  "alerts_count": 1,
  "route_progress": 45
}
```

### 3. Protected Routes Setup

All protected routes follow this pattern:

```typescript
<Route
  path="/admin/dashboard"
  element={
    <ProtectedRoute requiredRole={["Admin"]}>
      <AppLayout>
        <AdminDashboard />
      </AppLayout>
    </ProtectedRoute>
  }
/>
```

Permission checks:
```typescript
<ProtectedRoute 
  requiredRole={["Admin"]}
  requiredPermissions={["create_users"]}
>
  <UserManagement />
</ProtectedRoute>
```

### 4. Using Auth in Components

#### In a Component
```typescript
import { useAuth } from "@/context/AuthContext";

export const MyComponent = () => {
  const { user, hasPermission, hasAnyPermission } = useAuth();

  // Check single permission
  if (hasPermission("view_all_vessels")) {
    return <AllVesselsList />;
  }

  // Check multiple permissions
  if (hasAnyPermission(["create_users", "delete_users"])) {
    return <UserManagement />;
  }

  // Access user data
  return (
    <div>
      Welcome {user?.full_name} ({user?.role})
    </div>
  );
};
```

#### In JSX with Gates
```typescript
import { PermissionGate, RoleGate } from "@/components/ProtectedRoute";

<RoleGate role="Admin">
  <AdminPanel />
</RoleGate>

<PermissionGate permission="configure_system_settings">
  <SystemSettings />
</PermissionGate>

<PermissionGate 
  permission={["view_carbon_dashboard", "access_esg_reports"]}
  fallback={<div>No access to analytics</div>}
>
  <AnalyticsPanel />
</PermissionGate>
```

### 5. Backend Implementation Checklist

Your backend needs to:

#### User Management
- [ ] Accept `role` in signup endpoint
- [ ] Store user role in database
- [ ] Validate role against allowed values
- [ ] Return role in login/signup responses
- [ ] Support role changes (admin only)

#### Permission System
- [ ] Define permissions per role (in backend config)
- [ ] Check permissions on protected endpoints
- [ ] Return 403 for unauthorized access
- [ ] Implement permission middleware

#### Role-Specific Features
- [ ] Admin: User management endpoints
- [ ] Admin: System monitoring endpoints
- [ ] Admin: Audit log endpoints
- [ ] Fleet Manager: Fleet statistics endpoints
- [ ] Fleet Manager: Route optimization endpoints
- [ ] Captain: Vessel status endpoints

#### Example Backend Implementation (FastAPI)
```python
from fastapi import FastAPI, Depends, HTTPException
from enum import Enum

class UserRole(str, Enum):
    Admin = "Admin"
    FleetManager = "FleetManager"
    Captain = "Captain"

def check_permission(required_permission: str):
    def permission_checker(current_user: User = Depends(get_current_user)):
        if required_permission not in current_user.permissions:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return current_user
    return permission_checker

def check_role(required_roles: List[UserRole]):
    def role_checker(current_user: User = Depends(get_current_user)):
        if current_user.role not in required_roles:
            raise HTTPException(status_code=403, detail="Insufficient role")
        return current_user
    return role_checker

# Usage
@app.post("/auth/signup")
async def signup(
    email: str,
    password: str,
    full_name: str,
    role: UserRole
):
    # Create user with role
    # Assign permissions based on role
    # Return token and user

@app.get("/admin/stats")
async def get_admin_stats(
    current_user: User = Depends(check_role([UserRole.Admin]))
):
    # Return admin statistics
```

### 6. Deployment Configuration

#### Environment Variables
Frontend needs these environment variables:

```env
VITE_API_URL=http://localhost:8000
VITE_API_TIMEOUT=30000
```

Backend needs:
```env
JWT_SECRET_KEY=your-secret-key
JWT_ALGORITHM=HS256
JWT_EXPIRATION_HOURS=24
```

#### CORS Configuration (Backend)
```python
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "https://yourdomain.com"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

### 7. Testing the Integration

#### Test Registration Flow
```bash
curl -X POST http://localhost:8000/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@test.com",
    "password": "admin123",
    "full_name": "Admin User",
    "role": "Admin"
  }'
```

#### Test Protected Endpoint
```bash
curl -X GET http://localhost:8000/admin/stats \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### 8. Debugging

#### Enable Debug Logging
Add to main.tsx:
```typescript
if (import.meta.env.DEV) {
  console.log("Auth Debug Mode Enabled");
}
```

#### Check Local Storage
In browser console:
```javascript
console.log(localStorage.getItem("token"));
console.log(localStorage.getItem("user_role"));
console.log(localStorage.getItem("user_email"));
```

#### Check Auth Context
```typescript
import { useAuth } from "@/context/AuthContext";

export const DebugAuth = () => {
  const { user, isAuthenticated, isLoading, error } = useAuth();
  
  return (
    <pre>
      {JSON.stringify({
        isAuthenticated,
        isLoading,
        error,
        user: user ? {
          id: user.id,
          email: user.email,
          role: user.role,
          permissions: Object.keys(user.permissions)
        } : null
      }, null, 2)}
    </pre>
  );
};
```

## Common Issues & Solutions

### Issue: 401 Unauthorized after login
**Cause:** Token not being sent with requests
**Solution:** Check API client configuration includes Authorization header

### Issue: Role not persisting after page refresh
**Cause:** Auth context not initializing from localStorage
**Solution:** Verify AuthProvider wraps entire app and useEffect runs

### Issue: Permission checks always fail
**Cause:** Permissions not assigned in backend or not returned in user object
**Solution:** Ensure backend returns permissions in signup/login response

### Issue: Navigation sidebar not showing role-specific items
**Cause:** getRoleConfig() returning undefined
**Solution:** Verify role value matches exactly: "Admin", "FleetManager", "Captain"

## Next Steps

1. **Update Backend**
   - Implement role-based signup
   - Add permission system
   - Create role-specific endpoints

2. **Test Integration**
   - Test all three role flows
   - Verify permission checks work
   - Test 403 responses

3. **Customize Dashboards**
   - Replace placeholder content with real data
   - Connect to your data APIs
   - Add role-specific visualizations

4. **Enhance UI**
   - Add role-specific branding
   - Customize colors per role
   - Add role tutorials

## API Client Configuration

The frontend uses `apiClient` from `src/api/client.ts`:

```typescript
// This is pre-configured to:
// 1. Add Authorization header with token
// 2. Handle 401 errors (unauthorized)
// 3. Support all HTTP methods
// 4. Base URL is set via environment

import apiClient from "@/api/client";

// Usage
const response = await apiClient.get("/fleet/stats");
const data = await apiClient.post("/fleet/routes/optimize", payload);
```

Make sure your backend API returns errors in the expected format:
```json
{
  "detail": "Error message here"
}
```

## Permissions Reference

### Admin Permissions
- `create_users`, `delete_users`, `assign_roles`, `update_user_profiles`
- `view_all_vessels`, `view_all_routes`, `access_all_vessel_data`
- `run_route_optimization`, `override_route_recommendations`
- `access_all_dashboards`, `view_carbon_and_esg_reports`, `view_system_wide_metrics`
- `configure_system_settings`, `monitor_workers_and_agents`, `monitor_redis_and_queue_status`
- `access_logs_and_audit_trails`

### Fleet Manager Permissions
- `view_all_vessels_in_fleet`, `track_vessel_locations`, `monitor_fleet_status`
- `run_route_optimization`, `compare_alternative_routes`, `select_preferred_route`
- `access_carbon_dashboard`, `access_esg_reports`, `monitor_delay_probabilities`
- `analyze_risk_factors`, `view_ai_recommendations`, `apply_speed_adjustments`
- `approve_rerouting_strategies`, `view_weather_data`, `view_traffic_density`
- `view_news_and_event_signals`

### Captain Permissions
- `view_assigned_vessel_only`, `view_current_route`, `view_waypoints`
- `view_route_recommendations`, `receive_weather_alerts`, `receive_risk_notifications`
- `follow_optimized_route`, `use_voice_commands`, `request_route_adjustments`
- `query_system_for_updates`, `view_local_weather_conditions`, `view_nearby_traffic`
- `view_alerts_storm_congestion_hazards`
