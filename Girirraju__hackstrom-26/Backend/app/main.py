from contextlib import asynccontextmanager
from datetime import datetime, timezone
import asyncio
import json
import logging
import os
from typing import Set

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.websockets import WebSocketDisconnect
from starlette.websockets import WebSocket

from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.routers import aisdb as aisdb_router
from app.routers import auth, intelligence, optimization, rbac, users, voyage
from app.services.data_loader import global_data_loader
from app.services.scheduler import background_scheduler

try:
    from app.models.vessel import LiveVesselSnapshot, Vessel
except Exception:
    LiveVesselSnapshot = None
    Vessel = None


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(name)-25s | %(levelname)-7s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger(__name__)

AISSTREAM_API_KEY = os.getenv("AISSTREAM_API_KEY", "YOUR_API_KEY_HERE")
AISSTREAM_URL = "wss://stream.aisstream.io/v0/stream"
BOUNDING_BOXES = [
    [[0.0, 60.0], [25.0, 100.0]],
]
FILTER_MESSAGE_TYPES = ["PositionReport", "ShipStaticData"]
BROADCAST_INTERVAL = 1.0
ENABLE_AISSTREAM = os.getenv("ENABLE_AISSTREAM", "false").lower() == "true"


class ConnectionManager:
    """Manages all connected frontend WebSocket clients."""

    def __init__(self):
        self.active: Set[WebSocket] = set()

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.add(ws)
        logger.info(f"Frontend client connected. Total: {len(self.active)}")

    def disconnect(self, ws: WebSocket):
        self.active.discard(ws)
        logger.info(f"Frontend client disconnected. Total: {len(self.active)}")

    async def broadcast(self, msg: str):
        if not self.active:
            return
        dead = set()
        for ws in self.active:
            try:
                await ws.send_text(msg)
            except Exception:
                dead.add(ws)
        for ws in dead:
            self.active.discard(ws)


manager = ConnectionManager()
vessel_store: dict = {}
_pending: dict = {}


def _safe_float(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _snapshot_to_dict(row):
    return {
        "mmsi": row.mmsi,
        "ship_name": row.ship_name,
        "imo_number": row.imo_number,
        "vessel_type": row.vessel_type,
        "lat": row.latitude,
        "lon": row.longitude,
        "sog": row.speed_knots,
        "cog": row.course_over_ground,
        "heading": row.heading,
        "navigation_status": row.navigation_status,
        "destination": row.destination,
        "last_seen": row.last_received_at.replace(tzinfo=timezone.utc).isoformat() if row.last_received_at else None,
        "source": "postgresql",
    }


def load_vessels_from_db() -> dict:
    if SessionLocal is None or LiveVesselSnapshot is None:
        return {}
    db = SessionLocal()
    try:
        rows = db.query(LiveVesselSnapshot).all()
        return {row.mmsi: _snapshot_to_dict(row) for row in rows}
    except Exception as exc:
        logger.warning(f"Could not load persisted vessel snapshots: {exc}")
        return {}
    finally:
        db.close()


def persist_vessel_snapshot(vessel: dict) -> None:
    if SessionLocal is None or LiveVesselSnapshot is None:
        return

    mmsi = str(vessel.get("mmsi", "")).strip()
    if not mmsi:
        return

    db = SessionLocal()
    try:
        row = db.query(LiveVesselSnapshot).filter(LiveVesselSnapshot.mmsi == mmsi).first()
        if row is None:
            row = LiveVesselSnapshot(mmsi=mmsi)
            db.add(row)

        row.ship_name = vessel.get("ship_name") or vessel.get("name")
        row.imo_number = vessel.get("imo_number")
        row.vessel_type = vessel.get("vessel_type") or vessel.get("ship_type")
        row.latitude = _safe_float(vessel.get("lat"))
        row.longitude = _safe_float(vessel.get("lon"))
        row.speed_knots = _safe_float(vessel.get("sog"))
        row.course_over_ground = _safe_float(vessel.get("cog"))
        row.heading = _safe_float(vessel.get("heading"))
        row.navigation_status = vessel.get("navigation_status")
        row.destination = vessel.get("destination")
        row.last_received_at = datetime.utcnow()

        if Vessel is not None:
            planner_imo = row.imo_number or f"MMSI-{mmsi}"
            planner = db.query(Vessel).filter(Vessel.imo_number == planner_imo).first()
            if planner is None:
                planner = Vessel(imo_number=planner_imo)
                db.add(planner)

            planner.name = row.ship_name or vessel.get("name") or f"Vessel {mmsi[-4:]}"
            planner.type = row.vessel_type or vessel.get("ship_type") or "Unknown"
            planner.max_speed_knots = max(_safe_float(vessel.get("sog")) or 12.0, 8.0)
            planner.fuel_consumption_rate_mt_per_day = planner.fuel_consumption_rate_mt_per_day or 40.0
            planner.fuel_type = planner.fuel_type or "HFO"

        db.commit()
    except Exception as exc:
        db.rollback()
        logger.warning(f"Could not persist vessel snapshot for MMSI {mmsi}: {exc}")
    finally:
        db.close()


def upsert_live_vessel(vessel: dict) -> None:
    mmsi = str(vessel.get("mmsi", "")).strip()
    if not mmsi:
        return
    vessel_store[mmsi] = vessel
    persist_vessel_snapshot(vessel)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Gubernator Maritime Router starting up")
    Base.metadata.create_all(bind=engine)

    global_data_loader.load_all_data()
    logger.info("Static datasets loaded")

    vessel_store.update(load_vessels_from_db())
    logger.info(f"Loaded {len(vessel_store)} vessel snapshots from PostgreSQL")

    await background_scheduler.start()
    logger.info("External queue-backed scheduler mode active")
    logger.info("Gubernator API is ready")

    yield

    logger.info("Shutting down")
    await background_scheduler.stop()
    logger.info("Scheduler facade stopped")


app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Agentic Maritime Intelligence Platform - Multi-agent AI, Digital Twin, Carbon Intelligence, Real-time Streaming",
    version="3.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:8080",
        "http://127.0.0.1:8080",
        "http://localhost:8081",
        "http://127.0.0.1:8081",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix=f"{settings.API_V1_STR}/auth", tags=["auth"])
