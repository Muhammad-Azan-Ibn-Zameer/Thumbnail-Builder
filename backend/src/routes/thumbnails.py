from fastapi import APIRouter, Depends, File, Request, Response, UploadFile
from fastapi.responses import StreamingResponse
from sqlmodel.ext.asyncio.session import AsyncSession
from ..db.db import get_async_session
from ..models.models import Thumbnails, Job , JobStatus , ThumbnailStatus ,  JobStatus , User
from ..services.generate_image import process_job , generate_single_thumbnail
from ..services.imagekit_services import upload_file, get_variants , delete_file
from..services.delete_empty_job import delete_empty_jobs
from ..constants import STYLE_ORDER 
import logging
from sqlmodel import select , delete


from ..core.exceptions import ApplicationException, NotFoundException
from ..core.limter import limiter
from ..core.response import ApiResponse

from ..schemas.thumbnails_schema import (
    JobResponse, ThumbnailResponse, 
    UploadHeadshotResponse , UploadThumbnailRequest ,
    RetryThumbnailResponse ,
    ThumbnailDeleteResponse , ThumbnailDeleteRequest , SSE_Events
      )


from typing import Optional
import asyncio
import hashlib
import json
from datetime import datetime, timezone

from ..core.dependencies import get_current_user
from ..core.idempotency import begin_idempotency

from redis.asyncio import Redis


logger = logging.getLogger(__name__)

router = APIRouter(prefix="/thumbnails", tags=["Thumbnails"])

#? Keep the read and invalidation paths on the same per-user job cache key.
def _job_cache_key(job_id: str, user_id: str) -> str:
    return f"job:{job_id}:user:{user_id}"


#1 User upload the Image from frontend we saved that in imagekit
@router.post("/upload-headshot" , response_model=ApiResponse[UploadHeadshotResponse])
@limiter.limit("10/minute")
async def upload_headshot(request: Request, response: Response, file : UploadFile = File(...) , curr_user: User = Depends(get_current_user)):
    logger.info(f"Received request to upload headshot: {file.filename}")
    file_bytes = await file.read()

    #? Hash headshot metadata and bytes so duplicate uploads with the same Idempotency-Key safely replay.
    idem = await begin_idempotency(
        request=request,
        user_id=curr_user.id,
        route_key="POST:/thumbnails/upload-headshot",
        payload={
            "filename": file.filename,
            "content_type": file.content_type,
            "size": len(file_bytes),
            "sha256": hashlib.sha256(file_bytes).hexdigest(),
        },
    )
    if idem.replay_response is not None:
        return idem.replay_response # sending 

    try:
        upload_response = upload_file(file_bytes, file.filename, folder="headshots" )

        if not upload_response or not upload_response.url:
            raise ApplicationException(name="IMAGEKIT_SERVICE", message="Failed to upload headshot to ImageKit.", statusCode=500)
        logger.info(f"Headshot uploaded successfully: {upload_response.url}")

        api_resp = ApiResponse(
            message="Headshot uploaded successfully.",
            data=UploadHeadshotResponse(headshot_url=upload_response.url)
        )
        #? Persist uploaded URL under the idempotency key so retries skip duplicate ImageKit uploads.
        await idem.complete(status_code=200, body=api_resp.model_dump(mode="json"), response=response)
        return api_resp
    except Exception:
        await idem.abort()
        raise


