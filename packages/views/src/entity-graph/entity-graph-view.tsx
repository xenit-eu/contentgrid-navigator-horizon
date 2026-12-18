import { type ReactNode, useState } from "react";
import { ErrorPage, LoadingPage, NotAvailablePage } from "@contentgrid/features/app-info-pages";
import { EntityGraph, type TrailEntry } from "@contentgrid/features/entity-graph";
import { isProblemWithStatus } from "@contentgrid/navigator-data";
import { EntityGraphBreadcrumbs } from "../breadcrumbs";
import {
  RelationProblemDialog,
  type RelationProblemDialogState,
} from "../entity-item-detail/relation-problem-dialog";
import { useEntityItemTarget } from "../hooks/use-entity-item-target";
import { BreadCrumbsToolBarLayout, PageLayout } from "../layout";
import { useViewNavigation } from "../navigation";
import type { ViewProps } from "../types/view";

/** The graph's own state: the path explored after the root item (kept in the URL by the app). */
export interface EntityGraphViewState {
  readonly trail: readonly TrailEntry[];
}

export type EntityGraphViewProps = ViewProps & {
  /** The root item's profile entity name. */
  readonly entityName: string;
  /** The root item's `id` field. */
  readonly itemId: string;
  /** Controlled state; leave out (with `onStateChange`) to keep the trail internally. */
  readonly state?: EntityGraphViewState;
  readonly onStateChange?: (state: EntityGraphViewState) => void;
};

const EMPTY_STATE: EntityGraphViewState = { trail: [] };

/**
 * The knowledge graph of one item (spec 007) under a Home › collection › item › Graph toolbar.
 * Resolves the root item itself and draws its loading, error and not-found states; the
 * `entity-graph` feature gets the resolved profile. Every click that opens something calls
 * `useViewNavigation()`; the relation-problem dialog lives here, as on the item page.
 */
export function EntityGraphView({
  toolbar,
  entityName,
  itemId,
  state: controlledState,
  onStateChange,
}: Readonly<EntityGraphViewProps>) {
  const navigation = useViewNavigation();
  const result = useEntityItemTarget({ entityName, itemId });
  const [internalState, setInternalState] = useState<EntityGraphViewState>(EMPTY_STATE);
  const state = controlledState ?? internalState;
  const setState = (next: EntityGraphViewState) => {
    if (!controlledState) setInternalState(next);
    onStateChange?.(next);
  };
  const [problemDialog, setProblemDialog] = useState<RelationProblemDialogState | null>(null);

  let content: ReactNode;
  if (result.status === "not-found") {
    content = (
      <NotAvailablePage
        name={entityName}
        backLabel="Back to home"
        onBack={() => navigation.openHome()}
      />
    );
  } else if (result.status === "error" && isProblemWithStatus(result.error, 404)) {
    const { profileEntity } = result;
    content = (
      <NotAvailablePage
        name={profileEntity.title.toLowerCase()}
        backLabel={`Back to ${profileEntity.pluralName.toLowerCase()}`}
        onBack={() => navigation.openEntityItemCollection(profileEntity.name)}
      />
    );
  } else if (result.status === "error") {
    content = <ErrorPage onRetry={() => void result.refetch()} />;
  } else if (result.status === "success") {
    const { openItemGraph } = navigation;
    content = (
      <EntityGraph
        // A different root is a different graph: start from fresh state.
        key={`${entityName}/${itemId}`}
        profileEntity={result.profileEntity}
        itemId={itemId}
        trail={state.trail}
        onTrailChange={(trail) => setState({ trail })}
        onOpenItem={(target) => navigation.openItem(target.entityName, target.itemId)}
        onOpenGraph={
          openItemGraph ? (target) => openItemGraph(target.entityName, target.itemId) : undefined
        }
        onOpenCollection={(name) => navigation.openEntityItemCollection(name)}
        onRelationItemCreateNew={(targetEntityName) =>
          navigation.openCreateItem(targetEntityName, { openInNewTab: true })
        }
        onMissingRelationTargetClick={(url, field) =>
          setProblemDialog({ kind: "missingRelationTarget", url, field })
        }
        onViewLinkedItem={(linkedItem) =>
          navigation.openItem(linkedItem.profileEntity.name, linkedItem.id, { openInNewTab: true })
        }
        onRequiredRelationClick={(affectedRelation) =>
          setProblemDialog({ kind: "requiredRelation", affectedRelation })
        }
      />
    );
  } else {
    content = <LoadingPage />;
  }

  const dialog = (
    <RelationProblemDialog
      state={problemDialog}
      onOpenChange={(open) => !open && setProblemDialog(null)}
    />
  );

  if (toolbar === false) {
    return (
      <PageLayout padded={false}>
        {content}
        {dialog}
      </PageLayout>
    );
  }
  return (
    <BreadCrumbsToolBarLayout
      breadcrumbs={
        <EntityGraphBreadcrumbs
          profileEntity={result.status === "not-found" ? undefined : result.profileEntity}
          entityItem={result.status === "success" ? result.entityItem : undefined}
        />
      }
      actions={toolbar?.actions}
      // The graph runs edge to edge under the toolbar, next to its side panel.
      contentPadded={false}
    >
      {content}
      {dialog}
    </BreadCrumbsToolBarLayout>
  );
}
