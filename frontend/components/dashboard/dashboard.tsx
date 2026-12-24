"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckSquare,
  Plus,
  RefreshCw,
  Search,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { ThumbnailPreviewDialog } from "@/components/home/thumbnail-preview-dialog/thumbnail-preview-dialog";
import {
  createInitialDashboardJobs,
  createMockThumbnailResult,
  DASHBOARD_GENERATION_DURATION_MS,
  DASHBOARD_MOCK_DELAY_MS,
  DASHBOARD_PAGE_SIZE,
  DASHBOARD_SEARCH_DELAY_MS,
  getJobCounts,
  isThumbnailSelectable,
} from "@/lib/dashboard/dashboard-mock-data";
import type {
  DashboardDeleteTarget,
  DashboardFilter,
  DashboardJob,
  PreviewState,
} from "@/types/dashboard";
import { DashboardDeleteDialog } from "./dashboard-delete-dialog";
import { DashboardJobSection } from "./dashboard-job-section";
import { DashboardPagination } from "./dashboard-pagination";
import { DashboardSkeleton } from "./dashboard-skeleton";
import styles from "./dashboard.module.css";

const FILTER_OPTIONS: { key: DashboardFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "ready", label: "Ready" },
  { key: "failed", label: "Failed" },
  { key: "generating", label: "Generating" },
];