# 2 Then user write the prompt and select the style and the no of images to generates and click the generate button 
@router.post("/job" , response_model=ApiResponse[JobResponse])
@limiter.limit("2/2 minute")
async def generate_thumbnail(
    request: Request,
    response: Response,
    thumbnail_request : UploadThumbnailRequest,
    session : AsyncSession = Depends(get_async_session),
    curr_user : User = Depends(get_current_user)
):
    logger.info(f"Received request to generate thumbnails")
    #? Guard job creation with Idempotency-Key so retries or 401 refresh replays create only one job.
    idem = await begin_idempotency(
        request=request,
        user_id=curr_user.id,
        route_key="POST:/thumbnails/job",
        payload=thumbnail_request.model_dump(mode="json"),
    )
    if idem.replay_response is not None:
        return idem.replay_response

    try:
        if thumbnail_request.num_of_thumbnails > 3 or thumbnail_request.num_of_thumbnails < 1:
            raise ApplicationException(name="VALIDATION", message="Number of thumbnails must be between 1 and 3.", statusCode=400)

        job = Job(
            user_id=curr_user.id,
            user_prompt=thumbnail_request.user_prompt,
            status=JobStatus.PENDING,
            num_of_thumbnails=thumbnail_request.num_of_thumbnails,
            headshot_url=thumbnail_request.headshot_url
        )
        session.add(job)

        thumbnails = []
        for position, style in enumerate(thumbnail_request.styles):
            if style not in  STYLE_ORDER:
                raise ApplicationException(name="VALIDATION", message=f"Invalid style: {style}.", statusCode=400)
            else:
                thumbnail = Thumbnails(
                    job_id=job.id,
                    style_name=style,
                    status=ThumbnailStatus.PENDING.value,
                    imageKit_url=thumbnail_request.headshot_url,
                    position=position,
                )
                session.add(thumbnail)
                thumbnails.append(thumbnail)

        await session.commit()
        logger.warning(
            "Committed thumbnail job: id=%s user_id=%s status=%s created_at=%s",
            job.id,
            job.user_id,
            job.status,
            job.created_at.isoformat() if job.created_at else None,
        )

        job_snapshot = JobResponse(
            id=job.id,
            user_prompt=job.user_prompt,
            status=job.status,
            num_of_thumbnails=job.num_of_thumbnails,
            headshot_url=job.headshot_url,
            created_at=job.created_at.isoformat(),
            error_message=job.error_message,
            thumbnails=[
                ThumbnailResponse(
                    id=thumbnail.id,
                    job_id=thumbnail.job_id,
                    style_name=thumbnail.style_name,
                    status=thumbnail.status,
                    imageKit_url=thumbnail.imageKit_url,
                    error_message=thumbnail.error_message,
                    variants=None,
                    position=thumbnail.position,
                    generation_started_at=thumbnail.generation_started_at.isoformat(),
                    created_at=thumbnail.created_at.isoformat(),
                )
                for thumbnail in thumbnails #* for each thumbnail in thumbnails we create a ThumbnailResponse object and append it to the thumbnails list
            ],
        )

        api_resp = ApiResponse(
            message="Job created successfully. Thumbnails are being generated.",
            data=job_snapshot
        )
        #? Cache committed  stored job snapshot in redis under the idempotency key before launching the background worker.
        await idem.complete(status_code=200, body=api_resp.model_dump(mode="json"), response=response)
        
        # logger.warning("Sleeping for 10 seconds")
        # await asyncio.sleep(20)
        # await asyncio.create_task(process_job(job.id)) # THIS IS BLOCKING CODE  # this way we only return the response to the user when all the thumbnails are generated and uploaded successfully. which is not a good idea because it will take a long time to generate the thumbnails and the user will have to wait for the response.
        asyncio.create_task(process_job(job.id)) # schedule task on event loop  # this way we return the response to the user immediately and the thumbnails will be generated and uploaded in the background. which is a good idea because it will not block the user and the user can continue to use the app while the thumbnails are being generated.

        return api_resp
    except Exception:
        await idem.abort()
        raise

