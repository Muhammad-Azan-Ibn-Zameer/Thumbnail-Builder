import type {
  DashboardDeleteTarget,
  DashboardJob,
  DashboardThumbnail,
} from "./dashboard";
import { JobQueryData } from "./job";
import type { CooldownTimerState } from './rateLimit'
import { ThumbnailResponse } from "./thumbnails";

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



export type ThumbnailCardProps = {
  thumbnail?: ThumbnailResponse;
  state: "loading" | "failed" | "ready";
  title: string;
  hasVariants?: string[] | null;
  startedAt?: number;
  duration?: number;
  isDeleting?: boolean;
  isRetrying?: boolean;
  menuDisabled?: boolean;
  retryDisabled?: boolean;
  deleteDisabled?: boolean;
  selectable?: boolean;
  isSelected?: boolean;
  className?: string;
  onToggleSelect?: () => void;
  onPreview?: (title: string, variantLabel: string, imageUrl: string) => void;
  onRetry?: () => void;
  onDelete?: () => void;
};

export type DashboardJobSectionProps = {
  job: DashboardJob;
  visibleThumbnails: DashboardThumbnail[];
  selectedIds: Set<string>;
  now: number;
  onToggleSelect: (thumbnailId: string) => void;
  onPreview: (title: string, variantLabel: string, imageUrl: string) => void;
  onRetrySingle: (jobId: string, thumbnailId: string) => void;
  onDeleteSingle: (jobId: string, thumbnailId: string) => void;
  onRetryAll: (jobId: string) => void;
  onDeleteJob: (jobId: string) => void;
};

export type DashboardPaginationProps = {
  page: number;
  totalPages: number;
  disabled?: boolean;
  onPageChange: (nextPage: number) => void;
};

export type DashboardSkeletonProps = {
  jobCount?: number;
  cardsPerJob?: number;
};

export type DashboardDeleteDialogProps = {
  open: boolean;
  target: DashboardDeleteTarget | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
};
