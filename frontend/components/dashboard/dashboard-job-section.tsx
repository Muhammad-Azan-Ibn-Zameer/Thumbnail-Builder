"use client";

import { RotateCcw, Trash2 } from "lucide-react";
import { ThumbnailCard } from "@/components/home/thumbnail-card/thumbnail-card";
import {
  DASHBOARD_GENERATION_DURATION_MS,
  formatJobCountsSummary,
  formatRelativeTime,
  formatStyleName,
  getJobCounts,
  isThumbnailSelectable,
  truncatePrompt,
} from "@/lib/dashboard/dashboard-mock-data";
import type { DashboardJobSectionProps } from "@/types/props";
import styles from "./dashboard.module.css";

export function DashboardJobSection({
  job,
  visibleThumbnails,
  selectedIds,
  now,
  onToggleSelect,
  onPreview,
  onRetrySingle,
  onDeleteSingle,
  onRetryAll,
  onDeleteJob,
}: DashboardJobSectionProps) {
  const counts = getJobCounts(job);
  const hasGenerating = counts.generating > 0;
  const canRetryAll = !hasGenerating && counts.failed > 0;
  const canDeleteJob = !hasGenerating;

  const statusSummary = formatJobCountsSummary(counts);
  const relativeTime = formatRelativeTime(job.created_at, now);

  return (
    <section className={styles.jobSection} aria-label={job.user_prompt}>
      <div className={styles.jobHeader}>
        <div className={styles.jobIdentity}>
          <img
            src={job.headshot_url}
            alt="Job headshot"
            className={styles.jobAvatar}
          />
          <div className={styles.jobMeta}>
            <h2 title={job.user_prompt}>{truncatePrompt(job.user_prompt, 72)}</h2>
            <p className={`${styles.jobSubtitle} font-mono`}>
              <span>{relativeTime}</span>
              {statusSummary && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{statusSummary}</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className={styles.jobActions}>
          <button
            type="button"
            className={styles.actionButton}
            disabled={!canRetryAll}
            onClick={() => onRetryAll(job.id)}
          >
            <RotateCcw aria-hidden="true" />
            Retry all
          </button>
          <button
            type="button"
            className={`${styles.actionButton} ${styles.dangerButton}`}
            disabled={!canDeleteJob}
            onClick={() => onDeleteJob(job.id)}
          >
            <Trash2 aria-hidden="true" />
            Delete job
          </button>
        </div>
      </div>

      <div className={styles.cardGrid}>
        {visibleThumbnails.map((thumbnail) => {
          const selectable = isThumbnailSelectable(thumbnail);
          const cardState =
            thumbnail.status === "generating" ? "loading" : thumbnail.status;

          return (
            <ThumbnailCard
              key={thumbnail.id}
              thumbnail={thumbnail}
              state={cardState}
              title={formatStyleName(thumbnail.style_name)}
              startedAt={thumbnail.started_at}
              duration={thumbnail.duration_ms ?? DASHBOARD_GENERATION_DURATION_MS}
              selectable={selectable}
              isSelected={selectedIds.has(thumbnail.id)}
              onToggleSelect={
                selectable ? () => onToggleSelect(thumbnail.id) : undefined
              }
              onPreview={thumbnail.status === "ready" ? onPreview : undefined}
              onRetry={
                thumbnail.status === "failed"
                  ? () => onRetrySingle(job.id, thumbnail.id)
                  : undefined
              }
              onDelete={
                selectable
                  ? () => onDeleteSingle(job.id, thumbnail.id)
                  : undefined
              }
            />
          );
        })}
      </div>
    </section>
  );
}