#? Shared DB-to-JobResponse builder used by both job detail and active-job recovery routes.
async def _build_job_response(session: AsyncSession, job: Job) -> JobResponse:
    thumbnails = (await session.exec(
        select(Thumbnails)
        .where(Thumbnails.job_id == job.id)
        .order_by(Thumbnails.position, Thumbnails.created_at, Thumbnails.id)
    ))
    thumbails_list = []

    for t in thumbnails:
        variants = get_variants(t.imageKit_url) if t.imageKit_url else None
        thumbails_list.append(
            ThumbnailResponse(
                id=t.id,
                job_id=t.job_id,
                style_name=t.style_name,
                status=t.status,
                imageKit_url=t.imageKit_url,
                error_message=t.error_message,
                variants=variants,
                position=t.position,
                generation_started_at=t.generation_started_at.isoformat(),
                created_at=t.created_at.isoformat(),
            )
        )

    return JobResponse(
        id=job.id,
        user_prompt=job.user_prompt,
        status=job.status,
        num_of_thumbnails=job.num_of_thumbnails,
        headshot_url=job.headshot_url,
        created_at=job.created_at.isoformat(),
        error_message=job.error_message,
        thumbnails=thumbails_list,
    )


#? Return the user's newest pending/processing job so page refreshes mid-generate can recover without sessionStorage.
@router.get("/jobs/active", response_model=ApiResponse[Optional[JobResponse]])
async def get_active_job(
    response: Response,
    session: AsyncSession = Depends(get_async_session),
    curr_user: User = Depends(get_current_user),
):
  
    response.headers["Cache-Control"] = "no-store"
    
    active_job = (await session.exec(
        select(Job)
        .where(
            Job.user_id == curr_user.id,
            Job.status.in_([JobStatus.PENDING, JobStatus.PROCESSING]),
        )
        .order_by(Job.created_at.desc())
        .limit(1)
    )).first()

    if not active_job:
        logger.warning(
            "Active-job lookup found no pending/processing job: authenticated_user_id=%s",
            curr_user.id,
        )
        return ApiResponse(message="No active job found.", data=None)

    data = await _build_job_response(session, active_job)
    return ApiResponse(message="Active job retrieved successfully.", data=data)


# 3 get all thumbnails for a job id
@router.get("/job/{job_id}" , response_model=ApiResponse[JobResponse])
async def get_thumbnails(request : Request, response: Response, job_id: str, session: AsyncSession = Depends(get_async_session) , curr_user: User = Depends(get_current_user)):
    logger.info(f"Received request to get thumbnails for job_id: {job_id}")

    #? Scope cached job details to both the job and its authenticated owner.
    key = _job_cache_key(job_id, curr_user.id)
    redis_cache_object = request.app.state.redis_cache

    #? Reuse cached data only when a cache entry exists; active jobs are never cached below.
    cached_values = await redis_cache_object.get(key=key)

    if cached_values is not None:
        #? Only serve a cached terminal response; discard legacy active-job entries.
        if cached_values.get("status") in (JobStatus.COMPLETED.value, JobStatus.FAILED.value):
            print("data servered from the cache")
            return ApiResponse(
                message="Job retrieved successfully.",
                data=cached_values
            )
        await redis_cache_object.delete(key=key)


    job = (await session.exec(
        select(Job).where(Job.id == job_id, Job.user_id == curr_user.id)
    )).first()

    if not job:
        raise NotFoundException(message="Job not found.")

    data = await _build_job_response(session, job)

    #? Cache only terminal jobs so refreshes during generation see fresh status and can resume SSE.
    if data.status in (JobStatus.COMPLETED.value, JobStatus.FAILED.value):
        await redis_cache_object.set(
            key=key,
            value=data.model_dump(mode="json"),
            ttl_seconds=3600,
        )
                                                  
    return ApiResponse(
        message="Job retrieved successfully.",
        data=data
    )


