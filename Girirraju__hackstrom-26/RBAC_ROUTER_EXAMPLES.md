# RBAC Integration Examples for Existing Routers

This file demonstrates how to add RBAC to existing routers in your application.

## 1. Optimization Router Example

```python
# Backend/app/routers/optimization.py

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.rbac import RoleEnum, PermissionEnum
from app.core.authorization import require_permission, require_any_permission, check_role, check_permission
from app.models.user import User
from app.routers.auth import get_current_user

router = APIRouter(prefix="/api/v1/optimization", tags=["optimization"])


@router.post("/optimize")
@require_permission(PermissionEnum.ROUTING_RUN_OPTIMIZATION)
async def run_route_optimization(
    route_request: dict,
    current_user: User = Depends(get_current_user)
):
    """
    Run route optimization.
    
    Allowed Roles:
    - Admin: Full access
    - Fleet Manager: Can optimize routes for their fleet
    - Captain: Cannot use this endpoint
    """
    return {
        "message": "Route optimization started",
        "user_role": current_user.role,
        "fleet_id": current_user.fleet_id
    }


@router.get("/routes")
@require_any_permission(
    PermissionEnum.FLEET_VIEW_ALL_ROUTES,
    PermissionEnum.ROUTING_VIEW_RECOMMENDATIONS
)
async def get_available_routes(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get routes based on user role.
    
    Allowed Roles:
    - Admin: All routes in system
    - Fleet Manager: Routes for their fleet
    - Captain: Route for assigned vessel
    """
    if check_role(current_user, RoleEnum.ADMIN):
        # Admin sees all routes
        routes = db.query(Route).all()
    elif check_role(current_user, RoleEnum.FLEET_MANAGER):
        # Fleet manager sees fleet routes
        routes = db.query(Route).filter(Route.fleet_id == current_user.fleet_id).all()
    else:  # Captain
        # Captain sees only assigned vessel route
        routes = db.query(Route).filter(Route.vessel_id == current_user.vessel_id).all()
    
    return {"routes": routes, "count": len(routes)}


@router.post("/compare")
@require_permission(PermissionEnum.ROUTING_COMPARE_ALTERNATIVE_ROUTES)
async def compare_routes(
    comparison_data: dict,
    current_user: User = Depends(get_current_user)
):
    """
    Compare alternative routes.
    
    Allowed Roles:
    - Admin
    - Fleet Manager
    
    Denied Roles:
    - Captain
    """
    return {
        "comparison_result": "Route A is better",
        "reason": "Lower fuel consumption"
    }


@router.put("/routes/{route_id}/select")
@require_permission(PermissionEnum.ROUTING_SELECT_PREFERRED_ROUTE)
async def select_route(
    route_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Select preferred route.
    
    Allowed Roles:
    - Admin (can select any route)
    - Fleet Manager (can select routes for their fleet)
    """
    route = db.query(Route).filter(Route.id == route_id).first()
    if not route:
        raise HTTPException(status_code=404, detail="Route not found")
    
    # Fleet Manager can only select routes for their fleet
    if check_role(current_user, RoleEnum.FLEET_MANAGER):
        if route.fleet_id != current_user.fleet_id:
            raise HTTPException(
                status_code=403,
                detail="Cannot select routes from other fleets"
            )
    
    # Mark route as selected
    route.is_selected = True
    db.commit()
    
    return {"message": "Route selected", "route_id": route_id}


@router.post("/routes/{route_id}/override")
@require_permission(PermissionEnum.ROUTING_OVERRIDE_RECOMMENDATIONS)
async def override_route(
    route_id: int,
    override_data: dict,
    current_user: User = Depends(get_current_user)
):
    """
    Override route recommendations.
    
    Allowed Roles:
    - Admin only
    
    Scenarios:
    - Emergency situations
    - System override during anomalies
    """
    return {
        "message": "Route override applied",
        "override_reason": override_data.get("reason"),
        "admin": current_user.email
    }
```

## 2. Intelligence Router Example

