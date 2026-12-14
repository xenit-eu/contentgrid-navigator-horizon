import type { ReactNode } from "react";
import type { EntityItem } from "@contentgrid/navigator-data";
import { IconBadge } from "@contentgrid/ui";
import { useEntityItemHeading } from "../item-reference/use-entity-item-heading";
import { ItemFlagPills } from "./item-flag-pills";

export interface EntityItemHeaderProps {
  readonly item: EntityItem;
  /** The variation's `actions`, drawn at the right of the header. */
  readonly actions?: ReactNode;
  /**
   * `"page"` (default): a 32px tile and a 26px title, on the page. `"panel"`: a 26px tile and a
   * 19px title, for the content-focus details panel.
   */
  readonly size?: "page" | "panel";
  /** While the item's update form is open: the eyebrow reads "Editing <singular name>" in amber. */
  readonly editing?: boolean;
}

/**
 * What the item page shows above its sections: the entity's singular name as a small eyebrow, the
 * entity's icon tile and the item's title as the page's h1, and one pill per true/false
 * attribute; the caller's `actions` sit at the right. Directly on the page, not in a card. The
 * content-focus variation draws the same header at the top of its details panel.
 */
export function EntityItemHeader({
  item,
  actions,
  size = "page",
  editing = false,
}: Readonly<EntityItemHeaderProps>) {
  const { preferences, Icon, title } = useEntityItemHeading(item);
  const isPage = size === "page";

  return (
    <div
      data-slot="entity-item-header"
      className={`flex items-start justify-between ${isPage ? "gap-3" : "gap-2"}`}
    >
      <div className={`flex min-w-0 flex-1 flex-col ${isPage ? "gap-1.5" : "gap-1"}`}>
        <span
          className={`text-[11px] font-bold tracking-[0.12em] uppercase ${editing ? "text-warning" : "text-eyebrow"}`}
        >
          {editing ? `Editing ${item.profileEntity.singularName}` : item.profileEntity.singularName}
        </span>
        <div className={`flex items-center ${isPage ? "gap-2.5" : "gap-2"}`}>
          <IconBadge
            tinted
            color={preferences.color}
            icon={<Icon className={isPage ? "size-4" : "size-3.5"} aria-hidden />}
            className={`p-0 ${isPage ? "size-8 rounded-[7px]" : "size-[26px] rounded-md"}`}
          />
          <h1
            // The title's own renderer wraps it in a `text-sm` span; the h1's size must reach it.
            className={`min-w-0 font-bold leading-[1.2] text-foreground [&_*]:text-[length:inherit] [&_*]:leading-[inherit] ${isPage ? "text-[26px]" : "text-[19px]"}`}
          >
            {title}
          </h1>
        </div>
        <ItemFlagPills item={item} />
      </div>
      {actions && (
        <div data-slot="item-actions" className="flex shrink-0 items-center gap-2">
          {actions}
        </div>
      )}
    </div>
  );
}
