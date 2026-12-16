import { CheckIcon, MinusIcon, XIcon } from "@phosphor-icons/react";
import {
  AttributeKind,
  type EntityItem,
  type EntityItemAttribute,
  ProfileAttributeType,
} from "@contentgrid/navigator-data";
import { StatusPill } from "@contentgrid/ui";

function isBooleanAttribute(attr: EntityItemAttribute): boolean {
  return (
    attr.value.kind === AttributeKind.PLAIN &&
    attr.profileAttribute?.type === ProfileAttributeType.boolean
  );
}

/**
 * The design's header pills (boards 04 to 06). They match the 22px pill of the attribute list, but
 * in the board's own colours: `StatusPill`'s tints and text colours are close to these, not equal.
 * Dark mode keeps `StatusPill`'s dark tokens.
 */
const PILL = {
  true: {
    status: "success",
    icon: <CheckIcon size={12} aria-hidden />,
    className: "bg-(--green-tint) text-(--green) dark:bg-success dark:text-success-foreground",
  },
  false: {
    status: "danger",
    icon: <XIcon size={12} aria-hidden />,
    className: "bg-(--danger-tint) text-(--danger) dark:bg-destructive/15 dark:text-destructive",
  },
  notSet: {
    status: "neutral",
    icon: <MinusIcon size={12} aria-hidden />,
    className: "bg-muted text-(--text-dim) dark:bg-muted-foreground/15 dark:text-muted-foreground",
  },
} as const;

/**
 * One pill per true/false attribute of the item, under its title: a check on green for true, a
 * cross on red for false, a dash on neutral for an attribute with no value — except the archive
 * flag, shown only when true. Renders nothing for an item without true/false attributes.
 */
export function ItemFlagPills({ item }: Readonly<{ item: EntityItem }>) {
  const profile = item.profileEntity;
  // The archive flag of an archivable entity (`archiveAttributes`) only gets a pill while it is
  // true: an active record shows no red "Archived" cross.
  const archivedAttributeName = profile.archiveAttributes?.archivedAttributeName;
  const flags = item.userDefinedAttributes
    .filter(isBooleanAttribute)
    .filter(
      (attr) =>
        attr.value.name !== archivedAttributeName ||
        (attr.value.kind === AttributeKind.PLAIN && attr.value.value === true),
    );
  if (flags.length === 0) return null;

  return (
    <div data-slot="item-flag-pills" className="flex flex-wrap items-center gap-1.5">
      {flags.map((attr) => {
        const value = attr.value.kind === AttributeKind.PLAIN ? attr.value.value : null;
        const label =
          profile.attributes.find((a) => a.name === attr.value.name)?.title ?? attr.value.name;
        const pill = PILL[value === true ? "true" : value === false ? "false" : "notSet"];
        return (
          <StatusPill
            key={attr.value.name}
            status={pill.status}
            icon={pill.icon}
            label={label}
            className={`h-[22px] px-[9px] py-0 ${pill.className}`}
          />
        );
      })}
    </div>
  );
}
