"""
RBAC Management Router

Provides endpoints for:
- Viewing available roles and their permissions
- Getting current user's role and permissions
- (Admin only) Managing user roles and permissions
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List

from app.core.database import get_db
from app.core.rbac import RoleEnum, PermissionEnum, get_role_permissions, ROLE_DESCRIPTIONS, ROLE_PERMISSIONS
from app.core.authorization import require_role, check_permission, PermissionDeniedError
from app.models.user import User
from app.schemas.user import UserResponse, RoleInfo, UserUpdate
from app.routers.auth import get_current_user

router = APIRouter(prefix="/api/v1/rbac", tags=["rbac"])


@router.get("/roles", response_model=List[RoleInfo])
def get_available_roles():
    """
    Get all available roles with their descriptions and permissions.
    
    Public endpoint - no authentication required to view role information.
    """
    roles_info = []
    
    for role_enum in RoleEnum:
        permissions = get_role_permissions(role_enum)
        role_desc = ROLE_DESCRIPTIONS.get(role_enum, {})
        
        role_info = RoleInfo(
            role_name=role_enum.value,
            title=role_desc.get("title", role_enum.value),
            description=role_desc.get("description", ""),
            scope=role_desc.get("scope", ""),
            restrictions=role_desc.get("restrictions", ""),
            permissions=[p.value for p in permissions]
        )
        roles_info.append(role_info)
    
    return roles_info


@router.get("/roles/{role_name}", response_model=RoleInfo)
def get_role_details(role_name: str):
    """
    Get details about a specific role.
    
    Args:
        role_name: The name of the role (admin, fleet_manager, captain)
    """
    try:
        role_enum = RoleEnum(role_name.lower())
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Role '{role_name}' not found. Available roles: {', '.join(r.value for r in RoleEnum)}"
        )
    
    permissions = get_role_permissions(role_enum)
    role_desc = ROLE_DESCRIPTIONS.get(role_enum, {})
    
    return RoleInfo(
        role_name=role_enum.value,
        title=role_desc.get("title", role_enum.value),
        description=role_desc.get("description", ""),
        scope=role_desc.get("scope", ""),
        restrictions=role_desc.get("restrictions", ""),
        permissions=[p.value for p in permissions]
    )


@router.get("/me", response_model=UserResponse)
def get_current_user_role(current_user: User = Depends(get_current_user)):
    """
    Get current user's role and permissions.
    
    Returns:
        UserResponse with user details and their permissions
    """
    try:
        user_role = RoleEnum(current_user.role.lower())
        permissions = get_role_permissions(user_role)
        
        return UserResponse(
            id=current_user.id,
            email=current_user.email,
            full_name=current_user.full_name,
            is_active=current_user.is_active,
            role=current_user.role,
            fleet_id=current_user.fleet_id,
            vessel_id=current_user.vessel_id,
            created_at=current_user.created_at,
            updated_at=current_user.updated_at,
            last_login=current_user.last_login,
            permissions=[p.value for p in permissions]
        )
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid role: {current_user.role}"
        )


@router.get("/me/permissions", response_model=List[str])
def get_current_user_permissions(current_user: User = Depends(get_current_user)):
    """
    Get list of all permissions for the current user.
    
    Returns:
        List of permission strings
    """
    try:
        user_role = RoleEnum(current_user.role.lower())
        permissions = get_role_permissions(user_role)
        return [p.value for p in permissions]
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid role: {current_user.role}"
        )


@router.get("/users/{user_id}", response_model=UserResponse)
@require_role(RoleEnum.ADMIN, RoleEnum.FLEET_MANAGER)
def get_user_details(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get details about a specific user including their role and permissions.
    
    Restricted to: Admin, Fleet Manager
    Fleet Managers can only view users in their fleet.
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with id {user_id} not found"
        )
    
    # Fleet Managers can only view users in their fleet
    if current_user.role == "fleet_manager" and user.fleet_id != current_user.fleet_id:
        raise PermissionDeniedError(
            detail="You can only view users in your fleet"
        )
    
    try:
        user_role = RoleEnum(user.role.lower())
        permissions = get_role_permissions(user_role)
        
        return UserResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            is_active=user.is_active,
            role=user.role,
            fleet_id=user.fleet_id,
            vessel_id=user.vessel_id,
            created_at=user.created_at,
            updated_at=user.updated_at,
            last_login=user.last_login,
            permissions=[p.value for p in permissions]
        )
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid role for user {user_id}: {user.role}"
        )


@router.put("/users/{user_id}", response_model=UserResponse)
@require_role(RoleEnum.ADMIN)
def update_user_role(
    user_id: int,
    user_update: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Update user role and/or profile (Admin only).
    
    Restricted to: Admin only
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with id {user_id} not found"
        )
    
    # Validate role if provided
    if user_update.role:
        try:
            RoleEnum(user_update.role.lower())
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid role: {user_update.role}. Available roles: {', '.join(r.value for r in RoleEnum)}"
            )
        user.role = user_update.role.lower()
    
    # Update other fields if provided
    if user_update.full_name is not None:
        user.full_name = user_update.full_name
    
    if user_update.is_active is not None:
        user.is_active = user_update.is_active
    
    if user_update.fleet_id is not None:
        user.fleet_id = user_update.fleet_id
    
    if user_update.vessel_id is not None:
        user.vessel_id = user_update.vessel_id
    
    db.commit()
    db.refresh(user)
    
    try:
        user_role = RoleEnum(user.role.lower())
        permissions = get_role_permissions(user_role)
        
        return UserResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            is_active=user.is_active,
            role=user.role,
            fleet_id=user.fleet_id,
            vessel_id=user.vessel_id,
            created_at=user.created_at,
            updated_at=user.updated_at,
            last_login=user.last_login,
            permissions=[p.value for p in permissions]
        )
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid role for user {user_id}: {user.role}"
        )


@router.get("/permissions", response_model=List[str])
def get_all_permissions():
    """
    Get all available permissions in the system.
    
    Public endpoint - no authentication required.
    """
    return [p.value for p in PermissionEnum]


@router.post("/check-permission")
def check_user_permission(
    permission: str,
    current_user: User = Depends(get_current_user)
):
    """
    Check if current user has a specific permission.
    
    Args:
        permission: The permission name to check (e.g., "user_create", "fleet_view_all_vessels")
    
    Returns:
        {"has_permission": bool}
    """
    try:
        permission_enum = PermissionEnum(permission)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid permission: {permission}"
        )
    
    has_perm = check_permission(current_user, permission_enum)
    return {"permission": permission, "has_permission": has_perm}
