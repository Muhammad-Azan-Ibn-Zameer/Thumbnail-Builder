"use client";

import { Skeleton } from "@/components/ui/skeleton";
import type { DashboardSkeletonProps } from "@/types/props";
import styles from "./dashboard.module.css";

export function DashboardSkeleton({
  jobCount = 2,
  cardsPerJob = 3,
}: DashboardSkeletonProps) {
  return (
    <div
      className={styles.skeletonList}
      role="status"
      aria-live="polite"
      aria-label="Loading thumbnail jobs"
    >
      {Array.from({ length: jobCount }).map((_, jobIndex) => (
        <section key={jobIndex} className={styles.jobSection}>
          <div className={styles.jobHeader}>
            <div className={styles.jobIdentity}>
              <Skeleton className="size-11 shrink-0 rounded-full bg-[#242220]" />
              <div className={styles.skeletonHeadingCopy}>
                <Skeleton className="h-5 w-64 max-w-full rounded-md bg-[#242220]" />
                <Skeleton className="h-3.5 w-44 max-w-full rounded-md bg-[#1d1b19]" />
              </div>
            </div>
            <div className={styles.jobActions}>
              <Skeleton className="h-9 w-24 rounded-lg bg-[#242220]" />
              <Skeleton className="h-9 w-28 rounded-lg bg-[#242220]" />
            </div>
          </div>

          <div className={styles.cardGrid}>
            {Array.from({ length: cardsPerJob }).map((_, cardIndex) => (
              <div key={cardIndex} className={styles.skeletonCard}>
                <Skeleton className="aspect-[4/3] w-full rounded-[22px] bg-[#1f1d1c]" />
                <div className={styles.skeletonCardFooter}>
                  <Skeleton className="h-5 w-2/3 rounded-md bg-[#242220]" />
                  <Skeleton className="size-8 rounded-lg bg-[#242220]" />
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
