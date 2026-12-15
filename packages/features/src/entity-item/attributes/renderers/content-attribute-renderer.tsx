import type { ReactNode } from "react";
import { AttributeValue, formatFileSize } from "@contentgrid/ui";
import { FileTile } from "./file-tile";
import type { AttributeRendererVariant } from "./variant";

export interface ContentAttributeRendererProps {
  readonly metadata: {
    readonly filename: string | null;
    readonly length: number;
    readonly mimetype?: string;
  } | null;
  readonly icon?: ReactNode;
  /** Wrap a long file name onto more lines instead of cutting it off with an ellipsis. */
  readonly wrap?: boolean;
  /**
   * `"collection-table"` (the collection page's column) shows a 24px file tile before the text,
   * the text in the normal colour and the size as "412 KB"; `"item-list"` (the item page's
   * attribute list) does the same and also draws `action` after the text; the other variants keep
   * the small muted text and the size as "412.0 kB".
   */
  readonly variant?: AttributeRendererVariant;
  /** Drawn after the file text in the `"item-list"` variant, e.g. a download button. */
  readonly action?: ReactNode;
}

const KB = 1024;
const MB = KB * 1024;
const GB = MB * 1024;

/** kB/MB/GB only — files stay in GB past that rather than growing a TB tier. */
function formatLegacyFileSize(bytes: number): string {
  if (bytes >= GB) return `${(bytes / GB).toFixed(1)} GB`;
  if (bytes >= MB) return `${(bytes / MB).toFixed(1)} MB`;
  return `${(bytes / KB).toFixed(1)} kB`;
}

/** "name · size" as the item page's list and the collection's column show it. */
export function contentFileText(metadata: {
  readonly filename: string | null;
  readonly length: number;
}): string {
  return `${metadata.filename ?? "Untitled"} · ${formatFileSize(metadata.length)}`;
}

export function ContentAttributeRenderer({
  metadata,
  icon,
  wrap,
  variant = "default",
  action,
}: Readonly<ContentAttributeRendererProps>) {
  if (metadata == null) {
    return <AttributeValue />;
  }

  const isList = variant === "item-list";
  const isColumn = variant === "collection-table" || isList;
  const fileIcon =
    icon ?? (isColumn ? <FileTile size="sm" mimetype={metadata.mimetype} /> : undefined);
  const text = isColumn
    ? contentFileText(metadata)
    : `${metadata.filename ?? "Untitled"} · ${formatLegacyFileSize(metadata.length)}`;
  // When a long file name is cut off with an ellipsis, the title shows the whole name.
  const value = (
    <span className="block min-w-0" title={text}>
      <AttributeValue
        wrap={wrap}
        className={isList ? undefined : isColumn ? "text-[13px]" : "text-xs text-muted-foreground"}
      >
        {text}
      </AttributeValue>
    </span>
  );

  if (isList) {
    // The list's own 13.5px text size applies (see `EntityItemAttributes`).
    return (
      <span className="flex flex-wrap items-center gap-2">
        {fileIcon}
        {value}
        {action}
      </span>
    );
  }

  if (!fileIcon) {
    return value;
  }

  return (
    <span className="flex items-center gap-1.5">
      {fileIcon}
      {value}
    </span>
  );
}
