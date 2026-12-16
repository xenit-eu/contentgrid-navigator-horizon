import { CaretDownIcon, ClockCounterClockwiseIcon } from "@phosphor-icons/react";
import {
  type EntityItem,
  type EntityItemVersion,
  useEntityItemVersionHistory,
} from "@contentgrid/navigator-data";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@contentgrid/ui";
import { formatVersionDate, versionName } from "./format-version";

export interface EntityItemVersionSelectorProps {
  /** The item's current state (never a historical version): its `cg:version-history` is listed. */
  readonly entityItem: EntityItem;
  /**
   * The `self` href of the version shown, or `undefined` while the current state is shown.
   */
  readonly selectedVersionHref: string | undefined;
  /**
   * Called with the chosen version's `self` href, or with `undefined` when the current version
   * is chosen (the page then shows the item itself again, editable as before).
   */
  readonly onSelectVersion: (versionHref: string | undefined) => void;
  readonly className?: string;
}

/**
 * The toolbar's version picker: a button naming the version shown ("Version 3", "current" when it
 * is the item's current state) that opens the item's version history, newest first, each version
 * with its number, what changed and when. Older pages load on request. Renders nothing for an
 * item without a `cg:version-history` link.
 */
export function EntityItemVersionSelector({
  entityItem,
  selectedVersionHref,
  onSelectVersion,
  className,
}: Readonly<EntityItemVersionSelectorProps>) {
  const history = useEntityItemVersionHistory(entityItem);
  if (entityItem.versionHistoryLink === null) return null;

  const pages = history.data?.pages ?? [];
  const versions: readonly EntityItemVersion[] = pages.flatMap((page) => page.versions);
  const currentVersionHref =
    pages[0]?.currentVersionHref ?? entityItem.currentVersionLink?.href ?? null;
  const selectedHref = selectedVersionHref ?? currentVersionHref ?? undefined;
  const shown = versions.find((version) => version.href === selectedHref);
  const isCurrent = selectedVersionHref === undefined || selectedVersionHref === currentVersionHref;

  let triggerText = "Versions";
  if (shown) triggerText = versionName(shown);
  else if (selectedVersionHref !== undefined) triggerText = "Older version";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={`Version history: ${triggerText}${isCurrent ? " (current)" : ""}`}
          className={[
            "h-9 gap-2 rounded-sm px-3.5 text-[13.5px] font-semibold shadow-none has-[>svg]:px-3.5",
            isCurrent ? "border-input" : "border-info-border bg-info text-info-foreground",
            className,
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <ClockCounterClockwiseIcon aria-hidden />
          {triggerText}
          {isCurrent && shown && (
            <span className="font-normal text-muted-foreground">· current</span>
          )}
          <CaretDownIcon className="size-3.5 opacity-60" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-96 w-80 overflow-y-auto">
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          Version history
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {history.isPending && (
          <div className="px-2 py-1.5 text-sm text-muted-foreground">Loading versions…</div>
        )}
        {history.isError && (
          <DropdownMenuItem
            onSelect={(event) => {
              event.preventDefault();
              void history.refetch();
            }}
          >
            <span className="text-destructive">Couldn't load the versions. Try again</span>
          </DropdownMenuItem>
        )}
        {history.isSuccess && versions.length === 0 && (
          <div className="px-2 py-1.5 text-sm text-muted-foreground">No versions yet.</div>
        )}
        <DropdownMenuRadioGroup
          value={selectedHref}
          onValueChange={(href) => onSelectVersion(href === currentVersionHref ? undefined : href)}
        >
          {versions.map((version) => {
            const date = formatVersionDate(version);
            const isCurrentVersion = version.href === currentVersionHref;
            return (
              <DropdownMenuRadioItem
                key={version.href}
                value={version.href}
                className="items-start py-2"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="flex items-center gap-2 font-medium">
                    {versionName(version)}
                    {isCurrentVersion && <Badge variant="secondary">Current</Badge>}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {[version.label, date].filter(Boolean).join(" · ")}
                  </span>
                </div>
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
        {history.hasNextPage && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={history.isFetchingNextPage}
              onSelect={(event) => {
                // Keep the menu open so the older versions show up in it.
                event.preventDefault();
                void history.fetchNextPage();
              }}
            >
              {history.isFetchingNextPage ? "Loading…" : "Load older versions"}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
