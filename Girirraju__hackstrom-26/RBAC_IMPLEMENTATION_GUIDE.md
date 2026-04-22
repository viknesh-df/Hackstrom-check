# Role-Based Access Control (RBAC) Implementation Guide

## Overview

A comprehensive role-based access control system has been implemented with three roles:

1. **Admin** - Full system control
2. **Fleet Manager** - Fleet-level operations
3. **Captain** - Vessel-level operations

## System Components

### 1. Core RBAC Module (`app/core/rbac.py`)

Defines:
- `RoleEnum`: Three available roles
- `PermissionEnum`: All available permissions
- `ROLE_PERMISSIONS`: Mapping of roles to permissions
- Helper functions: `has_permission()`, `has_any_permission()`, `has_all_permissions()`

### 2. Authorization Module (`app/core/authorization.py`)

Provides:
- `@require_role()` decorator - Require specific role(s)
- `@require_permission()` decorator - Require specific permission(s)
- `@require_any_permission()` decorator - Require any of multiple permissions
- Helper functions for conditional checks in endpoints

### 3. RBAC Router (`app/routers/rbac.py`)

Public endpoints for:
- `GET /api/v1/rbac/roles` - List all roles with permissions
- `GET /api/v1/rbac/roles/{role_name}` - Get specific role details
- `GET /api/v1/rbac/me` - Get current user's role and permissions
- `GET /api/v1/rbac/me/permissions` - Get current user's permissions
- `GET /api/v1/rbac/permissions` - List all permissions
- `POST /api/v1/rbac/check-permission` - Check if user has permission

Admin-only endpoints:
- `GET /api/v1/rbac/users/{user_id}` - View user details and permissions
- `PUT /api/v1/rbac/users/{user_id}` - Update user role and profile

### 4. Updated User Model

New fields:
- `role` - User's role (admin, fleet_manager, captain)
- `fleet_id` - Associated fleet
- `vessel_id` - Associated vessel (for captains)
- `created_at`, `updated_at`, `last_login` - Audit trail
- `metadata` - JSON field for role-specific data

## Usage Examples

### Example 1: Protect Route with Role Requirement

```python
from fastapi import APIRouter, Depends
from app.routers.auth import get_current_user
from app.models.user import User
from app.core.rbac import RoleEnum
from app.core.authorization import require_role

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])

@router.get("/dashboard")
@require_role(RoleEnum.ADMIN)
async def admin_dashboard(current_user: User = Depends(get_current_user)):
    """Only admins can access this endpoint."""
    return {"message": "Welcome admin", "user": current_user.email}

@router.get("/fleet-or-admin")
@require_role(RoleEnum.ADMIN, RoleEnum.FLEET_MANAGER)
async def fleet_operations(current_user: User = Depends(get_current_user)):
    """Both admins and fleet managers can access."""
    return {"message": "Fleet operations", "fleet_id": current_user.fleet_id}
```

### Example 2: Protect Route with Permission Requirement

```python
from app.core.rbac import PermissionEnum
from app.core.authorization import require_permission, require_any_permission

@router.delete("/users/{user_id}")
@require_permission(PermissionEnum.USER_DELETE)
async def delete_user(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Only users with USER_DELETE permission (admin only)."""
    user = db.query(User).filter(User.id == user_id).first()
    if user:
        db.delete(user)
        db.commit()
    return {"message": "User deleted"}

@router.get("/analytics")
@require_any_permission(
    PermissionEnum.ANALYTICS_ACCESS_ALL_DASHBOARDS,
    PermissionEnum.ANALYTICS_ACCESS_CARBON_DASHBOARD
)
async def view_analytics(current_user: User = Depends(get_current_user)):
    """Access allowed if user has any of these dashboard permissions."""
    return {"message": "Analytics data"}
```

### Example 3: Conditional Logic in Endpoint

```python
from app.core.authorization import check_permission, check_role

@router.get("/reports")
async def get_reports(current_user: User = Depends(get_current_user)):
    """Different data based on user role."""
    
    if check_permission(current_user, PermissionEnum.ANALYTICS_VIEW_SYSTEM_WIDE_METRICS):
        # Admin gets system-wide metrics
        return {"scope": "system-wide", "data": get_all_metrics()}
    
    elif check_permission(current_user, PermissionEnum.ANALYTICS_MONITOR_DELAY_PROBABILITIES):
        # Fleet manager gets fleet-specific metrics
        return {"scope": "fleet", "fleet_id": current_user.fleet_id, "data": get_fleet_metrics(current_user.fleet_id)}
    
    else:
        raise PermissionDeniedError("You don't have permission to access reports")
```

### Example 4: Applying RBAC to Existing Routes

Here's how to add RBAC to the optimization router:

```python
# Backend/app/routers/optimization.py

from app.core.rbac import RoleEnum, PermissionEnum
from app.core.authorization import require_role, require_permission, require_any_permission

@router.post("/optimize")
@require_permission(PermissionEnum.ROUTING_RUN_OPTIMIZATION)
async def run_route_optimization(
    route_request: RouteRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Run route optimization.
    Allowed for: Admin, Fleet Manager
    """
    # Implementation here
    pass

@router.get("/routes")
@require_any_permission(
    PermissionEnum.FLEET_VIEW_ALL_ROUTES,
    PermissionEnum.FLEET_VIEW_OWN_VESSELS,
    PermissionEnum.ROUTING_VIEW_RECOMMENDATIONS
)
async def get_routes(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get routes based on user's role.
    Allowed for: Admin (all routes), Fleet Manager (fleet routes), Captain (assigned vessel route)
    """
    if check_role(current_user, RoleEnum.ADMIN):
        return db.query(Route).all()
    elif check_role(current_user, RoleEnum.FLEET_MANAGER):
        return db.query(Route).filter(Route.fleet_id == current_user.fleet_id).all()
    else:  # Captain
        return db.query(Route).filter(Route.vessel_id == current_user.vessel_id).all()
```

