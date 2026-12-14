from redis.asyncio import Redis
from src.core.config import REDIS_URL


class RedisClient:
    def __init__(self):
        self._redis = Redis.from_url(REDIS_URL, decode_responses=True) if REDIS_URL else None



