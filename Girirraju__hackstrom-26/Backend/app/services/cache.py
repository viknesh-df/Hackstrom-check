"""
TTL-aware cache abstraction.

Defaults to the original in-memory cache for local development, but switches to
Redis automatically when ``REDIS_URL`` is configured. This lets API, scheduler,
and workers share one cache/state store in Docker.
"""

import json
import os
import time
import threading
from typing import Any, Dict, Optional, List, Tuple, Iterator
from collections import OrderedDict
import logging

try:
    import redis
except Exception:
    redis = None

logger = logging.getLogger(__name__)


class CacheEntry:
    """Single cache entry with metadata."""

    __slots__ = ("value", "created_at", "ttl_seconds", "fingerprint")

    def __init__(self, value: Any, ttl_seconds: float, fingerprint: str = ""):
        self.value = value
        self.created_at = time.time()
        self.ttl_seconds = ttl_seconds
        self.fingerprint = fingerprint

    @property
    def is_expired(self) -> bool:
        return (time.time() - self.created_at) > self.ttl_seconds

    @property
    def age_seconds(self) -> float:
        return time.time() - self.created_at


class CacheBackend:
    DEFAULT_TTLS = {
        "weather": 30 * 60,
        "marine_weather": 30 * 60,
        "xweather_maritime": 60 * 60,
        "eonet_event": 72 * 3600,
        "earthquake": 24 * 3600,
        "news": 48 * 3600,
        "vessel_position": 5 * 60,
        "country_info": 7 * 24 * 3600,
        "geocode": 30 * 24 * 3600,
        "elevation": 90 * 24 * 3600,
        "social_post": 60 * 60,
        "social_sentiment": 60 * 60,
        "aisdb_density": 60 * 60,
        "aisdb_nearby": 10 * 60,
        "aisdb_track": 60 * 60,
    }

    def resolve_ttl(self, ttl_seconds: Optional[float], data_type: str) -> float:
        if ttl_seconds is not None:
            return ttl_seconds
        return self.DEFAULT_TTLS.get(data_type, 3600)


class TTLCache(CacheBackend):
    """Thread-safe in-memory cache with TTL-based eviction and LRU overflow policy."""

    def __init__(self, max_size: int = 10_000):
        self._store: OrderedDict[str, CacheEntry] = OrderedDict()
        self._lock = threading.RLock()
        self._max_size = max_size
        self._stats = {
            "hits": 0,
            "misses": 0,
            "evictions": 0,
            "expired_evictions": 0,
        }

    def get(self, key: str) -> Optional[Any]:
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                self._stats["misses"] += 1
                return None
            if entry.is_expired:
                del self._store[key]
                self._stats["expired_evictions"] += 1
                self._stats["misses"] += 1
                return None
            self._store.move_to_end(key)
            self._stats["hits"] += 1
            return entry.value

    def set(
        self,
        key: str,
        value: Any,
        ttl_seconds: Optional[float] = None,
        data_type: str = "",
        fingerprint: str = "",
    ) -> None:
        ttl_seconds = self.resolve_ttl(ttl_seconds, data_type)
        with self._lock:
            if key in self._store:
                self._store[key] = CacheEntry(value, ttl_seconds, fingerprint)
                self._store.move_to_end(key)
                return

            while len(self._store) >= self._max_size:
                self._store.popitem(last=False)
                self._stats["evictions"] += 1

            self._store[key] = CacheEntry(value, ttl_seconds, fingerprint)

    def delete(self, key: str) -> bool:
        with self._lock:
            if key in self._store:
                del self._store[key]
                return True
            return False

    def get_by_namespace(self, namespace: str) -> List[Tuple[str, Any]]:
        results = []
        with self._lock:
            expired_keys = []
            for key, entry in self._store.items():
                if key.startswith(namespace):
                    if entry.is_expired:
                        expired_keys.append(key)
                    else:
                        results.append((key, entry.value))
            for key in expired_keys:
                del self._store[key]
                self._stats["expired_evictions"] += 1
        return results

    def evict_expired(self) -> int:
        evicted = 0
        with self._lock:
            expired_keys = [key for key, entry in self._store.items() if entry.is_expired]
            for key in expired_keys:
                del self._store[key]
                evicted += 1
            self._stats["expired_evictions"] += evicted
        if evicted:
            logger.info("Cache eviction sweep: removed %s expired entries", evicted)
        return evicted

    def clear_namespace(self, namespace: str) -> int:
        removed = 0
        with self._lock:
            keys = [key for key in self._store if key.startswith(namespace)]
            for key in keys:
                del self._store[key]
                removed += 1
        return removed

    def clear_all(self) -> None:
        with self._lock:
            self._store.clear()

    @property
    def size(self) -> int:
        return len(self._store)

    @property
    def stats(self) -> Dict[str, Any]:
        with self._lock:
            total_requests = self._stats["hits"] + self._stats["misses"]
            hit_rate = (self._stats["hits"] / total_requests * 100) if total_requests > 0 else 0
            return {
                **self._stats,
                "backend": "memory",
                "total_entries": len(self._store),
                "max_size": self._max_size,
                "hit_rate_percent": round(hit_rate, 2),
            }

    def get_freshness_report(self) -> Dict[str, Any]:
        report: Dict[str, Dict[str, Any]] = {}
        with self._lock:
            for key, entry in self._store.items():
                namespace = key.split("_")[0] if "_" in key else "unknown"
                if namespace not in report:
                    report[namespace] = {
                        "count": 0,
                        "oldest_age_seconds": 0,
                        "newest_age_seconds": float("inf"),
                        "avg_age_seconds": 0,
                        "expired_count": 0,
                    }
                item = report[namespace]
                age = entry.age_seconds
                item["count"] += 1
                item["oldest_age_seconds"] = max(item["oldest_age_seconds"], age)
                item["newest_age_seconds"] = min(item["newest_age_seconds"], age)
                item["avg_age_seconds"] += age
                if entry.is_expired:
                    item["expired_count"] += 1

            for item in report.values():
                if item["count"] > 0:
                    item["avg_age_seconds"] = round(item["avg_age_seconds"] / item["count"], 1)
                if item["newest_age_seconds"] == float("inf"):
                    item["newest_age_seconds"] = 0
        return report