# if any thumbnail got failed and user wants to re-generate it
@router.post('/retry/thumbnail/{thumbnail_id}' , response_model=ApiResponse[RetryThumbnailResponse])
@limiter.limit("200/3 minute")
async def retry_thumbnail_generation(request: Request, response: Response, thumbnail_id : str  ,session :  AsyncSession = Depends(get_async_session),curr_user: User = Depends(get_current_user)):
    logger.info(f"rety thumbnail route hit for thumbnail id : {thumbnail_id}")

    #? Prevent duplicate single-thumbnail retries from queueing redundant generation tasks.
    idem = await begin_idempotency(
        request=request,
        user_id=curr_user.id,
        route_key="POST:/thumbnails/retry/thumbnail/{thumbnail_id}",
        payload={"thumbnail_id": thumbnail_id},
    )
    if idem.replay_response is not None:
        return idem.replay_response

    try:
        thumbnail = (await session.exec(
            select(Thumbnails) # get all thumbnails
            .join(Job) # join each thumbnail with its parent job id
            .where(
                Thumbnails.id == thumbnail_id,
                Job.user_id == curr_user.id,
            )
        )).first()

        if not thumbnail:
            raise  NotFoundException(message="Thumbnail not found")
        if thumbnail.status != ThumbnailStatus.FAILED:
            raise ApplicationException(
                name="VALIDATION",
                message="Only failed thumbnails can be retried.",
                statusCode=409,
            )

        job  = await session.get(Job , thumbnail.job_id)
        if not job:
            raise NotFoundException(message="Parent job not found.")

        cache_key = _job_cache_key(job.id, curr_user.id)
        #? Clear cached snapshot before and after commit so concurrent GETs cannot serve or re-cache stale terminal state.
        await request.app.state.redis_cache.delete(cache_key)

        thumbnail.status = ThumbnailStatus.PENDING
        thumbnail.error_message = None
        thumbnail.generation_started_at = datetime.now(timezone.utc).replace(tzinfo=None)
        job.status = JobStatus.PENDING
        await session.commit()

        await request.app.state.redis_cache.delete(cache_key)

        api_resp = ApiResponse(
            message="Thumbnail retry started.",
            data=RetryThumbnailResponse(thumbnail_id=thumbnail.id , job_id=job.id , status=ThumbnailStatus.PENDING)
        )
        await idem.complete(status_code=200, body=api_resp.model_dump(mode="json"), response=response)



        #* 2 task created in event loop of uvicorn but run when the function returns 
        asyncio.create_task(generate_single_thumbnail(
            thumbnail_id=thumbnail.id,
            user_prompt=job.user_prompt,
            headshot_url=job.headshot_url
        ))

        #1

        return api_resp
    except Exception:
        await idem.abort()
        raise

    
# if multiple thumbnail fails and user wants to batch generate
@router.post('/retry/job/{job_id}' , response_model=ApiResponse[list[RetryThumbnailResponse]])
@limiter.limit("200/5 minute")
async def retry_job_thumbnails(request: Request, response: Response, job_id : str  ,session :  AsyncSession = Depends(get_async_session), curr_user: User = Depends(get_current_user)):
    #? Prevent duplicate batch retries from queueing redundant generation tasks.
    idem = await begin_idempotency(
        request=request,
        user_id=curr_user.id,
        route_key="POST:/thumbnails/retry/job/{job_id}",
        payload={"job_id": job_id},
    )
    if idem.replay_response is not None:
        return idem.replay_response

    try:
        job = (await session.exec(
            select(Job)
            .where(
                Job.id ==job_id ,
                Job.user_id == curr_user.id
        ))
        ).first()

        if not job:
            raise NotFoundException(message="Job ID not found")

        active_thumbnail = (await session.exec(
            select(Thumbnails.id)
            .where(
                Thumbnails.job_id == job.id,
                Thumbnails.status.in_([ThumbnailStatus.PENDING, ThumbnailStatus.GENERATING]),
            )
            .limit(1)
        )).first()

        if active_thumbnail:
            raise ApplicationException(
                name="ACTIVE_GENERATION_RETRY_CONFLICT",
                message="Cannot retry all thumbnails while generation is active for this job.",
                statusCode=409,
            )

        failed_thumbnails = (await session.exec(select(Thumbnails).where(Thumbnails.job_id == job.id , Thumbnails.status == ThumbnailStatus.FAILED))).all()

        if not failed_thumbnails:
            raise ApplicationException(
                name="VALIDATION",
                message="This job has no failed thumbnails to retry.",
                statusCode=409,
            )
        #? Keep local list separate from FastAPI's response parameter so header injection stays intact.
        retry_responses = []
        retry_started_at = datetime.now(timezone.utc).replace(tzinfo=None)
        for thumbnail in failed_thumbnails:
            thumbnail.status = ThumbnailStatus.PENDING
            thumbnail.error_message = None
            thumbnail.generation_started_at = retry_started_at
            retry_responses.append(RetryThumbnailResponse(thumbnail_id=thumbnail.id , job_id=thumbnail.job_id , status=thumbnail.status))

        cache_key = _job_cache_key(job.id, curr_user.id)
        #? Clear cached snapshot before and after commit so concurrent GETs cannot serve or re-cache stale terminal state.
        await request.app.state.redis_cache.delete(cache_key)

        job.status = JobStatus.PENDING
        await session.commit()

        await request.app.state.redis_cache.delete(cache_key)

        api_resp = ApiResponse(
            message=f"Retrying {len(failed_thumbnails)} failed thumbnail(s).",
            data=retry_responses
        )
        await idem.complete(status_code=200, body=api_resp.model_dump(mode="json"), response=response)


        # logger.warning("Sleeping for 10 seconds")
        # await asyncio.sleep(10)

        for thumbnail in failed_thumbnails:
            asyncio.create_task(generate_single_thumbnail(
                user_prompt=job.user_prompt,
                headshot_url=job.headshot_url,
                 thumbnail_id=thumbnail.id
            ))
        return api_resp
    except Exception:
        await idem.abort()
        raise


