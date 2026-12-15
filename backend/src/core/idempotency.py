from __future__ import annotations

import hashlib
import json
import logging
import re
from dataclasses import dataclass, field
from typing import Any, Optional

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from redis.exceptions import RedisError

from src.core.exceptions import ApplicationException

logger = logging.getLogger(__name__)

#? Enforce safe Idempotency-Key characters and length (1-128) so Redis keys stay clean.
_IDEMPOTENCY_KEY_PATTERN = re.compile(r"^[A-Za-z0-9._:-]{1,128}$")
_IN_PROGRESS_TTL_SECONDS = 60
_COMPLETED_TTL_SECONDS = 60 * 60 * 24  # 24 hours
_REDIS_PREFIX = "idempotency:v1"


def compute_request_fingerprint(payload: Any) -> str:
    """Compute a deterministic SHA-256 hex digest for any JSON-serializable payload."""
    #? Canonical JSON sorting ensures identical payloads with different key orders hash equally.
    canonical = json.dumps(
        payload,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
        default=str,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _validate_idempotency_key(raw_key: str) -> str:
    """Validate and normalize an incoming Idempotency-Key header value."""
    normalized = raw_key.strip()
    if not _IDEMPOTENCY_KEY_PATTERN.fullmatch(normalized):
        raise ApplicationException(
            name="INVALID_IDEMPOTENCY_KEY",
            message=(
                "Idempotency-Key must be 1-128 characters using letters, numbers, "
                "'.', '_', ':', or '-'."
            ),
            statusCode=400,
        )
    return normalized


def _decode_redis_json(raw_value: Any) -> dict[str, Any]:
    """Decode a raw Redis string/bytes JSON record into a dictionary."""
    if isinstance(raw_value, bytes):
        raw_value = raw_value.decode("utf-8")
    return json.loads(raw_value)


@dataclass
class IdempotencySession:
    """Tracks lock ownership and lifecycle for a single idempotent request."""

    enabled: bool = False
    redis: Any = None
    redis_key: Optional[str] = None
    fingerprint: Optional[str] = None
    replay_response: Optional[JSONResponse] = None
    _completed: bool = field(default=False, init=False)

    async def complete(
        self,
        *,
        status_code: int,
        body: dict[str, Any],
        response: Optional[Response] = None,
    ) -> None:
        
        """Persist the final response in Redis so duplicate requests replay it safely."""
        if not self.enabled or self.redis is None or self.redis_key is None:
            return

        if response is not None:
            response.headers["X-Idempotent-Replayed"] = "false"

        record = {
            "state": "completed",
            "fingerprint": self.fingerprint,
            "status_code": status_code,
            "body": body,
        }
        #? Side effects already committed before complete(), so log Redis errors instead of failing the caller.
        try:
            await self.redis.set(
                self.redis_key,
                json.dumps(record),
                ex=_COMPLETED_TTL_SECONDS,
            )
            self._completed = True
        except RedisError:
            logger.exception(
                "Failed to persist completed idempotency record for key %s",
                self.redis_key,
            )

    async def abort(self) -> None:
        """Release the in-progress lock when a request fails before completing."""
        if not self.enabled or self._completed or self.redis is None or self.redis_key is None:
            return

        #? Clearing the lock lets clients fix inputs or retry transient failures with the same key.
        try:
            await self.redis.delete(self.redis_key)
        except RedisError:
            logger.warning(
                "Failed to delete aborted idempotency lock for key %s",
                self.redis_key,
            )


async def begin_idempotency(
    *,
    request: Request,
    user_id: str,
    route_key: str,
    payload: Any,
) -> IdempotencySession:
    """
    Acquire or inspect the Redis idempotency record for an optional Idempotency-Key header.

    Returns an IdempotencySession:
    - If header is omitted: returns a disabled no-op session.
    - If lock acquired: returns an active session; caller must call complete() or abort().
    - If completed record matches fingerprint: session.replay_response is populated.
    - Raises 400 (bad key), 409 (in_progress), 422 (payload mismatch), or 503 (Redis unavailable).
    """
    raw_key = request.headers.get("Idempotency-Key")
    logger.info(f"Received Idempotency key : {raw_key}")
    if raw_key is None:
        return IdempotencySession(enabled=False)

    normalized_key = _validate_idempotency_key(raw_key)
    redis_client = getattr(request.app.state, "redis", None)
    if redis_client is None:
        #? Fail closed on paid endpoints so a Redis outage cannot cause duplicate jobs or uploads.
        raise ApplicationException(
            name="IDEMPOTENCY_UNAVAILABLE",
            message="Idempotency service is temporarily unavailable.",
            statusCode=503,
        )

    fingerprint = compute_request_fingerprint(payload)
    redis_key = f"{_REDIS_PREFIX}:{route_key}:user:{user_id}:key:{normalized_key}"
    in_progress_payload = json.dumps(
        {"state": "in_progress", "fingerprint": fingerprint}
    )

    try:
        #? Atomic SET NX EX prevents concurrent duplicate requests from slipping through check-then-set races.

        #? NX = "if Not eXists" — Redis creates the key only if it does not already exist.
          #* key didn't exist → Redis writes it and returns True (acquired = True).
          #*  Key already existed → Redis refuses to overwrite it and returns None/False (acquired is falsy).

        acquired = await redis_client.set(
            redis_key,
            in_progress_payload,
            nx=True,
            ex=_IN_PROGRESS_TTL_SECONDS,
        )
        if acquired:
            return IdempotencySession(
                enabled=True,
                redis=redis_client,
                redis_key=redis_key,
                fingerprint=fingerprint,
            )

        raw_existing = await redis_client.get(redis_key)
        #? Handle rare expiry right between SET NX failing and GET by attempting acquisition once more.
        if raw_existing is None:
            acquired = await redis_client.set(
                redis_key,
                in_progress_payload,
                nx=True,
                ex=_IN_PROGRESS_TTL_SECONDS,
            )
            if acquired:
                return IdempotencySession(
                    enabled=True,
                    redis=redis_client,
                    redis_key=redis_key,
                    fingerprint=fingerprint,
                )
            raw_existing = await redis_client.get(redis_key)
    except RedisError as exc:
        logger.exception("Redis error during idempotency check for %s", route_key)
        raise ApplicationException(
            name="IDEMPOTENCY_UNAVAILABLE",
            message="Idempotency service is temporarily unavailable.",
            statusCode=503,
        ) from exc

 
    # this just  prevents _decode_redis_json(None) on line 214 from crashing with a 500 TypeError.
    if raw_existing is None:
        raise ApplicationException(
            name="IDEMPOTENCY_CONFLICT",
            message="A request with this Idempotency-Key is already in progress.",
            statusCode=409,
        ) 

    #? The code below only runs whenever a request arrives with an already-existing Idempotency-Key in redis (means code runs for duplicate request)

    #* raw_existing give use the record stored under current request idempotency key in redis  
    #*_decode_redis_json covert that record into a python dictinoary from json
    record = _decode_redis_json(raw_existing)


    #? If the request come with the same key + different payload (during a request is processing)
    if record.get("fingerprint") != fingerprint:
        raise ApplicationException(
            name="IDEMPOTENCY_PAYLOAD_MISMATCH",
            message="Idempotency-Key was already used with a different request payload.",
            statusCode=422,
        )

    #? If the request come with the same key + same payload (during a request is processing)
    if record.get("state") == "in_progress":
        raise ApplicationException(
            name="IDEMPOTENCY_CONFLICT",
            message="A request with this Idempotency-Key is already in progress.",
            statusCode=409,
        )

    #? Create a JSON response for replaying the existing request.
    replay_response = JSONResponse(
        status_code=int(record.get("status_code", 200)),
        content=record.get("body"),
        headers={"X-Idempotent-Replayed": "true"},
    )
    return IdempotencySession(
        enabled=True,
        redis=redis_client,
        redis_key=redis_key,
        fingerprint=fingerprint,
        replay_response=replay_response,
    )