class RedisTTLCache(CacheBackend):
    """Redis-backed TTL cache shared across API, scheduler, and worker containers."""

    KEY_PREFIX = "gubernator:cache:"

    def __init__(self, redis_url: str):
        if redis is None:
            raise RuntimeError("redis package is not installed")
        self._redis = redis.Redis.from_url(redis_url, decode_responses=True)
        self._stats = {
            "hits": 0,
            "misses": 0,
            "evictions": 0,
            "expired_evictions": 0,
        }

    def _key(self, key: str) -> str:
        return f"{self.KEY_PREFIX}{key}"

    def _namespace_pattern(self, namespace: str) -> str:
        return self._key(f"{namespace}*")

    def _iter_namespace(self, namespace: str) -> Iterator[Tuple[str, Dict[str, Any]]]:
        for redis_key in self._redis.scan_iter(match=self._namespace_pattern(namespace)):
            payload = self._redis.get(redis_key)
            if not payload:
                continue
            try:
                parsed = json.loads(payload)
            except json.JSONDecodeError:
                continue
            logical_key = redis_key[len(self.KEY_PREFIX):]
            yield logical_key, parsed

    def get(self, key: str) -> Optional[Any]:
        payload = self._redis.get(self._key(key))
        if payload is None:
            self._stats["misses"] += 1
            return None
        self._stats["hits"] += 1
        try:
            return json.loads(payload)["value"]
        except Exception:
            logger.warning("Redis cache entry for key '%s' could not be decoded", key)
            self._stats["misses"] += 1
            return None

    def set(
        self,
        key: str,
        value: Any,
        ttl_seconds: Optional[float] = None,
        data_type: str = "",
        fingerprint: str = "",
    ) -> None:
        ttl_seconds = int(self.resolve_ttl(ttl_seconds, data_type))
        payload = json.dumps(
            {
                "value": value,
                "created_at": time.time(),
                "ttl_seconds": ttl_seconds,
                "fingerprint": fingerprint,
                "data_type": data_type,
            },
            default=str,
        )
        self._redis.set(self._key(key), payload, ex=max(ttl_seconds, 1))

    def delete(self, key: str) -> bool:
        return bool(self._redis.delete(self._key(key)))

    def get_by_namespace(self, namespace: str) -> List[Tuple[str, Any]]:
        return [(key, payload["value"]) for key, payload in self._iter_namespace(namespace)]

    def evict_expired(self) -> int:
        return 0

    def clear_namespace(self, namespace: str) -> int:
        keys = list(self._redis.scan_iter(match=self._namespace_pattern(namespace)))
        if not keys:
            return 0
        return int(self._redis.delete(*keys))

    def clear_all(self) -> None:
        keys = list(self._redis.scan_iter(match=self._key("*")))
        if keys:
            self._redis.delete(*keys)

    @property
    def size(self) -> int:
        return sum(1 for _ in self._redis.scan_iter(match=self._key("*")))

    @property
    def stats(self) -> Dict[str, Any]:
        total_requests = self._stats["hits"] + self._stats["misses"]
        hit_rate = (self._stats["hits"] / total_requests * 100) if total_requests > 0 else 0
        return {
            **self._stats,
            "backend": "redis",
            "total_entries": self.size,
            "max_size": None,
            "hit_rate_percent": round(hit_rate, 2),
        }

    def get_freshness_report(self) -> Dict[str, Any]:
        report: Dict[str, Dict[str, Any]] = {}
        for redis_key in self._redis.scan_iter(match=self._key("*")):
            payload = self._redis.get(redis_key)
            if not payload:
                continue
            try:
                parsed = json.loads(payload)
            except json.JSONDecodeError:
                continue
            logical_key = redis_key[len(self.KEY_PREFIX):]
            namespace = logical_key.split("_")[0] if "_" in logical_key else "unknown"
            item = report.setdefault(
                namespace,
                {
                    "count": 0,
                    "oldest_age_seconds": 0,
                    "newest_age_seconds": float("inf"),
                    "avg_age_seconds": 0,
                    "expired_count": 0,
                },
            )
            age = max(0.0, time.time() - float(parsed.get("created_at", time.time())))
            item["count"] += 1
            item["oldest_age_seconds"] = max(item["oldest_age_seconds"], age)
            item["newest_age_seconds"] = min(item["newest_age_seconds"], age)
            item["avg_age_seconds"] += age

        for item in report.values():
            if item["count"] > 0:
                item["avg_age_seconds"] = round(item["avg_age_seconds"] / item["count"], 1)
            if item["newest_age_seconds"] == float("inf"):
                item["newest_age_seconds"] = 0
        return report


def build_cache_backend() -> CacheBackend:
    redis_url = os.getenv("REDIS_URL", "").strip()
    if redis_url:
        try:
            backend = RedisTTLCache(redis_url)
            backend._redis.ping()
            logger.info("Using shared Redis cache backend")
            return backend
        except Exception as exc:
            logger.warning("Redis cache unavailable, falling back to memory: %s", exc)
    return TTLCache(max_size=10_000)


global_cache = build_cache_backend()
