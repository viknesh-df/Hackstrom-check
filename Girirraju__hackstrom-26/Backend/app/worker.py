import logging
import os

from rq import Queue, Worker

from app.services.queue_runtime import get_redis_connection
from app.core.config import settings


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(name)-25s | %(levelname)-7s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger(__name__)


def run() -> None:
    connection = get_redis_connection()
    queue_names_raw = os.getenv("WORKER_QUEUES", settings.POLLER_QUEUE_NAME)
    queue_names = [name.strip() for name in queue_names_raw.split(",") if name.strip()]
    queues = [Queue(name, connection=connection) for name in queue_names]
    worker_name = os.getenv("RQ_WORKER_NAME") or os.getenv("HOSTNAME") or "gubernator-worker"
    logger.info("Starting worker '%s' for queues: %s", worker_name, ", ".join(queue.name for queue in queues))
    worker = Worker(queues, name=worker_name, connection=connection)
    worker.work(with_scheduler=False)


if __name__ == "__main__":
    run()
