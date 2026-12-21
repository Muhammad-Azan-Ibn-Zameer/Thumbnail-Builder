import { JobQueryData } from "./job";
import type { CooldownTimerState } from './rateLimit'

export type ThumbnailCooldownKey = "retrySingle" | "retryAll" | "deleteSingle" | "deleteAll";
export type ThumbnailCooldowns = Record<ThumbnailCooldownKey, CooldownTimerState>;
export type ThumbnailRateLimitErrors = Partial<
  Record<ThumbnailCooldownKey, { retryAfterExpiresAt: number | undefined }>
>;


export type StyleId =
  | "bold_dramatic"
  | "clean_minimal"
  | "vibrant_energetic"
  | "neon_gaming"
  | "tech_review"
  | "warm_lifestyle"
  | "educational_documentary"
  | "finance_business"
  | "beauty_glam"
  | "fitness_sports"
  | "comedy_reaction"
  | "travel_adventure"
  | "food_cooking"
  | "true_crime_mystery"
  | "motivational_selfhelp"
  | "music_concert"
  | "retro_vintage"
  | "automotive_cars"
  | "scifi_fantasy"
  | "news_breaking";


export interface ThumbnailBuilderProps {
  onJobStarted: (styles: StyleId[], startedAt: number) => void;
  onJobCreated: (jobId: string) => void;
  onGenerationError: (error: string) => void;
  isGenerating: boolean;
  isLoading : boolean;
  // isRateLimited: boolean;
  // rateLimitSecondsRemaining: number | null;
  data?: JobQueryData
}

export interface ThumbnailResultsProps {
  isGenerating: boolean;
  isRetryingAll?: boolean;
  isDeleting?: boolean;
  resultStyles: StyleId[];
  //? #? Keeps initial skeleton start timestamp stable until /job persists thumbnail-progress entries.
  generationStartedAt?: number | null;
  errors: { generation: string; retry: string };
  retryingThumbnails?: Record<string, number>;
  cooldown: {
    cooldowns: ThumbnailCooldowns;
    showMessage: boolean;
    secondsRemaining: number;
  };
  actions: {
    onRetry?: (styleId: string) => void;
    onRetryAll?: () => void;
    onDelete?: (thumbnailId: string, styleId?: string) => void;
    onDeleteAll?: () => void;
  };
  data?: JobQueryData;
}
