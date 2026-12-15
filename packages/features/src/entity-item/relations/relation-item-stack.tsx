import { type ReactNode, useEffect, useState } from "react";
import type { EntityItem } from "@contentgrid/navigator-data";
import { Button, type CountLike, countChipText } from "@contentgrid/ui";
import { EntityItemReference } from "../variations/item-reference/entity-item-reference";
import { RelationItemCard } from "./relation-item-card";

/** How many more items each "Load more" click reveals (and how many show at first). */
export const RELATION_ITEM_STACK_STEP = 5;

export interface RelationItemStackProps {
  /** Every item loaded so far, across all fetched pages, in order. */
  readonly items: readonly EntityItem[];
  /** Whether the server has further pages beyond `items`. */
  readonly hasNextPage: boolean;
  readonly isFetchingNextPage: boolean;
  readonly fetchNextPage: () => void;
  readonly onItemClick?: (item: EntityItem) => void;
  /** Extra per-item controls (e.g. unlink/delete) rendered after each reference. */
  readonly renderItemActions?: (item: EntityItem) => ReactNode;
  /**
   * Draws each item as a card with its key values, and a footer with "<shown> of <total>" and the
   * "Load more" button when there is more to reveal (the content-focus panel). Default `false`:
   * a plain list of references with a full-width "Load more".
   */
  readonly cards?: boolean;
  /** The relation's total, for the cards' footer. */
  readonly total?: CountLike;
}

/**
 * Compact to-many relation body for narrow panes: a vertical stack of item references showing
 * `RELATION_ITEM_STACK_STEP` items at first, with a "Load more" button that reveals the next
 * `RELATION_ITEM_STACK_STEP`. Items already loaded are revealed straight away; the next server
 * page is only fetched once the revealed count runs past what is loaded.
 */
export function RelationItemStack({
  items,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  onItemClick,
  renderItemActions,
  cards = false,
  total,
}: Readonly<RelationItemStackProps>) {
  const [visibleCount, setVisibleCount] = useState(RELATION_ITEM_STACK_STEP);

  // Keep fetching pages until enough are loaded to fill the revealed count (a server page can
  // hold fewer items than one step) or the relation runs out.
  const needsMore = items.length < visibleCount && hasNextPage;
  useEffect(() => {
    if (needsMore && !isFetchingNextPage) fetchNextPage();
  }, [needsMore, isFetchingNextPage, fetchNextPage]);

  const visibleItems = items.slice(0, visibleCount);
  const canLoadMore = items.length > visibleCount || hasNextPage;

  if (cards) {
    return (
      <div className="flex flex-col gap-2">
        <ul className="flex flex-col gap-2">
          {visibleItems.map((item) => (
            <li key={item.id}>
              <RelationItemCard
                item={item}
                onClick={onItemClick ? () => onItemClick(item) : undefined}
                actions={renderItemActions?.(item)}
              />
            </li>
          ))}
        </ul>
        {canLoadMore && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] text-muted-foreground">
              {total ? `${visibleItems.length} of ${countChipText(total).label}` : null}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isFetchingNextPage}
              onClick={() => setVisibleCount((count) => count + RELATION_ITEM_STACK_STEP)}
            >
              {isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <ul className="space-y-1">
        {visibleItems.map((item) => (
          <li key={item.id} className="flex items-center gap-1">
            <EntityItemReference
              item={item}
              onClick={onItemClick ? () => onItemClick(item) : undefined}
              className="min-w-0 flex-1 p-1.5"
            />
            {renderItemActions?.(item)}
          </li>
        ))}
      </ul>
      {canLoadMore && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          disabled={isFetchingNextPage}
          onClick={() => setVisibleCount((count) => count + RELATION_ITEM_STACK_STEP)}
        >
          {isFetchingNextPage ? "Loading…" : "Load more"}
        </Button>
      )}
    </div>
  );
}
