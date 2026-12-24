import logging
import math
from typing import Optional

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import case, exists, func
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from ..core.dependencies import get_current_user
from ..core.response import ApiResponse
from ..db.db import get_async_session
from ..models.models import Job, Thumbnails, ThumbnailStatus, User
from ..schemas.dashboard import (
    DashboardFilterCounts,
    DashboardJobCounts,
    DashboardJobItem,
    DashboardPagination,
    DashboardResponse,
    DashboardStatusFilter,
    DashboardThumbnailItem,
    DashboardThumbnailStatus,
)
from ..services.imagekit_services import get_variants

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/dashboard", tags=["Dashboard"])

_GENERATING_DB_STATUSES = (ThumbnailStatus.PENDING, ThumbnailStatus.GENERATING)


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _map_thumbnail_status(status: ThumbnailStatus | str) -> DashboardThumbnailStatus:
    if status == ThumbnailStatus.GENERATED:
        return DashboardThumbnailStatus.READY
    if status == ThumbnailStatus.FAILED:
        return DashboardThumbnailStatus.FAILED
    return DashboardThumbnailStatus.GENERATING


def _db_statuses_for_filter( status_filter: DashboardStatusFilter,) -> Optional[tuple[ThumbnailStatus, ...]]:
    if status_filter == DashboardStatusFilter.READY:
        return (ThumbnailStatus.GENERATED,)
    if status_filter == DashboardStatusFilter.FAILED:
        return (ThumbnailStatus.FAILED,)
    if status_filter == DashboardStatusFilter.GENERATING:
        return _GENERATING_DB_STATUSES
    return None


