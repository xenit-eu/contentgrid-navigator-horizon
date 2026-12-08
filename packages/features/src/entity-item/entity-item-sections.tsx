import { type RefObject, useRef } from "react";
import { ClockCounterClockwiseIcon, ListBulletsIcon } from "@phosphor-icons/react";
import type {
  ContentChanges,
  EntityItem,
  ProfileEntity,
  ProfileRelation,
} from "@contentgrid/navigator-data";
import { ActionableAccordion, type ActionableAccordionProps, Banner } from "@contentgrid/ui";
import { modifiedSummary } from "./attributes/audit-history";
import { EditableEntityItemAttributes } from "./attributes/editable-entity-item-attributes";
import { EntityItemAuditTrail, hasAuditTrail } from "./attributes/entity-item-attributes";
import { CancelEditEntityItemButton, EditEntityItemButton } from "./edit/edit-entity-item-button";
import type { EditEntityItemFormHandle } from "./edit/edit-entity-item-container";
import type {
  RelationItemClickHandler,
  RelationItemCreateHandler,
  RelationProblemHandlers,
} from "./relations/relation-handlers";
import { RelationToManySection } from "./relations/relation-to-many-section";
import { RelationToOneSection } from "./relations/relation-to-one-section";
import { type EntityItemSectionsState, relationSection } from "./use-entity-item-context";

/** The open-state key of the Attributes section, which holds the update form. */
export const ATTRIBUTES_SECTION = "attributes";
const AUDIT_SECTION = "audit";

/**
 * Whether a section starts expanded, until the user toggles it (`useEntityItemContext` then keeps
 * the toggled state). A relation's section is identified by the relation itself, so a preference
 * can target one relation by name; its cardinality only matters for the default below.
 *
 * The first answer wins, in this order:
 * 1. User preference (not built yet): read a per-entity setting through
 *    `useEntityDisplayPreferences(item.profileEntity)` (`@contentgrid/features/preferences`) in
 *    `useEntityItemSectionProps`, pass it down and check it here first, per section
 *    (`"attributes"`, `"audit"`) or per relation name. Adding the setting to
 *    `EntityDisplayPreferences` gives it the same layering as the other preferences: user
 *    override > backend default > heuristic.
 * 2. The variation: `openRelationsWithItems` opens a to-many relation as soon as it is known to
 *    hold an item (decided by the relation section itself, which has the count).
 * 3. The section itself: see below.
 */
function defaultSectionOpen(section: "attributes" | "audit" | ProfileRelation): boolean {
  if (section === "attributes" || section === "audit") return true;
  // A to-many relation starts collapsed (`openRelationsWithItems` may open it once its count is
  // known); a to-one relation is a single reference and starts open.
  return section.isToOne;
}

/**
 * What the update form's action bar needs to run edge to edge in the card around it: that card's
 * side padding, bottom padding and the inner corner radius (the box's 16px or the compact box's 10px,
 * less its 1px border), per frame (`--edit-bleed-x`, `--edit-bleed-b`,
 * `--edit-radius`; see `EditEntityItemForm`).
 */
const EDIT_BAR_BLEED = {
  box: "[--edit-bleed-x:18px] [--edit-bleed-b:12px] [--edit-radius:15px]",
  compact: "[--edit-bleed-x:14px] [--edit-bleed-b:4px] [--edit-radius:9px]",
  row: "[--edit-bleed-x:24px] [--edit-bleed-b:16px] [--edit-radius:0px]",
} as const;

/** What stacks the sections of each `relationVariant`: the gap between its boxes or cards. */
const SECTIONS_FRAME = {
  // The header above already draws the line the first section's top border would double.
  row: "[&>:first-child_[data-slot=accordion-item]]:border-t-0",
  card: "space-y-4",
  box: "flex flex-col gap-[18px]",
  compact: "flex flex-col gap-2.5",
} as const;

