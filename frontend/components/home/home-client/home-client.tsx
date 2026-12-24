"use client";

import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import type { RootState } from "@/redux/store/store";
import { getActiveJob } from "@/lib/thumbnails";
import ThumbnailBuilder from "../thumbnail-builder/thumbnail-builder";
import ThumbnailResults from "../thumbnail-results/thumbnail-results";
import type { StyleId } from "@/types/props";
import  {useRetryFailedThumbnail , useRetryAllFailedThumbnails , useDeleteThumbnail, useDeleteAllThumbnails} from '@/hooks/use-thumbnail'
import { useJobThumbnails } from "@/hooks/use-thumbnail";
import { useQueryClient } from "@tanstack/react-query";
import { startThumbnailJobStream } from '@/lib/thumbnail-job-stream'
import { RateLimitError } from "@/lib/rateLimit";

import type { ThumbnailCooldownKey, ThumbnailRateLimitErrors } from "@/types/props";
import { useThumbnailCooldowns } from "@/hooks/use-thumbnail-cooldowns";
import ThumbnailDeleteDialog from "../thumbnail-delete-dialog/thumbnail-delete-dialog";
import { clearJobThumbnailProgress, clearThumbnailProgressStart, setThumbnailProgressStarts } from "@/lib/thumbnail-progress";
import type { RetryThumbnailResponse, JobResponse } from "@/types/job";
import {PendingDelete} from '@/types/stateTypes'
import GlobalLoader from "@/components/ui/global-loader";

/**
 * HomeClient component - Main client-side component for thumbnail generation workflow
 * Handles state management for thumbnail generation, deletion, and retry operations
 */