@router.delete('/delete-batch' , response_model=ApiResponse[list[ThumbnailDeleteResponse]])
async def delete_batch_thumbnails(request: Request, thumbnail_ids : ThumbnailDeleteRequest ,  session : AsyncSession = Depends(get_async_session),curr_user: User = Depends(get_current_user)):
    requested_ids = list(dict.fromkeys(thumbnail_ids.thumbnail_ids)) # to avoid duplicates
    thumbnails = (await session.exec(
        select(Thumbnails)
        .join(Job)
        .where(
            Thumbnails.id.in_(requested_ids),
            Job.user_id == curr_user.id
        )
        )).all()
    
    if not requested_ids:
        raise ApplicationException(
            name="VALIDATION",
            message="At least one thumbnail ID is required.",
            statusCode=400,
        )


    found_ids = {thumbnail.id for thumbnail in thumbnails} # set of thumbnails id
    missing_ids = [thumbnail_id for thumbnail_id in requested_ids if thumbnail_id not in found_ids]
    if missing_ids:
        raise NotFoundException(
            message=f"Thumbnail(s) not found: {', '.join(missing_ids)}"
        )

    affected_job_ids = {thumbnail.job_id for thumbnail in thumbnails} # get all job_ids of thumbnails

    active_thumbnails = (await session.exec(
        select(Thumbnails)
        .where(
            Thumbnails.job_id.in_(affected_job_ids),
            Thumbnails.status.in_([ThumbnailStatus.PENDING, ThumbnailStatus.GENERATING]),
        )
    )).all()

    if active_thumbnails:
        raise ApplicationException(
            name="ACTIVE_GENERATION_DELETE_CONFLICT",
            message="Cannot delete thumbnails while generation is active for an affected job.",
            statusCode=409,
        )


    for thumbnail in thumbnails:
        if thumbnail.imageKit_file_id: # if imageKit_file_id exists then delete the file from imagekit
            await asyncio.to_thread(delete_file, thumbnail.imageKit_file_id)

    await session.exec(
        delete(Thumbnails).where(Thumbnails.id.in_(requested_ids))
    )
    await delete_empty_jobs(session, affected_job_ids)
    await session.commit()

    #? Delete  every affected job snapshot from the cache after the database deletion commits.
    for affected_job_id in affected_job_ids:
        await request.app.state.redis_cache.delete(
            _job_cache_key(affected_job_id, curr_user.id)
        )
    
    return ApiResponse(
        message=f"{len(requested_ids)} thumbnail(s) deleted successfully.",
        data=[
            ThumbnailDeleteResponse(
                thumbnail_id=thumbnail_id,
                message="Thumbnail deleted successfully",
            )
            for thumbnail_id in requested_ids
        ]
    )


