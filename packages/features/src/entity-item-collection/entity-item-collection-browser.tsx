import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type EntityItem, type ProfileEntity } from "@contentgrid/navigator-data";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  ResizableSplitLayout,
  type SplitPaneHandle,
  useWindowWidthAtLeast,
} from "@contentgrid/ui";
import { EntityItemReference } from "../entity-item";
import { EntitySearchBar } from "../entity-search-bar";
import { EntityItemCollectionEmptyState } from "./entity-item-collection-empty-state";
import { EntityItemCollectionLoadError } from "./entity-item-collection-load-error";
import { EntityItemCollectionNoMatch } from "./entity-item-collection-no-match";
import { EntityItemCollectionTable } from "./entity-item-collection-table";
import { EntityItemCollectionTitle } from "./entity-item-collection-title";
import { EntityItemPreviewPane } from "./entity-item-preview-pane";
import { revealRow } from "./reveal-row";
import { useEntityItemCollectionSearch } from "./use-entity-item-collection-search";

/** Window width from which the preview opens beside the table; below it, in a dialog. */
const PANE_MIN_WINDOW_WIDTH = 1200;
/** Window width below which a row opens the item's page: Tailwind's `sm` breakpoint, the app's phone. */
const PHONE_MAX_WINDOW_WIDTH = 640;

/** Width the preview pane opens at, beside the table. */
const PREVIEW_PANE_SIZE = "45%";

export interface EntityItemCollectionBrowserProps {
  readonly profile: ProfileEntity;
  /**
   * URL of the collection page to display — e.g. a cursor page resolved from
   * a next/prev link. When omitted the first (default) page is fetched.
   */
  readonly pageUrl?: string;
  /**
   * Opens the item's own page; receives the item. Rows show a View action only with it. A row
   * click previews the item beside the table (or in a dialog when narrow) either way, except on a
   * phone, where it calls this to open the page.
   */
  readonly onEntityItemClick?: (item: EntityItem) => void;
  /**
   * The address of an item's own page, when the host has one: the row titles become real links to
   * it, the plain click still going through `onEntityItemClick`.
   */
  readonly entityItemHref?: (item: EntityItem) => string | undefined;
  /**
   * Fired when the user paginates; receives the target page's href
   * (`collection.nextHref` / `collection.prevHref`).
   */
  readonly onPageChange?: (href: string | undefined) => void;
  /** Current filter values, keyed by search property name. Defaults to no filters applied. */
  readonly filters?: Record<string, string>;
  /** Fired when the user changes or clears a filter; receives the full next filters map. */
  readonly onFiltersChange?: (filters: Record<string, string>) => void;
  /** Currently active sort value, e.g. `"name,asc"`. Defaults to no sort applied. */
  readonly currentSort?: string;
  /** Fired when the user changes or clears the sort; receives the next sort value (or `undefined`). */
  readonly onSortChange?: (sort: string | undefined) => void;
  /** Fired when the user clicks create; offered when the collection has no items. */
  readonly onCreateItemClick?: () => void;
  /**
   * Fired when the browser starts or stops showing the empty-collection state, so the host can
   * drop its own create action while the state offers one. Fires `false` again when the state
   * goes or the browser unmounts; nothing fires for a collection that is never empty.
   */
  readonly onEmptyChange?: (empty: boolean) => void;
  /** When `false`, rows don't have delete buttons and the empty state has no create button. Defaults to `true`. */
  readonly allowEdit?: boolean;
}

/**
 * App-agnostic collection view: fetches the entity's items and renders the filter form, table,
 * and pagination controls. All routing / navigation / page chrome is supplied by the caller
 * through `onEntityItemClick`, `onPageChange`, `onFiltersChange` — this component performs no
 * navigation itself and renders no toolbar/layout (the view above it draws those).
 *
 * Filters render through `@contentgrid/features/hal-forms`'s generic `HalFormsContainer` rather
 * than the earlier `FilterSidebar` pattern (`@contentgrid/ui`) — `resolveHalFormsFields` derives
 * the same two-column layout and field kinds (including `autocomplete` for a prefix/full-text
 * search property) directly from the search template, already deduplicated (hidden properties
 * excluded, redundant exact-match/range siblings suppressed). `../search/filter-properties`'s
 * remaining functions reuse that same `fields` list as their source of truth for how a filter
 * value round-trips to/from the raw `filters: Record<string, string>` contract this view's own
 * caller-facing props keep (URL-state-backed, per `filter-url-state.ts`) — there's no separate
 * view-model list to keep in sync with `fields` any more. `FilterSidebar` itself is now unused
 * by this view; it's fine to remove it or its own `TypeaheadTextFilter` next, but neither is
 * touched here.
 *
 * The browser also owns the row preview: clicking a row (or pressing Enter/Space on it) shows the
 * item beside the table, or in a dialog when the window is narrow, as the list currently has it.
 */
