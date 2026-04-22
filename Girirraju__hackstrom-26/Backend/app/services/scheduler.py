"""Queue-backed scheduler status facade used by the API."""

from typing import Dict, Any
import logging

from app.core.config import settings
from app.services.poller_tasks import POLLER_TASKS
from app.services.queue_runtime import get_redis_connection, poller_status_key, get_scheduler_status

logger = logging.getLogger(__name__)


class BackgroundScheduler:
    """
    Facade for an external scheduler/worker topology.

    The API must not execute polling jobs itself. Instead, it exposes scheduler
    health/status sourced from Redis while actual work is performed by separate
    Docker services.
    """

    async def start(self) -> None:
        logger.info("Background scheduler mode is '%s'; API will not run pollers in-process", settings.BACKGROUND_SCHEDULER_MODE)

    async def stop(self) -> None:
        logger.info("Background scheduler facade stopped")

    @property
    def is_running(self) -> bool:
        try:
            return get_scheduler_status().get("healthy", False)
        except Exception:
            return False

    @property
    def status(self) -> Dict[str, Any]:
        try:
            conn = get_redis_connection()
        except Exception as exc:
            return {
                "running": False,
                "mode": "external_queue",
                "scheduler": {"healthy": False, "last_heartbeat": "never", "error": str(exc)},
                "total_pollers": len(POLLER_TASKS),
                "active_pollers": sum(1 for spec in POLLER_TASKS.values() if spec["enabled"]),
                "pollers": {},
            }
        pollers_status: Dict[str, Any] = {}

        try:
            for name, spec in POLLER_TASKS.items():
                raw = conn.hgetall(poller_status_key(name))
                interval_seconds = int(spec["interval_seconds"])
                enabled = bool(spec["enabled"])
                run_count = int(raw.get("run_count", 0) or 0)
                error_count = int(raw.get("error_count", 0) or 0)
                pollers_status[name] = {
                    "enabled": enabled,
                    "interval_seconds": interval_seconds,
                    "run_count": run_count,
                    "error_count": error_count,
                    "last_enqueue_time": raw.get("last_enqueue_time", "never"),
                    "last_started_time": raw.get("last_started_time", "never"),
                    "last_run_time": raw.get("last_run_time", "never"),
                    "last_run_duration_ms": float(raw.get("last_run_duration_ms", 0) or 0),
                    "last_error": raw.get("last_error") or None,
                    "active_job_id": raw.get("active_job_id") or None,
                    "worker": raw.get("worker") or None,
                    "healthy": error_count == 0 or (run_count > 0 and error_count / max(run_count, 1) < 0.5),
                }
            scheduler = get_scheduler_status()
        except Exception as exc:
            scheduler = {"healthy": False, "last_heartbeat": "never", "error": str(exc)}
        return {
            "running": scheduler.get("healthy", False),
            "mode": "external_queue",
            "scheduler": scheduler,
            "total_pollers": len(POLLER_TASKS),
            "active_pollers": sum(1 for spec in POLLER_TASKS.values() if spec["enabled"]),
            "pollers": pollers_status,
        }


background_scheduler = BackgroundScheduler()