export default function Dashboard() {
  const [jobs, setJobs] = useState<DashboardJob[]>(() => createInitialDashboardJobs());
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [isSearching, setIsSearching] = useState(false);

  const [activeFilter, setActiveFilter] = useState<DashboardFilter>("all");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [deleteTarget, setDeleteTarget] = useState<DashboardDeleteTarget | null>(null);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const loadingTimerRef = useRef<number | null>(null);
  const searchTimerRef = useRef<number | null>(null);

  // Initial mock load delay so the Skeleton state can be verified.
  useEffect(() => {
    loadingTimerRef.current = window.setTimeout(() => {
      setIsLoading(false);
      loadingTimerRef.current = null;
    }, DASHBOARD_MOCK_DELAY_MS);

    return () => {
      if (loadingTimerRef.current !== null) {
        window.clearTimeout(loadingTimerRef.current);
      }
      if (searchTimerRef.current !== null) {
        window.clearTimeout(searchTimerRef.current);
      }
    };
  }, []);

  // Live generation simulation and relative timestamp updates.
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      const tickTime = Date.now();
      setNow(tickTime);

      setJobs((currentJobs) => {
        let changed = false;

        const nextJobs = currentJobs.map((job) => {
          let jobChanged = false;

          const nextThumbnails = job.thumbnails.map((thumbnail) => {
            if (thumbnail.status !== "generating") return thumbnail;

            const startedAt = thumbnail.started_at ?? tickTime;
            const duration = thumbnail.duration_ms ?? DASHBOARD_GENERATION_DURATION_MS;
            if (tickTime - startedAt < duration) return thumbnail;

            changed = true;
            jobChanged = true;
            return createMockThumbnailResult(thumbnail, job.user_prompt);
          });

          if (!jobChanged) return job;

          const stillGenerating = nextThumbnails.some((t) => t.status === "generating");
          return {
            ...job,
            status: stillGenerating ? "processing" : "completed",
            thumbnails: nextThumbnails,
          };
        });

        return changed ? nextJobs : currentJobs;
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, []);

  function runSkeletonDelay(onFinish?: () => void) {
    if (loadingTimerRef.current !== null) {
      window.clearTimeout(loadingTimerRef.current);
    }

    setIsLoading(true);
    loadingTimerRef.current = window.setTimeout(() => {
      setIsLoading(false);
      loadingTimerRef.current = null;
      onFinish?.();
    }, DASHBOARD_MOCK_DELAY_MS);
  }

  function handleSearchChange(value: string) {
    setSearchInput(value);
    setSelectedIds(new Set());
    setPage(1);

    if (searchTimerRef.current !== null) {
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }

    if (value.trim() === "") {
      setAppliedSearch("");
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    searchTimerRef.current = window.setTimeout(() => {
      setAppliedSearch(value);
      setIsSearching(false);
      searchTimerRef.current = null;
    }, DASHBOARD_SEARCH_DELAY_MS);
  }

  function handleClearSearch() {
    if (searchTimerRef.current !== null) {
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    setSearchInput("");
    setAppliedSearch("");
    setIsSearching(false);
    setSelectedIds(new Set());
    setPage(1);
  }

  function handleRefresh() {
    setIsRefreshing(true);
    setSelectedIds(new Set());
    runSkeletonDelay(() => {
      setNow(Date.now());
      setIsRefreshing(false);
    });
  }

  function handleFilterChange(nextFilter: DashboardFilter) {
    if (nextFilter === activeFilter) return;
    setActiveFilter(nextFilter);
    setPage(1);
    setSelectedIds(new Set());
    runSkeletonDelay();
  }

  function handlePageChange(nextPage: number) {
    if (nextPage === safePage) return;
    setPage(nextPage);
    setSelectedIds(new Set());
    runSkeletonDelay();
  }

  const totalGeneratingCount = useMemo(
    () =>
      jobs.reduce(
        (sum, job) =>
          sum + job.thumbnails.filter((thumbnail) => thumbnail.status === "generating").length,
        0,
      ),
    [jobs],
  );

  // 1) Filter jobs by search prompt (case-insensitive).
  const searchMatchedJobs = useMemo(() => {
    const query = appliedSearch.trim().toLowerCase();
    if (!query) return jobs;
    return jobs.filter((job) => job.user_prompt.toLowerCase().includes(query));
  }, [jobs, appliedSearch]);

  // 2) Filter pill counts reflect the current search across all jobs.
  const filterCounts = useMemo(() => {
    const counts = { all: 0, ready: 0, failed: 0, generating: 0 };
    for (const job of searchMatchedJobs) {
      for (const thumbnail of job.thumbnails) {
        counts.all += 1;
        counts[thumbnail.status] += 1;
      }
    }
    return counts;
  }, [searchMatchedJobs]);

  // 3) Apply status filter inside each job; hide jobs with no matching thumbnails.
  const filteredJobEntries = useMemo(() => {
    return searchMatchedJobs
      .map((job) => ({
        job,
        visibleThumbnails:
          activeFilter === "all"
            ? job.thumbnails
            : job.thumbnails.filter((thumbnail) => thumbnail.status === activeFilter),
      }))
      .filter((entry) => entry.visibleThumbnails.length > 0);
  }, [searchMatchedJobs, activeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredJobEntries.length / DASHBOARD_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const paginatedEntries = useMemo(() => {
    const start = (safePage - 1) * DASHBOARD_PAGE_SIZE;
    return filteredJobEntries.slice(start, start + DASHBOARD_PAGE_SIZE);
  }, [filteredJobEntries, safePage]);

  const selectableIdsOnPage = useMemo(() => {
    const ids: string[] = [];
    for (const entry of paginatedEntries) {
      for (const thumbnail of entry.visibleThumbnails) {
        if (isThumbnailSelectable(thumbnail)) {
          ids.push(thumbnail.id);
        }
      }
    }
    return ids;
  }, [paginatedEntries]);

  function handleToggleSelect(thumbnailId: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(thumbnailId)) {
        next.delete(thumbnailId);
      } else {
        next.add(thumbnailId);
      }
      return next;
    });
  }

  function handleSelectAllToggle() {
    if (selectedIds.size > 0) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds(new Set(selectableIdsOnPage));
  }

  function startRetryForThumbnails(jobId: string, thumbnailIds: string[]) {
    if (thumbnailIds.length === 0) return;
    const idSet = new Set(thumbnailIds);
    const startedAt = Date.now();

    setJobs((currentJobs) =>
      currentJobs.map((job) => {
        if (job.id !== jobId) return job;

        let retriedAny = false;
        const nextThumbnails = job.thumbnails.map((thumbnail, index) => {
          if (!idSet.has(thumbnail.id) || thumbnail.status !== "failed") {
            return thumbnail;
          }
          retriedAny = true;
          return {
            ...thumbnail,
            status: "generating" as const,
            error_message: undefined,
            imageKit_url: undefined,
            variants: undefined,
            started_at: startedAt,
            duration_ms: DASHBOARD_GENERATION_DURATION_MS + (index % 3) * 1500,
          };
        });

        if (!retriedAny) return job;

        return {
          ...job,
          status: "processing",
          thumbnails: nextThumbnails,
        };
      }),
    );

    setSelectedIds((current) => {
      if (current.size === 0) return current;
      const next = new Set(current);
      for (const id of thumbnailIds) {
        next.delete(id);
      }
      return next;
    });
  }

  function handleRetrySingle(jobId: string, thumbnailId: string) {
    startRetryForThumbnails(jobId, [thumbnailId]);
  }

  function handleRetryAll(jobId: string) {
    const job = jobs.find((item) => item.id === jobId);
    if (!job) return;
    const counts = getJobCounts(job);
    if (counts.generating > 0 || counts.failed === 0) return;

    const failedIds = job.thumbnails
      .filter((thumbnail) => thumbnail.status === "failed")
      .map((thumbnail) => thumbnail.id);
    startRetryForThumbnails(jobId, failedIds);
  }

  function openDeleteSingleDialog(jobId: string, thumbnailId: string) {
    const job = jobs.find((item) => item.id === jobId);
    const thumbnail = job?.thumbnails.find((item) => item.id === thumbnailId);
    if (!job || !thumbnail || thumbnail.status === "generating") return;

    setDeleteTarget({
      kind: "single",
      jobId,
      thumbnailId,
      styleName: thumbnail.style_name,
      isLastInJob: job.thumbnails.length === 1,
    });
  }

  function openDeleteSelectedDialog() {
    if (selectedIds.size === 0) return;

    const ids = Array.from(selectedIds);
    const matchingJobIds = new Set<string>();
    for (const job of jobs) {
      if (job.thumbnails.some((thumbnail) => selectedIds.has(thumbnail.id))) {
        matchingJobIds.add(job.id);
      }
    }

    setDeleteTarget({
      kind: "selected",
      thumbnailIds: ids,
      jobCount: matchingJobIds.size,
    });
  }

  function openDeleteJobDialog(jobId: string) {
    const job = jobs.find((item) => item.id === jobId);
    if (!job) return;
    const counts = getJobCounts(job);
    if (counts.generating > 0) return;

    setDeleteTarget({
      kind: "job",
      jobId: job.id,
      prompt: job.user_prompt,
      counts,
    });
  }

  function confirmDelete() {
    if (!deleteTarget) return;

    if (deleteTarget.kind === "single") {
      setJobs((currentJobs) =>
        currentJobs
          .map((job) =>
            job.id === deleteTarget.jobId
              ? {
                  ...job,
                  thumbnails: job.thumbnails.filter(
                    (thumbnail) => thumbnail.id !== deleteTarget.thumbnailId,
                  ),
                }
              : job,
          )
          .filter((job) => job.thumbnails.length > 0),
      );
      setSelectedIds((current) => {
        const next = new Set(current);
        next.delete(deleteTarget.thumbnailId);
        return next;
      });
    } else if (deleteTarget.kind === "selected") {
      const idsToDelete = new Set(deleteTarget.thumbnailIds);
      setJobs((currentJobs) =>
        currentJobs
          .map((job) => ({
            ...job,
            thumbnails: job.thumbnails.filter((thumbnail) => !idsToDelete.has(thumbnail.id)),
          }))
          .filter((job) => job.thumbnails.length > 0),
      );
      setSelectedIds(new Set());
    } else {
      const jobToRemove = deleteTarget.jobId;
      const removedIds = new Set(
        jobs.find((job) => job.id === jobToRemove)?.thumbnails.map((t) => t.id) ?? [],
      );
      setJobs((currentJobs) => currentJobs.filter((job) => job.id !== jobToRemove));
      setSelectedIds((current) => {
        const next = new Set(current);
        for (const id of removedIds) {
          next.delete(id);
        }
        return next;
      });
    }

    setDeleteTarget(null);
  }

  const hasSelection = selectedIds.size > 0;
  const hasFiltersActive = activeFilter !== "all" || appliedSearch.trim() !== "";
  const liveStatusActive = isRefreshing || isLoading || totalGeneratingCount > 0;
  const liveStatusLabel = isRefreshing
    ? "Syncing…"
    : isLoading
      ? "Loading…"
      : totalGeneratingCount > 0
        ? `${totalGeneratingCount} generating · live`
        : "All synced";

  return (
    <div className="studio-shell">
      <main className={styles.container}>
        {/* 1. Heading & Live Indicator */}
        <header className={styles.header}>
          <div>
            <p className="eyebrow font-mono">THUMBNAIL GALLERY</p>
            <h1>Your thumbnails</h1>
            <p className="subtitle">
              Browse every thumbnail you&apos;ve generated, grouped by job. Preview formats,
              retry failed renders, or clean up old creations.
            </p>
          </div>
          <div className={`${styles.liveIndicator} font-mono`} aria-live="polite">
            <span
              className={`${styles.liveDot} ${
                liveStatusActive ? styles.liveDotActive : ""
              }`}
              aria-hidden="true"
            />
            {liveStatusLabel}
          </div>
        </header>

        {/* 2. Search + Refresh + New */}
        <div className={styles.searchRow}>
          <div className={styles.searchField}>
            <Search className={styles.searchIcon} aria-hidden="true" />
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Search jobs by prompt…"
              value={searchInput}
              onChange={(event) => handleSearchChange(event.target.value)}
              aria-label="Search jobs by prompt"
            />
            {isSearching ? (
              <span
                className={styles.searchSpinner}
                role="status"
                aria-label="Searching"
              />
            ) : (
              searchInput && (
                <button
                  type="button"
                  className={styles.clearSearchButton}
                  onClick={handleClearSearch}
                  aria-label="Clear search"
                >
                  <X aria-hidden="true" />
                </button>
              )
            )}
          </div>

          <div className={styles.topActions}>
            <button
              type="button"
              className={styles.actionButton}
              onClick={handleRefresh}
              disabled={isLoading || isRefreshing}
            >
              <RefreshCw
                className={isRefreshing ? styles.spin : undefined}
                aria-hidden="true"
              />
              {isRefreshing ? "Syncing…" : "Refresh"}
            </button>
            <Link href="/" className={styles.newButton}>
              <Plus aria-hidden="true" />
              New
            </Link>
          </div>
        </div>

        {/* 3. Gallery Toolbar: 4 Filters + Select all / Deselect all + Delete selected */}
        <div className={styles.toolbar}>
          <div className={styles.filters} role="group" aria-label="Filter thumbnails by status">
            {FILTER_OPTIONS.map((option) => {
              const isActive = activeFilter === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  className={`${styles.filterButton} ${
                    isActive ? styles.filterButtonActive : ""
                  }`}
                  aria-pressed={isActive}
                  onClick={() => handleFilterChange(option.key)}
                >
                  {option.label}
                  <span className={`${styles.filterCount} font-mono`}>
                    {filterCounts[option.key]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className={styles.selectionActions}>
            <button
              type="button"
              className={styles.actionButton}
              onClick={handleSelectAllToggle}
              disabled={isLoading || (!hasSelection && selectableIdsOnPage.length === 0)}
            >
              {hasSelection ? (
                <CheckSquare aria-hidden="true" />
              ) : (
                <Square aria-hidden="true" />
              )}
              {hasSelection ? "Deselect all" : "Select all"}
            </button>

            <button
              type="button"
              className={`${styles.actionButton} ${styles.dangerButton}`}
              disabled={isLoading || !hasSelection}
              onClick={openDeleteSelectedDialog}
            >
              <Trash2 aria-hidden="true" />
              Delete selected ({selectedIds.size})
            </button>
          </div>
        </div>

        {/* 4. Job Sections */}
        {isLoading ? ( <DashboardSkeleton jobCount={2} cardsPerJob={3} />) : paginatedEntries.length > 0 ? (
          <div className={styles.jobList}>
            {paginatedEntries.map(({ job, visibleThumbnails }) => (
              <DashboardJobSection
                key={job.id}
                job={job}
                visibleThumbnails={visibleThumbnails}
                selectedIds={selectedIds}
                now={now}
                onToggleSelect={handleToggleSelect}
                onPreview={(title, variantLabel, imageUrl) =>
                  setPreview({ title, variantLabel, imageUrl })
                }
                onRetrySingle={handleRetrySingle}
                onDeleteSingle={openDeleteSingleDialog}
                onRetryAll={handleRetryAll}
                onDeleteJob={openDeleteJobDialog}
              />
            ))}
          </div>
        ) : (
          <div className={styles.emptyState}>
            <h2>
              {jobs.length === 0
                ? "No thumbnails yet"
                : "No matching thumbnails found"}
            </h2>
            <p>
              {jobs.length === 0
                ? "Generate your first batch of YouTube thumbnails to see them here."
                : "Try adjusting your search prompt or switching to another status filter."}
            </p>
            <div className={styles.emptyActions}>
              {hasFiltersActive && jobs.length > 0 && (
                <button
                  type="button"
                  className={styles.actionButton}
                  onClick={() => {
                    handleClearSearch();
                    if (activeFilter !== "all") {
                      handleFilterChange("all");
                    }
                  }}
                >
                  Clear filters
                </button>
              )}
              <Link href="/" className={styles.newButton}>
                <Plus aria-hidden="true" />
                Create thumbnails
              </Link>
            </div>
          </div>
        )}

        {/* 5. Pagination */}
        {!isLoading && filteredJobEntries.length > 0 && (
          <DashboardPagination
            page={safePage}
            totalPages={totalPages}
            disabled={isLoading}
            onPageChange={handlePageChange}
          />
        )}
      </main>

      <DashboardDeleteDialog
        open={deleteTarget !== null}
        target={deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onConfirm={confirmDelete}
      />

      <ThumbnailPreviewDialog
        open={preview !== null}
        title={preview?.title ?? ""}
        variantLabel={preview?.variantLabel ?? ""}
        imageUrl={preview?.imageUrl ?? ""}
        onClose={() => setPreview(null)}
      />
    </div>
  );
}
