import {FETCH_API_METHOD} from "../client/client";
import {CooldownStatus} from '@/types/rateLimit'


const RATE_LIMIT_STATUS_API = '/api/v1/rate-limit/status'


export async function getRateLimitStatus() {
    return await FETCH_API_METHOD<CooldownStatus[]>(RATE_LIMIT_STATUS_API , "status"  , {
        method : 'GET'
    } )
}