export function EntityItemCollectionBrowser({
  profile,
  pageUrl,
  onEntityItemClick,
  entityItemHref,
  onPageChange,
  filters = EMPTY_FILTERS,
  onFiltersChange,
  currentSort,
  onSortChange,
  onCreateItemClick,
  onEmptyChange,
  allowEdit = true,
}: Readonly<EntityItemCollectionBrowserProps>) {
  const { collection, toolbarActions, filterDialog, tableProps } = useEntityItemCollectionSearch({
    profile,
    pageUrl,
    onPageChange,
    filters,
    onFiltersChange,
    currentSort,
    onSortChange,
  });

  const data = useMemo(
    () => (allowEdit ? collection.data : collection.data?.toReadOnly()),
    [collection.data, allowEdit],
  );

  // Start screen only for an unfiltered first page with no items; it replaces the search bar and
  // the table, as there is nothing to search, filter or sort. A filtered search keeps both so its
  // filters stay reachable. Placeholder data is the previous search's result, so it
  // can't tell whether this search is empty.
  const activeFilterCount = Object.values(filters).filter(Boolean).length;
  const isEmptyCollection =
    collection.isSuccess &&
    !collection.isPlaceholderData &&
    data !== undefined &&
    data.items.length === 0 &&
    !data.hasPrevious &&
    activeFilterCount === 0;

  // Filters that match nothing: the table gives way to a notice, the search bar stays. Without
  // `onFiltersChange` there is nothing to clear, so the table keeps its own empty row.
  const isNoMatch =
    collection.isSuccess &&
    !collection.isPlaceholderData &&
    collection.data.items.length === 0 &&
    !collection.data.hasPrevious &&
    activeFilterCount > 0 &&
    onFiltersChange !== undefined;

  const onEmptyChangeRef = useRef(onEmptyChange);
  onEmptyChangeRef.current = onEmptyChange;
  useEffect(() => {
    if (!isEmptyCollection) return;
    onEmptyChangeRef.current?.(true);
    // Also on unmount, so a host never keeps a state this browser no longer shows.
    return () => onEmptyChangeRef.current?.(false);
  }, [isEmptyCollection]);

  // The preview: beside the table from a window width of 1200 px, in a dialog below it. On a phone
  // a row opens the item's page instead (see `handlePreview`).
  // Where focus goes when the previewed row is no longer listed.
  const tableRegionRef = useRef<HTMLDivElement>(null);
  const isWide = useWindowWidthAtLeast(PANE_MIN_WINDOW_WIDTH);
  const isPhone = !useWindowWidthAtLeast(PHONE_MAX_WINDOW_WIDTH);
  const splitPaneRef = useRef<SplitPaneHandle>(null);
  const [previewedId, setPreviewedId] = useState<string>();
  // The row the preview was opened from, to give focus back to when the preview closes.
  const previewRowRef = useRef<HTMLElement | null>(null);
  const wasPreviewOpenRef = useRef(false);
  // Whether focus is inside the wide pane. Removing the focused element fires no blur, so this
  // is still set when the pane closes with its focus in it.
  const paneHasFocusRef = useRef(false);
  // Set when the pane is closed from its resize handle: focus was on the handle, which is gone.
  const closedFromHandleRef = useRef(false);

  // Crossing the width closes the preview rather than moving it between pane and dialog.
  const [previewWasWide, setPreviewWasWide] = useState(isWide);
  if (previewWasWide !== isWide) {
    setPreviewWasWide(isWide);
    setPreviewedId(undefined);
  }

  // The item as the shown page has it, so a refetch shows its new values. When the shown page
  // no longer has it (filter, sort, page change, delete), the preview closes. While a new page
  // loads, the previous page stays shown, so this happens once the new page is in.
  const previewedItem = previewedId ? data?.findById(previewedId) : undefined;
  if (previewedId && data && !previewedItem) {
    setPreviewedId(undefined);
  }
  const isPreviewOpen = previewedItem !== undefined;

  // The narrow dialog keeps showing the last previewed item while it animates closed. Looking
  // the item up gives a new object per render, so only a different item updates it.
  const [lastPreviewedItem, setLastPreviewedItem] = useState<EntityItem>();
  if (previewedItem && previewedItem.id !== lastPreviewedItem?.id) {
    setLastPreviewedItem(previewedItem);
  }
  const dialogItem = previewedItem ?? lastPreviewedItem;

  function handlePreview(item: EntityItem) {
    // A phone has no room for a preview: the row opens the item's page, as the row menu's Open does.
    if (isPhone && onEntityItemClick) {
      onEntityItemClick(item);
      return;
    }
    // A row has focus here: clicking it or pressing Enter/Space on it focuses it.
    previewRowRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPreviewedId(item.id);
  }

  function closePreview() {
    setPreviewedId(undefined);
  }

  /** Focuses the row the preview was opened from, falling back to the table region once it is gone. */
  function focusRowOrTableRegion() {
    const row = previewRowRef.current?.isConnected ? previewRowRef.current : tableRegionRef.current;
    row?.focus();
  }

  useLayoutEffect(() => {
    const pane = splitPaneRef.current;
    if (pane && isPreviewOpen && pane.isCollapsed()) pane.resize(PREVIEW_PANE_SIZE);
    if (pane && !isPreviewOpen && !pane.isCollapsed()) pane.collapse();

    // Closing the pane removes what had focus inside it; give focus back to the row. Focus that
    // was somewhere else stays there.
    const justClosed = wasPreviewOpenRef.current && !isPreviewOpen;
    const justOpened = !wasPreviewOpenRef.current && isPreviewOpen;
    wasPreviewOpenRef.current = isPreviewOpen;
    // Beside the table, the pane switches the table between the page's scroll and its own, which
    // resets both: keep the row the pane belongs to where the user can see it.
    if (isWide && (justOpened || justClosed) && previewRowRef.current?.isConnected) {
      revealRow(previewRowRef.current);
    }
    if (justClosed && (paneHasFocusRef.current || closedFromHandleRef.current)) {
      focusRowOrTableRegion();
    }
    if (!isPreviewOpen) {
      paneHasFocusRef.current = false;
      closedFromHandleRef.current = false;
    }
  }, [isPreviewOpen]);

  // Page scroll: a listed table (or the skeleton rows standing in for it) grows with its rows and
  // the page scrolls, its header sticking to the top of it. With the pane open beside it (wide)
  // the table is as tall as the pane and scrolls on its own; the error and empty states fill the
  // height as before. Only classes and props change between the two, so the table never remounts.
  const pageScroll =
    (collection.isSuccess || collection.isPending) &&
    !isEmptyCollection &&
    !(isWide && isPreviewOpen);

  const previewPane = previewedItem && (
    <EntityItemPreviewPane
      entityItem={previewedItem}
      onClose={closePreview}
      onOpen={onEntityItemClick}
      openHref={entityItemHref?.(previewedItem)}
    />
  );

  const table = (
    <div
      ref={tableRegionRef}
      role="region"
      aria-label={`${profile.pluralName} table`}
      tabIndex={-1}
      aria-busy={collection.isPending || undefined}
      className={pageScroll ? "outline-none" : "h-full outline-none"}
    >
      {collection.isError && (
        <EntityItemCollectionLoadError
          pluralName={profile.pluralName}
          error={collection.error}
          onRetry={() => void collection.refetch()}
        />
      )}

      {isEmptyCollection && (
        <EntityItemCollectionEmptyState
          profile={profile}
          onCreateItemClick={allowEdit ? onCreateItemClick : undefined}
        />
      )}

      {isNoMatch && (
        <EntityItemCollectionNoMatch profile={profile} onClearFilters={() => onFiltersChange({})} />
      )}

      {(collection.isPending ||
        (collection.isSuccess && data && !isEmptyCollection && !isNoMatch)) && (
        <EntityItemCollectionTable
          className={pageScroll ? undefined : "h-full"}
          pageScroll={pageScroll}
          look="collection"
          // The page title shows the count.
          showItemCount={false}
          profile={profile}
          // Undefined while the first page loads: skeleton rows.
          collection={data}
          // The previous search's rows, dimmed until the new ones arrive.
          stale={collection.isPlaceholderData}
          onEntityItemClick={handlePreview}
          onEntityItemOpen={onEntityItemClick}
          entityItemHref={entityItemHref}
          currentItem={previewedItem}
          onPageChange={onPageChange}
          {...tableProps}
          // Without a search bar (no `onFiltersChange`), the table keeps the controls itself.
          tableActions={onFiltersChange ? undefined : toolbarActions}
        />
      )}
    </div>
  );

  return (
    <div className={pageScroll ? "flex flex-col" : "flex h-full min-h-0 flex-col"}>
      {/* From the profile on, so it is there while the page loads, fails or is empty too. The
          count is the shown search's own total; while a new search loads, the previous one's. */}
      <EntityItemCollectionTitle
        profile={profile}
        total={collection.data?.totalItems}
        loading={collection.isPending}
        empty={isEmptyCollection}
        isFiltered={activeFilterCount > 0}
      />

      {onFiltersChange && !isEmptyCollection && (
        <EntitySearchBar
          className="shrink-0 py-4"
          profileEntity={profile}
          filters={filters}
          onFiltersChange={onFiltersChange}
          currentSort={currentSort}
          actions={toolbarActions}
          hideClearAll={isNoMatch}
        />
      )}

      <div
        className={`pb-4 ${pageScroll ? "" : "min-h-0 flex-1"} ${onFiltersChange ? "" : "pt-4"}`}
      >
        {isWide ? (
          // The pane's panel is always there, collapsed while nothing is previewed, so opening
          // the pane never remounts the table.
          <ResizableSplitLayout
            left={table}
            right={
              previewPane && (
                // Escape closes the pane, unless an inner control (an open select, say) took it.
                <div
                  className="h-full"
                  onFocusCapture={() => {
                    paneHasFocusRef.current = true;
                  }}
                  onBlurCapture={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget)) {
                      paneHasFocusRef.current = false;
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && !event.defaultPrevented) closePreview();
                  }}
                >
                  {previewPane}
                </div>
              )
            }
            defaultRightSize={0}
            minLeftSize={320}
            minRightSize={360}
            rightCollapsible
            rightCollapsedSize={0}
            rightPanelRef={splitPaneRef}
            // Dragging the pane shut closes it like its Close button.
            onRightCollapsedChange={(collapsed) => {
              if (!collapsed) return;
              // The pane's own collapse after a close reports here too, with nothing open.
              if (isPreviewOpen) closedFromHandleRef.current = true;
              closePreview();
            }}
            resizable={isPreviewOpen}
            handleLabel="Resize preview"
            // While closed there is nothing to separate: no line, no gutter, no separator.
            handleHidden={!isPreviewOpen}
            handleClassName="mx-2"
            // The page scrolls while the pane is closed, so the layout is as tall as the table.
            fitContentHeight={pageScroll}
          />
        ) : (
          table
        )}
      </div>

      {!isWide && (
        <Dialog open={isPreviewOpen} onOpenChange={(open) => !open && closePreview()}>
          {/* The pane draws its own Close button; the footer has another. */}
          <DialogContent
            showCloseButton={false}
            // Focus the dialog itself rather than its first button, the pane's Close: focusing a
            // button opens its tooltip, which the first Escape would close instead of the dialog.
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              (event.currentTarget as HTMLElement).focus();
            }}
            // Back to the row on close, also when a refetch removed it.
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              focusRowOrTableRegion();
            }}
            // A dialog overlays the window rather than filling a parent, so it is sized to the
            // window, like the create form's preview dialog.
            className="flex h-[80vh] flex-col gap-0 border-0 p-0 sm:max-w-3xl"
          >
            {/* Names the dialog after the item, like the pane's region. */}
            <DialogTitle asChild>
              <div className="sr-only">
                {dialogItem ? (
                  <EntityItemReference item={dialogItem} size="sm" />
                ) : (
                  `${profile.singularName} preview`
                )}
              </div>
            </DialogTitle>
            <DialogDescription className="sr-only">
              The item's preview and details.
            </DialogDescription>
            <div className="min-h-0 flex-1">
              {dialogItem && (
                <EntityItemPreviewPane entityItem={dialogItem} onClose={closePreview} bare />
              )}
            </div>
            <div className="flex items-center gap-2 border-t px-5 py-3.5">
              <Button
                variant="ghost"
                className="h-9 rounded-lg px-3.5 text-[13.5px] font-semibold text-(--text-dim) dark:text-muted-foreground"
                onClick={closePreview}
              >
                Close
              </Button>
              <div className="flex-1" />
              {dialogItem && onEntityItemClick && (
                <Button
                  className="h-9 rounded-lg px-3.5 text-[13.5px] font-semibold"
                  onClick={() => onEntityItemClick(dialogItem)}
                >
                  Open {profile.singularName.toLowerCase()}
                </Button>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {filterDialog}
    </div>
  );
}

const EMPTY_FILTERS: Record<string, string> = {};
