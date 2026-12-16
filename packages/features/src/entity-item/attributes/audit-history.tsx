import {
  AttributeKind,
  type EntityItem,
  type EntityItemAttribute,
  ProfileAttributeType,
} from "@contentgrid/navigator-data";
import { formatAbsoluteDate } from "./renderers/format-date-value";
import { formatRelativeOrAbsoluteDate } from "./renderers/format-relative-date";

/** The History lines show an absolute date as "12 Mar 2019": the day, without a time. */
function formatDay(value: Date): string {
  return formatAbsoluteDate(value, ProfileAttributeType.date);
}

/** The date an audit attribute holds, or `null` when it has none or it can't be read. */
function auditDate(attr: EntityItemAttribute | undefined): Date | null {
  const value = attr?.value.kind === AttributeKind.PLAIN ? attr.value.value : undefined;
  if (typeof value !== "string") return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** The user an audit attribute names, or `null` when it names none. */
function auditUser(attr: EntityItemAttribute | undefined): string | null {
  const value = attr?.value.kind === AttributeKind.PLAIN ? attr.value.value : undefined;
  return value == null || value === "" ? null : String(value);
}

/** "3 days ago" within the last 30 days, "12 Mar 2019" beyond that. */
function historyDateText(value: Date): string {
  return formatRelativeOrAbsoluteDate(value, new Date(), formatDay);
}

/**
 * The panel header's "Modified 2 days ago", or `null` when the item has no modified date.
 */
export function modifiedSummary(item: EntityItem): string | null {
  const modified = auditDate(item.modifiedDate);
  return modified === null ? null : `Modified ${historyDateText(modified)}`;
}

/**
 * When the item was last modified ("3 days ago" within 30 days, else "12 Mar 2019") and by whom,
 * each `null` when the item doesn't have it.
 */
export function lastModified(item: EntityItem): { when: string | null; who: string | null } {
  const modified = auditDate(item.modifiedDate);
  return {
    when: modified === null ? null : historyDateText(modified),
    who: auditUser(item.modifiedBy),
  };
}

function HistoryDate({ value }: Readonly<{ value: Date }>) {
  const text = historyDateText(value);
  // A relative date has the full date, with its time, in a tooltip.
  const title = text === formatDay(value) ? undefined : formatAbsoluteDate(value);
  return (
    <time dateTime={value.toISOString()} title={title}>
      {text}
    </time>
  );
}

interface HistoryLineProps {
  readonly verb: string;
  readonly date: EntityItemAttribute | undefined;
  readonly user: EntityItemAttribute | undefined;
}

/** "Created 12 Mar 2019 by Sam Peeters": whichever of the date and the user exists. */
function HistoryLine({ verb, date, user }: Readonly<HistoryLineProps>) {
  const when = auditDate(date);
  const who = auditUser(user);
  if (when === null && who === null) return null;
  return (
    <span>
      {verb}
      {when !== null && (
        <>
          {" "}
          <HistoryDate value={when} />
        </>
      )}
      {who !== null && ` by ${who}`}
    </span>
  );
}

/** The item's History: a line for who created it and when, and one for the last change. */
export function AuditHistoryLines({
  item,
  className,
}: Readonly<{ item: EntityItem; className: string }>) {
  return (
    <div className={className}>
      <HistoryLine verb="Created" date={item.createdDate} user={item.createdBy} />
      <HistoryLine verb="Last modified" date={item.modifiedDate} user={item.modifiedBy} />
    </div>
  );
}
