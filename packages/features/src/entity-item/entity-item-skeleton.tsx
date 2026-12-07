import { Skeleton } from "@contentgrid/ui";

/** The bars' widths in px: the eyebrow, the title, and a label and a value for each list row. */
const EYEBROW_WIDTH = 70;
const TITLE_WIDTH = 260;
const LIST_ROWS = [
  [110, 200],
  [90, 150],
  [120, 180],
  [80, 120],
] as const;

/** The collection's skeleton bar: no pulse, `#dfe8f0` (the border colour in dark mode). */
const BAR = "block max-w-full animate-none rounded-[6px] bg-[#dfe8f0] dark:bg-border";

/**
 * The item page while it loads: skeleton bars for the eyebrow and the title, and a box with a row
 * of two bars (label, value) for each of four attributes. Announced like `LoadingPage` (a polite
 * status, busy, with "Loading…" for assistive tech).
 */
export function EntityItemSkeleton() {
  return (
    <div
      data-slot="entity-item-skeleton"
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex flex-col gap-3"
    >
      <Skeleton aria-hidden className={`${BAR} h-[9px]`} style={{ width: EYEBROW_WIDTH }} />
      <Skeleton aria-hidden className={`${BAR} h-[22px]`} style={{ width: TITLE_WIDTH }} />
      <div className="bg-background flex flex-col gap-3.5 rounded-xl border p-3.5">
        {LIST_ROWS.map(([labelWidth, valueWidth]) => (
          <div key={labelWidth} className="flex flex-wrap items-center gap-2">
            <Skeleton aria-hidden className={`${BAR} h-3`} style={{ width: labelWidth }} />
            <Skeleton aria-hidden className={`${BAR} h-3`} style={{ width: valueWidth }} />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