export type EntityItemSectionsProps = RelationProblemHandlers & {
  readonly item: EntityItem;
  readonly profiles: readonly ProfileEntity[];
  /** The sections' open state: `useEntityItemContext`'s `sections`. */
  readonly state: EntityItemSectionsState;
  /**
   * The version the update form was opened on; `null` when not editing (see
   * `useEntityItemContext`'s `editedItem`).
   */
  readonly editedItem: EntityItem | null;
  readonly onEditingChange: (isEditing: boolean) => void;
  /**
   * Handle to the update form, for cancelling it from outside the form. Optional: the sections
   * keep their own when it is not passed.
   */
  readonly editFormRef?: RefObject<EditEntityItemFormHandle | null>;
  /**
   * The caller draws the Edit and Cancel edit buttons itself (see `EntityItemEditHandle`), so the
   * Attributes header draws none.
   */
  readonly externalEditControl?: boolean;
  /** Reloads the item after a version conflict and moves the form onto it. */
  readonly onRefresh: () => void;
  /** Files picked or removed in the update form (`useEntityItemContext`'s `pendingContent`). */
  readonly pendingContent: ContentChanges;
  readonly onPendingContentChange: (pendingContent: ContentChanges) => void;
  /** The failed file changes of the last Save (`useEntityItemContext`'s `contentFailures`). */
  readonly contentFailures: ReadonlyMap<string, string>;
  readonly onContentFailuresChange: (contentFailures: ReadonlyMap<string, string>) => void;
  /** Whether the update form is saving, and how the form reports it (`isSaving` in the context). */
  readonly isSaving: boolean;
  readonly onSavingChange: (isSaving: boolean) => void;
  /** The attribute shown in the content preview, and how to show another; content focus only. */
  readonly previewedContentAttributeName?: string;
  readonly onPreview?: (attributeName: string) => void;
  readonly onRelationItemClick?: RelationItemClickHandler;
  readonly onRelationItemCreateNew?: RelationItemCreateHandler;
  /**
   * Which sections to render: `"all"` (default) lists attributes, relations and audit trail in
   * one column; `"details"` only the attributes and audit trail, and `"relations"` only the
   * relations — for a layout that shows the relations apart, e.g. in a side panel.
   */
  readonly show?: "all" | "details" | "relations";
  /**
   * How every section is framed. `"row"` (default) draws full-width rows, meant to sit inside a
   * surrounding card or panel. `"box"` gives each section a box of its own, 18px apart (the
   * stacked layout). `"compact"` gives the relations and the audit trail a smaller box, 10px
   * apart, and shows the attributes under a plain heading in a box with no collapsible header
   * (side by side). `"card"` gives each relation a card of its own.
   */
  readonly relationVariant?: ActionableAccordionProps["variant"];
  /**
   * Opens a to-many relation by default when it holds at least one item, and keeps it closed when
   * it is empty or its count is not known yet (default `false`: to-many relations start closed,
   * see `defaultSectionOpen`). A section the user has toggled keeps the user's choice. The
   * variation sets it through `useEntityItemSectionProps`, so every `EntityItemSections` it
   * renders agrees.
   */
  readonly openRelationsWithItems?: boolean;
};

/**
 * The item's attributes, each of its relations and its audit trail as collapsible rows, meant to
 * sit edge to edge inside one surrounding card or panel. Which sections start expanded is decided
 * by `defaultSectionOpen`.
 */
