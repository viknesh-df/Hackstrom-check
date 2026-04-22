from sqlalchemy import Column, Integer, String, Float, ForeignKey, JSON, DateTime
from sqlalchemy.orm import relationship
from app.core.database import Base
from datetime import datetime

class Vessel(Base):
    __tablename__ = "vessels"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    imo_number = Column(String, unique=True, index=True) # International Maritime Organization number
    type = Column(String) # e.g., "Container", "Tanker"
    
    # Dimensions & Specifications (SVD alignment)
    length_overall_m = Column(Float)
    beam_m = Column(Float)
    draft_design_m = Column(Float)
    gross_tonnage = Column(Integer)
    deadweight_tonnage = Column(Integer)
    year_built = Column(Integer)
    
    # Performance & Fuel
    max_speed_knots = Column(Float)
    fuel_consumption_rate_mt_per_day = Column(Float) # Metric tons per day at cruising speed
    engine_power_kw = Column(Float)
    fuel_type = Column(String) # e.g., "HFO", "MGO", "LNG"
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    
    routes = relationship("Route", back_populates="vessel")

class Route(Base):
    __tablename__ = "routes"

    id = Column(Integer, primary_key=True, index=True)
    vessel_id = Column(Integer, ForeignKey("vessels.id"))
    origin_port = Column(String, index=True)
    destination_port = Column(String, index=True)
    
    # Store the calculated path as JSON (list of {lat, lon, speed, etc.})
    waypoints_json = Column(JSON) 
    
    total_distance_nm = Column(Float) # Nautical miles
    estimated_fuel_consumption_mt = Column(Float)
    estimated_co2_emissions_mt = Column(Float)
    estimated_duration_hours = Column(Float)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    
    vessel = relationship("Vessel", back_populates="routes")


class LiveVesselSnapshot(Base):
    __tablename__ = "live_vessel_snapshots"

    id = Column(Integer, primary_key=True, index=True)
    mmsi = Column(String, unique=True, index=True, nullable=False)
    ship_name = Column(String, nullable=True)
    imo_number = Column(String, nullable=True)
    vessel_type = Column(String, nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    speed_knots = Column(Float, nullable=True)
    course_over_ground = Column(Float, nullable=True)
    heading = Column(Float, nullable=True)
    navigation_status = Column(String, nullable=True)
    destination = Column(String, nullable=True)
    last_received_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