```python
# Backend/app/routers/intelligence.py

from fastapi import APIRouter, Depends, HTTPException
from app.core.rbac import PermissionEnum, RoleEnum
from app.core.authorization import require_permission, require_any_permission, check_role
from app.models.user import User
from app.routers.auth import get_current_user

router = APIRouter(prefix="/api/v1/intelligence", tags=["intelligence"])


@router.get("/weather")
@require_any_permission(
    PermissionEnum.INTELLIGENCE_VIEW_WEATHER,
    PermissionEnum.INTELLIGENCE_VIEW_LOCAL_WEATHER
)
async def get_weather(
    current_user: User = Depends(get_current_user),
    latitude: float = None,
    longitude: float = None
):
    """
    Get weather information.
    
    Allowed Roles:
    - Admin: Global weather data
    - Fleet Manager: Fleet region weather
    - Captain: Local weather around vessel
    """
    if check_role(current_user, RoleEnum.ADMIN):
        # Return global weather data
        scope = "global"
    elif check_role(current_user, RoleEnum.FLEET_MANAGER):
        # Return fleet region weather
        scope = "fleet_region"
    else:  # Captain
        # Return local weather around vessel
        scope = "vessel_local"
        latitude = latitude or current_user.vessel_latitude
        longitude = longitude or current_user.vessel_longitude
    
    return {
        "weather": "Sunny, 25°C",
        "scope": scope,
        "location": {"lat": latitude, "lon": longitude}
    }


@router.get("/traffic")
@require_any_permission(
    PermissionEnum.INTELLIGENCE_VIEW_TRAFFIC,
    PermissionEnum.INTELLIGENCE_VIEW_NEARBY_TRAFFIC
)
async def get_traffic(
    current_user: User = Depends(get_current_user),
    radius_km: int = 50
):
    """
    Get traffic information.
    
    Allowed Roles:
    - Admin: All traffic data
    - Fleet Manager: Fleet traffic
    - Captain: Nearby traffic
    """
    if check_role(current_user, RoleEnum.ADMIN):
        traffic = get_global_traffic()
    elif check_role(current_user, RoleEnum.FLEET_MANAGER):
        traffic = get_fleet_traffic(current_user.fleet_id)
    else:  # Captain
        traffic = get_nearby_traffic(
            current_user.vessel_latitude,
            current_user.vessel_longitude,
            radius_km
        )
    
    return {"traffic": traffic, "count": len(traffic)}


@router.get("/news-and-events")
@require_permission(PermissionEnum.INTELLIGENCE_VIEW_NEWS_EVENTS)
async def get_news_and_events(
    current_user: User = Depends(get_current_user)
):
    """
    Get news and event signals.
    
    Allowed Roles:
    - Admin
    - Fleet Manager
    
    Denied Roles:
    - Captain (cannot access fleet-level intelligence)
    """
    return {
        "news": [
            {"title": "Port strike in Singapore", "severity": "high"},
            {"title": "Monsoon warning", "severity": "medium"}
        ]
    }


@router.get("/alerts")
@require_permission(PermissionEnum.INTELLIGENCE_VIEW_ALERTS)
async def get_alerts(
    current_user: User = Depends(get_current_user)
):
    """
    Get relevant alerts based on role.
    
    Allowed Roles:
    - All (Admin, Fleet Manager, Captain)
    
    Returns different alerts based on role:
    - Admin: System-wide alerts
    - Fleet Manager: Fleet-level alerts
    - Captain: Vessel-specific alerts
    """
    if check_role(current_user, RoleEnum.ADMIN):
        alerts = get_system_alerts()
    elif check_role(current_user, RoleEnum.FLEET_MANAGER):
        alerts = get_fleet_alerts(current_user.fleet_id)
    else:  # Captain
        alerts = get_vessel_alerts(current_user.vessel_id)
    
    return {
        "alerts": alerts,
        "count": len(alerts),
        "scope": "system" if check_role(current_user, RoleEnum.ADMIN) else 
                 "fleet" if check_role(current_user, RoleEnum.FLEET_MANAGER) else
                 "vessel"
    }
```

## 3. Users Router Example (Admin Management)

