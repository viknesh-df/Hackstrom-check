import logging
import time

from redis.exceptions import ResponseError

from app.core.config import settings
from app.services.poller_tasks import POLLER_TASKS
from app.services.queue_runtime import get_named_queue, update_scheduler_heartbeat, mark_poller_enqueued


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(name)-25s | %(levelname)-7s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger(__name__)


def run() -> None:
    queue = get_named_queue(settings.POLLER_QUEUE_NAME)
    logger.info("External scheduler started for queue '%s'", queue.name)

    while True:
        now = time.time()
        for name, spec in POLLER_TASKS.items():
            if not spec["enabled"]:
                continue

            interval_seconds = int(spec["interval_seconds"])
            slot = int(now // interval_seconds)
            job_id = f"poller_{name}_{slot}"

            try:
                queue.enqueue(
                    "app.services.poller_tasks.run_poller_task",
                    name,
                    job_id=job_id,
                    result_ttl=interval_seconds,
                    failure_ttl=max(interval_seconds * 4, 3600),
                    job_timeout=max(interval_seconds, 300),
                )
                mark_poller_enqueued(name, interval_seconds, job_id)
                logger.info("Enqueued poller '%s' as job %s", name, job_id)
            except ResponseError:
                # Duplicate job id for the current time slot: already enqueued.
                pass
            except Exception as exc:
                logger.error("Failed to enqueue poller '%s': %s", name, exc)

        update_scheduler_heartbeat({"queue": queue.name})
        time.sleep(5)


if __name__ == "__main__":
    run()