### Example 5: Admin User Management

```python
# Backend/app/routers/users.py

@router.post("/create")
@require_role(RoleEnum.ADMIN)
async def create_user(
    user_data: UserAdminCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Create a new user with a specific role."""
    
    # Validate role
    try:
        RoleEnum(user_data.role.lower())
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid role. Choose from: admin, fleet_manager, captain"
        )
    
    # Create user
    hashed_pw = security.get_password_hash(user_data.password)
    new_user = User(
        email=user_data.email,
        full_name=user_data.full_name,
        hashed_password=hashed_pw,
        role=user_data.role.lower(),
        fleet_id=user_data.fleet_id,
        vessel_id=user_data.vessel_id
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    return UserResponse.from_orm(new_user)
```

## Role Permissions Reference

### Admin Permissions
- User Management: create_users, delete_users, assign_roles, update_user_profiles
- Fleet Access: view_all_vessels, view_all_routes, access_all_vessel_data
- Routing Control: run_route_optimization, override_recommendations, access_all_route_comparisons
- Analytics: access_all_dashboards, view_carbon_reports, view_esg_reports, view_system_wide_metrics
- System Control: configure_settings, monitor_workers, monitor_redis, access_logs, access_audit_trails

### Fleet Manager Permissions
- Fleet Access: view_own_vessels, track_vessel_locations, monitor_fleet_status
- Routing Control: run_route_optimization, compare_alternative_routes, select_preferred_route
- Analytics: access_carbon_dashboard, view_esg_reports, monitor_delay_probabilities, analyze_risk_factors
- Decision Support: view_ai_recommendations, apply_speed_adjustments, approve_rerouting
- Intelligence: view_weather, view_traffic, view_news_events

### Captain Permissions
- Fleet Access: view_assigned_vessel_only
- Routing Control: view_route_recommendations, request_route_adjustments
- Navigation: view_current_route, view_waypoints, receive_weather_alerts, receive_risk_notifications
- Intelligence: view_local_weather, view_nearby_traffic, view_alerts

## API Endpoints

### Public Endpoints

```
GET /api/v1/rbac/roles
- Get all available roles with permissions

GET /api/v1/rbac/roles/{role_name}
- Get specific role details (e.g., /api/v1/rbac/roles/admin)

GET /api/v1/rbac/permissions
- Get all available permissions

POST /api/v1/rbac/check-permission
- Check if current user has a permission
- Body: {"permission": "user_create"}
```

### Authenticated Endpoints

```
GET /api/v1/rbac/me
- Get current user's role and all permissions

GET /api/v1/rbac/me/permissions
- Get current user's permissions list
```

### Admin Only Endpoints

```
GET /api/v1/rbac/users/{user_id}
- Get user details and permissions (with restriction for fleet managers)

PUT /api/v1/rbac/users/{user_id}
- Update user role/profile
- Body: {
    "role": "fleet_manager",
    "fleet_id": 1,
    "full_name": "John Doe",
    "is_active": true
  }
```

## Migration Notes

1. **Database**: Run migrations to add new columns to `users` table:
   ```sql
   ALTER TABLE users ADD COLUMN role VARCHAR DEFAULT 'captain';
   ALTER TABLE users ADD COLUMN fleet_id INTEGER;
   ALTER TABLE users ADD COLUMN vessel_id INTEGER;
   ALTER TABLE users ADD COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP;
   ALTER TABLE users ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP;
   ALTER TABLE users ADD COLUMN last_login DATETIME;
   ALTER TABLE users ADD COLUMN metadata TEXT;
   ```

2. **Existing Users**: Assign appropriate roles:
   ```sql
   UPDATE users SET role = 'captain' WHERE role IS NULL;
   ```

3. **Import Authorization Module**: In all routers requiring RBAC:
   ```python
   from app.core.authorization import require_role, require_permission
   from app.core.rbac import RoleEnum, PermissionEnum
   ```

## Testing RBAC

```python
# Test role checking
from app.core.rbac import RoleEnum, has_permission, PermissionEnum

admin_role = RoleEnum.ADMIN
assert has_permission(admin_role, PermissionEnum.USER_DELETE)

captain_role = RoleEnum.CAPTAIN
assert not has_permission(captain_role, PermissionEnum.USER_DELETE)
```

## Best Practices

1. **Always validate roles**: Use enums to prevent invalid role assignments
2. **Apply decorators at route level**: Make authorization explicit
3. **Check permissions in conditionals**: For dynamic access control
4. **Audit role changes**: Log when roles are assigned/modified
5. **Document role requirements**: Clearly state which roles can access which endpoints
6. **Test role restrictions**: Include RBAC tests in your test suite
7. **Use fleet_id for Fleet Managers**: Restrict their access to their own fleet
8. **Use vessel_id for Captains**: Restrict their access to their assigned vessel
