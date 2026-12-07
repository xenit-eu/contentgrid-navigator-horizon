import { type ReactNode, useEffect, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { QueryClient, QueryClientProvider, useIsFetching } from "@tanstack/react-query";
import { userEvent, within } from "storybook/test";
import { NavigatorDataProvider, type TypedFetch, useEntityItem } from "@contentgrid/navigator-data";
import { useEntityDisplayPreferencesStore } from "../preferences";
import {
  INVOICE_ITEM_URL,
  LINE_ITEM_ITEM_URL,
  PREVIEW_PROFILE_URL,
  type PreviewPaneFixtureOptions,
  createPreviewPaneFetch,
} from "../test-fixtures/preview-pane";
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
 * Whether the stories' requests have all finished and stayed so for a moment. A request starts
 * only once the one before it is answered (profiles, then the item, then its relations), so
 * "nothing is fetching" alone can be true between two of them.
 */
function useSettled(delayMs = 300) {
  const fetching = useIsFetching();
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (fetching > 0) {
      setSettled(false);
      return;
    }
    const timer = setTimeout(() => setSettled(true), delayMs);
    return () => clearTimeout(timer);
  }, [fetching, delayMs]);
  return settled;
}

/** Busy, as the visual suite waits for, from the first commit until every request is answered. */
function StoryFrame({
  children,
  width,
  height,
  hanging = false,
}: Readonly<{ children: ReactNode; width: number; height: number; hanging?: boolean }>) {
  // A request that is never answered keeps the queries fetching: wait a fixed moment instead.
  const queriesSettled = useSettled();
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), 1500);
    return () => clearTimeout(timer);
  }, []);
  const settled = hanging ? waited : queriesSettled;
  return (
    <div
      className="bg-background overflow-hidden p-6"
      style={{ width, height }}
      aria-busy={settled ? undefined : true}
    >
      {children}
    </div>
  );
}

function Providers({
  options,
  children,
}: Readonly<{ options?: PreviewPaneFixtureOptions; children: ReactNode }>) {
  const [queryClient] = useState(() => new QueryClient());
  const [apiFetch] = useState(() => createPreviewPaneFetch(options) as unknown as TypedFetch);
  const [contentFetch] = useState(() =>
    Object.assign(createPreviewPaneFetch(options) as unknown as TypedFetch, {
      withUploadProgress: () => apiFetch,
    }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <NavigatorDataProvider
        apiFetch={apiFetch}
        contentFetch={contentFetch}
        profileUrl={PREVIEW_PROFILE_URL}
      >
        {children}
      </NavigatorDataProvider>
    </QueryClientProvider>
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
}: Readonly<{
  url?: string;
  variation?: EntityItemVariation;
  options?: PreviewPaneFixtureOptions;
  toolbarHidden?: boolean;
  width?: number;
  height?: number;
}>) {
  return (
    <Providers options={{ ...options, withTemplates: toolbarHidden || options?.withTemplates }}>
      <StoryFrame width={width} height={height} hanging={options?.relations === "pending"}>
        <Item url={url} variation={variation} toolbarHidden={toolbarHidden} />
      </StoryFrame>
    </Providers>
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
