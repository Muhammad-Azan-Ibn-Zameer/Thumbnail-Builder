from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field


class DashboardStatusFilter(str, Enum):
    ALL = "all"
    READY = "ready"
    FAILED = "failed"
    GENERATING = "generating"


class DashboardThumbnailStatus(str, Enum):
    READY = "ready"
    FAILED = "failed"
    GENERATING = "generating"


class DashboardFilterCounts(BaseModel):
    all: int = 0
    ready: int = 0
    failed: int = 0
    generating: int = 0


class DashboardJobCounts(BaseModel):
    ready: int = 0
    failed: int = 0
    generating: int = 0
    total: int = 0


class DashboardThumbnailItem(BaseModel):
    id: str
    job_id: str
    style_name: Optional[str] = None
    status: DashboardThumbnailStatus = Field(
        description="Normalized status for the dashboard UI: ready, failed, or generating."
    )
    imageKit_url: Optional[str] = None
    error_message: Optional[str] = None
    variants: Optional[dict[str, str]] = None
    created_at: str


class DashboardJobItem(BaseModel):
    id: str
    user_prompt: str
    status: str
    num_of_thumbnails: int
    headshot_url: str
    created_at: str
    error_message: Optional[str] = None
    counts: DashboardJobCounts = Field(
        description="Full thumbnail status counts for this job across all statuses (ignores active status filter)."
    )
    thumbnails: list[DashboardThumbnailItem] = Field(
        default_factory=list,
        description="Thumbnails in this job matching the active status filter.",
    )


class DashboardPagination(BaseModel):
    page: int
    page_size: int
    total_jobs: int
    total_pages: int
    has_next: bool
    has_prev: bool


class DashboardResponse(BaseModel):
    jobs: list[DashboardJobItem]
    filter_counts: DashboardFilterCounts = Field(
        description="Thumbnail counts across all jobs matching the current search (ignores active status filter and pagination)."
    )
    total_generating: int = Field(
        description="Total generating/pending thumbnails across all of the user's jobs (for the live indicator)."
    )
    pagination: DashboardPagination
