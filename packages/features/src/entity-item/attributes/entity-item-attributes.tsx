import { Fragment } from "react";
import {
  AttributeKind,
  type EntityItem,
  type EntityItemAttribute,
} from "@contentgrid/navigator-data";
import { ItemContentValue } from "./item-content-value";
import { AttributeValueRenderer } from "./renderers/attribute-value-renderer";

export interface EntityItemAttributesProps {
  readonly item: EntityItem;
  /** Shows the created/modified timeline below the attributes. Turn off when the caller renders
   * {@link EntityItemAuditTrail} elsewhere. Defaults to `true`. */
  readonly auditTrail?: boolean;
  /** The content-focus details panel's list: a 130px label column, and a file shown as plain text
   * (its preview carries the file and its Download). */
  readonly panel?: boolean;
}

function isDefined(attr: EntityItemAttribute | undefined): attr is EntityItemAttribute {
  return attr !== undefined;
}

function AuditTimelineEntry({
  attrs,
  isLast,
}: Readonly<{ attrs: readonly EntityItemAttribute[]; isLast: boolean }>) {
  return (
    <div className="relative flex gap-3 pb-3 last:pb-0">
      {!isLast && (
        <span
          className="absolute top-5.5 bottom-0 left-[2px] w-0.5 bg-muted-foreground/30"
          aria-hidden
        />
      )}
      <span className="mt-2 size-[7px] shrink-0 rounded-full bg-muted-foreground" aria-hidden />
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
        {attrs.map((attr) => (
          <span key={attr.value.name} className="flex min-w-0 items-center gap-2">
            <AttributeValueRenderer attr={attr} wrap />
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Renders an entity item's user-defined attributes as a two-column label/value list (`dl`) for every
 * attribute, via `AttributeValueRenderer`'s `"item-list"` variant (a pill per true/false state, a
 * file tile with size and Download for a file) — then, unless `auditTrail` is off, the
 * {@link EntityItemAuditTrail} timeline. Purely presentational: it reads the resolved `EntityItem`
 * accessor and renders it — it fetches nothing itself (a Download fetches on click).
 */
export function EntityItemAttributes({
  item,
  auditTrail = true,
  panel = false,
}: Readonly<EntityItemAttributesProps>) {
  const profile = item.profileEntity;

  const attributes = item.userDefinedAttributes
    .filter((attr) => attr.value.kind !== AttributeKind.NESTED)
    .map((attr) => ({
      attr,
      label: profile.attributes.find((a) => a.name === attr.value.name)?.title ?? attr.value.name,
    }));

  return (
    <div className="space-y-4">
      {attributes.length > 0 && (
        <dl
          className={`m-0 grid gap-x-4 text-[13.5px] ${
            panel
              ? "grid-cols-[130px_minmax(0,1fr)]"
              : "grid-cols-[minmax(120px,200px)_minmax(0,1fr)] max-sm:grid-cols-[112px_minmax(0,1fr)]"
          } [&>dd:last-of-type]:border-b-0 [&>dt:last-of-type]:border-b-0 [&>dd]:m-0 [&>dd]:border-b [&>dd]:py-2.5 [&>dd]:[overflow-wrap:anywhere] [&>dd_[data-slot=attribute-value]]:text-[13.5px] [&>dt]:m-0 [&>dt]:border-b [&>dt]:py-2.5 [&>dt]:text-(--text-dim) dark:[&>dt]:text-muted-foreground`}
        >
          {attributes.map(({ attr, label }) => (
            <Fragment key={attr.value.name}>
              <dt>{label}</dt>
              <dd>
                {attr.value.kind === AttributeKind.CONTENT ? (
                  <ItemContentValue item={item} attr={attr} panel={panel} />
                ) : (
                  <AttributeValueRenderer attr={attr} variant="item-list" wrap />
                )}
              </dd>
            </Fragment>
          ))}
        </dl>
      )}
      {auditTrail && <EntityItemAuditTrail item={item} />}
    </div>
  );
}

function auditTimelineEntries(item: EntityItem): EntityItemAttribute[][] {
  const createdAttrs = [item.createdDate, item.createdBy].filter(isDefined);
  const modifiedAttrs = [item.modifiedDate, item.modifiedBy].filter(isDefined);
  return [createdAttrs, modifiedAttrs].filter((attrs) => attrs.length > 0);
}

/** Whether the item has any audit attributes for {@link EntityItemAuditTrail} to show. */
export function hasAuditTrail(item: EntityItem): boolean {
  return auditTimelineEntries(item).length > 0;
}

/**
 * The item's audit trail as a two-entry timeline: created date + creator, then modified date +
 * modifier. Renders nothing when the item has no audit attributes.
 */
export function EntityItemAuditTrail({ item }: Readonly<{ item: EntityItem }>) {
  const timelineEntries = auditTimelineEntries(item);
  if (timelineEntries.length === 0) return null;

  return (
    <div>
      {timelineEntries.map((attrs, index) => (
        <AuditTimelineEntry
          key={attrs[0].value.name}
          attrs={attrs}
          isLast={index === timelineEntries.length - 1}
        />
      ))}
    </div>
  );
}
