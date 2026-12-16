import type { EntityItemRevision } from "@contentgrid/navigator-data";
// The file itself: importing "../entity-item" from here would pull in the whole feature.
import { formatAbsoluteDate } from "../entity-item/attributes/renderers/format-date-value";

/** "Version 2". */
export function versionName(revision: EntityItemRevision): string {
  return `Version ${revision.revisionNumber}`;
}

/** "16 Dec 2026, 09:48", or `null` when the version has no readable date. */
export function formatVersionDate(revision: EntityItemRevision): string | null {
  return revision.createdAt === null ? null : formatAbsoluteDate(revision.createdAt);
}
