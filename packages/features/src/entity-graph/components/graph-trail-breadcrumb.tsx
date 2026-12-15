import { Fragment } from "react";
import { CaretRightIcon, PathIcon } from "@phosphor-icons/react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@contentgrid/ui";

export interface GraphTrailBreadcrumbEntry {
  readonly id: string;
  readonly label: string;
  /** Title of the relation this entry was reached through (absent for the root). */
  readonly viaTitle?: string;
}

export interface GraphTrailBreadcrumbProps {
  readonly entries: readonly GraphTrailBreadcrumbEntry[];
  /** Return to the trail entry at `index` (FR-014). */
  readonly onReturn: (index: number) => void;
}

/**
 * The path of explored items from the root to the current focus, drawn as the graph's own toolbar
 * row. Every earlier entry is a one-click way back; the relation walked between two entries is
 * shown as a small caption on the separator. Scrolls sideways when the path is long.
 */
export function GraphTrailBreadcrumb({ entries, onReturn }: Readonly<GraphTrailBreadcrumbProps>) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <PathIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <Breadcrumb aria-label="Explored path" className="scrollbar-subtle min-w-0 overflow-x-auto">
        <BreadcrumbList className="flex-nowrap gap-1 whitespace-nowrap sm:gap-1">
          {entries.map((entry, index) => {
            const isLast = index === entries.length - 1;
            return (
              <Fragment key={entry.id}>
                {index > 0 ? (
                  <BreadcrumbSeparator className="[&>svg]:size-auto">
                    <span className="flex items-center gap-1 px-0.5 text-muted-foreground">
                      <CaretRightIcon className="size-3" aria-hidden />
                      {entry.viaTitle ? (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11.5px] font-medium">
                          {entry.viaTitle}
                        </span>
                      ) : null}
                      {entry.viaTitle ? <CaretRightIcon className="size-3" aria-hidden /> : null}
                    </span>
                  </BreadcrumbSeparator>
                ) : null}
                <BreadcrumbItem>
                  {isLast ? (
                    <BreadcrumbPage
                      className="max-w-56 truncate px-1.5 text-[13px] font-semibold"
                      title={entry.label}
                    >
                      {entry.label}
                    </BreadcrumbPage>
                  ) : (
                    <button
                      type="button"
                      className="max-w-44 truncate rounded-md px-1.5 py-1 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      title={entry.label}
                      onClick={() => onReturn(index)}
                    >
                      {entry.label}
                    </button>
                  )}
                </BreadcrumbItem>
              </Fragment>
            );
          })}
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  );
}
