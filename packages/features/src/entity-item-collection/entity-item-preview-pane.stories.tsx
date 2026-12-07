import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { QueryClient, QueryClientProvider, useIsFetching } from "@tanstack/react-query";
import {
  NavigatorDataProvider,
  type TypedFetch,
  useEntityItem,
  useProfileEntity,
} from "@contentgrid/navigator-data";
import { useEntityDisplayPreferencesStore } from "../preferences";
import {
  INVOICE_ITEM_URL,
  PREVIEW_PROFILE_URL,
  type PreviewPaneFixtureOptions,
  SUPPLIER_ITEM_URL,
  createPreviewPaneFetch,
} from "../test-fixtures/preview-pane";
import { EntityItemCollectionBrowser } from "./entity-item-collection-browser";
import { EntityItemPreviewPane } from "./entity-item-preview-pane";

/** The titles and subtitles the sample entities show, as the entity's display settings. */
function usePreviewDisplaySettings() {
  const { setOverride } = useEntityDisplayPreferencesStore.getState();
  setOverride(PREVIEW_PROFILE_URL, "invoice", {
    nameAttribute: "reference",
    subtitleAttribute: "supplier_name",
    visibleColumns: ["amount", "issued", "paid"],
  });
  setOverride(PREVIEW_PROFILE_URL, "supplier", {
    nameAttribute: "name",
    subtitleAttribute: "city",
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
  busy = false,
  width,
  height,
}: Readonly<{ children: ReactNode; busy?: boolean; width: number; height: number }>) {
  const settled = useSettled();
  return (
    <div
      className="overflow-hidden"
      style={{ width, height }}
      aria-busy={!settled || busy ? true : undefined}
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

/** The pane on the sample item at `url`; `showDetails` switches it to Details once it shows. */
function PaneOnItem({ url, showDetails }: Readonly<{ url: string; showDetails?: boolean }>) {
  const item = useEntityItem({ url });
  const rootRef = useRef<HTMLDivElement>(null);
  const loaded = item.data !== undefined;

  useEffect(() => {
    if (!showDetails || !loaded) return;
    const tab = Array.from(
      rootRef.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [],
    ).find((candidate) => candidate.textContent === "Details");
    // Radix tabs switch on a primary-button mouse down.
    tab?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    // radix-ui 1.8.1's tabs also focus the trigger on mousedown, and a synthetic event leaves it
    // :focus-visible, which would draw a focus ring into the snapshot. A real click would not.
    tab?.blur();
  }, [showDetails, loaded]);

  return (
    <div ref={rootRef} className="h-full">
      {item.data && (
        <EntityItemPreviewPane
          entityItem={item.data}
          onClose={() => {}}
          onOpen={() => {}}
          openHref="#item-page"
        />
      )}
    </div>
  );
}

function PaneStory({
  url = INVOICE_ITEM_URL,
  options,
  showDetails,
}: Readonly<{ url?: string; options?: PreviewPaneFixtureOptions; showDetails?: boolean }>) {
  return (
    <Providers options={options}>
      <StoryFrame width={520} height={showDetails ? 860 : 600}>
        <PaneOnItem url={url} showDetails={showDetails} />
      </StoryFrame>
    </Providers>
  );
}

const meta = {
  title: "Features/EntityItemCollection/EntityItemPreviewPane",
  tags: ["autodocs", "async-content"],
  parameters: { layout: "centered" },
  beforeEach: usePreviewDisplaySettings,
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** An invoice with a file: tile, title and subtitle, the Preview / Details switch, Open and Close. */
export const PreviewWithFile: Story = {
  render: () => <PaneStory />,
};

/** The attribute-less Preview tab of an item whose content attribute holds no file. */
export const NoFile: Story = {
  render: () => <PaneStory options={{ withFile: false }} />,
};

/** Flags as pills, the other attributes as a list, one history line and a box per relation. */
export const DetailsWithRelations: Story = {
  render: () => <PaneStory showDetails />,
};

/** A relation with nothing linked: "No item linked", and a count of 0 with "No items linked". */
export const DetailsEmptyRelations: Story = {
  render: () => <PaneStory showDetails options={{ relations: "empty" }} />,
};

/** An entity without content attributes: no switch, the details only. */
export const EntityWithoutContent: Story = {
  render: () => <PaneStory url={SUPPLIER_ITEM_URL} />,
};

/**
 * Below 1200 px the preview opens in a dialog, with a footer: Close on the left and "Open
 * invoice" on the right. The story sets the window width the browser reads to 1000 and opens the
 * first row itself, as the visual suite does not click.
 */
export const DialogWithFooter: Story = {
  // Open-portal story: the modal scrim composites into axe's background calc, so the list rows
  // behind the dialog read as ~1.1-1.3:1 (false positives). Exempt from color-contrast only.
  tags: ["axe-no-contrast"],
  beforeEach: () => {
    usePreviewDisplaySettings();
    const original = window.innerWidth;
    window.innerWidth = 1000;
    return () => {
      window.innerWidth = original;
    };
  },
  render: () => (
    <Providers>
      <DialogStory />
    </Providers>
  ),
};

function DialogStory() {
  const profile = useProfileEntity({ name: "invoice" });
  const rootRef = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (opened) return;
    const timer = setInterval(() => {
      // A listed row, not the header or a skeleton row while the page loads.
      const row = Array.from(
        rootRef.current?.querySelectorAll<HTMLElement>('[role="row"]') ?? [],
      ).find((candidate) => candidate.textContent?.includes("INV-"));
      if (row) {
        row.click();
        setOpened(true);
      }
    }, 50);
    return () => clearInterval(timer);
  }, [opened]);

  // The dialog is in a portal, with its image loaded: busy until then, so the screenshot waits.
  useEffect(() => {
    if (!opened || ready) return;
    const timer = setInterval(() => {
      const image = document.querySelector<HTMLImageElement>('[role="dialog"] img');
      if (image?.complete && image.naturalWidth > 0) setReady(true);
    }, 50);
    return () => clearInterval(timer);
  }, [opened, ready]);

  return (
    <StoryFrame width={900} height={600} busy={!ready}>
      <div ref={rootRef} className="h-full">
        {profile.data && (
          <EntityItemCollectionBrowser profile={profile.data} onEntityItemClick={() => {}} />
        )}
      </div>
    </StoryFrame>
  );
}
