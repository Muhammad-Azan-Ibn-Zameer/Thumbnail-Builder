"use client";

import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import type { DashboardPaginationProps } from "@/types/props";
import styles from "./dashboard.module.css";

export function DashboardPagination({
  page,
  totalPages,
  disabled = false,
  onPageChange,
}: DashboardPaginationProps) {
  if (totalPages <= 1) return null;

  const isFirst = page <= 1;
  const isLast = page >= totalPages;

  return (
    <nav className={styles.pagination} aria-label="Dashboard pagination">
      <button
        type="button"
        className={styles.pageButton}
        disabled={disabled || isFirst}
        onClick={() => onPageChange(1)}
        aria-label="First page"
        title="First page"
      >
        <ChevronsLeft aria-hidden="true" />
      </button>

      <button
        type="button"
        className={styles.pageButton}
        disabled={disabled || isFirst}
        onClick={() => onPageChange(page - 1)}
        aria-label="Previous page"
        title="Previous page"
      >
        <ChevronLeft aria-hidden="true" />
      </button>

      <span className={`${styles.pageStatus} font-mono`} aria-live="polite">
        Page {page} of {totalPages}
      </span>

      <button
        type="button"
        className={styles.pageButton}
        disabled={disabled || isLast}
        onClick={() => onPageChange(page + 1)}
        aria-label="Next page"
        title="Next page"
      >
        <ChevronRight aria-hidden="true" />
      </button>

      <button
        type="button"
        className={styles.pageButton}
        disabled={disabled || isLast}
        onClick={() => onPageChange(totalPages)}
        aria-label="Last page"
        title="Last page"
      >
        <ChevronsRight aria-hidden="true" />
      </button>
    </nav>
  );
}