@router.delete('/delete/{thumbnail_id}' , response_model=ApiResponse[ThumbnailDeleteResponse])
async def delete_thumbnail(request: Request, thumbnail_id : str , session : AsyncSession = Depends(get_async_session) , curr_user: User = Depends(get_current_user)):

    thumbnail_result = await session.exec(
            select(Thumbnails) # get all thumbnails
            .join(Job) # join each thumbnail with its parent job id
            .where(
                Thumbnails.id == thumbnail_id,
                Job.user_id == curr_user.id,
            )
        )
    thumbnail = thumbnail_result.first()

    if not thumbnail:
        raise NotFoundException(message="Thumbnail not found")

    active_thumbnail = thumbnail.status in (ThumbnailStatus.PENDING, ThumbnailStatus.GENERATING)
    if not active_thumbnail:
        active_thumbnail = bool((await session.exec(
            select(Thumbnails.id)
            .where(
                Thumbnails.job_id == thumbnail.job_id,
                Thumbnails.status.in_([ThumbnailStatus.PENDING, ThumbnailStatus.GENERATING]),
            )
            .limit(1)
        )).first())

    if active_thumbnail:
        raise ApplicationException(
            name="ACTIVE_GENERATION_DELETE_CONFLICT",
            message="Cannot delete thumbnails while generation is active for this job.",
            statusCode=409,
        )

    job_id = thumbnail.job_id

    # delete image from imagekit if exists
    if thumbnail.imageKit_file_id:
       response = await asyncio.to_thread(delete_file , thumbnail.imageKit_file_id)
       print("response" , response)

    await session.exec(
        delete(Thumbnails).where(Thumbnails.id == thumbnail_id)
    )

    await delete_empty_jobs(session , {job_id})
    await session.commit()

    #? Delete the affected job snapshot from the cache after its thumbnail is deleted.
    await request.app.state.redis_cache.delete(
        _job_cache_key(job_id, curr_user.id)
    )

    return ApiResponse(
        message="Thumbnail deleted successfully.",
        data=ThumbnailDeleteResponse(thumbnail_id=thumbnail_id, message="Thumbnail has been deleted successfully")
    )
    