export default function HomeClient() {

  const queryClient = useQueryClient()
  const streamRef = useRef<{ jobId: string; source: EventSource } | null>(null);
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const hasCheckedActiveJobRef = useRef(false);
  const activeRecoveryAbortRef = useRef<AbortController | null>(null);

  //* local states
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStartedAt, setGenerationStartedAt] = useState<number | null>(null);
  const [resultStyles, setResultStyles] = useState<StyleId[]>([]);
  const [jobId, setJobId] = useState<string | null>(() => typeof window !== "undefined" ? sessionStorage.getItem("jobId")  : null );


  const [generationError, setGenerationError] = useState<string>('')
  const [loading , setLoading] = useState(false)

  const [retryError, setRetryError] = useState("");
  const [retryingThumbnails, setRetryingThumbnails] = useState<Record<string, number>>({});
  const [retryAllIds, setRetryAllIds] = useState<string[]>([]);

  const [isDeleting, setIsDeleting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [deleteError, setDeleteError] = useState("");

  const [activeJobLoader , setActiveJobLoade] = useState<boolean>(false)


  //* rate limiter setup for thumbnail result components (delete , edit , etc buttons)
  const [rateLimitErrors, setRateLimitErrors] = useState<ThumbnailRateLimitErrors>({});
  const { cooldowns,  showMessage : showCooldownMessage, secondsRemaining : cooldownSecondsRemaining } = useThumbnailCooldowns(rateLimitErrors);

  function clearRateLimitError(key: ThumbnailCooldownKey) {
    setRateLimitErrors((current) => ({ ...current, [key]: undefined }));
  }

  function captureRateLimit(error: unknown, key: ThumbnailCooldownKey): boolean {
    if (!(error instanceof RateLimitError)) return false;

    setRateLimitErrors((current) => ({ ...current, [key]: error }));
    void queryClient.invalidateQueries({ queryKey: ["cooldown"] });
    return true;
  }


  //* Ten stack query hooks

  const {data , isError, error , isLoading} = useJobThumbnails(jobId ?? "" , isGenerating)


  const hasPendingThumbnails = Boolean(data?.thumbnails.some(
    (thumbnail) => thumbnail.status === "pending" || thumbnail.status === "generating",
  ));
  const isRetryingAll = retryAllIds.some((id) => {
    if (retryingThumbnails[id] !== undefined) return true;
    const thumbnail = data?.thumbnails.find((item) => item.id === id);
    return thumbnail?.status === "pending" || thumbnail?.status === "generating";
  });
  
  const isTerminalJob = data?.status === "completed" || data?.status === "failed";
  const isJobInProgress = isGenerating || hasPendingThumbnails || Object.keys(retryingThumbnails).length > 0;

  const {mutateAsync : retryFailedThumbnailsAsync} = useRetryFailedThumbnail()
  const {mutateAsync : retryAllFailedThumbnailsAsync} = useRetryAllFailedThumbnails()

  const { mutateAsync : deleteThumbnailsAsync} = useDeleteThumbnail()
  const { mutateAsync : deleteAllThumbnailsAsync} = useDeleteAllThumbnails()



  // Handle 404 or query errors from invalid jobId
  useEffect(() => {
    if (isError && error) {
      console.error("Failed to load job:", error.message);
      setGenerationError(error.message);
      sessionStorage.removeItem("jobId");
      setJobId(null);
    }
  }, [isError, error]);


  //? MAIN FUNCTION
  // Own the job's single SSE stream here so create, retry, and refresh all use
  // the same subscription. Keep it open after the last thumbnail event so the
  // following job-complete event can update the job status in the cache.

  useEffect(() => {
    if (streamRef.current && streamRef.current.jobId !== jobId) {
      streamRef.current.source.close();
      streamRef.current = null;
    }

    if (!jobId || !data) return;


    //* when all thumbnails generation is complete this if runs and close SSE connection
    if (isTerminalJob) {
      if (streamRef.current?.jobId === jobId) {
        streamRef.current.source.close();
        streamRef.current = null;
      }
      return;
    }

    if (!hasPendingThumbnails || streamRef.current?.jobId === jobId) return;

    //* all above if condition are there to prevent the stream from being opened multiple times

    const source = startThumbnailJobStream({
      jobId,
      queryClient,
      onComplete: () => {
        if (streamRef.current?.source === source) {
          streamRef.current = null;
        }
        setGenerationStartedAt(null);
        setIsGenerating(false);
        setLoading(false);
      },
      onFailed: (streamError) => {
        if (streamRef.current?.source === source) {
          streamRef.current = null;
        }
        setGenerationStartedAt(null);
        setGenerationError(streamError.error);
        setIsGenerating(false);
        setLoading(false);
      },
      onError: (streamError) => {
        if (streamRef.current?.source === source) {
          streamRef.current = null;
        }
        setGenerationStartedAt(null);
        setGenerationError(streamError.error);
        setIsGenerating(false);
        setLoading(false);
      },
    });

    streamRef.current = { jobId, source };
  }, [jobId, data, hasPendingThumbnails, isTerminalJob, queryClient]);

  // Close the connection if this page is removed while the job is still active.
  useEffect(() => () => {
    streamRef.current?.source.close();
    streamRef.current = null;
  }, []);


  //? Recover an in-flight backend job on mount when a refresh clears memory before sessionStorage stores jobId.
  useEffect(() => {
    console.log({
  isAuthenticated,
  jobId,
  isGenerating,
  hasChecked: hasCheckedActiveJobRef.current,
});
    if (!isAuthenticated || jobId || isGenerating || hasCheckedActiveJobRef.current) {
      console.log("if conditions runs so Get Active Job function will run")
      return;
    }
    console.log("USE EFFECT RUNS To Get Active Jobs")
    const controller = new AbortController();
    activeRecoveryAbortRef.current = controller;

    void (async () => {
      try {
        // setIsGenerating(true)
        setActiveJobLoade(true)
        //* why we pass signal see in cleanup function
        const activeJob = await getActiveJob(controller.signal);
        console.log("Active Jobs" , activeJob)
        if (controller.signal.aborted || !activeJob) return;

        
      const createdJobId = activeJob.id;
        queryClient.setQueryData(["thumbnails", createdJobId], activeJob);
        sessionStorage.setItem("jobId", createdJobId);
        setJobId(createdJobId);



      } catch (err: unknown) {
        if (controller.signal.aborted || (err instanceof Error && err.name === "AbortError")) {
           console.log("Failed to recover active job:", err);
        }
        //? Best-effort recovery: keep mount non-blocking if checking active jobs fails.
        console.log("Failed to recover active job:", err);
        
      } finally {
        //? Mark recovery complete only when not aborted (allows StrictMode remounts to complete).
        const isCurrentRecovery = activeRecoveryAbortRef.current

        if (!controller.signal.aborted && isCurrentRecovery) {
          hasCheckedActiveJobRef.current = true;
        }
        if (isCurrentRecovery === controller) {
          activeRecoveryAbortRef.current = null;
           setActiveJobLoade(false)
        }

        
      }
    })();

    return () => {
      console.log("cleanup function runs")
    //* 1. aborted (boolean) — starts as false, and flips to true the instant controller.abort() is called.
    //* so when user leave this page the cleanup function calls controller.abort() which filps the aborted boolean
    //* to True so during this if a controller.abort() fires while the HTTP request is still in flight, the browser immediately
    //* cancels the request and rejects the fetch() promise with an AbortError.


    //* 2 Separating controller from controller.signal,  means the API which have this signal can listen for the cancellations
    //* while the useEffect above holds controller and decides when to call .abort()
      controller.abort(); 
      if (activeRecoveryAbortRef.current === controller) {
        activeRecoveryAbortRef.current = null;
      }
    };
  }, [isAuthenticated, jobId, isGenerating, queryClient]);


  // jo fetcher on refresh 
  function handleJobStarted(styles: StyleId[], startedAt = Date.now()) {
    //? Cancel any in-flight mount recovery so it cannot overwrite a newly started generation.
    activeRecoveryAbortRef.current?.abort();
    hasCheckedActiveJobRef.current = true;


    setGenerationStartedAt(startedAt);
    setIsGenerating(true);
    setLoading(true)
    setResultStyles(styles);
    setRetryAllIds([]);
    setGenerationError("");
    sessionStorage.removeItem("jobId");
    setJobId(null)
  }

  function handleJobCreated(createdJobId: string) {
    setGenerationStartedAt(null);
    sessionStorage.setItem("jobId", createdJobId);
    setJobId(createdJobId);
  }

  function handleGenerationError(errorMessage: string) {
    setGenerationStartedAt(null);
    setGenerationError(errorMessage);
    setIsGenerating(false);
    setLoading(false)
  }


  //* delete handlers
  function handleDelete(thumbnailId: string, styleId?: string): void {
    const target = data?.thumbnails.find((item) => item.id === thumbnailId);
    const isTargetBusy =
      retryingThumbnails[thumbnailId] !== undefined ||
      target?.status === "pending" ||
      target?.status === "generating";
    if (!thumbnailId || !jobId || isRetryingAll || isTargetBusy || isDeleting || cooldowns.deleteSingle.isActive) return;
    setDeleteError("");
    setPendingDelete({ kind: "single", thumbnailId, styleId, styleName: styleId });
  }

  function handleDeleteAll(): void {
    if (!jobId || !data?.thumbnails?.length || isJobInProgress || isDeleting || cooldowns.deleteAll.isActive) return;

    const thumbnailIds = data.thumbnails.map((t) => t.id);
    if (thumbnailIds.length === 0) return;

    setDeleteError("");
    setPendingDelete({ kind: "all", thumbnailIds });
  }

  async function confirmDelete(): Promise<void> {
    const cooldownKey = pendingDelete?.kind === "all" ? "deleteAll" : "deleteSingle";
    if (!pendingDelete || !jobId || isDeleting || cooldowns[cooldownKey].isActive) return;

    setIsDeleting(true);
    setDeleteError("");
    clearRateLimitError(cooldownKey);

    try {
      if (pendingDelete.kind === "single") {
        await deleteThumbnailsAsync(pendingDelete.thumbnailId);
        clearThumbnailProgressStart(jobId, pendingDelete.thumbnailId);

        queryClient.setQueryData(["thumbnails", jobId], (old: any) => {
          if (!old) return old;
          return {
            ...old,
            thumbnails: (old.thumbnails || []).filter(
              (thumbnail: any) => thumbnail.id !== pendingDelete.thumbnailId,
            ),
          };
        });

        if (pendingDelete.styleId) {
          setResultStyles((current) =>
            current.filter((style) => style !== pendingDelete.styleId),
          );
        }

        const current = queryClient.getQueryData<any>(["thumbnails", jobId]);
        if (!current?.thumbnails?.length) {
          sessionStorage.removeItem("jobId");
          setJobId(null);
          setResultStyles([]);
        }


      } else {

        await deleteAllThumbnailsAsync(pendingDelete.thumbnailIds);
        clearJobThumbnailProgress(jobId);
        queryClient.removeQueries({ queryKey: ["thumbnails", jobId] });
        sessionStorage.removeItem("jobId");
        setJobId(null);
        setResultStyles([]);
      }

      setPendingDelete(null);
    } catch (error) {
      captureRateLimit(error, cooldownKey);
      setDeleteError(error instanceof Error ? error.message : "Delete failed");
    } finally {
      setIsDeleting(false);
    }
  }


//* retry handlers
// Retry navigation race (single and Retry All): the temporary shimmer state lives
// in this component. If the user navigates away while the retry request is in
// flight, that local state is lost. On return, the thumbnail can briefly render
// as failed until the retry request succeeds and the shared query cache updates
// it to pending/generating.

// if user refesh while retry and retryAll request in flight then 
// useJobThumbnails  get called and recover all the thumbnails
// plus the once retry or retryAll route mark as pending
async function handleRetry(styleId: string) :  Promise<void>  {
      const failed = data?.failed?.find((t) => t.style_name === styleId);
      if (!failed || !jobId || cooldowns.retrySingle.isActive || retryingThumbnails[failed.id] !== undefined) return;

      // Remember when this retry starts so its progress can continue from the same time.
      const startedAt = Date.now();
      setRetryError("");
      if (!isRetryingAll) setRetryAllIds([]);

      // Show the shimmer immediately while we wait for the retry API response.
      setRetryingThumbnails((current) => ({ ...current, [failed.id]: startedAt }));

      try {
        clearRateLimitError("retrySingle");
        setGenerationError("");

        //? Attach a fresh per-click Idempotency-Key so retries or 401 refresh replays do not duplicate tasks.
        const idempotencyKey = crypto.randomUUID();
        const response = await retryFailedThumbnailsAsync({
          thumbnailId: failed.id,
          idempotencyKey,
        });
        const acceptedIds = [response.thumbnail_id];
        console.log("Accepted ids come back", response)
        // The API accepted the retry. Save its start time to localstorage so a page refresh can resume the percentage.
        setThumbnailProgressStarts(jobId, Object.fromEntries(acceptedIds.map((id) => [id, startedAt])));

        // The backend stores `pending` first; show it as `generating` in the frontend.
        queryClient.setQueryData<JobResponse>(["thumbnails", jobId], (old) => old && ({
          ...old,
          status: "processing",
          error_message: null,
          thumbnails: old.thumbnails.map((thumbnail) => acceptedIds.includes(thumbnail.id)
            ? { ...thumbnail, status: "generating", error_message: undefined }
            : thumbnail),
        }));


        //* updating ten stack query catch will change the data which trigger the above useEffect in which the 
       //* startThumbnailJobStream get called and stream all all the pending / generating thumbnails
      //? useEffect in which the  startThumbnailJobStream  function is defined get called her


        // The cache now keeps the shimmer visible, so remove the temporary local retry entry.
        setRetryingThumbnails((current) => {
          const next = { ...current };
          delete next[failed.id];
          return next;
        });

      } catch (error) {
        // The cache is unchanged, so removing the local entry shows the failed card again.
        setRetryingThumbnails((current) => {
          const next = { ...current };
          delete next[failed.id];
          return next;
        });

        if (!captureRateLimit(error, "retrySingle")) {
          setRetryError(error instanceof Error ? error.message : "Retry failed");
        }
      }
    }


async function handleRetryAll() : Promise<void> {
    const failed = data?.failed
    if(!failed || !(failed.length > 0) || !jobId || isJobInProgress || cooldowns.retryAll.isActive ){
      return
    }


    // Show the shimmer immediately for every failed thumbnail and give them a shared click time.
    const startedAt = Date.now();
    const retryingIds = failed.map((thumbnail) => thumbnail.id);

    setRetryError("");
    setRetryAllIds(retryingIds);
    setRetryingThumbnails((current) => ({
      ...current,
      ...Object.fromEntries(retryingIds.map((id) => [id, startedAt])),
    }));


    try {

    clearRateLimitError("retryAll");
    setGenerationError("");

    //? Attach a fresh per-click Idempotency-Key so batch retries do not queue duplicate tasks.
    const idempotencyKey = crypto.randomUUID();
    const response = await retryAllFailedThumbnailsAsync({
      jobId,
      idempotencyKey,
    })
    const acceptedIds = response.map((item: RetryThumbnailResponse) => item.thumbnail_id);
    console.log("Accepted ids come back", response)

    // Save the click time only for thumbnails the backend accepted, so their percentages continue smoothly.
    // when thumbnail are generating we are showing  generation percentage one it thats why we store
    // each thumbnail with its start time to calculate the exact percentage on when component is re-rendered
    setThumbnailProgressStarts(jobId, Object.fromEntries(acceptedIds.map((id) => [id, startedAt])));

    // The backend accepted these retries: show them as generating and mark the job as processing.
    queryClient.setQueryData<JobResponse>(["thumbnails", jobId], (old) => old && ({
      ...old,
      status: "processing",
      error_message: null,
      thumbnails: old.thumbnails.map((thumbnail) => acceptedIds.includes(thumbnail.id)
        ? { ...thumbnail, status: "generating", error_message: undefined }
        : thumbnail),
    }));

    //* updating ten stack query catch will change the data which trigger the above useEffect in which the 
    //* startThumbnailJobStream get called and stream all all the pending / generating thumbnails
    //? useEffect in which the  startThumbnailJobStream  function is defined get called her

    // The cache now owns their generating state, so remove the temporary shimmer entries.
    setRetryingThumbnails((current) => {
      const next = { ...current };
      retryingIds.forEach((id) => delete next[id]);
      return next;
    });
    } catch (error) {

       setRetryAllIds([]);
       setRetryingThumbnails((current) => {
         const next = { ...current };
         retryingIds.forEach((id) => delete next[id]);
         return next;
       });

       if (!captureRateLimit(error, "retryAll")) {
        setRetryError(error instanceof Error ? error.message : "Retry failed")
       }
    }


}




  return (
    <main>
       
      <ThumbnailBuilder
        data={data}
        onJobStarted={handleJobStarted}
        onJobCreated={handleJobCreated}
        onGenerationError={handleGenerationError}
        isGenerating={isJobInProgress}
        isLoading={loading}

      />

      {/* Bottom Results Component (Appears when generating or when thumbnails exist) */}
      <ThumbnailResults
        data={data}
        isGenerating={isJobInProgress}
        isRetryingAll={isRetryingAll}
        isDeleting={isDeleting}
        
        resultStyles={resultStyles}
        generationStartedAt={generationStartedAt}
        retryingThumbnails={retryingThumbnails}
        errors={{ generation: generationError, retry: retryError }}
        cooldown={{ cooldowns, showMessage: showCooldownMessage, secondsRemaining: cooldownSecondsRemaining }}
        actions={{ onDelete: handleDelete, onDeleteAll: handleDeleteAll, onRetry: handleRetry, onRetryAll: handleRetryAll }}
      />

      <ThumbnailDeleteDialog
        open={pendingDelete !== null}
        target={pendingDelete}
        isPending={isDeleting}
        isCooldownActive={pendingDelete?.kind === "all"
          ? cooldowns.deleteAll.isActive
          : cooldowns.deleteSingle.isActive}
        error={deleteError}

        onOpenChange={(open) => {
          if (!open && !isDeleting) {
            setPendingDelete(null);
            setDeleteError("");
          }
        }}
        onConfirm={() => void confirmDelete()}
      />



      {(isLoading || activeJobLoader) && <GlobalLoader />}

  
    </main>





  );
}





//         // SSE updates the cache when this thumbnail finishes or fails.
//         startThumbnailJobStream({
//           jobId,
//           queryClient,
//           onComplete: () => handleGenerationFinished(),
//           onFailed: (err) => handleGenerationError(err.error),
//           onError: (err) => handleGenerationError(err.error),
//         });



// Start click
//   → onJobStarted(styles): show generation UI
//   → create job request
//   → cache initial job data
//   → onJobCreated(jobId): select that job store in session storage
//   → effect sees the cache data it get trigger and call the stream job function
  
