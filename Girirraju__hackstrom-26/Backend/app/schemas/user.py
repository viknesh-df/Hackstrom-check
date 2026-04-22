from typing import Optional, List
from pydantic import BaseModel, EmailStr
from datetime import datetime


class UserBase(BaseModel):
    email: EmailStr
    full_name: Optional[str] = None


class UserCreate(UserBase):
    password: str
    role: Optional[str] = "captain"  # Default role


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class GoogleAuthRequest(BaseModel):
    credential: str


class UserInDB(UserBase):
    id: int
    is_active: bool
    role: str
    fleet_id: Optional[int] = None
    vessel_id: Optional[int] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    last_login: Optional[datetime] = None

    class Config:
        from_attributes = True


class UserResponse(UserInDB):
    """User response with permission information."""
    permissions: Optional[List[str]] = None


class UserUpdate(BaseModel):
    """Schema for updating user information (Admin only)."""
    full_name: Optional[str] = None
    is_active: Optional[bool] = None
    role: Optional[str] = None
    fleet_id: Optional[int] = None
    vessel_id: Optional[int] = None


class UserAdminCreate(UserCreate):
    """Schema for admin user creation with role assignment."""
    role: str = "captain"
    fleet_id: Optional[int] = None
    vessel_id: Optional[int] = None


class RoleInfo(BaseModel):
    """Information about a role."""
    role_name: str
    title: str
    description: str
    scope: str
    restrictions: str
    permissions: List[str]


class Token(BaseModel):
    access_token: str
    token_type: str

