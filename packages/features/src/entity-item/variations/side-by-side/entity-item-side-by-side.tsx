import { ResizableSplitLayout } from "@contentgrid/ui";
import { DeleteEntityItemButton } from "../../../entity-item-delete";
import { EntityItemSections, hasEntityItemRelations } from "../../entity-item-sections";
import { useEntityItemSectionProps } from "../../use-entity-item-section-props";
import type { EntityItemVariationProps } from "../entity-item-variation-props";
import { EntityItemHeader } from "../item-card/entity-item-header";

/** Layout width (px) below which the relations pane moves below the attributes. */
const STACK_BELOW = 900;

/**
 * Side-by-side item detail for an already-loaded item: its attributes and audit trail under plain
 * headings in the left pane of a `ResizableSplitLayout`, and its relations as a column of boxes in
 * the right pane. The user drags the handle between them to resize; each pane scrolls on its own,
 * and the relation sections adapt to the right pane's width (`usePaneWidth()`). Below `STACK_BELOW`
 * the panes stack without a handle: the relations follow the attributes at their natural height.
 * An item without relations keeps the single column. Like the other variations it draws no toolbar
 * or page chrome (`h-full min-h-0`, no outer padding) and performs no navigation of its own.
 */
export function EntityItemSideBySide({
  actions,
  onDeleted,
  ...props
}: Readonly<EntityItemVariationProps>) {
  // The relations get a column of their own: the ones that hold items start open.
  const sectionProps = useEntityItemSectionProps({ ...props, openRelationsWithItems: true });
  // The read-only copy when `allowEdit` is false: use it for everything shown below.
  const { item } = sectionProps;
  // Delete hides while the edit form is open: deleting would navigate away from unsaved input.
  const showDelete = onDeleted !== undefined && sectionProps.editedItem === null;
  const headerActions = (actions || showDelete) && (
    <>
      {actions}
      {showDelete && (
        <DeleteEntityItemButton
          item={item}
          onDeleted={onDeleted}
          onRefresh={sectionProps.onRefresh}
        />
      )}
    </>
  );

  const split = hasEntityItemRelations(item) ? (
    <ResizableSplitLayout
      className="group"
      left={
        <div className="h-full min-h-0 overflow-auto">
          <EntityItemSections {...sectionProps} show="details" relationVariant="compact" />
        </div>
      }
      right={
        <section
          aria-label="Relations"
          className="flex h-full min-h-0 flex-col gap-2.5 overflow-auto group-data-[stacked]:mt-4"
        >
          <h2 className="px-0.5 text-sm font-bold">Relations</h2>
          <EntityItemSections {...sectionProps} show="relations" relationVariant="compact" />
        </section>
      }
      defaultRightSize={384}
      minRightSize={340}
      maxRightSize="60"
      minLeftSize={360}
      stackBelow={STACK_BELOW}
      resizableStacked={false}
      handleLabel="Resize relations"
      // The 1px divider sits in the middle of the gap the column used to leave.
      handleClassName="aria-[orientation=vertical]:mx-2 aria-[orientation=horizontal]:my-2"
    />
  ) : (
    <EntityItemSections {...sectionProps} show="details" relationVariant="compact" />
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-[18px]">
      <EntityItemHeader
        item={item}
        actions={headerActions}
        editing={sectionProps.editedItem !== null}
      />
      <div className="min-h-0 flex-1">{split}</div>
    </div>
  );
}
