import type { ReactNode } from "react";
import { AttributeKind, type EntityItem, ProfileAttributeType } from "@contentgrid/navigator-data";
import { StatusPill } from "@contentgrid/ui";
import { useColumnVisibility, useEntityDisplayPreferences } from "../../preferences";
import {
  AttributeValueRenderer,
  TABLE_ATTRIBUTE_MAX_CHAR_LENGTH,
} from "../attributes/renderers/attribute-value-renderer";
import { useEntityItemHeading } from "../variations/item-reference/use-entity-item-heading";
import { selectRelationCardValues } from "./relation-item-card-values";

export interface RelationItemCardProps {
  readonly item: EntityItem;
  /** Opens the linked item. Without it the title is plain text, not a button. */
  readonly onClick?: () => void;
  /** Per-item controls (e.g. unlink/delete), drawn at the top right of the card. */
  readonly actions?: ReactNode;
}

/**
 * A linked item as a card: its title, then its key values on one line (see
 * {@link selectRelationCardValues}). The first value is plain, the others muted, with no labels;
 * a true/false value is a pill saying "Title: True". Values are formatted as in the collection
 * table's cells. The title is a button whose `after:` overlay covers the whole card, so a click
 * anywhere opens the item; the actions sit above the overlay (`relative z-10`), as in
 * `ActionableAccordion`, so no interactive element is nested in another.
 */
export function RelationItemCard({ item, onClick, actions }: Readonly<RelationItemCardProps>) {
  const { title } = useEntityItemHeading(item);
  const { nameAttribute } = useEntityDisplayPreferences(item.profileEntity);
  const { isVisible } = useColumnVisibility(item.profileEntity);
  const values = selectRelationCardValues(item, isVisible, nameAttribute?.name);

  return (
    <div
      data-slot="relation-item-card"
      className={`relative flex min-w-0 flex-col gap-0.5 rounded-xl border bg-background px-3 py-2.5 [&_[data-slot=attribute-value]]:text-[13px] ${
        onClick
          ? "transition-colors hover:bg-accent has-[[data-slot=relation-item-card-open]:focus-visible]:ring-2 has-[[data-slot=relation-item-card-open]:focus-visible]:ring-ring has-[[data-slot=relation-item-card-open]:focus-visible]:ring-offset-1"
          : ""
      }`}
    >
      <div className="flex items-start justify-between gap-1">
        <div className="min-w-0 flex-1 truncate text-[13px] font-bold text-foreground">
          {onClick ? (
            <button
              type="button"
              data-slot="relation-item-card-open"
              onClick={onClick}
              className="block max-w-full truncate text-left outline-none after:absolute after:inset-0 after:rounded-xl"
            >
              {title}
            </button>
          ) : (
            title
          )}
        </div>
        {actions && <div className="relative z-10 -my-1.5 -mr-1.5 flex shrink-0">{actions}</div>}
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]">
          {values.map((attr, index) => {
            if (
              attr.value.kind === AttributeKind.PLAIN &&
              attr.profileAttribute?.type === ProfileAttributeType.boolean
            ) {
              const label = attr.profileAttribute.title ?? attr.profileAttribute.name;
              return (
                <StatusPill
                  key={attr.value.name}
                  status={attr.value.value === true ? "success" : "danger"}
                  label={`${label}: ${attr.value.value === true ? "True" : "False"}`}
                  icon={false}
                  className="h-[22px] px-[9px] py-0"
                />
              );
            }
            return (
              <span
                key={attr.value.name}
                className={`min-w-0 ${index === 0 ? "text-foreground" : "text-muted-foreground"}`}
              >
                <AttributeValueRenderer
                  attr={attr}
                  variant="table"
                  maxCharLength={TABLE_ATTRIBUTE_MAX_CHAR_LENGTH}
                />
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
