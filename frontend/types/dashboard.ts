import type { JobResponse } from "./job";
import type { ThumbnailResponse } from "./thumbnails";

export type DashboardThumbnailStatus = "ready" | "failed" | "generating";
export type DashboardFilter = "all" | DashboardThumbnailStatus;

export interface DashboardThumbnail extends ThumbnailResponse {
  status: DashboardThumbnailStatus;
  /** Timestamp (ms) when generation started, used for live simulation & faux progress. */
  started_at?: number;
  /** Duration (ms) for simulated generation to finish. */
  duration_ms?: number;
  /** Headline rendered in the mock SVG thumbnail. */
  mock_headline?: string;
}

export interface DashboardJob extends Omit<JobResponse, "thumbnails"> {
  thumbnails: DashboardThumbnail[];
}

export type PreviewState = {
  title: string;
  variantLabel: string;
  imageUrl: string;
};

export type DashboardDeleteTarget =
  | {
      kind: "single";
      jobId: string;
      thumbnailId: string;
      styleName?: string;
      isLastInJob: boolean;
    }
  | {
      kind: "selected";
      thumbnailIds: string[];
      jobCount: number;
    }
  | {
      kind: "job";
      jobId: string;
      prompt: string;
      counts: {
        ready: number;
        failed: number;
        generating: number;
        total: number;
      };
    };

export type StylePalette = {
  from: string;
  via: string;
  to: string;
  accent: string;
  text: string;
  label: string;
};
