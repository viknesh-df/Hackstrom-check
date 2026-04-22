from typing import Callable, Dict

from app.services.queue_runtime import mark_poller_started, mark_poller_finished


def run_weather() -> None:
    from app.services.weather import weather_service

    weather_service.poll_active_regions()


def run_eonet() -> None:
    from app.services.tracking import tracking_service

    tracking_service.poll_eonet()


def run_earthquake() -> None:
    from app.services.earthquake import earthquake_service

    earthquake_service.poll()


def run_news() -> None:
    from app.services.multi_news import multi_news_service

    multi_news_service.poll()


def run_social() -> None:
    from app.services.social_sentiment import social_sentiment_service

    social_sentiment_service.poll()


def run_eviction() -> None:
    from app.services.cache import global_cache

    global_cache.evict_expired()


POLLER_TASKS: Dict[str, Dict[str, object]] = {
    "weather": {"fn": run_weather, "interval_seconds": 10 * 60, "enabled": True},
    "eonet": {"fn": run_eonet, "interval_seconds": 15 * 60, "enabled": True},
    "earthquake": {"fn": run_earthquake, "interval_seconds": 5 * 60, "enabled": True},
    "news": {"fn": run_news, "interval_seconds": 30 * 60, "enabled": True},
    "social": {"fn": run_social, "interval_seconds": 60 * 60, "enabled": True},
    "eviction": {"fn": run_eviction, "interval_seconds": 5 * 60, "enabled": True},
}


def run_poller_task(name: str) -> None:
    spec = POLLER_TASKS.get(name)
    if spec is None:
        raise ValueError(f"Unknown poller task: {name}")

    fn = spec["fn"]
    if not callable(fn):
        raise TypeError(f"Poller task '{name}' is not callable")

    started_at = mark_poller_started(name)
    try:
        fn()
        mark_poller_finished(name, started_at)
    except Exception as exc:
        mark_poller_finished(name, started_at, error=str(exc))
        raise

