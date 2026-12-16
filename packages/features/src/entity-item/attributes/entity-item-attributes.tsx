import { Fragment } from "react";
import {
  AttributeKind,
  type EntityItem,
  type EntityItemAttribute,
} from "@contentgrid/navigator-data";
import { AuditHistoryLines } from "./audit-history";
import { ItemContentValue } from "./item-content-value";
import { AttributeValueRenderer } from "./renderers/attribute-value-renderer";

export interface EntityItemAttributesProps {
  readonly item: EntityItem;
  /** Shows the History lines below the attributes. Turn off when the caller renders
   * {@link EntityItemAuditTrail} elsewhere. Defaults to `true`. */
  readonly auditTrail?: boolean;
  /** The content-focus details panel's list: a 130px label column, and a file shown as plain text
   * (its preview carries the file and its Download). */
  readonly panel?: boolean;
}

function isDefined(attr: EntityItemAttribute | undefined): attr is EntityItemAttribute {
  return attr !== undefined;
}

/**
 * Renders an entity item's user-defined attributes as a two-column label/value list (`dl`) for every
 * attribute, via `AttributeValueRenderer`'s `"item-list"` variant (a pill per true/false state, a
 * file tile with size and Download for a file) — then, unless `auditTrail` is off, the
 * {@link EntityItemAuditTrail} lines. Purely presentational: it reads the resolved `EntityItem`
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

/** Whether the item has any audit attributes for {@link EntityItemAuditTrail} to show. */
export function hasAuditTrail(item: EntityItem): boolean {
  return [item.createdDate, item.createdBy, item.modifiedDate, item.modifiedBy].some(isDefined);
}

/** How the History lines sit in the section that holds them (its `ActionableAccordion` variant). */
const HISTORY_LINES_CLASS = {
  // Board 05: 12px above (the box already pads 6), 6px between lines, 13.5px.
  box: "flex flex-col gap-1.5 pt-1.5 text-[13.5px]",
  // Board 04: 8px above and below (the box pads 12 below), 4px between lines, 13px.
  compact: "-mb-1 flex flex-col items-start gap-1 text-[13px]",
  row: "flex flex-col gap-1.5 pt-1 text-[13.5px]",
} as const;

/**
 * The item's History: "Created 12 Mar 2019 by Sam Peeters" and "Last modified 3 days ago by Agent
 * LLM", from its audit attributes. Whichever of the date and the user a line has is shown; a line
 * with neither is left out, and so is the whole thing for an item without audit attributes.
 */
export function EntityItemAuditTrail({
  item,
  variant = "row",
}: Readonly<{ item: EntityItem; variant?: keyof typeof HISTORY_LINES_CLASS }>) {
  if (!hasAuditTrail(item)) return null;
  return <AuditHistoryLines item={item} className={HISTORY_LINES_CLASS[variant]} />;
}
