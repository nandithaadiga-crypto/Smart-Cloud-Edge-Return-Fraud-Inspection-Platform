"""
Async Redis client for the Vision Service.

Responsibilities:
  - Publish vision analysis events to `audit:vision_events`
  - Store analysis results in a Redis sorted set (score = timestamp)
  - Retrieve the N most recent results for the /history endpoint
"""
from __future__ import annotations

import json
import time
from typing import Any, Dict, List, Optional

import redis.asyncio as aioredis
import structlog
from pydantic_settings import BaseSettings

logger = structlog.get_logger(__name__)


# ---------------------------------------------------------------------------
# Settings (pulled from environment / .env)
# ---------------------------------------------------------------------------
class RedisSettings(BaseSettings):
    redis_url: str = "redis://localhost:6379"

    class Config:
        env_file = ".env"
        extra = "ignore"


_settings = RedisSettings()

# Key names
VISION_EVENTS_CHANNEL = "audit:vision_events"
HISTORY_ZSET_KEY = "vision:history"
HISTORY_MAX_ENTRIES = 500  # keep last 500 in sorted set


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------
class RedisService:
    def __init__(self) -> None:
        self._client: Optional[aioredis.Redis] = None

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------
    async def connect(self) -> None:
        self._client = aioredis.from_url(
            _settings.redis_url,
            decode_responses=True,
            socket_connect_timeout=5,
            socket_timeout=5,
        )
        # Verify connectivity
        await self._client.ping()
        logger.info("redis.connected", url=_settings.redis_url)

    async def disconnect(self) -> None:
        if self._client:
            await self._client.aclose()
            self._client = None
            logger.info("redis.disconnected")

    # ------------------------------------------------------------------
    # Internal
    # ------------------------------------------------------------------
    def _require_client(self) -> aioredis.Redis:
        if self._client is None:
            raise RuntimeError("Redis client is not connected. Call connect() first.")
        return self._client

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------
    async def publish_vision_event(self, payload: Dict[str, Any]) -> None:
        """Publish a vision analysis result to the audit channel."""
        client = self._require_client()
        message = json.dumps(payload)
        subscribers = await client.publish(VISION_EVENTS_CHANNEL, message)
        logger.info(
            "redis.published",
            channel=VISION_EVENTS_CHANNEL,
            analysis_id=payload.get("analysisId"),
            subscribers=subscribers,
        )

    async def store_analysis_result(self, analysis_id: str, payload: Dict[str, Any]) -> None:
        """
        Store analysis result in a Redis sorted set keyed by Unix timestamp.
        Prune old entries to keep the set bounded.
        """
        client = self._require_client()
        score = time.time()
        value = json.dumps(payload)
        await client.zadd(HISTORY_ZSET_KEY, {value: score})
        # Trim to keep only the latest HISTORY_MAX_ENTRIES entries
        count = await client.zcard(HISTORY_ZSET_KEY)
        if count > HISTORY_MAX_ENTRIES:
            trim_count = count - HISTORY_MAX_ENTRIES
            await client.zremrangebyrank(HISTORY_ZSET_KEY, 0, trim_count - 1)
        logger.debug("redis.stored", key=HISTORY_ZSET_KEY, analysis_id=analysis_id)

    async def get_recent_results(self, limit: int = 10) -> List[Dict[str, Any]]:
        """
        Retrieve the `limit` most recent analysis results from the sorted set,
        ordered newest-first.
        """
        client = self._require_client()
        # zrevrange returns members ordered from highest score to lowest
        raw_items: List[str] = await client.zrevrange(HISTORY_ZSET_KEY, 0, limit - 1)
        results: List[Dict[str, Any]] = []
        for raw in raw_items:
            try:
                results.append(json.loads(raw))
            except json.JSONDecodeError:
                logger.warning("redis.invalid_json", raw=raw[:200])
        return results

    async def is_healthy(self) -> bool:
        """Ping Redis and return True if reachable."""
        try:
            client = self._require_client()
            return await client.ping()
        except Exception:
            return False
