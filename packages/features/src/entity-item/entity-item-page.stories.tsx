import { type ReactNode, useEffect, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { expect, userEvent, within } from "storybook/test";
import { useEntityItem } from "@contentgrid/navigator-data";
import { useEntityDisplayPreferencesStore } from "../preferences";
import {
  INVOICE_ITEM_URL,
  LINE_ITEM_ITEM_URL,
  PREVIEW_PROFILE_URL,
  type PreviewPaneFixtureOptions,
} from "../test-fixtures/preview-pane";
import { PreviewPaneProviders, useSettled } from "../test-fixtures/preview-pane-story";
import { EntityItemAutoVariation } from "./variations/entity-item-auto-variation";
import type { EntityItemVariation } from "./variations/entity-item-auto-variation";

/** The titles the sample entities show, as the entity's display settings. */
function useItemPageDisplaySettings() {
  const { setOverride } = useEntityDisplayPreferencesStore.getState();
  setOverride(PREVIEW_PROFILE_URL, "invoice", {
    nameAttribute: "reference",
    subtitleAttribute: "supplier_name",
  });
  setOverride(PREVIEW_PROFILE_URL, "lineItem", { nameAttribute: "description" });
}

/**
 * The edit form guards unsaved changes through the router, so an editing story needs one: a memory
 * router whose only page is `children`.
 */
function WithRouter({ children }: Readonly<{ children: ReactNode }>) {
  const [router] = useState(() => {
    const root = createRootRoute();
    const index = createRoute({
      getParentRoute: () => root,
      path: "/",
      component: () => children,
    });
    return createRouter({
      routeTree: root.addChildren([index]),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
  });
  return <RouterProvider router={router} />;
}

/** Fired when a story's `play` has finished, for a frame that stays busy until then. */
const PLAYED_EVENT = "item-page-story-played";

/** Busy, as the visual suite waits for, from the first commit until every request is answered. */
function StoryFrame({
  children,
  width,
  height,
  hanging = false,
  awaitPlay = false,
  scrollable = false,
}: Readonly<{
  children: ReactNode;
  width: number;
  height: number;
  hanging?: boolean;
  /** Stays busy until the story's `play` has finished, so a snapshot shows what it did. */
  awaitPlay?: boolean;
  /** The frame scrolls, like the page does: for a form longer than the frame. */
  scrollable?: boolean;
}>) {
  // A request that is never answered keeps the queries fetching: wait a fixed moment instead.
  const queriesSettled = useSettled();
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), 1500);
    return () => clearTimeout(timer);
  }, []);
  const [played, setPlayed] = useState(!awaitPlay);
  useEffect(() => {
    const onPlayed = () => setPlayed(true);
    window.addEventListener(PLAYED_EVENT, onPlayed);
    return () => window.removeEventListener(PLAYED_EVENT, onPlayed);
  }, []);
  const settled = (hanging ? waited : queriesSettled) && played;
  return (
    <div
      className={`bg-background p-6 ${scrollable ? "overflow-auto" : "overflow-hidden"}`}
      style={{ width, height }}
      aria-busy={settled ? undefined : true}
    >
      {children}
    </div>
  );
}

function Item({
  url,
  variation,
  toolbarHidden,
}: Readonly<{ url: string; variation: EntityItemVariation; toolbarHidden?: boolean }>) {
  const item = useEntityItem({ url });
  if (!item.data) return null;
  return (
    <EntityItemAutoVariation
      entityItem={item.data}
      variation={variation}
      onDeleted={toolbarHidden ? () => {} : undefined}
    />
  );
}

function ItemPageStory({
  url = INVOICE_ITEM_URL,
  variation = "attribute-focus",
  options,
  toolbarHidden,
  width = 1000,
  height = 1100,
  awaitPlay,
  scrollable,
}: Readonly<{
  url?: string;
  variation?: EntityItemVariation;
  options?: PreviewPaneFixtureOptions;
  toolbarHidden?: boolean;
  width?: number;
  height?: number;
  awaitPlay?: boolean;
  scrollable?: boolean;
}>) {
  return (
    <PreviewPaneProviders
      options={{ ...options, withTemplates: toolbarHidden || options?.withTemplates }}
    >
      <StoryFrame
        width={width}
        height={height}
        hanging={options?.relations === "pending"}
        awaitPlay={awaitPlay}
        scrollable={scrollable}
      >
        <Item url={url} variation={variation} toolbarHidden={toolbarHidden} />
      </StoryFrame>
    </PreviewPaneProviders>
  );
}

