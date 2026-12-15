import { ProfileAttributeType } from "./attribute-profile";
import type ProfileEntity from "./entity-profile";

/**
 * Record archiving (telecom demo).
 *
 * An entity is archivable when its profile has a boolean `archived` attribute and a
 * `retention_period` attribute. An item with `archived === true` is archived: the Navigator shows
 * it read-only, whatever templates the server still sends (the server keeps the `default` and
 * `delete` templates on an archived item for admins, so they cannot be the signal).
 *
 * This is the one place that knows these attribute names: they are a convention of the
 * applications that use archiving, not something the profile marks with a constraint.
 */
export const ARCHIVED_ATTRIBUTE_NAME = "archived";
export const RETENTION_PERIOD_ATTRIBUTE_NAME = "retention_period";

/**
 * The order the archive dialog lists the retention periods in. The profile's allowed values come
 * sorted alphabetically ("1 year", "30 days", …); values not listed here follow in their own order.
 */
const RETENTION_PERIOD_ORDER: readonly string[] = [
  "30 days",
  "6 months",
  "1 year",
  "5 years",
  "indefinitely",
];

/** The two attributes archiving uses, or `null` when the entity is not archivable. */
export interface ArchiveAttributes {
  readonly archivedAttributeName: string;
  readonly retentionPeriodAttributeName: string;
}

export function archiveAttributesOf(profileEntity: ProfileEntity): ArchiveAttributes | null {
  const archived = profileEntity.getAttribute(ARCHIVED_ATTRIBUTE_NAME);
  const retentionPeriod = profileEntity.getAttribute(RETENTION_PERIOD_ATTRIBUTE_NAME);
  if (archived?.type !== ProfileAttributeType.boolean || retentionPeriod === undefined) {
    return null;
  }
  return {
    archivedAttributeName: archived.name,
    retentionPeriodAttributeName: retentionPeriod.name,
  };
}

/** `values` in the dialog's order: the known periods first, shortest to longest, then the rest. */
export function sortRetentionPeriods(values: readonly string[]): string[] {
  const rank = (value: string) => {
    const index = RETENTION_PERIOD_ORDER.indexOf(value);
    return index === -1 ? RETENTION_PERIOD_ORDER.length : index;
  };
  return values
    .map((value, index) => ({ value, index }))
    .sort((a, b) => rank(a.value) - rank(b.value) || a.index - b.index)
    .map(({ value }) => value);
}
