import type { ReactNode } from "react";
import type { EntityItem } from "@contentgrid/navigator-data";
import { EntityItemReference } from "../item-reference/entity-item-reference";

export interface EntityItemHeaderProps {
  readonly item: EntityItem;
  /** The variation's `actions`, drawn at the right of the header. */
  readonly actions?: ReactNode;
}

/**
 * What the sections-based variations (`attribute-focus`, `side-by-side`) show above their
 * sections: the item's reference, with the caller's `actions` at its right. It sits directly on the
 * page, not in a card.
 */
export function EntityItemHeader({ item, actions }: Readonly<EntityItemHeaderProps>) {
  return (
    <div data-slot="entity-item-header" className="flex items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <EntityItemReference item={item} size="lg" />
      </div>
      {actions && (
        <div data-slot="item-actions" className="flex shrink-0 items-center gap-2">
          {actions}
        </div>
      )}
    </div>
  );
}