const meta = {
  title: "Features/EntityItem/ItemPage",
  tags: ["autodocs", "async-content"],
  parameters: { layout: "centered" },
  beforeEach: useItemPageDisplaySettings,
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Stacked layout. The header has the entity's name as an eyebrow, its tile, the title and one pill
 * per true/false attribute: true (green check), false (red cross) and not set (neutral dash). The
 * attribute list shows every value type: text, number, date, the three true/false pills, tags, a
 * file with its Download button and an empty value (a dash).
 */
export const StackedWithFlags: Story = {
  render: () => <ItemPageStory />,
};

/** An item with no true/false attribute: no pills under the title. */
export const StackedWithoutFlags: Story = {
  render: () => <ItemPageStory url={LINE_ITEM_ITEM_URL} height={420} />,
};

/**
 * The attribute list when no file is stored: the file attribute shows a muted dash and no
 * Download button.
 */
export const AttributeListWithoutFile: Story = {
  render: () => <ItemPageStory options={{ withFile: false }} height={760} />,
};

/**
 * The attribute list when the user may not access the content (the platform omits the content
 * links): the accessor does not see the file attributes as content, so no file row shows.
 */
export const AttributeListWithoutContentLink: Story = {
  render: () => <ItemPageStory options={{ contentLinks: false }} height={760} />,
};

/** Side by side: the same header over the attributes and the relations. */
export const SideBySide: Story = {
  render: () => <ItemPageStory variation="side-by-side" height={860} />,
};

/** The content-focus panel carries the same header at its own size (26px tile, 19px title). */
export const ContentFocusPanelHeader: Story = {
  render: () => <ItemPageStory variation="content-focus" width={1180} height={700} />,
};

/**
 * Toolbar hidden: with no toolbar to carry them, Delete sits at the right of the header and the
 * Attributes section keeps its own Edit button.
 */
export const ToolbarHiddenStacked: Story = {
  render: () => <ItemPageStory toolbarHidden />,
};

/** Toolbar hidden, side by side: Edit sits next to the Attributes heading. */
export const ToolbarHiddenSideBySide: Story = {
  render: () => <ItemPageStory variation="side-by-side" toolbarHidden height={860} />,
};

/**
 * Jump-to row: a chip per relation, name first, then its count. A relation with nothing linked
 * shows a muted 0.
 */
export const JumpToZeroCounts: Story = {
  render: () => <ItemPageStory options={{ relations: "empty" }} height={620} />,
};

/** Jump-to row while the counts load: faded chips with a small placeholder in place of the count. */
export const JumpToLoadingCounts: Story = {
  render: () => <ItemPageStory options={{ relations: "pending" }} height={620} />,
};

/** Side by side with nothing linked: the to-many relations stay closed, the to-one stays open. */
export const SideBySideEmptyRelations: Story = {
  render: () => (
    <ItemPageStory variation="side-by-side" options={{ relations: "empty" }} height={860} />
  ),
};

/** Below 900px the relations move under the attributes, as one column. */
export const SideBySideNarrow: Story = {
  render: () => <ItemPageStory variation="side-by-side" width={860} height={1500} />,
};

/**
 * History with both lines: "Created 15 May 2026 by Agent Smith" (a date older than 30 days is
 * written out) and "Last modified 2 days ago by Sam Peeters" (a recent one is relative, with the
 * full date in a tooltip).
 */
export const HistoryStacked: Story = {
  render: () => <ItemPageStory options={{ relations: "empty" }} height={1100} />,
};

/** History when the item has dates but no users: "Created 15 May 2026", "Last modified 2 days ago". */
export const HistoryDatesOnly: Story = {
  render: () => <ItemPageStory options={{ audit: "dates", relations: "empty" }} height={1100} />,
};

/** History when the item has users but no dates: "Created by Agent Smith". */
export const HistoryUsersOnly: Story = {
  render: () => <ItemPageStory options={{ audit: "users", relations: "empty" }} height={1100} />,
};

/** Side by side: History is a box under the attributes, its two lines stacked. */
export const HistorySideBySide: Story = {
  render: () => (
    <ItemPageStory variation="side-by-side" options={{ relations: "empty" }} height={900} />
  ),
};

/**
 * The content-focus panel with its History section closed: its header says "Modified 2 days ago"
 * on the right. Open, the section shows the two lines and the header says nothing.
 */
export const ContentFocusPanelHistoryCollapsed: Story = {
  render: () => <ItemPageStory variation="content-focus" width={1180} height={1000} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: "History" }));
    // Without the focus ring the click leaves on the header.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  },
};

/**
 * Plays the edit steps of the stories below: Edit, a changed amount (so it is marked Modified), a
 * cleared required reference, then Save changes, which shows the reference's error and the status line
 * "2 fields changed · 1 to fix".
 */
async function editWithOneChangeAndOneError(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  await userEvent.click(await canvas.findByRole("button", { name: "Edit" }));
  const amount = await canvas.findByLabelText("Amount");
  await userEvent.clear(amount);
  await userEvent.type(amount, "26400");
  await userEvent.clear(canvas.getByLabelText(/^Reference/));
  await userEvent.click(canvas.getByRole("button", { name: "Save changes" }));
  // Without the focus ring the click leaves on the button.
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  window.dispatchEvent(new Event(PLAYED_EVENT));
}

/** Edit mode, stacked: the amber eyebrow, the required note and the pinned action bar. */
export const EditingStacked: Story = {
  render: () => (
    <WithRouter>
      <ItemPageStory
        options={{ withTemplates: true, fullUpdateForm: true }}
        height={1250}
        awaitPlay
      />
    </WithRouter>
  ),
  play: async ({ canvasElement }) => editWithOneChangeAndOneError(canvasElement),
};

