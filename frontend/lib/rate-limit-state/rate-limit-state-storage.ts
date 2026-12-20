import type { CooldownStatus, RateLimitScope } from "@/types/rateLimit";

const STORAGE_KEY = "thumbnail-builder:rate-limit-state:v1";

function isRateLimitState(value: unknown): value is CooldownStatus {
  if (typeof value !== "object" || value === null) return false;

  const record = value as Partial<CooldownStatus>;
  return (
    (record.scope === "application" || record.scope === "route") &&
    typeof record.action === "string" &&
    typeof record.expires_at === "string" &&
    Number.isFinite(Date.parse(record.expires_at))
  );
}

function getUnexpiredRateLimitStates(
  records: unknown,
  now = Date.now(),
): CooldownStatus[] {
  if (!Array.isArray(records)) return [];

  const latestByAction = new Map<string, CooldownStatus>();
  for (const value of records) {
    if (!isRateLimitState(value)) continue;

    const expiry = Date.parse(value.expires_at);
    if (expiry <= now) continue;

    const key = `${value.scope}\0${value.action}`;
    const existing = latestByAction.get(key);
    if (!existing || Date.parse(existing.expires_at) < expiry) {
      latestByAction.set(key, value);
    }
  }

  return [...latestByAction.values()];
}

export function readStoredRateLimitStates(now = Date.now()): CooldownStatus[] {
  if (typeof window === "undefined") return [];

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];

    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) {
      writeStoredRateLimitStates([]);
      return [];
    }

    const active = getUnexpiredRateLimitStates(parsed, now);

    // Also clear malformed or expired entries as they are read.
    if (active.length !== parsed.length) {
      writeStoredRateLimitStates(active);
    }

    return active;
  } catch {
    return [];
  }
}

export function writeStoredRateLimitStates(records: CooldownStatus[]): void {
  if (typeof window === "undefined") return;

  try {
    const active = getUnexpiredRateLimitStates(records);
    if (active.length === 0) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(active));
    }
  } catch {
    // Local storage is an optional UX cache; ignore browser storage failures.
  }
}

export function saveRateLimitState(
  scope: RateLimitScope,
  action: string | undefined,
  expiresAt: number | undefined,
): void {
  if (
    !action ||
    expiresAt === undefined ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= Date.now()
  ) {
    return;
  }

  const record: CooldownStatus = {
    scope,
    action,
    expires_at: new Date(expiresAt).toISOString(),
  };
  writeStoredRateLimitStates([...readStoredRateLimitStates(), record]);
}
