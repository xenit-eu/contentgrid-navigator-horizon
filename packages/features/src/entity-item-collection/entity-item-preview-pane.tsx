import {
  type ComponentProps,
  type MouseEvent,
  type RefObject,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { ArrowSquareOutIcon, FileIcon, XIcon } from "@phosphor-icons/react";
import { AttributeKind, type EntityItem } from "@contentgrid/navigator-data";
import {
  Button,
  IconBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  ToolbarIconButton,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@contentgrid/ui";
import {
  ContentAttributeSelector,
  ContentPreviewPanel,
  selectDefaultContentAttribute,
} from "../entity-item";
import { FileTile } from "../entity-item/attributes/renderers/file-tile";
import { useEntityItemHeading } from "../entity-item/variations/item-reference/use-entity-item-heading";
import { EntityItemPreviewDetails } from "./entity-item-preview-details";

const DETAILS_CLASS_NAME = "scrollbar-subtle absolute inset-0 overflow-auto bg-background";

/** The compact Preview / Details switch of the pane header: a segmented control, the active one filled. */
const SWITCH_LIST_CLASS_NAME =
  "group-data-[orientation=horizontal]/tabs:h-7 gap-0 rounded-none bg-transparent p-0";
const SWITCH_TRIGGER_CLASS_NAME =
  "border-input bg-background text-foreground dark:text-foreground hover:text-foreground -ml-px h-7 flex-none rounded-none px-2.5 py-0 text-[13px] font-semibold first:ml-0 first:rounded-l-lg last:rounded-r-lg data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:hover:text-primary-foreground data-[state=active]:shadow-none dark:data-[state=active]:border-primary dark:data-[state=active]:bg-primary dark:data-[state=active]:text-background dark:data-[state=active]:hover:text-background";

export interface EntityItemPreviewPaneProps {
  readonly entityItem: EntityItem;
  readonly onClose: () => void;
  /** Opens the item's own page. The header shows its Open button only with it. */
  readonly onOpen?: (item: EntityItem) => void;
  /** The item page's address, when the host has one, so Open is a real link. */
  readonly openHref?: string;
  /** Leaves out the pane's own border and rounded corners, for a host that draws the frame (the dialog). */
  readonly bare?: boolean;
}

/** The Preview tab's "No file" state: says what is missing and links to the details. */
function NoFileBody({
  attributeTitle,
  onShowDetails,
}: Readonly<{ attributeTitle: string; onShowDetails: () => void }>) {
  return (
    <div className="bg-muted text-(--text-dim) dark:text-muted-foreground flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-[13px]">
      <FileIcon className="size-7" aria-hidden />
      <b className="text-foreground">No file</b>
      <span>
        Nothing has been added to {attributeTitle}.{" "}
        <button
          type="button"
          onClick={onShowDetails}
          className="focus-visible:ring-ring rounded-sm underline outline-none focus-visible:ring-2"
        >
          Show details
        </button>
      </span>
    </div>
  );
}

/** The Open button of the pane header, an icon button with a tooltip: a link with an address. */
function OpenItemButton({
  item,
  onOpen,
  href,
}: Readonly<{ item: EntityItem; onOpen: (item: EntityItem) => void; href?: string }>) {
  function handleClick(event: MouseEvent<HTMLElement>) {
    // A modifier or middle click on a real link is left to the browser (new tab).
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onOpen(item);
  }
  const label = "Open item page";
  const props: ComponentProps<typeof Button> = {
    variant: "ghost",
    size: "icon-sm",
    className: "text-primary",
    "aria-label": label,
  };
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {href === undefined ? (
          <Button type="button" {...props} onClick={handleClick}>
            <ArrowSquareOutIcon aria-hidden />
          </Button>
        ) : (
          <Button asChild {...props}>
            <a href={href} onClick={handleClick}>
              <ArrowSquareOutIcon aria-hidden />
            </a>
          </Button>
        )}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/**
 * Moves focus to the Details panel once it has actually appeared. Radix renders a freshly shown
 * panel `hidden` for one commit and reveals it in the next, and only its children mount with that
 * second commit, so this runs when the panel can take focus. (An effect of the pane itself runs
 * while the panel is still `hidden`, where focus() does nothing.)
 */
function FocusDetailsOnMount({
  detailsRef,
  requested,
}: Readonly<{ detailsRef: RefObject<HTMLElement | null>; requested: RefObject<boolean> }>) {
  useEffect(() => {
    if (requested.current) {
      requested.current = false;
      detailsRef.current?.focus();
    }
  }, [detailsRef, requested]);
  return null;
}

/**
 * Side pane for the row clicked in a collection: the item's content preview, with its attributes
 * and relations shown over it on request. An entity without content attributes shows only those.
 *
 * The preview stays mounted while the details cover it, so a PDF stays on the page it was on.
 * The chosen content attribute and whether the details are shown carry over to the next row.
 * The pane is a region named after the item, so a screen reader can tell which item it shows.
 * The pane shows the item read-only (`allowEdit: false`, so `entityItem.toReadOnly()`): editing,
 * uploading and changing relations are left to the item's own page.
 */
export function EntityItemPreviewPane({
  entityItem,
  onClose,
  onOpen,
  openHref,
  bare = false,
}: Readonly<EntityItemPreviewPaneProps>) {
  // Read-only: no upload in the preview, and the details offer no change either.
  const item = useMemo(() => entityItem.toReadOnly(), [entityItem]);
  const profile = item.profileEntity;
  const [chosenAttributeName, setChosenAttributeName] = useState<string>();
  const [showDetails, setShowDetails] = useState(false);
  // "Show details" sits in the Preview panel, which turns inert; focus moves to Details after it.
  const detailsRef = useRef<HTMLDivElement>(null);
  const focusDetailsRef = useRef(false);
  const referenceId = useId();
  const { preferences, Icon, title, subtitle } = useEntityItemHeading(item);
  // The tile follows the item's file, as the row's title cell does.
  const fileAttributeName = selectDefaultContentAttribute(profile, item);
  const fileValue =
    fileAttributeName === undefined ? undefined : item.findAttribute(fileAttributeName)?.value;
  const mimetype =
    fileValue?.kind === AttributeKind.CONTENT ? fileValue.metadata?.mimetype : undefined;

  // Every row of a collection has the same content attributes, so a chosen name always fits the next row.
  const attributeName = profile.hasContentAttributes
    ? (chosenAttributeName ?? selectDefaultContentAttribute(profile, item))
    : undefined;
  const hasPreview = attributeName !== undefined;

  const details = <EntityItemPreviewDetails item={item} />;

  return (
    <TooltipProvider>
      <Tabs
        value={showDetails ? "details" : "preview"}
        onValueChange={(value) => setShowDetails(value === "details")}
        className={`h-full min-h-0 gap-0 overflow-hidden ${bare ? "" : "rounded-lg border"}`}
        role="region"
        aria-labelledby={referenceId}
      >
        <div className="flex items-center gap-2 border-b px-3.5 py-2.5">
          {profile.hasContentAttributes ? (
            <FileTile mimetype={mimetype} />
          ) : (
            <IconBadge icon={<Icon />} color={preferences.color} variant="sm" />
          )}
          <div id={referenceId} className="flex min-w-0 flex-1 flex-col">
            <b className="truncate text-sm">{title}</b>
            {subtitle !== undefined && (
              <span className="text-muted-foreground truncate text-[13px]">{subtitle}</span>
            )}
          </div>
          {hasPreview && (
            <TabsList className={SWITCH_LIST_CLASS_NAME} aria-label="Pane content">
              <TabsTrigger value="preview" className={SWITCH_TRIGGER_CLASS_NAME}>
                Preview
              </TabsTrigger>
              <TabsTrigger value="details" className={SWITCH_TRIGGER_CLASS_NAME}>
                Details
              </TabsTrigger>
            </TabsList>
          )}
          {onOpen && <OpenItemButton item={item} onOpen={onOpen} href={openHref} />}
          <ToolbarIconButton label="Close" onClick={onClose}>
            <XIcon aria-hidden />
          </ToolbarIconButton>
        </div>

        <div className="relative min-h-0 flex-1">
          {hasPreview ? (
            <>
              {/* Covered, not unmounted, while the details are shown. */}
              <TabsContent value="preview" forceMount className="h-full" inert={showDetails}>
                <ContentPreviewPanel
                  entityItem={item}
                  attributeName={attributeName}
                  noFileBody={
                    <NoFileBody
                      attributeTitle={
                        item.findAttribute(attributeName)?.profileAttribute?.title ?? attributeName
                      }
                      onShowDetails={() => {
                        focusDetailsRef.current = true;
                        setShowDetails(true);
                      }}
                    />
                  }
                  toolbarStart={
                    <ContentAttributeSelector
                      entityItem={item}
                      value={attributeName}
                      onChange={setChosenAttributeName}
                    />
                  }
                />
              </TabsContent>
              {/* Focusable, so a keyboard user can scroll the Details (the shared TabsContent sets -1). */}
              <TabsContent
                value="details"
                ref={detailsRef}
                tabIndex={0}
                className={DETAILS_CLASS_NAME}
              >
                <FocusDetailsOnMount detailsRef={detailsRef} requested={focusDetailsRef} />
                {details}
              </TabsContent>
            </>
          ) : (
            <div className={DETAILS_CLASS_NAME}>{details}</div>
          )}
        </div>
      </Tabs>
    </TooltipProvider>
  );
}
