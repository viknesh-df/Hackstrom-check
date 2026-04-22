"""
Authorization decorators and dependencies for route protection
"""

from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import Optional, List, Callable
from functools import wraps

from app.core.database import get_db
from app.core.rbac import RoleEnum, PermissionEnum, has_permission, has_any_permission, has_all_permissions
from app.models.user import User
from app.routers.auth import get_current_user


class PermissionDeniedError(HTTPException):
    """Raised when user lacks required permissions."""
    def __init__(self, detail: str = "Insufficient permissions"):
        super().__init__(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=detail
        )


def require_role(*required_roles: RoleEnum):
    """
    Decorator to require specific role(s) for a route.
    
    Usage:
        @router.get("/admin-only")
        @require_role(RoleEnum.ADMIN)
        def admin_endpoint(current_user: User = Depends(get_current_user)):
            ...
        
        @router.get("/fleet-or-admin")
        @require_role(RoleEnum.ADMIN, RoleEnum.FLEET_MANAGER)
        def fleet_endpoint(current_user: User = Depends(get_current_user)):
            ...
    """
    def decorator(func: Callable) -> Callable:
        @wraps(func)
        async def wrapper(*args, current_user: User, **kwargs):
            user_role = RoleEnum(current_user.role.lower())
            if user_role not in required_roles:
                raise PermissionDeniedError(
                    detail=f"This operation requires one of the following roles: {', '.join(r.value for r in required_roles)}"
                )
            return await func(*args, current_user=current_user, **kwargs)
        return wrapper
    return decorator


def require_permission(*required_permissions: PermissionEnum):
    """
    Decorator to require specific permission(s) for a route.
    All specified permissions must be present (AND logic).
    
    Usage:
        @router.get("/sensitive")
        @require_permission(PermissionEnum.SYSTEM_ACCESS_LOGS, PermissionEnum.SYSTEM_ACCESS_AUDIT_TRAILS)
        def sensitive_endpoint(current_user: User = Depends(get_current_user)):
            ...
    """
    def decorator(func: Callable) -> Callable:
        @wraps(func)
        async def wrapper(*args, current_user: User, **kwargs):
            user_role = RoleEnum(current_user.role.lower())
            if not has_all_permissions(user_role, list(required_permissions)):
                raise PermissionDeniedError(
                    detail=f"This operation requires the following permissions: {', '.join(p.value for p in required_permissions)}"
                )
            return await func(*args, current_user=current_user, **kwargs)
        return wrapper
    return decorator


def require_any_permission(*permissions: PermissionEnum):
    """
    Decorator to require any one of the specified permissions.
    At least one permission must be present (OR logic).
    
    Usage:
        @router.get("/dashboards")
        @require_any_permission(
            PermissionEnum.ANALYTICS_ACCESS_ALL_DASHBOARDS,
            PermissionEnum.ANALYTICS_ACCESS_CARBON_DASHBOARD
        )
        def dashboard_endpoint(current_user: User = Depends(get_current_user)):
            ...
    """
    def decorator(func: Callable) -> Callable:
        @wraps(func)
        async def wrapper(*args, current_user: User, **kwargs):
            user_role = RoleEnum(current_user.role.lower())
            if not has_any_permission(user_role, list(permissions)):
                raise PermissionDeniedError(
                    detail=f"This operation requires at least one of the following permissions: {', '.join(p.value for p in permissions)}"
                )
            return await func(*args, current_user=current_user, **kwargs)
        return wrapper
    return decorator


def check_role(current_user: User, required_role: RoleEnum) -> bool:
    """
    Helper function to check if a user has the required role.
    Useful for conditional logic within endpoints.
    
    Usage:
        if not check_role(current_user, RoleEnum.ADMIN):
            raise PermissionDeniedError()
    """
    try:
        user_role = RoleEnum(current_user.role.lower())
        return user_role == required_role
    except (ValueError, AttributeError):
        return False


def check_roles(current_user: User, required_roles: List[RoleEnum]) -> bool:
    """
    Helper function to check if a user has any of the required roles.
    
    Usage:
        if not check_roles(current_user, [RoleEnum.ADMIN, RoleEnum.FLEET_MANAGER]):
            raise PermissionDeniedError()
    """
    try:
        user_role = RoleEnum(current_user.role.lower())
        return user_role in required_roles
    except (ValueError, AttributeError):
        return False


def check_permission(current_user: User, permission: PermissionEnum) -> bool:
    """
    Helper function to check if a user has a specific permission.
    Useful for conditional logic within endpoints.
    
    Usage:
        if not check_permission(current_user, PermissionEnum.USER_DELETE):
            raise PermissionDeniedError()
    """
    try:
        user_role = RoleEnum(current_user.role.lower())
        return has_permission(user_role, permission)
    except (ValueError, AttributeError):
        return False


def check_permissions(current_user: User, permissions: List[PermissionEnum]) -> bool:
    """
    Helper function to check if a user has all specified permissions.
    
    Usage:
        if not check_permissions(current_user, [PermissionEnum.SYSTEM_ACCESS_LOGS, PermissionEnum.SYSTEM_ACCESS_AUDIT_TRAILS]):
            raise PermissionDeniedError()
    """
    try:
        user_role = RoleEnum(current_user.role.lower())
        return has_all_permissions(user_role, permissions)
    except (ValueError, AttributeError):
        return False


def check_any_permission(current_user: User, permissions: List[PermissionEnum]) -> bool:
    """
    Helper function to check if a user has any of the specified permissions.
    
    Usage:
        if not check_any_permission(current_user, [PermissionEnum.ANALYTICS_ACCESS_ALL_DASHBOARDS, PermissionEnum.ANALYTICS_ACCESS_CARBON_DASHBOARD]):
            raise PermissionDeniedError()
    """
    try:
        user_role = RoleEnum(current_user.role.lower())
        return has_any_permission(user_role, permissions)
    except (ValueError, AttributeError):
        return False
