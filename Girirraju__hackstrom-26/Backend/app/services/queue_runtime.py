import os
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import redis
from rq import Queue, Worker
from rq.job import Job

from app.core.config import settings


STATUS_PREFIX = "gubernator:poller:"
SCHEDULER_HEARTBEAT_KEY = "gubernator:scheduler:heartbeat"
SCHEDULER_META_KEY = "gubernator:scheduler:meta"


def get_redis_connection() -> redis.Redis:
    redis_url = settings.REDIS_URL or os.getenv("REDIS_URL", "redis://localhost:6379/0")
    return redis.Redis.from_url(redis_url, decode_responses=True)


def get_queue() -> Queue:
    return Queue(settings.POLLER_QUEUE_NAME, connection=get_redis_connection())


def get_named_queue(name: str) -> Queue:
    return Queue(name, connection=get_redis_connection())


def get_agent_queue() -> Queue:
    return get_named_queue(settings.AGENT_QUEUE_NAME)


def fetch_job(job_id: str) -> Job:
    return Job.fetch(job_id, connection=get_redis_connection())


def get_queue_runtime_status(queue_name: str) -> Dict[str, Any]:
    """
    Return queue depth and worker membership for a named RQ queue.
    Used by API status endpoints so the UI can show real worker-pool capacity.
    """
    connection = get_redis_connection()
    queue = Queue(queue_name, connection=connection)
    workers: List[Dict[str, Any]] = []

    try:
        all_workers = Worker.all(connection=connection)
    except Exception:
        all_workers = []

    for worker in all_workers:
        try:
            queue_names = list(worker.queue_names())
        except Exception:
            queue_names = []
        if queue_name not in queue_names:
            continue
        workers.append(
            {
                "name": worker.name,
                "state": worker.get_state(),
                "queues": queue_names,
                "current_job_id": worker.get_current_job_id(),
                "last_heartbeat": worker.last_heartbeat.isoformat() if worker.last_heartbeat else None,
            }
        )

    try:
        failed_queue = queue.failed_job_registry.count
    except Exception:
        failed_queue = None

    try:
        scheduled = queue.scheduled_job_registry.count
    except Exception:
        scheduled = None

    try:
        started = queue.started_job_registry.count
    except Exception:
        started = None

    try:
        deferred = queue.deferred_job_registry.count
    except Exception:
        deferred = None

    return {
        "queue": queue_name,
        "depth": queue.count,
        "workers_total": len(workers),
        "workers_busy": sum(1 for worker in workers if worker.get("current_job_id")),
        "workers_idle": sum(1 for worker in workers if not worker.get("current_job_id")),
        "jobs_started": started,
        "jobs_deferred": deferred,
        "jobs_failed": failed_queue,
        "jobs_scheduled": scheduled,
        "workers": workers,
    }


def poller_status_key(name: str) -> str:
    return f"{STATUS_PREFIX}{name}"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def update_scheduler_heartbeat(extra: Optional[Dict[str, Any]] = None) -> None:
    conn = get_redis_connection()
    payload = {"timestamp": utc_now_iso(), "unix": time.time()}
    if extra:
        payload.update(extra)
    conn.hset(SCHEDULER_META_KEY, mapping=payload)
    conn.set(SCHEDULER_HEARTBEAT_KEY, payload["timestamp"], ex=120)


def get_scheduler_status() -> Dict[str, Any]:
    conn = get_redis_connection()
    heartbeat = conn.get(SCHEDULER_HEARTBEAT_KEY)
    meta = conn.hgetall(SCHEDULER_META_KEY)
    return {
        "mode": settings.BACKGROUND_SCHEDULER_MODE,
        "healthy": heartbeat is not None,
        "last_heartbeat": heartbeat or "never",
        "meta": meta,
    }


def mark_poller_enqueued(name: str, interval_seconds: int, job_id: str) -> None:
    conn = get_redis_connection()
    conn.hset(
        poller_status_key(name),
        mapping={
            "enabled": "true",
            "interval_seconds": interval_seconds,
            "last_enqueue_time": utc_now_iso(),
            "active_job_id": job_id,
        },
    )


def mark_poller_started(name: str) -> float:
    start = time.time()
    conn = get_redis_connection()
    conn.hset(
        poller_status_key(name),
        mapping={
            "last_started_time": utc_now_iso(),
            "last_error": "",
            "worker": os.getenv("HOSTNAME", "worker"),
        },
    )
    return start


def mark_poller_finished(name: str, started_at: float, error: Optional[str] = None) -> None:
    conn = get_redis_connection()
    duration_ms = round((time.time() - started_at) * 1000, 1)
    mapping = {
        "last_run_time": utc_now_iso(),
        "last_run_duration_ms": duration_ms,
        "active_job_id": "",
    }
    if error:
        mapping["last_error"] = error
        conn.hincrby(poller_status_key(name), "error_count", 1)
    else:
        conn.hincrby(poller_status_key(name), "run_count", 1)
        mapping["last_error"] = ""
    conn.hset(poller_status_key(name), mapping=mapping)
