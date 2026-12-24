from pydantic import BaseModel
from typing import Optional
from enum import Enum 

class UploadHeadshotResponse(BaseModel):
    headshot_url: str
    message: Optional[str] = "Headshot uploaded successfully."


class UploadThumbnailRequest(BaseModel):
   styles : list[str]
   user_prompt  : str
   headshot_url : str
   num_of_thumbnails : int 

class UploadThumbnailResponse(BaseModel):
    job_id: str

class ThumbnailResponse(BaseModel):
    id: str
    job_id: str
    style_name: Optional[str]
    status: str
    imageKit_url: str = None
    error_message: Optional[str] = None
    variants: Optional[dict] = None
    position: int
    generation_started_at: str
    created_at: str

class JobResponse(BaseModel):
    id: str
    user_prompt: str
    status: str
    num_of_thumbnails: int
    headshot_url: str
    created_at: str
    error_message: Optional[str] = None
    thumbnails: list[ThumbnailResponse] = []


class RetryThumbnailResponse(BaseModel):
    thumbnail_id : str
    job_id : str
    status : str

class ThumbnailDeleteRequest(BaseModel):
    thumbnail_ids: list[str]

class ThumbnailDeleteResponse(BaseModel):
    thumbnail_id : str
    message : str



class SSE_Events(str, Enum):
    THUMBNAIL_READY = "thumbnail_ready"
    THUMBNAIL_FAILED = "thumbnail_failed"
    JOB_COMPLETE = "job_completed"
    FAILED = "failed"
