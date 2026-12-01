type PendingDelete =
  | { kind: "single"; thumbnailId: string; styleId?: string; styleName?: string }
  | { kind: "all"; thumbnailIds: string[] };