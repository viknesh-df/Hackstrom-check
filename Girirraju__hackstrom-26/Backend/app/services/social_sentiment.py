"""
Social Sentiment Monitor — Maritime intelligence from Reddit.
Polls public subreddit feeds and scores sentiment for maritime topics.

Data Sources (free, no auth, no API key):
    - Reddit public JSON API (append .json to any subreddit URL)
    - Subreddits: r/shipping, r/maritime, r/sailing, r/supplychain, r/logistics

Sentiment scoring uses keyword-based heuristics (no LLM required).
For production, integrate with a proper NLP model (VADER, TextBlob, or LLM).
"""

import time
import hashlib
import requests
from typing import List, Dict, Any, Optional
from datetime import datetime, timezone
import logging
import re

from app.services.cache import global_cache
from app.services.dedup import global_dedup

logger = logging.getLogger(__name__)

CACHE_NS = "social"
USER_AGENT = "GubernatorMaritimeRouter/1.0 (maritime-sentiment-monitor)"

# Maritime-relevant subreddits
MARITIME_SUBREDDITS = [
    "shipping",
    "maritime",
    "supplychain",
    "logistics",
    "Oceanlinerguy",
]

# Keyword lists for sentiment scoring
NEGATIVE_KEYWORDS = {
    "delay", "delayed", "disruption", "disrupted", "crisis", "shortage",
    "piracy", "pirate", "attack", "attacked", "sanctions", "sanctioned",
    "grounding", "grounded", "collision", "accident", "spill", "oil spill",
    "strike", "blocked", "closure", "closed", "congestion", "congested",
    "storm", "hurricane", "typhoon", "cyclone", "tsunami", "earthquake",
    "fire", "explosion", "sinking", "sunk", "capsized", "stranded",
    "embargo", "war", "conflict", "threat", "risk", "warning",
    "bankruptcy", "insolvency", "shortage", "scarcity",
}

POSITIVE_KEYWORDS = {
    "growth", "expansion", "profit", "profitable", "record", "milestone",
    "innovation", "launched", "new route", "partnership", "agreement",
    "efficiency", "optimized", "improved", "upgrade", "upgraded",
    "green", "sustainable", "decarbonization", "lng", "methanol",
    "recovery", "recovered", "reopened", "cleared", "normalized",
    "investment", "funding", "contract", "awarded",
}

RISK_KEYWORDS = {
    "suez", "panama", "hormuz", "malacca", "bab el-mandeb", "gibraltar",
    "red sea", "houthi", "yemen", "iran", "china", "taiwan",
    "arctic", "ice", "eca", "emissions", "imo", "solas",
    "piracy", "gulf of guinea", "somalia", "aden",
}


