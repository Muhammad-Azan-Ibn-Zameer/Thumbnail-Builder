# Thumbnail Retry, Recovery, Progress, and Deletion Plan

## Summary

Implement this in small steps. After each step, pause to review the changes and run that step’s checks before moving on. The backend remains the source of truth for thumbnail status. `sessionStorage` stores only the per-thumbnail progress start times and any delete operation being reconciled after a refresh.

## Step 1 — Show retry shimmer immediately and preserve each progress clock

**Purpose:** Give immediate retry feedback, avoid optimistic cache changes before acceptance, and keep each thumbnail’s percentage continuous across the local-to-server state handoff.

- Track retrying thumbnails in local state as a map of `thumbnailId` to click-time `startedAt`. Retry single adds one entry; Retry all adds one for each failed thumbnail. This supports concurrent retries and independent clocks.
- Render the existing shimmer for these IDs before rendering failed cards. Leave the query cache untouched while requests are pending; no “Starting retry…” text is needed.
- Make the faux-progress hook accept a `startedAt` value and derive progress from elapsed time instead of creating a new clock on mount.
- On API success, use only returned IDs to set accepted thumbnails to `generating` in the cache. and the job status to `pending`. Persist the same click-time timestamps in `sessionStorage`, then remove accepted IDs from local retrying state. This handoff should not reset the shimmer or percentage.
- On error or rate limit, remove affected IDs from local state and discard temporary timestamps. The unchanged cache renders the failed cards again; show the retry error.
- For initial generation, store a timestamp for each created thumbnail when the create-job response arrives. Clear a thumbnail’s timestamp when it becomes generated or failed, and clear all job timestamps when its job is deleted.
- If backend data says a thumbnail is active but no timestamp exists, show an indeterminate loader. The faux percentage is an estimate, not actual generation progress.

**Check before moving on:** Verify the shimmer appears immediately only for targeted thumbnails. Verify independent percentages for retries started at different times. On success, confirm there is no reset when local state hands off to cached `pending`; on failure, confirm the cache remains failed, temporary state clears, and the error appears. Confirm terminal thumbnails have no saved timestamp.



## Step 2 — Recover the job and its SSE stream after refresh

**Purpose:** Restore a job reliably instead of briefly showing the builder as idle or leaving active thumbnails stuck.

- When a saved job ID exists, show the `GlobalLoader` while the initial job fetch is pending.
- Once the fetch returns, render the job according to backend status: generated, failed, or pending/generating.
- If any thumbnails are pending or generating, connect to that job’s SSE stream. Manage the stream in one place, avoid duplicate streams, and close it when the component no longer needs it.
- On terminal SSE events, update the query cache and clear the corresponding progress timestamp.
- If the job fetch returns terminal status, render it without opening an SSE stream.

**Check before moving on:** Hard-refresh during initial generation, a single retry, and retry-all. Confirm the loader stays until the job data is available, active work resumes in the UI, and the UI changes to generated or failed when SSE reports completion.



## Step 3 — Enforce the active-generation delete guard on the backend

**Purpose:** Prevent deletion from removing database rows that a generation task is still using.

- Add a backend guard to single and batch deletion. Match the existing frontend rule: reject the delete if the affected job has any thumbnail with `pending` or `generating` status.
- Return a conflict response before deleting any ImageKit files or database rows.
- Keep the frontend guard and confirmation flow in place.

**Check before moving on:** Verify single and batch delete reject active jobs without removing files or rows. Verify deletion succeeds for jobs whose thumbnails are all terminal.



## Step 4 — Reconcile a delete that was interrupted by refresh

**Purpose:** Make the post-refresh screen reflect whether a delete actually completed on the server.

- Before sending a delete request, save a pending-delete marker in `sessionStorage` containing the job ID and affected thumbnail IDs.
- After refresh, load the job and reconcile the marker against the returned data. If the thumbnail is absent, treat it as deleted; if the entire job is gone, clear the saved job ID and its progress timestamps.
- If the thumbnail is still present, refetch while the delete marker is pending. If it remains after reconciliation, show it as present so the user can retry deletion.
- Clear the marker when reconciliation finishes. On an ordinary successful delete, update the cache and clear the marker immediately.

**Check:** Refresh during single and batch deletion. Confirm the UI eventually matches the backend: deleted items disappear, items whose delete did not complete remain visible, and deleting the final item clears the saved job.

## Assumptions

- Use `sessionStorage`, not `localStorage`, for attempt timestamps and pending-delete markers so this state is scoped to the current tab session.
- Keep server statuses in the backend and TanStack Query; do not persist a second copy of job status.
- Complete and review each step before starting the next.
