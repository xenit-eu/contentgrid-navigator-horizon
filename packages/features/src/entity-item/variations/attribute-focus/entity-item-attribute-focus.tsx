import { DeleteEntityItemButton } from "../../../entity-item-delete";
import { EntityItemSections } from "../../entity-item-sections";
import { EntityItemRelationSummary } from "../../relations/relation-summary";
import { useEntityItemSectionProps } from "../../use-entity-item-section-props";
import type { EntityItemVariationProps } from "../entity-item-variation-props";
import { EntityItemHeader } from "../item-card/entity-item-header";

/**
 * App-agnostic item detail: renders an already-loaded item's attributes, relations and audit trail
 * as collapsible sections, each in a box of its own, with a summary of its relations under the item's title. It
 * draws no toolbar or page chrome and fills whatever space its parent gives it (`h-full min-h-0`,
 * no outer padding); the view above it owns loading, the toolbar and padding. Relations and content
 * are loaded here by following the item's links. All navigation is supplied by the caller through
 * `onRelationItemClick` — this component performs none itself.
 */
export function EntityItemAttributeFocus({
  actions,
  onDeleted,
  ...props
}: Readonly<EntityItemVariationProps>) {
  // A to-many relation that holds items starts open; an empty one stays closed.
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

  return (
    <div className="flex h-full min-h-0 flex-col gap-[18px]">
      <EntityItemHeader
        item={item}
        actions={headerActions}
        editing={sectionProps.editedItem !== null}
      />
      <EntityItemRelationSummary item={item} onRelationClick={sectionProps.state.revealRelation} />
      <EntityItemSections {...sectionProps} relationVariant="box" />
    </div>
  );
}
