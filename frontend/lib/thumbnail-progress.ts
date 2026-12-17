//* store the thumbnail current generation progress (the percentage) in the session storate
//* to be able to resume the progress if the user refresh the page

type ProgressStarts = Record<string, number>;

function storageKey(jobId: string) {
  return `thumbnail-progress:${jobId}`;
}

function readProgressStarts(jobId: string): ProgressStarts {
  if (typeof window === "undefined") return {};

  try {
    return JSON.parse(sessionStorage.getItem(storageKey(jobId)) || "{}");
  } catch {
    return {};
  }
}

export function getThumbnailProgressStart(jobId: string, thumbnailId: string): number | undefined {
  return readProgressStarts(jobId)[thumbnailId];
}

export function setThumbnailProgressStarts(jobId: string, starts: ProgressStarts): void {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(storageKey(jobId), JSON.stringify({ ...readProgressStarts(jobId), ...starts }));
}

export function clearThumbnailProgressStart(jobId: string, thumbnailId: string): void {
  if (typeof window === "undefined") return;
  const starts = readProgressStarts(jobId);
  delete starts[thumbnailId];
  if (Object.keys(starts).length === 0) sessionStorage.removeItem(storageKey(jobId));
  else sessionStorage.setItem(storageKey(jobId), JSON.stringify(starts));
}

export function clearJobThumbnailProgress(jobId: string): void {
  if (typeof window !== "undefined") sessionStorage.removeItem(storageKey(jobId));
}

//? #? Parse naive ISO timestamps from the backend as UTC so fallback progress never shifts by local timezone offset.
export function parseUtcTimestamp(timestamp: string): number {
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestamp);
  const parsed = Date.parse(hasTimezone ? timestamp : `${timestamp}Z`);
  return Number.isNaN(parsed) ? Date.now() : parsed;
}
