import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RATE_LIMIT_ACTIONS } from "@/constants";
import { useRateLimitStatus } from "@/hooks/use-rate-limit-status";
import { toast } from "@/components/ui/toast";
import type { CooldownStatus } from "@/types/rateLimit";
import type {
  ThumbnailCooldownKey,
  ThumbnailCooldowns,
  ThumbnailRateLimitErrors,
} from "@/types/props";


const EMPTY_COOLDOWNS: CooldownStatus[] = [];
const THUMBNAIL_RATE_LIMIT_TOAST_ID = "thumbnail-rate-limit";

const COOLDOWN_LABELS: Record<ThumbnailCooldownKey, string> = {
  retrySingle: "Retry",
  retryAll: "Retry all",
  deleteSingle: "Delete",
  deleteAll: "Delete all",
};

function formatCooldownTime(secondsRemaining: number): string {
  if (secondsRemaining < 60) return `${secondsRemaining}s`;

  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

const COOLDOWN_ACTIONS: Record<ThumbnailCooldownKey, string> = {
  retrySingle: RATE_LIMIT_ACTIONS.thumbnails.retryThumbnail,
  retryAll: RATE_LIMIT_ACTIONS.thumbnails.retryJob,
  deleteSingle: RATE_LIMIT_ACTIONS.thumbnails.deleteThumbnail,
  deleteAll: RATE_LIMIT_ACTIONS.thumbnails.deleteJob,
};

//* This function is use to provide rate Limit remaning time for (buttons) i.e retryAll , retry , delete and deleteAll only!
export function useThumbnailCooldowns(
  rateLimitErrors: ThumbnailRateLimitErrors,
) {
  const queryClient = useQueryClient();
  const { data: records = EMPTY_COOLDOWNS } = useRateLimitStatus();
  const [now, setNow] = useState(() => Date.now());
  const dismissedToastRef = useRef<{ key: ThumbnailCooldownKey; expiry: number } | null>(null);

  const applicationExpiry = Math.max(
    0,
    ...records
      .filter((record) => record.scope === "application")
      .map((record) => Date.parse(record.expires_at))
      .filter(Number.isFinite),
  );

  const expiryByAction = Object.fromEntries(
    (Object.keys(COOLDOWN_ACTIONS) as ThumbnailCooldownKey[]).map((key) => {
      const routeExpiry = Math.max(
        0,
        ...records
          .filter(
            (record) =>
              record.scope === "route" &&
              record.action === COOLDOWN_ACTIONS[key],
          )
          .map((record) => Date.parse(record.expires_at))
          .filter(Number.isFinite),
      );

      return [
        key,
        Math.max(
          applicationExpiry,
          routeExpiry,
          rateLimitErrors[key]?.retryAfterExpiresAt ?? 0,
        ),
      ];
    }),
  ) as Record<ThumbnailCooldownKey, number>;

  const cooldowns = Object.fromEntries(
    (Object.keys(COOLDOWN_ACTIONS) as ThumbnailCooldownKey[]).map((key) => [
      key,
      { isActive: expiryByAction[key] > now },
    ]),
  ) as ThumbnailCooldowns;

  const activeCooldownKeys = Object.entries(cooldowns)
    .filter(([, cooldown]) => cooldown.isActive)
    .map(([key]) => key)
    .join("|");


  const latestExpiry = Math.max(0, ...Object.values(expiryByAction));
  const hasUnexpiredRateLimitError = Object.values(rateLimitErrors).some(
    (error) =>
      error !== undefined &&
      (error.retryAfterExpiresAt === undefined ||
        error.retryAfterExpiresAt > now),
  );
  const isActive = latestExpiry > now;

  const activeToastKey = (
    Object.keys(COOLDOWN_ACTIONS) as ThumbnailCooldownKey[]
  ).find(
    (key) =>
      cooldowns[key].isActive &&
      rateLimitErrors[key]?.retryAfterExpiresAt !== undefined,
  );

  const activeToastSeconds = activeToastKey
    ? Math.max(
        0,
        Math.ceil((expiryByAction[activeToastKey] - now) / 1000),
      )
    : 0;

  useEffect(() => {
    if (!isActive) return;

    const intervalId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, [isActive]);



  //*
  useEffect(() => {
    // Remove expired records while preserving cooldowns still active elsewhere.
     const current =  queryClient.getQueryData<typeof records>(["cooldown"])
     if(!current) return

     const unexpired = current.filter((record)=>{
        const expirey = Date.parse(record.expires_at)
        return Number.isFinite(expirey) && expirey > now
     })

     if(unexpired.length !== current.length){
        queryClient.setQueryData<typeof records>(["cooldown"], unexpired)
     }


  }, [activeCooldownKeys, queryClient, records]);

  useEffect(() => {
    if (!activeToastKey || activeToastSeconds <= 0) {
      toast.close(THUMBNAIL_RATE_LIMIT_TOAST_ID);
      return;
    }

    const activeExpiry = expiryByAction[activeToastKey];
    const dismissed = dismissedToastRef.current;
    if (dismissed?.key === activeToastKey && dismissed.expiry === activeExpiry) {
      return;
    }

    toast.add({
      id: THUMBNAIL_RATE_LIMIT_TOAST_ID,
      type: "error",
      timeout: 0,
      title: "Too many requests",
      description: `${COOLDOWN_LABELS[activeToastKey]}: try again in ${formatCooldownTime(activeToastSeconds)}`,
      onClose: () => {
        dismissedToastRef.current = {
          key: activeToastKey,
          expiry: activeExpiry,
        };
      },
    });
  }, [activeToastKey, activeToastSeconds]);
  

  return {
    cooldowns,
    showMessage: isActive || hasUnexpiredRateLimitError,
    secondsRemaining: Math.max(0, Math.ceil((latestExpiry - now) / 1000)),
  };
}

// This hook figures out which retry or delete buttons should be disabled, and how long the cooldown message should show.
// - COOLDOWN_ACTIONS matches each button type to the route name the backend uses.
// - useRateLimitStatus() gets the cooldown records saved in the shared query cache.
// - For each action, the hook checks for an application wide cooldown and a cooldown for that action’s route.
// - It also checks the expiry time from a recent 429 error. That lets the UI react before the backend cooldown query finishes refreshing.
// - If an action’s expiry is still in the future, its flag becomes active. For example, cooldowns.retrySingle.isActive tells the single retry button whether to disable.
// - The hook updates the clock once a second so expired cooldowns become inactive and the countdown changes.
// - It returns the individual button flags, whether to show the message, and the countdown.

// For your main case: a retry gets a 429 → the retry cooldown becomes active → the affected retry button disables → the message shows its countdown. Delete uses the same mechanism, but under its own action key, so a delete cooldown won’t disable retry buttons.
