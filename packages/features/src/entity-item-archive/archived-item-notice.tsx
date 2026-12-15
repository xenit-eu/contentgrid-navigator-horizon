import { ArchiveIcon } from "@phosphor-icons/react";
import type { EntityItem } from "@contentgrid/navigator-data";
import { Banner } from "@contentgrid/ui";
// The file itself: importing "../entity-item" from here would be circular.
import { lastModified } from "../entity-item/attributes/audit-history";

export interface ArchivedItemNoticeProps {
  readonly item: EntityItem;
  readonly className?: string;
}

/**
 * The note at the top of an archived record: when and by whom it was marked as archived (its last
 * modification), that it is read-only, and its saved retention period. Renders nothing for an item
 * that is not archived.
 */
export function ArchivedItemNotice({ item, className }: Readonly<ArchivedItemNoticeProps>) {
  if (!item.isArchived) return null;
  const singularName = item.profileEntity.title.toLowerCase();
  // Archiving is an update, so the last modification is when it was archived (unless an admin
  // changed it since).
  const { when, who } = lastModified(item);
  // "marked as archived 3 days ago, by Sam Peeters,", leaving out what the item doesn't have.
  let archived = "marked as archived";
  if (when !== null) archived += ` ${when}`;
  if (who !== null) archived += when === null ? ` by ${who}` : `, by ${who},`;
  const retention = item.retentionPeriod
    ? `Retention period: ${item.retentionPeriod}.`
    : "No retention period was saved.";
  return (
    <Banner
      tone="info"
      icon={<ArchiveIcon size={16} aria-hidden />}
      text={`This ${singularName} was ${archived} and can no longer be changed. ${retention}`}
      className={className}
    />
  );
}