@router.get("", response_model=ApiResponse[DashboardResponse])
async def get_dashboard(
    response: Response,
    search: Optional[str] = Query(
        default=None,
        description="Case-insensitive search matching the job user_prompt.",
    ),
    status: DashboardStatusFilter = Query(
        default=DashboardStatusFilter.ALL,
        description="Filter thumbnails by status: all, ready, failed, or generating.",
    ),
    page: int = Query(
        default=1,
        ge=1,
        description="1-indexed page number (offset pagination by job).",
    ),
    page_size: int = Query(
        default=3,
        ge=1,
        le=50,
        description="Number of jobs to return per page.",
    ),
    session: AsyncSession = Depends(get_async_session),
    curr_user: User = Depends(get_current_user),
):
    print(curr_user)

    #* 1 creates a condition for query jobs from DB 
    normalized_search = (search or "").strip()
    job_conditions = [Job.user_id == curr_user.id]
    if normalized_search:
        escaped_search = _escape_like(normalized_search)
        job_conditions.append(
            Job.user_prompt.ilike(f"%{escaped_search}%", escape="\\")
            # ILIKE is a case-insensitive search; the outer % characters search for
            # escaped_search anywhere inside Job.user_prompt.
            # if user saerch for gamming final shape 
            # job_conditions = [Job.user_id == current_user_id, Job.user_prompt.ilike("%gaming%", escape="\\")]
  
        )


    #* 2 aggregation pipeline for counting failed , ready and generating thumbnail scoped by search and user_id
    #* returned output :
    # (
    # 10,  # all thumbnail count
    # 6,   # ready count
    # 2,   # failed count
    # 2,   # generating count
    # )   
    filter_counts_row = (
        await session.exec(
            select(
                func.count(Thumbnails.id),
                # COUNT: counts matching rows; if 10 thumbnails exist, the result is 10.

                func.coalesce(
                    func.sum(
                        case(
                            (Thumbnails.status == ThumbnailStatus.GENERATED, 1),
                            else_=0,
                        )
                    ),
                    0,
                ),
                # COALESCE: replaces NULL with 0.
                # SUM: adds 1 for each generated thumbnail.
                # CASE: checks whether a thumbnail status is generated.

                func.coalesce(
                    func.sum(
                        case(
                            (Thumbnails.status == ThumbnailStatus.FAILED, 1),
                            else_=0,
                        )
                    ),
                    0,
                ),

                func.coalesce(
                    func.sum(
                        case(
                            (Thumbnails.status.in_(_GENERATING_DB_STATUSES), 1),
                            else_=0,
                        )
                    ),
                    0,
                ),
   
            )
            .join(Job, Thumbnails.job_id == Job.id) #* 1)  join everythumbnail to its job 
            .where(*job_conditions) #* 2) filter the jobs in db based on user_id and search quer

        ) # *3) aggregation pipelines runs on those jobs only

    ).one() #* use one() bcz in this case aggregation query only returns 1 data i.e (10,6,2,2) but it can also return multiple data i.e [(10, 6, 2, 2),.]


    filter_counts = DashboardFilterCounts(
        all=int(filter_counts_row[0] or 0),
        ready=int(filter_counts_row[1] or 0),
        failed=int(filter_counts_row[2] or 0),
        generating=int(filter_counts_row[3] or 0),
    )


    #* 3 Total generating thumbnail count across ALL user jobs for the live indicator.  not the search scoped generating
    if normalized_search:
        total_generating = int(
            (
                await session.exec(
                    select(func.count(Thumbnails.id))
                    .join(Job, Thumbnails.job_id == Job.id)
                    .where(
                        Job.user_id == curr_user.id,
                        Thumbnails.status.in_(_GENERATING_DB_STATUSES),
                    )
                )
            ).one()
            or 0
        )
    else:
        total_generating = filter_counts.generating


    #* 4. Keep Jobs that have at least one thumbnail matching the active status.
    #* Count those Jobs, calculate pagination, and return the current page.
   

    target_db_statuses = _db_statuses_for_filter(status)
    thumbnail_match_conditions = [Thumbnails.job_id == Job.id]

    if target_db_statuses is not None:
        thumbnail_match_conditions.append(Thumbnails.status.in_(target_db_statuses))

    filtered_job_conditions = [
        *job_conditions,
        exists(select(1).where(*thumbnail_match_conditions)),
      
        #* EXISTS = true when at least one thumbnail matches
        #* EXISTS = false when no thumbnail matches
    ]

     
    #* aggregation pipeline that counts only Jobs that must satisfying every filtered_job_conditions; each matching Job is counted once.
    # returned output : if 10 out 5 jobs matches the filtered_job_conditions then output (5,)
    
    total_jobs = int(
        (
            await session.exec(
                select(func.count(Job.id)).where(*filtered_job_conditions) # How many Jobs satisfy every filtered_job_conditions?
            )
        ).one()
        or 0
    )

    #* if total jobs in db that satisfy filtered_job_conditions condition are i.e 12 and page_size is 3 so, pagination will be

    total_pages = max(1, math.ceil(total_jobs / page_size)) # 12 / 3 = 4 means total pages will be 4
    safe_page = min(page, total_pages) # if user send request for page greater then total_page then safe_page = total_page else = page (requested by user)

    offset = (safe_page - 1) * page_size  # offset =  4 - 1 * 3 = 9  

    # now we only take those jobs
    # who satisfy (filtered_job_conditions)
    # the total job we took will be = page_size 
    # offsets means how many jobs we leave behind to take next jobs based on the limit
    #page_size = 3 so max 3 jobs returns
    jobs = (
        await session.exec(
            select(Job)
            .where(*filtered_job_conditions)
            .order_by(Job.created_at.desc(), Job.id.desc())
            .offset(offset)
            .limit(page_size)
        )
    ).all()


    #* 5. Batch-load all thumbnails for the paginated jobs so full per-job counts stay accurate.
    thumbnails_by_job: dict[str, list[Thumbnails]] = {}
    if jobs:
        job_ids = [job.id for job in jobs]

        # return all thumbnails matching job_ids
        all_thumbnails = (
            await session.exec(
                select(Thumbnails)
                .where(Thumbnails.job_id.in_(job_ids))
                .order_by(Thumbnails.created_at.asc(), Thumbnails.id.asc())
            )
        ).all()

        # store each thumbnail with its job id in dictionary
        for thumbnail in all_thumbnails:
            thumbnails_by_job.setdefault(thumbnail.job_id, []).append(thumbnail)


    job_items: list[DashboardJobItem] = []

    for job in jobs:
        job_thumbnails = thumbnails_by_job.get(job.id, []) 
        counts = DashboardJobCounts(total=len(job_thumbnails))

        visible_thumbnails: list[DashboardThumbnailItem] = []

        for thumbnail in job_thumbnails:
            mapped_status = _map_thumbnail_status(thumbnail.status)
            if mapped_status == DashboardThumbnailStatus.READY:
                counts.ready += 1
            elif mapped_status == DashboardThumbnailStatus.FAILED:
                counts.failed += 1
            else:
                counts.generating += 1

            # Status filtering happens inside the Job loop.
            # Counts above stay complete for every thumbnail in this Job.
            if (
                status != DashboardStatusFilter.ALL
                and mapped_status != status
            ):
                continue

            is_ready = mapped_status == DashboardThumbnailStatus.READY
            image_url = thumbnail.imageKit_url if is_ready else None
            variants = get_variants(image_url) if image_url else None

            visible_thumbnails.append(
                DashboardThumbnailItem(
                    id=thumbnail.id,
                    job_id=thumbnail.job_id,
                    style_name=thumbnail.style_name,
                    status=mapped_status,
                    imageKit_url=image_url,
                    error_message=thumbnail.error_message,
                    variants=variants,
                    created_at=thumbnail.created_at.isoformat(),
                )
            )

        job_items.append(
            DashboardJobItem(
                id=job.id,
                user_prompt=job.user_prompt,
                status=job.status,
                num_of_thumbnails=job.num_of_thumbnails,
                headshot_url=job.headshot_url,
                created_at=job.created_at.isoformat(),
                error_message=job.error_message,
                counts=counts,
                thumbnails=visible_thumbnails,
            )
        )

    pagination = DashboardPagination(
        page=safe_page,
        page_size=page_size,
        total_jobs=total_jobs,
        total_pages=total_pages,
        has_next=safe_page < total_pages,
        has_prev=safe_page > 1,
    )

    logger.info(
        "Dashboard fetched for user_id=%s search=%r status=%s page=%s/%s jobs=%s",
        curr_user.id,
        normalized_search,
        status.value,
        safe_page,
        total_pages,
        len(job_items),
    )

    return ApiResponse(
        message="Dashboard retrieved successfully.",
        data=DashboardResponse(
            jobs=job_items,
            filter_counts=filter_counts,
            total_generating=total_generating,
            pagination=pagination,
        ),
    )