export function EntityItemSections({
  item,
  profiles,
  state,
  editedItem,
  onEditingChange,
  editFormRef: externalEditFormRef,
  externalEditControl = false,
  onRefresh,
  pendingContent,
  onPendingContentChange,
  contentFailures,
  onContentFailuresChange,
  onSavingChange,
  previewedContentAttributeName,
  onPreview,
  onRelationItemClick,
  onRelationItemCreateNew,
  onMissingRelationTargetClick,
  onViewLinkedItem,
  onRequiredRelationClick,
  show = "all",
  relationVariant = "row",
  openRelationsWithItems = false,
}: Readonly<EntityItemSectionsProps>) {
  const isEditing = editedItem !== null;
  const ownEditFormRef = useRef<EditEntityItemFormHandle>(null);
  const editFormRef = externalEditFormRef ?? ownEditFormRef;
  const attributesOpen = state.openProps(ATTRIBUTES_SECTION, defaultSectionOpen("attributes"));
  const attributesActions = externalEditControl ? undefined : isEditing ? (
    <CancelEditEntityItemButton onCancel={() => editFormRef.current?.cancel()} />
  ) : (
    <EditEntityItemButton
      item={item}
      isEditing={false}
      onEdit={() => {
        // The form opens inside this section, so make sure it is expanded.
        attributesOpen.onOpenChange(true);
        onEditingChange(true);
      }}
    />
  );
  // The Attributes header's note while editing: what the `*` on a field means.
  const requiredNote = isEditing && (
    <span className="text-[13px] font-normal text-muted-foreground">
      {/* The asterisk is read out here (RequiredMarker hides it from assistive technology). */}
      Fields marked <span className="text-destructive">*</span> are required
    </span>
  );
  const attributesList = (
    <div
      className={`contents ${EDIT_BAR_BLEED[relationVariant === "box" || relationVariant === "compact" ? relationVariant : "row"]}`}
    >
      <EditableEntityItemAttributes
        item={editedItem ?? item}
        isEditing={isEditing}
        onEditingChange={onEditingChange}
        onRefresh={onRefresh}
        pendingContent={pendingContent}
        onPendingContentChange={onPendingContentChange}
        contentFailures={contentFailures}
        onContentFailuresChange={onContentFailuresChange}
        onSavingChange={onSavingChange}
        previewedContentAttributeName={previewedContentAttributeName}
        onPreview={onPreview}
        auditTrail={false}
        panel={relationVariant === "row"}
        editFormRef={editFormRef}
      />
    </div>
  );
  // The row layout's list ends 6px (not 12px) above the next divider.
  const attributesContent =
    relationVariant === "row" ? <div className="-mb-1.5">{attributesList}</div> : attributesList;
  // Side by side the attributes have no collapsible header: a plain heading stands in for it, with
  // the Edit button (when the caller draws none) next to it.
  const attributes =
    relationVariant === "compact" ? (
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="px-0.5 text-sm font-bold">Attributes</h2>
          {isEditing ? (
            <div className="flex items-center gap-3">
              {requiredNote}
              {attributesActions}
            </div>
          ) : (
            attributesActions
          )}
        </div>
        <section
          aria-label="Attributes"
          className="bg-background rounded-[10px] border px-3.5 pt-0.5 pb-1"
        >
          {attributesContent}
        </section>
      </div>
    ) : (
      // The accordion's content clips its overflow, which would stop the form's action bar from
      // sticking to the bottom of the page's scroll box. While editing (the section stays open, so
      // nothing animates) the clip is lifted; `contents` keeps the wrapper out of the layout.
      <div
        className={`contents ${isEditing ? "[&_[data-slot=accordion-content]]:overflow-visible" : ""}`}
      >
        <ActionableAccordion
          title={
            <span className="inline-flex items-center gap-2">
              {relationVariant !== "box" && (
                <ListBulletsIcon className="size-4 text-muted-foreground" aria-hidden />
              )}
              Attributes
            </span>
          }
          variant={relationVariant === "box" ? "box" : "row"}
          actions={
            relationVariant === "box" && requiredNote ? (
              <>
                {requiredNote}
                {attributesActions}
              </>
            ) : (
              attributesActions
            )
          }
          open={attributesOpen.open}
          // Collapsing would unmount the update form and drop its unsaved values, so the section
          // stays open while editing.
          onOpenChange={(open) => {
            if (open || !isEditing) attributesOpen.onOpenChange(open);
          }}
        >
          {attributesContent}
        </ActionableAccordion>
      </div>
    );
  /** A to-many section's open state; `openWhenItems` leaves the default to the section's count. */
  const toManyOpenProps = (name: string, profileRelation: ProfileRelation) => {
    const { isDefault, ...props } = state.openProps(
      relationSection(name),
      defaultSectionOpen(profileRelation),
    );
    return { ...props, openWhenItems: openRelationsWithItems && isDefault };
  };
  // While editing, the relations say that linking is not part of Save changes: in the boxes and
  // side by side, above the first relation, when there is one.
  const relationsNote = isEditing &&
    (relationVariant === "box" || relationVariant === "compact") &&
    hasEntityItemRelations(item) && (
      <Banner
        text="Linking and unlinking apply straight away. They are not part of Save changes."
        // The design's note: 10px radius and gap, 12px by 14px padding, 13.5px text in the dim
        // colour with the icon at the top; the shared banner differs.
        className="items-start gap-2.5 rounded-[10px] px-3.5 py-3 text-[13.5px] text-dim"
      />
    );
  const relations = (
    <>
      {relationsNote}
      {item.toOneRelations.map((rel) => (
        <section
          key={rel.name}
          ref={state.sectionRef(relationSection(rel.name))}
          className="scroll-mt-4"
        >
          <RelationToOneSection
            relation={rel}
            profiles={profiles}
            variant={relationVariant}
            {...state.openProps(relationSection(rel.name), defaultSectionOpen(rel.profileRelation))}
            onItemClick={onRelationItemClick}
            onCreateNew={onRelationItemCreateNew}
            onMissingRelationTargetClick={onMissingRelationTargetClick}
            onViewLinkedItem={onViewLinkedItem}
          />
        </section>
      ))}
      {item.toManyRelations.map((rel) => (
        <section
          key={rel.name}
          ref={state.sectionRef(relationSection(rel.name))}
          className="scroll-mt-4"
        >
          <RelationToManySection
            relation={rel}
            profiles={profiles}
            variant={relationVariant}
            {...toManyOpenProps(rel.name, rel.profileRelation)}
            onItemClick={onRelationItemClick}
            onCreateNew={onRelationItemCreateNew}
            onMissingRelationTargetClick={onMissingRelationTargetClick}
            onRequiredRelationClick={onRequiredRelationClick}
            onViewLinkedItem={onViewLinkedItem}
          />
        </section>
      ))}
    </>
  );
  const auditVariant =
    relationVariant === "compact" || relationVariant === "box" ? relationVariant : "row";
  const auditOpen = state.openProps(AUDIT_SECTION, defaultSectionOpen("audit"));
  // The content-focus panel's closed History header says when the item was last modified.
  const modified = auditVariant === "row" && !auditOpen.open ? modifiedSummary(item) : null;
  const audit = hasAuditTrail(item) && (
    <ActionableAccordion
      title={
        <span className="inline-flex items-center gap-2">
          <ClockCounterClockwiseIcon className="size-4 text-muted-foreground" aria-hidden />
          History
        </span>
      }
      variant={auditVariant}
      actions={modified && <span className="text-[13px] text-muted-foreground">{modified}</span>}
      {...auditOpen}
    >
      <EntityItemAuditTrail item={item} variant={auditVariant} />
    </ActionableAccordion>
  );

  const frame = SECTIONS_FRAME[relationVariant ?? "row"];
  if (show === "details") {
    return (
      <div className={frame}>
        {attributes}
        {audit}
      </div>
    );
  }
  if (show === "relations") {
    return <div className={frame}>{relations}</div>;
  }
  return (
    <div className={frame}>
      {attributes}
      {relations}
      {audit}
    </div>
  );
}

/** Whether the item has any relation, i.e. whether `show="relations"` renders anything. */
export function hasEntityItemRelations(item: EntityItem): boolean {
  return item.toOneRelations.length > 0 || item.toManyRelations.length > 0;
}
