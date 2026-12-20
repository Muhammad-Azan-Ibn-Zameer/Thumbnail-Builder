import logging

from fastapi import APIRouter, Request
from redis.exceptions import RedisError
from slowapi.util import get_remote_address

from ..core.rate_limit_state import RateLimitStateStoreUnavailable
from ..core.exceptions import (
    ApplicationException,
   RateLimitStatusException,
)
from ..core.limter import get_rate_limit_key, limiter
from ..core.response import ApiResponse
from ..schemas.RateLimit import RateLimitState

logger = logging.getLogger(__name__)

router = APIRouter(prefix='/rate-limit' ,  tags=["Rate limits"])


@router.get("/status", response_model=ApiResponse[list[RateLimitState]])
@limiter.exempt
async def get_rate_limit_status(request: Request):
    logger.info("/rate-limit/status route hit")
    client_ip = get_remote_address(request)
    identities = [get_rate_limit_key(request), client_ip]

    try:
        rateLimit_store = request.app.state.rate_limiter_state_store
        #* this function work as a ratelimiter for this end point it allows only 30 request to this endpoint in 60 seconds
        #* other wise if request as more then 30 with in 60 seconds then ti retunrs the remaning time after which user can request to this endpoint
        retry_after = await rateLimit_store.check_status_rate_limit(client_ip)
        if retry_after is not None:
            raise RateLimitStatusException(retry_after=retry_after)
        active_states = await rateLimit_store.get_active(identities)

    except RateLimitStateStoreUnavailable as exc:
        logger.exception("Redis failed while reading cooldown status")
        raise ApplicationException(
            name="RATE_LIMIT_STATUS_UNAVAILABLE",
            message="Rate limit status is unavailable because Redis is not configured.",
            statusCode=503,
        ) from exc # from exc means “raise this new exception because of the exception we just caught.”
    
    except RedisError as exc:
        logger.exception("Redis failed while reading cooldown status")
        raise ApplicationException(
            name="RATE_LIMIT_STATUS_UNAVAILABLE",
            message="Rate limit status is temporarily unavailable.",
            statusCode=503,
        ) from exc

    return ApiResponse(
        message="Active rate limit states retrieved successfully.",
        data=[RateLimitState.model_validate(item) for item in active_states],
    )
