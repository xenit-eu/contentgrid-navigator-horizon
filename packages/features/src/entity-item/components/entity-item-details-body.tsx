import { useMemo } from "react";
import { type EntityItem, useLoadedProfileEntities } from "@contentgrid/navigator-data";
import { EntityItemSections } from "../entity-item-sections";
import type {
  RelationItemClickHandler,
  RelationItemCreateHandler,
  RelationProblemHandlers,
} from "../relations/relation-handlers";
import { EntityItemRelationSummary } from "../relations/relation-summary";
import { relationSection } from "../use-entity-item-context";
import type { EntityItemRefetch } from "../use-entity-item-context";
import { useEntityItemSectionProps } from "../use-entity-item-section-props";

export type EntityItemDetailsBodyProps = RelationProblemHandlers & {
  readonly entityItem: EntityItem;
  /** Reloads the item (e.g. after a version conflict in the update form). */
  readonly refetch?: EntityItemRefetch;
  /** Fired when the user clicks through to a related item (target entity name + item id). */
  readonly onRelationItemClick?: RelationItemClickHandler;
  /** Fired from a relation picker's "Create" button with the target entity's profile name. */
  readonly onRelationItemCreateNew?: RelationItemCreateHandler;
  /**
   * Fired when the user expands a relation's row (directly or from the relation summary), with
   * the profile name of the relation's target entity.
   */
  readonly onRelationExpand?: (targetEntityName: string) => void;
};

/**
 * An entity item's relation summary followed by its attributes, relations and audit trail as
 * collapsible rows ({@link EntityItemSections}) — the body of the knowledge-graph details panel.
 * The rows run edge to edge, so host it in an unpadded container.
 */
export function EntityItemDetailsBody({
  entityItem,
  refetch,
  onRelationItemClick,
  onRelationItemCreateNew,
  onMissingRelationTargetClick,
  onViewLinkedItem,
  onRequiredRelationClick,
  onRelationExpand,
}: Readonly<EntityItemDetailsBodyProps>) {
  const { profiles: loadedProfiles } = useLoadedProfileEntities();
  const sectionProps = useEntityItemSectionProps({
    item: entityItem,
    refetch,
    onRelationItemClick,
    onRelationItemCreateNew,
    onMissingRelationTargetClick,
    onViewLinkedItem,
    onRequiredRelationClick,
  });

  // Report a relation row being opened (by its header or through the summary) with the relation's
  // target entity, so the graph can show that entity type again.
  const { state } = sectionProps;
  const expandState = useMemo(() => {
    const relationTarget = (relationName: string) =>
      [...entityItem.toOneRelations, ...entityItem.toManyRelations]
        .find((rel) => rel.name === relationName)
        ?.profileRelation.getTargetProfile(loadedProfiles)?.name;
    const relationNameOf = (section: string) =>
      [...entityItem.toOneRelations, ...entityItem.toManyRelations].find(
        (rel) => relationSection(rel.name) === section,
      )?.name;
    const expanded = (relationName: string | undefined) => {
      const target = relationName ? relationTarget(relationName) : undefined;
      if (target) onRelationExpand?.(target);
    };
    return {
      ...state,
      openProps: ((section, defaultOpen) => {
        const props = state.openProps(section, defaultOpen);
        return {
          ...props,
          onOpenChange: (open: boolean) => {
            props.onOpenChange(open);
            if (open) expanded(relationNameOf(section));
          },
        };
      }) as typeof state.openProps,
      revealRelation: (relationName: string) => {
        state.revealRelation(relationName);
        expanded(relationName);
      },
    };
  }, [state, entityItem, loadedProfiles, onRelationExpand]);

  return (
    <div>
      {/* 18px + the entries' own 6px padding lines the chips up with the rows' 24px gutter. */}
      <EntityItemRelationSummary
        item={sectionProps.item}
        onRelationClick={expandState.revealRelation}
        className="px-[1.125rem] py-2"
      />
      <EntityItemSections {...sectionProps} state={expandState} />
    </div>
  );
}
