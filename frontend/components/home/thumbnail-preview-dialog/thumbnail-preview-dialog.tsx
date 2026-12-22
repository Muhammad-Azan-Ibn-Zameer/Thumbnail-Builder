"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Download, ExternalLink, LoaderCircle, X } from "lucide-react";
import styles from "./thumbnail-preview-dialog.module.css";

type ThumbnailPreviewDialogProps = {
  open: boolean;
  title: string;
  variantLabel: string;
  imageUrl: string;
  onClose: () => void;
};

function formatVariantName(label: string): string {
  const normalized = label.replace(/[_-]+/g, " ").trim();
  const known: Record<string, string> = {
    youtube: "YouTube",
    shorts: "Shorts",
    square: "Square",
  };
  return known[normalized.toLowerCase()] ?? normalized;
}

function toFileName(title: string, variant: string): string {
  const slug = (value: string) =>
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  return `${slug(title) || "thumbnail"}-${slug(variant) || "variant"}.jpg`;
}

export function ThumbnailPreviewDialog({
  open,
  title,
  variantLabel,
  imageUrl,
  onClose,
}: ThumbnailPreviewDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();
  const [isDownloading, setIsDownloading] = useState(false);

  const displayVariant = formatVariantName(variantLabel);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.setAttribute("closedby", "any");
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  function isPointerOutside(event: React.PointerEvent<HTMLDialogElement>): boolean {
    const rect = event.currentTarget.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  }

  async function handleDownload() {
    if (!imageUrl || isDownloading) return;
    setIsDownloading(true);
    try {
      const response = await fetch(imageUrl);
      if (!response.ok) throw new Error("Download failed");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = toFileName(title, variantLabel);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      // Fallback when cross-origin headers prevent blob fetch.
      window.open(imageUrl, "_blank", "noopener,noreferrer");
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={() => {
        pressedOutsideRef.current = false;
        onClose();
      }}
      onPointerDown={(event) => {
        pressedOutsideRef.current = isPointerOutside(event);
      }}
      onPointerUp={(event) => {
        if (pressedOutsideRef.current && isPointerOutside(event)) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
    >
      {open && (
        <div className={styles.content}>
          <header className={styles.header}>
            <div className={styles.heading}>
              <span className={styles.eyebrow}>VARIANT PREVIEW</span>
              <h2 id={titleId}>
                {title} · {displayVariant}
              </h2>
            </div>
            <button
              className={styles.closeButton}
              type="button"
              autoFocus
              onClick={onClose}
              aria-label="Close preview"
            >
              <X aria-hidden="true" />
            </button>
          </header>

          <div className={styles.imageStage}>
            <img
              className={styles.image}
              src={imageUrl}
              alt={`${title} ${displayVariant} variant`}
            />
          </div>

          <footer className={styles.footer}>
            <button
              className={styles.cancelButton}
              type="button"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              className={styles.downloadButton}
              type="button"
              disabled={isDownloading}
              onClick={() => void handleDownload()}
            >
              {isDownloading ? (
                <LoaderCircle className={styles.spin} aria-hidden="true" />
              ) : (
                <Download aria-hidden="true" />
              )}
              {isDownloading ? "Downloading…" : "Download"}
            </button>
            <a
              className={styles.openLink}
              href={imageUrl}
              target="_blank"
              rel="noreferrer"
              aria-label="Open image in a new tab"
              title="Open in new tab"
            >
              <ExternalLink aria-hidden="true" />
            </a>
          </footer>
        </div>
      )}
    </dialog>
  );
}