app.include_router(rbac.router)
app.include_router(users.router, prefix=f"{settings.API_V1_STR}/users", tags=["users"])
app.include_router(optimization.router, prefix=f"{settings.API_V1_STR}/optimization", tags=["optimization"])
app.include_router(intelligence.router, prefix=f"{settings.API_V1_STR}/intelligence", tags=["intelligence"])
app.include_router(voyage.router, prefix=f"{settings.API_V1_STR}/voyage", tags=["voyage"])
app.include_router(aisdb_router.router, prefix=f"{settings.API_V1_STR}/aisdb", tags=["aisdb"])


@app.get("/vessels")
def ais_get_vessels():
    return {"vessels": list(vessel_store.values()), "count": len(vessel_store)}


@app.websocket("/ws")
async def ais_ws_endpoint(ws: WebSocket):
    await manager.connect(ws)
    snapshot = {"event": "snapshot", "vessels": list(vessel_store.values())}
    await ws.send_text(json.dumps(snapshot))
    try:
        while True:
            await asyncio.sleep(30)
    except (WebSocketDisconnect, Exception):
        manager.disconnect(ws)


@app.get("/")
def read_root():
    return {
        "message": "Welcome to Gubernator Maritime Intelligence API",
        "version": "3.0.0",
        "docs": "/docs",
        "architecture": "Agentic Maritime Intelligence Platform",
        "features": [
            "AI-powered route optimization",
            "Multi-agent orchestrator (Weather, Risk, Fuel, Carbon, Compliance)",
            "Digital Twin vessel simulator",
            "Carbon Intelligence & ESG reporting (IMO CII, EU ETS)",
            "Real-time weather (Open-Meteo + MET Norway)",
            "GDELT maritime news",
            "NASA EONET natural events",
            "USGS earthquake/tsunami alerts",
            "PostgreSQL-backed AIS vessel traffic density & historical tracks",
            "OpenSky vessel tracking",
            "MarineRegions.org EEZ/MPA compliance",
            "NOAA Tides & Currents",
            "Event Bus (local EventBridge fallback)",
            "Background data polling with TTL cache",
        ],
    }


@app.get("/health")
async def health_check():
    from app.services.cache import global_cache

    return {
        "status": "healthy",
        "scheduler": background_scheduler.status,
        "cache": global_cache.stats,
        "data_freshness": global_cache.get_freshness_report(),
        "ais": {
            "enabled": ENABLE_AISSTREAM,
            "vessels_tracked": len(vessel_store),
            "frontend_clients": len(manager.active),
        },
    }
