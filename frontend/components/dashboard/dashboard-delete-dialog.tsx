"use client";

import { Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  formatJobCountsSummary,
  formatStyleName,
  truncatePrompt,
} from "@/lib/dashboard/dashboard-mock-data";
import type { DashboardDeleteDialogProps } from "@/types/props";

export function DashboardDeleteDialog({
  open,
  target,
  onOpenChange,
  onConfirm,
}: DashboardDeleteDialogProps) {
  let title = "Delete?";
  let description = "This action cannot be undone.";
  let confirmLabel = "Delete";

  if (target?.kind === "single") {
    title = "Delete this thumbnail?";
    const label = formatStyleName(target.styleName);
    description = target.isLastInJob
      ? `This will permanently delete the ${label} thumbnail. Because it is the last one in this job, the job will be removed too.`
      : `This will permanently delete the ${label} thumbnail. This action cannot be undone.`;
    confirmLabel = "Delete";
  } else if (target?.kind === "selected") {
    const count = target.thumbnailIds.length;
    title = `Delete ${count} selected ${count === 1 ? "thumbnail" : "thumbnails"}?`;
    description =
      target.jobCount > 1
        ? `This will permanently delete ${count} thumbnails across ${target.jobCount} jobs. This action cannot be undone.`
        : `This will permanently delete ${count} selected ${count === 1 ? "thumbnail" : "thumbnails"}. This action cannot be undone.`;
    confirmLabel = `Delete (${count})`;
  } else if (target?.kind === "job") {
    const breakdown = formatJobCountsSummary(target.counts);
    const total = target.counts.total;
    title = `Delete “${truncatePrompt(target.prompt, 44)}”?`;
    description = `This will permanently delete all ${total} ${total === 1 ? "thumbnail" : "thumbnails"} in this job${breakdown ? ` (${breakdown})` : ""}, including any hidden by the current filter. This action cannot be undone.`;
    confirmLabel = `Delete job (${total})`;
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="gap-6 border-red-500/30 bg-[#171415]">
        <AlertDialogHeader>
          <div className="mb-2 grid size-11 place-items-center rounded-full border border-red-400/30 bg-red-500/10 text-red-300">
            <Trash2 aria-hidden="true" className="size-5" />
          </div>
          <AlertDialogTitle className="font-sans">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => onOpenChange(false)}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            className="!border-red-400 !text-red-300 hover:!bg-red-500 hover:!text-white"
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            <Trash2 aria-hidden="true" />
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