/**
 * Edit mode, side by side: a changed field (amber border and Modified tag), a required field with
 * its error, the status line and the note above the relations. The one to compare with the
 * design's edit board.
 */
export const EditingSideBySide: Story = {
  render: () => (
    <WithRouter>
      <ItemPageStory
        variation="side-by-side"
        options={{ withTemplates: true, fullUpdateForm: true }}
        width={1100}
        height={1250}
        awaitPlay
      />
    </WithRouter>
  ),
  play: async ({ canvasElement }) => editWithOneChangeAndOneError(canvasElement),
};

/** Edit mode in the content-focus panel: the eyebrow and the action bar, in the panel's rows. */
export const EditingContentFocus: Story = {
  render: () => (
    <WithRouter>
      <ItemPageStory
        variation="content-focus"
        options={{ withTemplates: true, fullUpdateForm: true }}
        width={1180}
        height={1000}
        awaitPlay
      />
    </WithRouter>
  ),
  play: async ({ canvasElement }) => editWithOneChangeAndOneError(canvasElement),
};

/**
 * Scrolls to the middle of the form (its centre at the scrolling box's centre) and checks the action bar is pinned: its bottom edge is the bottom of
 * the scrolling box it sits in, though the form continues below.
 */
async function scrollHalfwayAndCheckBarIsPinned(canvasElement: HTMLElement) {
  const bar = canvasElement.querySelector<HTMLElement>('[data-slot="edit-action-bar"]');
  if (!bar) throw new Error("No action bar");
  let scroller: HTMLElement | null = bar.parentElement;
  while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) {
    scroller = scroller.parentElement;
  }
  if (!scroller) throw new Error("The form has no scrolling box");
  const form = bar.closest("form");
  if (!form) throw new Error("No form");
  const centre = (box: HTMLElement) => {
    const rect = box.getBoundingClientRect();
    return rect.top + rect.height / 2;
  };
  scroller.scrollTop += centre(form) - centre(scroller);
  await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  const gap = scroller.getBoundingClientRect().bottom - bar.getBoundingClientRect().bottom;
  // Sticky pins at the inner edge of the box's padding: the frame's own padding is below the bar.
  const style = getComputedStyle(scroller);
  const inset = parseFloat(style.paddingBottom) + parseFloat(style.borderBottomWidth);
  await expect(Math.abs(gap - inset)).toBeLessThan(1.5);
  await expect(scroller.scrollTop).toBeGreaterThan(0);
  window.dispatchEvent(new Event(PLAYED_EVENT));
}

async function editThenScroll(canvasElement: HTMLElement) {
  await editWithOneChangeAndOneError(canvasElement);
  await scrollHalfwayAndCheckBarIsPinned(canvasElement);
}

/** A long stacked form, scrolled halfway: the bar stays at the bottom of the scrolling frame. */
export const EditingStackedScrolled: Story = {
  render: () => (
    <WithRouter>
      <ItemPageStory
        options={{ withTemplates: true, fullUpdateForm: true }}
        width={1000}
        height={560}
        awaitPlay
        scrollable
      />
    </WithRouter>
  ),
  play: async ({ canvasElement }) => editThenScroll(canvasElement),
};

/** Side by side, scrolled halfway: the left pane scrolls and the bar stays at its bottom. */
export const EditingSideBySideScrolled: Story = {
  render: () => (
    <WithRouter>
      <ItemPageStory
        variation="side-by-side"
        options={{ withTemplates: true, fullUpdateForm: true }}
        width={1100}
        height={620}
        awaitPlay
      />
    </WithRouter>
  ),
  play: async ({ canvasElement }) => editThenScroll(canvasElement),
};

/** Content focus, scrolled halfway: the details panel scrolls and the bar stays at its bottom. */
export const EditingContentFocusScrolled: Story = {
  render: () => (
    <WithRouter>
      <ItemPageStory
        variation="content-focus"
        options={{ withTemplates: true, fullUpdateForm: true }}
        width={1180}
        height={620}
        awaitPlay
      />
    </WithRouter>
  ),
  play: async ({ canvasElement }) => editThenScroll(canvasElement),
};

/**
 * The content-focus panel with the Line items relation open: each linked item is a card with its
 * title and up to three key values from its visible columns (the first plain, the others muted;
 * a true/false value as a "Taxable: True" pill, empty values left out). Five show at first, with
 * "5 of 7" and Load more under them.
 */
export const ContentFocusPanelLinkedItems: Story = {
  render: () => (
    <ItemPageStory
      variation="content-focus"
      options={{ richLineItems: true }}
      width={1180}
      height={1500}
    />
  ),
  beforeEach: () => {
    const { setOverride, clearOverride } = useEntityDisplayPreferencesStore.getState();
    setOverride(PREVIEW_PROFILE_URL, "lineItem", {
      nameAttribute: "description",
      visibleColumns: ["description", "amount", "quantity", "taxable", "note"],
    });
    return () => clearOverride(PREVIEW_PROFILE_URL, "lineItem");
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: /Line items/ }));
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  },
};
