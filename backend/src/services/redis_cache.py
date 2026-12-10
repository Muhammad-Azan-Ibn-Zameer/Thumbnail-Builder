import json
from typing import Any

from redis.asyncio import Redis


_PREFIX = "thumbnail-builder:cache:v1"

class RedisCached:
    def __init__(self, redis_client: Redis) -> None:
        self._redis = redis_client

    #* Get a value from Redis cache by key. Returns None if the key does not exist.
    async def get(self, key: str) -> Any | None:
        value = await self._redis.get(self._make_key(key))
        if value is None:
            return None
        return json.loads(value)

    #* Set a value in Redis cache with a time-to-live (TTL) in seconds.
    async def set(self, key: str, value: Any, ttl_seconds: int) -> None:
        if ttl_seconds <= 0:
            raise ValueError("ttl_seconds must be greater than zero")

        await self._redis.set(
            self._make_key(key),
            json.dumps(value),
            ex=ttl_seconds,
        )

    #* Delete a key from Redis cache. Returns True if the key was deleted, False if it did not exist.
    async def delete(self, key: str) -> bool:
        return bool(await self._redis.delete(self._make_key(key)))

    #* make a key for Redis cache by prefixing it with a namespace. This helps avoid key collisions in Redis.
    @staticmethod
    def _make_key(key: str) -> str:
        return f"{_PREFIX}:{key}"