"""
Event Bus — Local free fallback for AWS EventBridge.

A lightweight asyncio-based Pub/Sub system that allows services
and AI agents to communicate through named events.

Patterns:
    - event_bus.publish("storm.detected", {"lat": 12, "lon": 45, "severity": "high"})
    - event_bus.subscribe("storm.detected", handler_fn)

This module implements the Hybrid-Edge architecture from Claude.md.
In production, this can be swapped for AWS EventBridge or Kafka topics.
"""

import asyncio
import time
import logging
from typing import Any, Callable, Dict, List, Optional
from dataclasses import dataclass, field
from datetime import datetime, timezone
from collections import defaultdict

logger = logging.getLogger(__name__)


@dataclass
class Event:
    """A single event payload."""
    topic: str
    data: Dict[str, Any]
    timestamp: float = field(default_factory=time.time)
    source: str = "system"

    @property
    def age_seconds(self) -> float:
        return time.time() - self.timestamp

    def to_dict(self) -> Dict[str, Any]:
        return {
            "topic": self.topic,
            "data": self.data,
            "timestamp": datetime.fromtimestamp(self.timestamp, tz=timezone.utc).isoformat(),
            "source": self.source,
        }


class EventBus:
    """
    In-process event bus for inter-agent communication.
    
    Local fallback for AWS EventBridge / Kafka topics.
    Supports both sync and async handlers.
    """

    def __init__(self, max_history: int = 500):
        self._subscribers: Dict[str, List[Callable]] = defaultdict(list)
        self._history: List[Event] = []
        self._max_history = max_history
        self._event_count = 0

    def subscribe(self, topic: str, handler: Callable) -> None:
        """Subscribe a handler to a topic. Supports wildcard '*' for all events."""
        self._subscribers[topic].append(handler)
        logger.info(f"EventBus: subscribed handler to '{topic}'")

    def unsubscribe(self, topic: str, handler: Callable) -> None:
        """Remove a handler from a topic."""
        if topic in self._subscribers:
            self._subscribers[topic] = [h for h in self._subscribers[topic] if h != handler]

    async def publish(self, topic: str, data: Dict[str, Any], source: str = "system") -> int:
        """
        Publish an event to all subscribers of the topic.
        Returns number of handlers notified.
        """
        event = Event(topic=topic, data=data, source=source)
        self._event_count += 1

        # Store in history ring buffer
        self._history.append(event)
        if len(self._history) > self._max_history:
            self._history = self._history[-self._max_history:]

        # Notify exact-match subscribers
        handlers = list(self._subscribers.get(topic, []))
        # Notify wildcard subscribers
        handlers.extend(self._subscribers.get("*", []))

        notified = 0
        for handler in handlers:
            try:
                result = handler(event)
                if asyncio.iscoroutine(result):
                    await result
                notified += 1
            except Exception as e:
                logger.error(f"EventBus handler error on '{topic}': {e}")

        if notified > 0:
            logger.debug(f"EventBus: published '{topic}' → {notified} handlers (source={source})")

        return notified

    def publish_sync(self, topic: str, data: Dict[str, Any], source: str = "system") -> None:
        """Fire-and-forget sync publish (schedules async publish on the loop)."""
        try:
            loop = asyncio.get_event_loop()
            if loop.is_running():
                asyncio.ensure_future(self.publish(topic, data, source))
            else:
                loop.run_until_complete(self.publish(topic, data, source))
        except RuntimeError:
            # No event loop — just log
            event = Event(topic=topic, data=data, source=source)
            self._history.append(event)
            self._event_count += 1
            logger.debug(f"EventBus (sync fallback): stored '{topic}'")

    def get_recent_events(self, topic: Optional[str] = None, limit: int = 20) -> List[Dict[str, Any]]:
        """Get recent events, optionally filtered by topic."""
        events = self._history
        if topic:
            events = [e for e in events if e.topic == topic or e.topic.startswith(topic)]
        return [e.to_dict() for e in events[-limit:]]

    @property
    def stats(self) -> Dict[str, Any]:
        return {
            "total_events_published": self._event_count,
            "active_subscriptions": {t: len(h) for t, h in self._subscribers.items() if h},
            "history_size": len(self._history),
            "recent_topics": list({e.topic for e in self._history[-20:]}),
        }


# ─── Global Instance ───
event_bus = EventBus()
