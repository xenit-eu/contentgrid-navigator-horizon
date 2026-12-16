import { ClockCounterClockwiseIcon } from "@phosphor-icons/react";
import type { EntityItem } from "@contentgrid/navigator-data";
import { Button } from "@contentgrid/ui";
import { formatVersionDate, versionName } from "./format-version";

export interface HistoricalVersionNoticeProps {
  /** The historical version shown (`EntityItem.fromRevision`); renders nothing for another item. */
  readonly version: EntityItem;
  /** Goes back to the item's current state. */
  readonly onBackToCurrent: () => void;
  readonly className?: string;
}

/**
 * The note above a historical version: which version it is, what changed and when, that it is
 * read-only, and a way back to the current version.
 */
export function HistoricalVersionNotice({
  version,
  onBackToCurrent,
  className,
}: Readonly<HistoricalVersionNoticeProps>) {
  const { revision } = version;
  if (revision === null) return null;
  const date = formatVersionDate(revision);
  const details = [revision.label, date].filter(Boolean).join(", ");
  return (
    <div
      role="status"
      data-slot="historical-version-notice"
      className={[
        "flex items-center gap-[9px] rounded-[8px] border border-info-border bg-info px-[14px] py-[8px] text-[13px] text-info-foreground",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <ClockCounterClockwiseIcon size={16} aria-hidden className="shrink-0" />
      <span className="min-w-0 flex-1">
        You are viewing {versionName(revision).toLowerCase()}
        {details && ` (${details})`} of this {version.profileEntity.title.toLowerCase()}. Older
        versions are read-only.
      </span>
      <Button type="button" variant="outline" size="sm" onClick={onBackToCurrent}>
        Back to current version
      </Button>
    </div>
  );
}
