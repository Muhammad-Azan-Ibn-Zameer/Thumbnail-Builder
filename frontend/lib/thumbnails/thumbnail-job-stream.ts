import {
  FailedPayload,
  JobCompletedPayload,
  ThumbnailFailedPayload,
  ThumbnailReadyPayload,
} from "@/types/thumbnails";
import { QueryClient } from "@tanstack/react-query";
import { subscribeToJobStatus } from "./thumbnails";
import type { JobResponse } from "@/types/job";
import { clearThumbnailProgressStart } from "./thumbnail-progress";

export function startThumbnailJobStream({
  jobId,
  queryClient,
  onComplete,
  onFailed,
  onError,
}: {
  jobId: string;
  queryClient: QueryClient;
  onComplete?: (data: JobCompletedPayload) => void;
  onFailed?: (error: FailedPayload) => void;
  onError?: (error: FailedPayload) => void;
}) {
  return subscribeToJobStatus(jobId, {
    onThumbnailReady : (data: ThumbnailReadyPayload) => {
      updateThumbnailInCache(queryClient, jobId, data);
    },

    onThumbnailFailed: (data: ThumbnailFailedPayload) => {
      updateThumbnailInCache(queryClient, jobId, data);
    },

    onJobComplete: (data: JobCompletedPayload) => {
      queryClient.setQueryData<JobResponse>(["thumbnails", jobId], (old) => {
        if (!old) return old;
        //* when we receive the last response from the SSE API we update the cache data
        //* to include the job details for that thumbnails data
        return {
          ...old,
          status: data.status,
          error_message: data.job_error || null,
        };
      });
      onComplete?.(data);
    },


    onFailed: (error: FailedPayload) => {
      onFailed?.(error);
    },

    onError: (error: FailedPayload) => {
      onError?.(error);
    },
  });
}



function updateThumbnailInCache(
  queryClient: QueryClient,
  jobId: string,
  data: ThumbnailReadyPayload | ThumbnailFailedPayload,
) {
  clearThumbnailProgressStart(jobId, data.id);
  queryClient.setQueryData<JobResponse>(["thumbnails", jobId], (old) => {
    // The create response or job query seeds the complete job before the stream starts.
    if (!old) return old;

    const updatedThumbnails = old.thumbnails.map((thumbnail) =>
      thumbnail.id === data.id ? { ...thumbnail, ...data, job_id: jobId } : thumbnail,
    );

    return {
      ...old,
      thumbnails: updatedThumbnails,
    };
    
  });
}


//* how data stored in cache intially when arvied from the SSE direct connection vs 



//* initially we are using this apporach which is repeatative if we call any new API

//    subscribeToJobStatus(jobResult.job_id, {

//         //* when ever SSE API fucntion call any of these function we add its data into cache

//         onThumbnailReady : (data : ThumbnailReadyPayload) => {
//            queryClient.setQueryData( // change cache data trigger due to which where this data is being used react re-renders that comp
//             ['thumbnails' , jobResult.job_id],
//             (old:any) =>({
//               ...old,
//               thumbnails: [
//           ...(old?.thumbnails || []).filter((t: any) => t.id !== data.id),
//             data   // ← { id, style_name, status: "completed", imageKit_url, variants }
//             ]
//             })
//            )
//         },

//         onThumbnailFailed:  (data :  ThumbnailFailedPayload) => {
//            queryClient.setQueryData(
//             ['thumbnails' , jobResult.job_id],
//             (old:any) =>({
//               ...old,
//                thumbnails: [
//            ...(old?.thumbnails || []).filter((t: any) => t.id !== data.id),
//                data   // ← { id, style_name, status: "failed", error_message }
//             ]
//             })
//            )
//         },

//         onJobComplete: (data) => {
//         if (data.status === "failed") {
//           onFailedOrSucess(data.error_message || "All thumbnails failed");
//         } else {
//           onFailedOrSucess();
//       }
//         },

//         onFailed : (error : FailedPayload) =>{
//            onFailedOrSucess(error.error) // set is generating to false
//         },

//         onError : (error : FailedPayload) => onFailedOrSucess(error.error)
//       });
//     } catch (err: unknown) {