```python
# Backend/app/routers/users.py

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.rbac import RoleEnum, PermissionEnum
from app.core.authorization import require_role, PermissionDeniedError
from app.models.user import User
from app.schemas.user import UserAdminCreate, UserResponse, UserUpdate
from app.routers.auth import get_current_user
from app.core import security

router = APIRouter(prefix="/api/v1/users", tags=["users"])


@router.post("/admin/create")
@require_role(RoleEnum.ADMIN)
async def admin_create_user(
    user_data: UserAdminCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Create a new user with a specific role.
    
    Admin Only
    
    Example:
    {
      "email": "captain@shipping.com",
      "full_name": "Captain John",
      "password": "secure_password",
      "role": "captain",
      "fleet_id": 1,
      "vessel_id": 5
    }
    """
    # Check if user exists
    if db.query(User).filter(User.email == user_data.email).first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User already exists"
        )
    
    # Validate role
    try:
        RoleEnum(user_data.role.lower())
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid role: {user_data.role}"
        )
    
    # Create user
    hashed_password = security.get_password_hash(user_data.password)
    new_user = User(
        email=user_data.email,
        full_name=user_data.full_name,
        hashed_password=hashed_password,
        role=user_data.role.lower(),
        fleet_id=user_data.fleet_id,
        vessel_id=user_data.vessel_id,
        is_active=True
    )
    
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    return UserResponse.from_orm(new_user)


@router.put("/admin/{user_id}/role")
@require_role(RoleEnum.ADMIN)
async def admin_update_user_role(
    user_id: int,
    role_update: dict,  # {"role": "fleet_manager", "fleet_id": 2}
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Update user's role and associated fleet/vessel.
    
    Admin Only
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    new_role = role_update.get("role")
    if not new_role:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Role is required"
        )
    
    # Validate new role
    try:
        RoleEnum(new_role.lower())
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid role: {new_role}"
        )
    
    user.role = new_role.lower()
    user.fleet_id = role_update.get("fleet_id")
    user.vessel_id = role_update.get("vessel_id")
    
    db.commit()
    db.refresh(user)
    
    return UserResponse.from_orm(user)


@router.get("/{user_id}")
@require_role(RoleEnum.ADMIN, RoleEnum.FLEET_MANAGER)
async def get_user_by_id(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get user details.
    
    Allowed Roles:
    - Admin: Can view any user
    - Fleet Manager: Can view users in their fleet only
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    # Fleet Manager can only view users in their fleet
    if current_user.role == "fleet_manager":
        if user.fleet_id != current_user.fleet_id:
            raise PermissionDeniedError(
                detail="You can only view users in your fleet"
            )
    
    return UserResponse.from_orm(user)


@router.delete("/admin/{user_id}")
@require_role(RoleEnum.ADMIN)
async def delete_user(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Delete a user (soft delete by setting is_active=False).
    
    Admin Only
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    # Prevent self-deletion
    if user.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete your own account"
        )
    
    user.is_active = False
    db.commit()
    
    return {"message": "User deleted successfully"}
```

## 4. Voyage Router Example

```python
# Backend/app/routers/voyage.py

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.rbac import RoleEnum, PermissionEnum
from app.core.authorization import require_permission, check_role
from app.models.user import User
from app.routers.auth import get_current_user

router = APIRouter(prefix="/api/v1/voyage", tags=["voyage"])


@router.get("/current")
@require_permission(PermissionEnum.NAVIGATION_VIEW_CURRENT_ROUTE)
async def get_current_voyage(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get current voyage information.
    
    Allowed Roles:
    - Admin: Any voyage
    - Fleet Manager: Fleet voyages
    - Captain: Assigned vessel voyage
    """
    if check_role(current_user, RoleEnum.ADMIN):
        voyages = db.query(Voyage).all()
    elif check_role(current_user, RoleEnum.FLEET_MANAGER):
        voyages = db.query(Voyage).filter(
            Voyage.fleet_id == current_user.fleet_id
        ).all()
    else:  # Captain
        voyages = db.query(Voyage).filter(
            Voyage.vessel_id == current_user.vessel_id
        ).all()
    
    return {"voyages": voyages}


@router.get("/{voyage_id}/waypoints")
@require_permission(PermissionEnum.NAVIGATION_VIEW_WAYPOINTS)
async def get_voyage_waypoints(
    voyage_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get waypoints for a voyage.
    
    All authenticated users can view waypoints
    based on their role-based access to voyages.
    """
    voyage = db.query(Voyage).filter(Voyage.id == voyage_id).first()
    if not voyage:
        raise HTTPException(status_code=404, detail="Voyage not found")
    
    # Check access based on role
    if check_role(current_user, RoleEnum.FLEET_MANAGER):
        if voyage.fleet_id != current_user.fleet_id:
            raise HTTPException(status_code=403, detail="Access denied")
    elif check_role(current_user, RoleEnum.CAPTAIN):
        if voyage.vessel_id != current_user.vessel_id:
            raise HTTPException(status_code=403, detail="Access denied")
    
    return {"waypoints": voyage.waypoints}
```

## Integration Steps

1. **Import RBAC modules** in each router file:
   ```python
   from app.core.rbac import RoleEnum, PermissionEnum
   from app.core.authorization import require_role, require_permission, check_role
   ```

2. **Add decorators** to routes that need protection:
   ```python
   @router.post("/admin-only")
   @require_role(RoleEnum.ADMIN)
   async def admin_endpoint(...):
       pass
   ```

3. **Use conditional logic** for dynamic access control:
   ```python
   if check_role(current_user, RoleEnum.ADMIN):
       data = get_all_data()
   elif check_role(current_user, RoleEnum.FLEET_MANAGER):
       data = get_fleet_data(current_user.fleet_id)
   ```

4. **Test all role scenarios** to ensure proper access control

5. **Document role requirements** for each endpoint
