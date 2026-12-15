import { type ReactNode, useRef, useState } from "react";
import { GraphIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { ErrorPage, NotAvailablePage } from "@contentgrid/features/app-info-pages";
import {
  EntityItemAutoVariation,
  type EntityItemEditHandle,
  EntityItemSkeleton,
  isEditableEntityItem,
  useEntityItemDetailPadding,
} from "@contentgrid/features/entity-item";
import {
  ArchiveEntityItemButton,
  ArchivedItemNotice,
  UnarchiveEntityItemButton,
} from "@contentgrid/features/entity-item-archive";
import { DeleteEntityItemButton } from "@contentgrid/features/entity-item-delete";
import { isProblemWithStatus } from "@contentgrid/navigator-data";
import { Button } from "@contentgrid/ui";
import { EntityItemDetailBreadcrumbs } from "../breadcrumbs";
import { type EntityItemTarget, useEntityItemTarget } from "../hooks/use-entity-item-target";
import { BreadCrumbsToolBarLayout, PageLayout } from "../layout";
import { useViewNavigation } from "../navigation";
import type { ViewProps } from "../types/view";
import { RelationProblemDialog, type RelationProblemDialogState } from "./relation-problem-dialog";

/**
 * The toolbar's Edit and Delete as the design draws them (`.b`): 36px high, 8px radius, 14px side
 * padding, 8px between icon and label, 13.5px semibold, no shadow, strong (`--input`) border.
 * Local to these two buttons: the shared Button variants differ.
 */
const TOOLBAR_BUTTON_CLASS =
  "h-9 gap-2 rounded-sm px-3.5 has-[>svg]:px-3.5 text-[13.5px] font-semibold shadow-none";

/** Delete is the same outline button as Edit with its text and icon in the destructive colour. */
const DELETE_BUTTON_CLASS = `${TOOLBAR_BUTTON_CLASS} border-input`;

/** Opened by entity name and item id, or by the item's own link. */
export type EntityItemDetailViewProps = ViewProps & EntityItemTarget & { allowEdit?: boolean };

/** What the not-available page calls a target whose entity is unknown: its entity name, if it has one. */
function unknownTargetName(target: EntityItemTarget): string {
  return "itemUrl" in target ? "item" : target.entityName;
}

/**
 * One entity item: its content or attributes and relations, under a Home, collection, item
 * breadcrumb toolbar. Resolves the target itself (`useEntityItemTarget`); the toolbar is drawn
 * from that result in every state, each crumb appearing as soon as it is known, and the loading,
 * error and not-found states show inside it. The feature only gets the loaded `entityItem`. The
 * relation-problem dialog lives here (not in the feature): `onMissingRelationTargetClick`/
 * `onRequiredRelationClick` fill `RelationProblemDialogState`; `onViewLinkedItem` opens the item
 * that already holds a link in a new tab.
 * Every click that opens something calls `useViewNavigation()`.
 */
export function EntityItemDetailView({
  toolbar,
  allowEdit,
  ...target
}: Readonly<EntityItemDetailViewProps>) {
  const navigation = useViewNavigation();
  const result = useEntityItemTarget(target);
  const [problemDialog, setProblemDialog] = useState<RelationProblemDialogState | null>(null);

  // The toolbar's Edit and Cancel edit drive the feature's edit mode through this handle (the
  // feature then draws no Edit button of its own); `isEditing` follows the feature's
  // `onEditingChange`. It also hides the toolbar's Delete while the edit form is open: deleting
  // would navigate away and run into the unsaved-changes prompt.
  const editHandle = useRef<EntityItemEditHandle>(null);
  const [isEditing, setIsEditing] = useState(false);

  // An archived record is read-only for everyone, admins included: no Edit, Delete or Archive, and
  // the feature gets `allowEdit={false}` so no form, upload or relation change is offered either.
  // Decided here on `isArchived`, not left to the templates, which the server still sends to users
  // who may update the item (`EntityItem` also drops them for an archived item).
  const isArchived = result.status === "success" && result.entityItem.isArchived;
  const canChange = (allowEdit ?? true) && !isArchived;

  // Gated on the item's update template, like the Delete below on its delete template.
  const editAction =
    result.status === "success" &&
    toolbar !== false &&
    canChange &&
    isEditableEntityItem(result.entityItem) ? (
      <Button
        type="button"
        variant="outline"
        size="default"
        className={`${TOOLBAR_BUTTON_CLASS} border-input`}
        onClick={() =>
          isEditing ? editHandle.current?.cancelEdit() : editHandle.current?.startEdit()
        }
      >
        <PencilSimpleIcon />
        {isEditing ? "Cancel edit" : "Edit"}
      </Button>
    ) : null;

  // Opens the item's knowledge graph, when the host has a graph page (`openItemGraph`).
  const { openItemGraph } = navigation;
  const graphAction =
    result.status === "success" && toolbar !== false && openItemGraph && !isEditing ? (
      <Button
        type="button"
        variant="outline"
        size="default"
        className={`${TOOLBAR_BUTTON_CLASS} border-input`}
        onClick={() => openItemGraph(result.profileEntity.name, result.entityItem.id)}
      >
        <GraphIcon />
        Graph
      </Button>
    ) : null;

  // With a toolbar, Delete goes in it. Without one, the variation draws its own next to Edit
  // (`onDeleted`).
  const deleteAction =
    result.status === "success" && toolbar !== false && canChange && !isEditing ? (
      <DeleteEntityItemButton
        item={result.entityItem}
        label="Delete"
        className={DELETE_BUTTON_CLASS}
        onDeleted={() => navigation.openEntityItemCollection(result.profileEntity.name)}
        onRefresh={() => void result.refetch()}
      />
    ) : null;

  // "Mark as archived" for an active record the user may update (`canArchive`), "Unarchive" for an
  // archived one the user may still update (`canUnarchive`: admins). In the toolbar when there is
  // one, else next to the variation's own Edit.
  let archiveButton: ReactNode = null;
  if (result.status === "success" && canChange && !isEditing) {
    archiveButton = (
      <ArchiveEntityItemButton
        item={result.entityItem}
        className={`${TOOLBAR_BUTTON_CLASS} border-input`}
        onRefresh={() => void result.refetch()}
      />
    );
  } else if (result.status === "success" && isArchived && (allowEdit ?? true)) {
    archiveButton = (
      <UnarchiveEntityItemButton
        item={result.entityItem}
        className={`${TOOLBAR_BUTTON_CLASS} border-input`}
        onRefresh={() => void result.refetch()}
      />
    );
  }
  const archiveAction = toolbar === false ? null : archiveButton;

  const profileEntity = result.status === "not-found" ? undefined : result.profileEntity;
  const contentPadding = useEntityItemDetailPadding(profileEntity);

  let content: ReactNode;
  if (result.status === "not-found") {
    content = (
      <NotAvailablePage
        name={unknownTargetName(target)}
        backLabel="Back to home"
        onBack={() => navigation.openHome()}
      />
    );
  } else if (result.status === "error" && isProblemWithStatus(result.error, 404)) {
    // A deleted item and one the user may not read both answer 404.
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
    const variation = (
      <EntityItemAutoVariation
        entityItem={result.entityItem}
        refetch={result.refetch}
        allowEdit={canChange}
        actions={toolbar === false ? archiveButton : undefined}
        onRelationItemClick={({ entityName: relatedEntityName, itemId: relatedItemId }) =>
          navigation.openItem(relatedEntityName, relatedItemId)
        }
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
        onDeleted={
          toolbar === false
            ? () => navigation.openEntityItemCollection(result.profileEntity.name)
            : undefined
        }
        onEditingChange={setIsEditing}
        editHandleRef={toolbar === false ? undefined : editHandle}
      />
    );
    content = isArchived ? (
      <div className="flex h-full min-h-0 flex-col gap-4">
        <ArchivedItemNotice
          item={result.entityItem}
          className={contentPadding === true ? undefined : "mx-4 mt-4"}
        />
        <div className="min-h-0 flex-1">{variation}</div>
      </div>
    ) : (
      variation
    );
  } else {
    content = <EntityItemSkeleton />;
  }

  if (toolbar === false) {
    return (
      <PageLayout padded={contentPadding}>
        {content}
        <RelationProblemDialog
          state={problemDialog}
          onOpenChange={(open) => !open && setProblemDialog(null)}
        />
      </PageLayout>
    );
  }
  return (
    <BreadCrumbsToolBarLayout
      breadcrumbs={
        <EntityItemDetailBreadcrumbs
          profileEntity={profileEntity}
          entityItem={result.status === "success" ? result.entityItem : undefined}
          isEditing={isEditing}
          onCancelEdit={() => editHandle.current?.cancelEdit()}
        />
      }
      actions={
        <>
          {toolbar?.actions} {graphAction} {archiveAction} {editAction} {deleteAction}
        </>
      }
      contentPadded={contentPadding}
    >
      {content}
      <RelationProblemDialog
        state={problemDialog}
        onOpenChange={(open) => !open && setProblemDialog(null)}
      />
    </BreadCrumbsToolBarLayout>
  );
}
