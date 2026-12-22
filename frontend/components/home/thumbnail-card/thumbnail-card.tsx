"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  Ellipsis,
  Eye,
  ImageOff,
  LoaderCircle,
  MonitorPlay,
  RotateCcw,
  Smartphone,
  Square,
  Trash2,
} from "lucide-react";
import type { ThumbnailResponse } from "@/types/thumbnails";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ThumbnailPreviewDialog } from "../thumbnail-preview-dialog/thumbnail-preview-dialog";
import { ThumbnailSkeleton } from "../thumbnail-skeleton/thumbnail-skeleton";
import styles from "./thumbnail-card.module.css";

type Props = {
  thumbnail?: ThumbnailResponse;
  state: "loading" | "failed" | "ready";
  title: string;
  startedAt?: number;
  isDeleting?: boolean;
  isRetrying?: boolean;
  menuDisabled?: boolean;
  retryDisabled?: boolean;
  deleteDisabled?: boolean;
  onRetry?: () => void;
  onDelete?: () => void;
};

function formatVariantLabel(name: string): string {
  const normalized = name.replace(/[_-]+/g, " ").trim();
  const known: Record<string, string> = {
    youtube: "YouTube",
    shorts: "Shorts",
    square: "Square",
  };
  const label = known[normalized.toLowerCase()] ?? normalized;
  return `${label} preview`;
}

function getVariantIcon(name: string) {
  switch (name.toLowerCase()) {
    case "youtube":
      return MonitorPlay;
    case "shorts":
      return Smartphone;
    case "square":
      return Square;
    default:
      return Eye;
  }
}

export function ThumbnailCard({
  thumbnail,
  state,
  title,
  startedAt,
  isDeleting = false,
  isRetrying = false,
  menuDisabled = false,
  retryDisabled = false,
  deleteDisabled = false,
  onRetry,
  onDelete,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [preview, setPreview] = useState<{ label: string; url: string } | null>(null);

  const variants = state === "ready" ? Object.entries(thumbnail?.variants ?? {}) : [];
  const hasVariants = variants.length > 0;
  const showRetry = state === "failed" && Boolean(onRetry);
  const hasActions = Boolean(showRetry || onDelete);
  const showMenu = hasVariants || hasActions;

  function renderMenu() {
    if (!showMenu) return null;

    return (
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger
          className={styles.menuTrigger}
          type="button"
          disabled={menuDisabled}
          aria-label={`Actions for ${state === "failed" ? "failed " : ""}${title}`}
        >
          <Ellipsis aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="top"
          align="end"
          sideOffset={12}
          className={styles.menu}
        >
          {hasVariants && (
            <DropdownMenuGroup className={styles.menuGroup}>
              {variants.map(([name, url]) => {
                const Icon = getVariantIcon(name);
                return (
                  <DropdownMenuItem
                    key={name}
                    className={styles.menuItem}
                    onClick={() => setPreview({ label: name, url })}
                  >
                    <Icon className={styles.menuItemIcon} aria-hidden="true" />
                    <span className={styles.menuItemLabel}>{formatVariantLabel(name)}</span>
                    <ArrowUpRight className={styles.menuItemTrailing} aria-hidden="true" />
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuGroup>
          )}

          {hasVariants && hasActions && (
            <DropdownMenuSeparator className={styles.menuSeparator} />
          )}

          {hasActions && (
            <DropdownMenuGroup className={styles.menuGroup}>
              {showRetry && onRetry && (
                <DropdownMenuItem
                  className={styles.menuItem}
                  disabled={isRetrying || isDeleting || retryDisabled}
                  onClick={() => onRetry()}
                >
                  {isRetrying ? (
                    <LoaderCircle
                      className={`${styles.menuItemIcon} ${styles.spin}`}
                      aria-hidden="true"
                    />
                  ) : (
                    <RotateCcw className={styles.menuItemIcon} aria-hidden="true" />
                  )}
                  <span className={styles.menuItemLabel}>
                    {isRetrying ? "Retrying…" : "Retry"}
                  </span>
                </DropdownMenuItem>
              )}

              {onDelete && (
                <DropdownMenuItem
                  variant="destructive"
                  className={`${styles.menuItem} ${styles.deleteAction}`}
                  disabled={isDeleting || deleteDisabled}
                  onClick={() => onDelete()}
                >
                  <Trash2 className={styles.deleteIcon} aria-hidden="true" />
                  <span className={styles.menuItemLabel}>
                    {isDeleting ? "Deleting…" : "Delete"}
                  </span>
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <>
      <article className={styles.card}>
        {state === "loading" ? (
          <>
            <div className={styles.previewFrame}>
              <ThumbnailSkeleton
                isloading
                startedAt={startedAt ?? Date.now()}
                duration={45000}
              />
            </div>
            <div className={styles.cardFooter}>
              <h3 title={title}>{title}</h3>
              <button
                className={styles.menuTrigger}
                type="button"
                disabled
                aria-label={`Actions for ${title}`}
              >
                <Ellipsis aria-hidden="true" />
              </button>
            </div>
          </>
        ) : state === "ready" ? (
          <>
            <div className={styles.previewFrame}>
              {thumbnail?.imageKit_url ? (
                <img src={thumbnail.imageKit_url} alt={`${title} generated thumbnail`} />
              ) : (
                <div className={styles.placeholder}>
                  <ImageOff aria-hidden="true" />
                  <span>No preview available</span>
                </div>
              )}
            </div>
            <div className={styles.cardFooter}>
              <h3 title={title}>{title}</h3>
              {renderMenu()}
            </div>
          </>
        ) : (
          <>
            <div className={`${styles.previewFrame} ${styles.failedFrame}`}>
              <div className={styles.failedMessage}>
                <span>{thumbnail?.error_message || "Generation failed"}</span>
              </div>
            </div>
            <div className={styles.cardFooter}>
              <h3 title={title}>{title}</h3>
              {renderMenu()}
            </div>
          </>
        )}
      </article>

      {/* <ThumbnailPreviewDialog
        open={preview !== null}
        title={title}
        variantLabel={preview?.label ?? ""}
        imageUrl={preview?.url ?? ""}
        onClose={() => setPreview(null)}
      /> */}
    </>
  );
}