class SocialSentimentService:
    """
    Monitors Reddit for maritime shipping sentiment.
    
    Features:
        - Polls multiple shipping/maritime subreddits
        - Keyword-based sentiment scoring (positive/negative/neutral)
        - Risk keyword detection for maritime-specific threats
        - Deduplication by post ID
        - TTL caching (1 hour)
        - No API key required (uses Reddit's public JSON endpoints)
    """

    def __init__(self):
        self.timeout = None
        self._last_poll_time: float = 0
        self._poll_count: int = 0
        self._posts_processed: int = 0

    def _score_sentiment(self, text: str) -> Dict[str, Any]:
        """Score sentiment of text using keyword matching."""
        text_lower = text.lower()
        words = set(re.findall(r'\b\w+\b', text_lower))

        neg_matches = words.intersection(NEGATIVE_KEYWORDS)
        pos_matches = words.intersection(POSITIVE_KEYWORDS)
        risk_matches = words.intersection(RISK_KEYWORDS)

        # Also check multi-word phrases
        for phrase in NEGATIVE_KEYWORDS:
            if " " in phrase and phrase in text_lower:
                neg_matches.add(phrase)
        for phrase in POSITIVE_KEYWORDS:
            if " " in phrase and phrase in text_lower:
                pos_matches.add(phrase)
        for phrase in RISK_KEYWORDS:
            if " " in phrase and phrase in text_lower:
                risk_matches.add(phrase)

        neg_score = len(neg_matches)
        pos_score = len(pos_matches)

        if neg_score > pos_score:
            sentiment = "negative"
            score = max(-1.0, -0.2 * neg_score)
        elif pos_score > neg_score:
            sentiment = "positive"
            score = min(1.0, 0.2 * pos_score)
        else:
            sentiment = "neutral"
            score = 0.0

        return {
            "sentiment": sentiment,
            "score": round(score, 2),
            "negative_signals": list(neg_matches)[:5],
            "positive_signals": list(pos_matches)[:5],
            "risk_keywords": list(risk_matches)[:5],
            "has_risk": len(risk_matches) > 0,
        }

    def fetch_subreddit(self, subreddit: str, limit: int = 25) -> List[Dict[str, Any]]:
        """
        Fetch recent posts from a subreddit using Reddit's public JSON API.
        No authentication required.
        """
        url = f"https://www.reddit.com/r/{subreddit}/hot.json"
        params = {"limit": str(limit), "raw_json": "1"}
        headers = {"User-Agent": USER_AGENT}

        try:
            response = requests.get(url, params=params, headers=headers, timeout=self.timeout)
            response.raise_for_status()
            data = response.json()

            posts = []
            children = data.get("data", {}).get("children", [])

            for child in children:
                post_data = child.get("data", {})

                # Skip pinned/stickied posts
                if post_data.get("stickied", False):
                    continue

                post_id = post_data.get("id", "")
                title = post_data.get("title", "")
                selftext = post_data.get("selftext", "")
                full_text = f"{title} {selftext}"

                # Dedup by post ID
                should_store, fingerprint = global_dedup.check_and_store(
                    "social_post", {"id": post_id}
                )

                # Score sentiment
                sentiment = self._score_sentiment(full_text)

                post = {
                    "id": post_id,
                    "subreddit": subreddit,
                    "title": title,
                    "author": post_data.get("author", "[deleted]"),
                    "score": post_data.get("score", 0),
                    "upvote_ratio": post_data.get("upvote_ratio", 0),
                    "num_comments": post_data.get("num_comments", 0),
                    "created_utc": post_data.get("created_utc", 0),
                    "url": f"https://reddit.com{post_data.get('permalink', '')}",
                    "flair": post_data.get("link_flair_text", ""),
                    "sentiment": sentiment,
                    "is_new": should_store,
                }

                # Cache each post
                cache_key = f"{CACHE_NS}_{subreddit}_{post_id}"
                global_cache.set(cache_key, post, data_type="social_post")

                posts.append(post)

            self._posts_processed += len(posts)
            return posts

        except requests.exceptions.RequestException as e:
            logger.error(f"Reddit fetch error for r/{subreddit}: {e}")
            return []
        except (ValueError, KeyError) as e:
            logger.error(f"Reddit response parsing error for r/{subreddit}: {e}")
            return []

    def get_maritime_sentiment(self, limit: int = 20) -> Dict[str, Any]:
        """
        Get aggregated maritime sentiment from all tracked subreddits.
        Returns cached data if fresh, otherwise fetches live.
        """
        cache_key = f"{CACHE_NS}_aggregate"
        cached = global_cache.get(cache_key)
        if cached is not None:
            return cached

        all_posts = []
        for sub in MARITIME_SUBREDDITS:
            posts = self.fetch_subreddit(sub, limit=10)
            all_posts.extend(posts)
            # Rate limit: Reddit allows ~60 req/min for anonymous
            time.sleep(0.5)

        # Aggregate sentiment
        if not all_posts:
            result = {
                "overall_sentiment": "neutral",
                "overall_score": 0.0,
                "total_posts": 0,
                "posts": [],
                "risk_alerts": [],
                "trending_topics": [],
                "sources": MARITIME_SUBREDDITS,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
            return result

        # Calculate aggregate scores
        sentiments = [p["sentiment"]["score"] for p in all_posts]
        avg_score = sum(sentiments) / len(sentiments) if sentiments else 0

        if avg_score < -0.2:
            overall = "negative"
        elif avg_score > 0.2:
            overall = "positive"
        else:
            overall = "neutral"

        # Collect risk alerts
        risk_posts = [p for p in all_posts if p["sentiment"]["has_risk"]]

        # Sort by engagement
        all_posts.sort(key=lambda x: x.get("score", 0) + x.get("num_comments", 0), reverse=True)

        result = {
            "overall_sentiment": overall,
            "overall_score": round(avg_score, 3),
            "total_posts": len(all_posts),
            "posts": all_posts[:limit],
            "risk_alerts": [
                {
                    "title": p["title"],
                    "subreddit": p["subreddit"],
                    "risk_keywords": p["sentiment"]["risk_keywords"],
                    "url": p["url"],
                }
                for p in risk_posts[:10]
            ],
            "sentiment_breakdown": {
                "positive": len([p for p in all_posts if p["sentiment"]["sentiment"] == "positive"]),
                "negative": len([p for p in all_posts if p["sentiment"]["sentiment"] == "negative"]),
                "neutral": len([p for p in all_posts if p["sentiment"]["sentiment"] == "neutral"]),
            },
            "sources": MARITIME_SUBREDDITS,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

        # Cache for 1 hour
        global_cache.set(cache_key, result, ttl_seconds=3600, data_type="social_sentiment")
        return result

    def get_cached_sentiment(self) -> Optional[Dict[str, Any]]:
        """Return cached sentiment without fetching."""
        return global_cache.get(f"{CACHE_NS}_aggregate")

    def get_social_feed(self, platform: str = "reddit", limit: int = 15) -> List[Dict[str, Any]]:
        """
        Get social media feed. Currently supports Reddit.
        This replaces the old skeleton that returned [].
        """
        if platform == "reddit":
            sentiment = self.get_maritime_sentiment(limit=limit)
            return sentiment.get("posts", [])
        return []

    def poll(self) -> None:
        """
        Background poll: refresh maritime sentiment.
        Called by scheduler every 60 minutes.
        """
        try:
            # Force-refresh by clearing cache
            global_cache.delete(f"{CACHE_NS}_aggregate")
            self.get_maritime_sentiment()
            self._last_poll_time = time.time()
            self._poll_count += 1
            logger.info(f"Social sentiment poll #{self._poll_count} completed")
        except Exception as e:
            logger.error(f"Social sentiment poll error: {e}")

    @property
    def status(self) -> Dict[str, Any]:
        return {
            "last_poll_time": (
                datetime.fromtimestamp(self._last_poll_time, tz=timezone.utc).isoformat()
                if self._last_poll_time > 0 else "never"
            ),
            "total_polls": self._poll_count,
            "posts_processed": self._posts_processed,
            "tracked_subreddits": MARITIME_SUBREDDITS,
            "cached": global_cache.get(f"{CACHE_NS}_aggregate") is not None,
        }


# Global instance
social_sentiment_service = SocialSentimentService()
