import type { StyleId, ThumbnailResultsProps } from "@/types/props";
import { RotateCcw, Trash2, AlertCircle } from "lucide-react";
import styles from "./thumbnail-results.module.css";
import {  ThumbnailResponse} from "@/types/thumbnails";
import { getThumbnailProgressStart, parseUtcTimestamp } from "@/lib/thumbnail-progress"
import { ThumbnailCard } from "../thumbnail-card/thumbnail-card";
export default function ThumbnailResults({
  data,
  isGenerating,
  isRetryingAll = false,
  isDeleting = false,
  resultStyles,
  generationStartedAt,
  errors,
  retryingThumbnails = {},
  cooldown,
  actions,
}: ThumbnailResultsProps) {
  const disableAllMenus = isDeleting || isRetryingAll;
 
  
  const readythumbnails :  ThumbnailResponse[]  = data?.ready || [];                                                
  const failedThumbnails :  ThumbnailResponse[] = data?.failed || [];  
  const stylesToRender = resultStyles.length > 0 ? resultStyles : data?.thumbnails.map((t : ThumbnailResponse) => t.style_name as StyleId); 
  const jobError = data?.error_message || "";
  
  const showResults =
    isGenerating ||
    readythumbnails.length > 0 ||
    failedThumbnails.length > 0 ||
    Boolean(jobError || errors.generation || errors.retry);

  return (
    <>
      {showResults && (
        <section
          className={styles.resultsPanel}
          aria-live="polite"
          aria-label="Generated thumbnails"
        >
          <div className={styles.resultsHeading}>
            <div>
              <p className="eyebrow font-mono">YOUR CREATIONS</p>
              < h2>
                {isGenerating
                  ? "Your thumbnails are taking shape"
                  : "Your thumbnails"}
              </h2>
            </div>
            <div className={styles.resultsHeadingActions}>
              
              {/* retry all failed thumbnails */}
              {failedThumbnails.length > 0 && actions.onRetryAll && !isGenerating && (
                <button
                  type="button"
                  className={`${styles.retryAllButton} font-mono`}
                  onClick={actions.onRetryAll}
                  disabled={isDeleting || cooldown.cooldowns.retryAll.isActive}
                >
                  <RotateCcw aria-hidden="true" />
                  Retry all
                </button>
              )}

              {/* delete all */}
              {Boolean(data?.thumbnails && data.thumbnails.length > 0) && actions.onDeleteAll && !isGenerating && (
                <button
                  type="button"
                  className={`${styles.deleteAllButton} font-mono`}
                  onClick={actions.onDeleteAll}
                  disabled={isDeleting || cooldown.cooldowns.deleteAll.isActive}
                  title="Delete all thumbnails"
                >
                  <Trash2 aria-hidden="true" />
                  {isDeleting ? "Deleting..." : "Delete all"}
                </button>
              )}


              {isGenerating && (
                <span className={`${styles.liveStatus} font-mono`}>
                  <span /> Generating
                </span>
              )}
            </div>
          </div>

          {/* Unified Grid: Loops over selectedStyles so each slot stays in place */}
          <div className={styles.thumbnailGrid}>

            {stylesToRender?.map((styleId : StyleId) => {
              const friendlyStyleName = styleId?.replace(/_/g, " ");
              const thumbnail = data?.thumbnails.find((item) => item.style_name === styleId);

              // 1. Success State
              const ready = readythumbnails.find((t) => t.style_name === styleId);
              if (ready) {
                return (
                  <ThumbnailCard key={styleId} thumbnail={ready} state="ready" title={friendlyStyleName}
                    isDeleting={isDeleting} menuDisabled={disableAllMenus} deleteDisabled={cooldown.cooldowns.deleteSingle.isActive}
                    onDelete={actions.onDelete ? () => actions.onDelete?.(ready.id, styleId) : undefined} />
                );
              }
              
              //* only for retry and retry all
              //* if there are thumbnails in the local state show immediate skeleton for them
              //* and skip failed thumbnail UI for them
              const retryStartedAt = thumbnail ? retryingThumbnails[thumbnail.id] : undefined;
              if (retryStartedAt !== undefined) {
                return <ThumbnailCard key={styleId} state="loading" title={friendlyStyleName} startedAt={retryStartedAt} />;
              }


              // 2. Failed State: Shows Error Card with Retry and Dismiss (Delete)
              const failed = failedThumbnails.find((f) => f.style_name === styleId);
              if (failed) {
                return <ThumbnailCard key={styleId} thumbnail={failed} state="failed" title={friendlyStyleName}
                  isDeleting={isDeleting} menuDisabled={disableAllMenus} deleteDisabled={cooldown.cooldowns.deleteSingle.isActive}
                  retryDisabled={cooldown.cooldowns.retrySingle.isActive}
                  onDelete={actions.onDelete ? () => actions.onDelete?.(failed.id, styleId) : undefined}
                  onRetry={actions.onRetry ? () => actions.onRetry?.(styleId) : undefined} />;
              }
              
              // 3. Generating State: Show Skeleton
              //* During initial generation, isGenerating keeps the slots visible. During concurrent retries,a thumbnail whose cached 
              //* status is still "generating" keeps its own skeleton visible even after another retry sets the shared flag to false.
              // && !generatingThumbnails
              if (!isGenerating ) return null;
              //  || generatingThumbnails

             
              //* on refresh or on component render this thumbnail skeleton will rendered for the generation thumbnails 
              //* ans for each thumbnail we get its progressStart time from the session storage which help use to calculate
              //* its current progress
              //* 
              //? #? Keep key=styleId so arriving thumbnail data updates the existing skeleton in-place instead of remounting at 0%.
              return <ThumbnailCard key={styleId} state="loading" title={friendlyStyleName}
                startedAt={thumbnail
                  ? getThumbnailProgressStart(thumbnail.job_id, thumbnail.id) ?? parseUtcTimestamp(thumbnail.created_at)
                  : (generationStartedAt ?? Date.now())} />;
            })}


          </div>

          {/* The backend job error, generation/connection errors, and retry errors have separate sources. */}
          {/* Keep the slot height reserved so the results panel does not jump while generating or retrying. */}
          <div className={styles.resultErrorSlot}>
            {jobError && !isGenerating && (
              <div className={`${styles.resultError} font-mono font-bold`} role="alert">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{jobError}</span>
              </div>
            )}

            {errors.generation && (
              <div className={`${styles.resultError} font-mono font-bold`} role="alert">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{errors.generation}</span>
              </div>
            )}

            {errors.retry && (
              <div className={`${styles.resultError} font-mono font-bold`} role="alert">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{errors.retry}</span>
              </div>
            )}
          </div>


        </section>
      )}

      <p className={`${styles.footerNote} font-mono`}>
        <span>✦</span>  <span className="font-mono">Your ideas, amplified</span>
      </p>
    </>
  );
}



