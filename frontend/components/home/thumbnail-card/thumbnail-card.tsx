"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  Check,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ThumbnailSkeleton } from "../thumbnail-skeleton/thumbnail-skeleton";
import styles from "./thumbnail-card.module.css";
import type { ThumbnailCardProps } from "@/types/props";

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
  hasVariants = null,
  startedAt,
  duration = 45000,

  isDeleting = false,
  isRetrying = false,

  menuDisabled = false,
  retryDisabled = false,
  deleteDisabled = false,
  selectable = false,
  isSelected = false,
  className,
  onToggleSelect,
  onPreview,
  onRetry,
  onDelete,
}: ThumbnailCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const variants = state === "ready" ? Object.entries(thumbnail?.variants ?? {}) : [];

  const showVariants = Boolean(
    variants.length > 0 && (hasVariants?.length || onPreview),
  );
  const showRetry = state === "failed" && Boolean(onRetry);

  const hasActions = Boolean(showRetry || onDelete);
  
  const showMenu = showVariants || hasActions;

  const canSelect = selectable && state !== "loading" && Boolean(onToggleSelect);

  function handleCardClick() {
    if (!canSelect) return;
    onToggleSelect?.();
  }

  function handleCardKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (!canSelect || event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onToggleSelect?.();
    }
  }

  function renderMenu() {
    if (!showMenu) return null;

    return (
      <div
        className={styles.menuContainer}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger
            className={styles.menuTrigger}
            type="button"
            disabled={menuDisabled}
            aria-label={`Actions for ${state === "failed" ? "failed " : ""}${title}`}
            onClick={(event) => event.stopPropagation()}
          >
            <Ellipsis aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align="end"
            sideOffset={12}
            className={styles.menu}
            onClick={(event) => event.stopPropagation()}
          >
            {showVariants && (
              <DropdownMenuGroup className={styles.menuGroup}>
                {variants.map(([name, url]) => {
                  const Icon = getVariantIcon(name);
                  return (
                    <DropdownMenuItem
                      key={name}
                      className={styles.menuItem}
                      onClick={(event) => {
                        event.stopPropagation();
                        onPreview?.(title, name, url);
                      }}
                    >
                      <Icon className={styles.menuItemIcon} aria-hidden="true" />
                      <span className={styles.menuItemLabel}>{formatVariantLabel(name)}</span>
                      <ArrowUpRight className={styles.menuItemTrailing} aria-hidden="true" />
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuGroup>
            )}

            {showVariants && hasActions && (
              <DropdownMenuSeparator className={styles.menuSeparator} />
            )}

            {hasActions && (
              <DropdownMenuGroup className={styles.menuGroup}>
                {showRetry && onRetry && (
                  <DropdownMenuItem
                    className={styles.menuItem}
                    disabled={isRetrying || isDeleting || retryDisabled}
                    onClick={(event) => {
                      event.stopPropagation();
                      onRetry();
                    }}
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
                    onClick={(event) => {
                      event.stopPropagation();
                      onDelete();
                    }}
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
      </div>
    );
  }

  const cardClasses = [
    styles.card,
    canSelect ? styles.selectableCard : "",
    canSelect && isSelected ? styles.selectedCard : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <article
      className={cardClasses}
      onClick={canSelect ? handleCardClick : undefined}
      onKeyDown={canSelect ? handleCardKeyDown : undefined}
      tabIndex={canSelect ? 0 : undefined}
      role={canSelect ? "checkbox" : undefined}
      aria-checked={canSelect ? isSelected : undefined}
      aria-label={canSelect ? `${isSelected ? "Deselect" : "Select"} ${title}` : undefined}
    >
      {canSelect && (
        <span
          className={`${styles.selectBadge} ${isSelected ? styles.selectBadgeChecked : ""}`}
          aria-hidden="true"
        >
          {isSelected && <Check strokeWidth={3} />}
        </span>
      )}

      {state === "loading" ? (
        <>
          <div className={styles.previewFrame}>
            <ThumbnailSkeleton
              isloading
              startedAt={startedAt ?? Date.now()}
              duration={duration}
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
  );
}
