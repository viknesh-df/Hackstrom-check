from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey
from datetime import datetime
from app.core.database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True)
    hashed_password = Column(String)
    full_name = Column(String, index=True)
    is_active = Column(Boolean, default=True)
    
    # Role-based access control
    # Valid roles: "admin", "fleet_manager", "captain"
    role = Column(String, default="captain", index=True)
    
    # Fleet association for Fleet Managers and Captains
    # For Fleet Managers: represents the fleet they manage
    # For Captains: represents the fleet their vessel belongs to
    fleet_id = Column(Integer, nullable=True, index=True)
    
    # Vessel association for Captains
    # Represents the specific vessel assigned to the captain
    vessel_id = Column(Integer, nullable=True, index=True)
    
    # Timestamps for audit trail
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    last_login = Column(DateTime, nullable=True)
    
    # Role-specific metadata (JSON for flexibility)
    # Can store additional role-specific information
    role_metadata = Column(String, nullable=True)  # JSON string
    
    def __repr__(self):
        return f"<User(id={self.id}, email={self.email}, role={self.role}, is_active={self.is_active})>"