#*? Client hit "/jobs/{job_id}/stream" route
#* stream_job_status() runs ONCE, returns StreamingResponse(event_generator())
#* Starlette calls event_generator() ONCE → gets a generator object
#*  Starlette does `async for chunk in generator:` and sends each chunk to the client
@router.get("/jobs/{job_id}/stream")
async def stream_job_status(request:Request , job_id: str , curr_user: User = Depends(get_current_user)):
    logger.info(f"Received Request to Stream Job status for job id {job_id}")
    #* see important notes on SSE connection (backend/src/routes/SSE-Connection-setup-Explaination.md)

    async def event_generator(): # building and SSE Connection to stream the status of the job to the frontend
     
     from ..db.db import async_session_maker
     sent_thumnails = set()  # Keep track of thumbnails that have already been sent
    
     while True:
        
        async with async_session_maker() as session:
            job = (await session.exec(select(Job).where(Job.id==job_id , Job.user_id == curr_user.id))).first()
            if not job:
                yield f"event: {SSE_Events.FAILED.value}\ndata: {json.dumps({'error': 'Job not found'})}\n\n"
                return
            
            thumbnails = (await session.exec(
                select(Thumbnails).where(Thumbnails.job_id == job_id)
            )).all()

            for thumbnail in thumbnails:
                if thumbnail.id in sent_thumnails:
                    continue  # Skip thumbnails that have already been sent

                if thumbnail.status == 'generated':
                    logger.info(f"Thumbanil with ID {thumbnail.id} generated")
                    variants = get_variants(thumbnail.imageKit_url) if thumbnail.imageKit_url else None
                    data = json.dumps({
                        'id': thumbnail.id,
                        'style_name': thumbnail.style_name,
                        'status': thumbnail.status,
                        'imageKit_url': thumbnail.imageKit_url,
                        'variants': variants
                    })
                    yield f"event: {SSE_Events.THUMBNAIL_READY.value}\ndata: {data}\n\n"
                    sent_thumnails.add(thumbnail.id)

                elif thumbnail.status == 'failed':
                    logger.info(f"Thumbanil with ID {thumbnail.id} failed")
                    data = json.dumps({
                        'id': thumbnail.id,
                        'style_name': thumbnail.style_name,
                        'status': thumbnail.status,
                        'error_message': thumbnail.error_message
                    })
                    yield f"event: {SSE_Events.THUMBNAIL_FAILED.value}\ndata: {data}\n\n"
                    sent_thumnails.add(thumbnail.id)
                
            all_done = all(
                thumbnail.status in ("generated", "failed")
                for thumbnail in thumbnails
            )
            if all_done and len(sent_thumnails) == len(thumbnails):
                logger.info(f"all done if statement executed {all_done}")
                
                all_failed = all(t.status == JobStatus.FAILED.value for t in thumbnails)
                job_status = JobStatus.FAILED.value  if  all_failed  else  JobStatus.COMPLETED.value
                job_error =  "All thumbnails failed" if all_failed else None
                data = json.dumps({"job_id" : job_id , "status" : job_status , "job_error" :  job_error})
                yield f"event: {SSE_Events.JOB_COMPLETE.value}\ndata: {data}\n\n"
                return
            
        #* --- KEEP-ALIVE HEARTBEAT ---                                                                                                                             
        # Send an SSE comment to keep the connection open while OpenAI generates
        logger.info("Sending heartbeat ping to keep conn//ection alive")                                                                                   
        yield ": ping\n\n"        
        await asyncio.sleep(1.5) # loop runs after 1.5 seconds everytime

    return StreamingResponse(
        event_generator(), 
        media_type="text/event-stream",
        headers={
            "cache-control": "no-cache",
            "connection": "keep-alive",
            "x-accel-buffering": "no"
        })



#* Starlette is a lightweight Python ASGI (Asynchronous Server Gateway Interface) framework and toolkit for building asynchronous web services.



#? About cache
# A retry changes the job and thumbnail rows in the database, then deletes the whole cached job response for that user/job.
# A GET during the retry reads fresh pending/generating data from the database, but doesn’t cache it.
# After generation finishes, the next GET reads the terminal job and caches the complete response again.



#   Suppose Request A (POST /retry/...) and Request B (GET /job/{job_id} from a page refresh) happen at almost the same time:

#   1. Request A deletes cache_key from Redis (Redis is now empty).
#   2. Request A updates job.status = PENDING in SQLAlchemy and starts await session.commit(). Until commit() finishes, other DB sessions still see the OLD committed data (COMPLETED or FAILED).
#   3. Request B (GET /job/{job_id}) arrives right during that commit():
#       • Checks Redis → cache miss (because step 1 deleted it).
#       • Queries DB → still reads the old COMPLETED/FAILED status.
#       • In get_thumbnails, because data.status is COMPLETED/FAILED, Request B writes that old stale data back into Redis for 3600 seconds!
#   4. Request A finishes await session.commit() (DB is now PENDING).
#   5. If you didn't delete after commit(), Redis is now stuck holding the old snapshot from step 3 for 1 hour, and every future GET /job/{job_id} will serve stale data instead of hitting the DB.

#   Why deleting before AND after commit() works

#   • Before commit(): removes any existing stale cache entry immediately.
#   • After commit(): wipes out any stale snapshot that a concurrent GET might have re-written during steps 2–3. Once commit() has finished, the DB has PENDING, 
# and get_thumbnails never caches PENDING/PROCESSING jobs—so Redis stays clean until the retry finishes.



# > now I have switched to the branch  fix/sse-fetch-auth-refresh confirm it the implement teh new SSE implment what are changes you make in the code add commit onthe top of that wth #?
