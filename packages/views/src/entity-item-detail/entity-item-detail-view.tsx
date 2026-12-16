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
import {
  EntityItemVersionSelector,
  HistoricalVersionNotice,
} from "@contentgrid/features/entity-item-version-history";
import { isProblemWithStatus, useEntityItemVersion } from "@contentgrid/navigator-data";
import { Button, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@contentgrid/ui";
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

  // The version picked in the toolbar's version selector, for the item it was picked on: opening
  // another item shows its current state again. `undefined` shows the current state (editable as
  // before); a version's `self` href shows that version, read-only, with its own files.
  const currentItem = result.status === "success" ? result.entityItem : undefined;
  const [versionChoice, setVersionChoice] = useState<{ itemHref: string; versionHref: string }>();
  const selectedVersionHref =
    currentItem && versionChoice?.itemHref === currentItem.selfLink.href
      ? versionChoice.versionHref
      : undefined;
  const selectVersion = (versionHref: string | undefined) =>
    setVersionChoice(
      currentItem && versionHref !== undefined
        ? { itemHref: currentItem.selfLink.href, versionHref }
        : undefined,
    );
  const version = useEntityItemVersion(currentItem, selectedVersionHref);
  const isViewingVersion = selectedVersionHref !== undefined;

  // An archived record is read-only for everyone, admins included: no Edit, Delete or Archive, and
  // the feature gets `allowEdit={false}` so no form, upload or relation change is offered either.
  // Decided here on `isArchived`, not left to the templates, which the server still sends to users
  // who may update the item (`EntityItem` also drops them for an archived item).
  const isArchived = result.status === "success" && result.entityItem.isArchived;
  const canChange = (allowEdit ?? true) && !isArchived && !isViewingVersion;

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

  // Opens the item's knowledge graph, when the host has a graph page (`openItemGraph`): an
  // icon-only button, the last action on the right, named "Graph" by its label and tooltip.
  const { openItemGraph } = navigation;
  const graphAction =
    result.status === "success" && toolbar !== false && openItemGraph && !isEditing ? (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Graph"
              className="size-9 rounded-sm border-input shadow-none"
              onClick={() => openItemGraph(result.profileEntity.name, result.entityItem.id)}
            >
              <GraphIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Graph</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    ) : null;

  // With a toolbar, Delete goes in it. Without one, the variation draws its own next to Edit
  // (`onDeleted`). An item that can be archived gets Archive in Delete's place instead: records
  // are archived rather than deleted.
  const deleteAction =
    result.status === "success" &&
    toolbar !== false &&
    canChange &&
    !isEditing &&
    !result.entityItem.canArchive ? (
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
    // In the toolbar it takes Delete's place: "Mark as record", in the destructive colour like Delete.
    archiveButton = (
      <ArchiveEntityItemButton
        item={result.entityItem}
        label={toolbar === false ? undefined : "Mark as record"}
        destructive={toolbar !== false}
        className={toolbar === false ? `${TOOLBAR_BUTTON_CLASS} border-input` : DELETE_BUTTON_CLASS}
        onRefresh={() => void result.refetch()}
      />
    );
  } else if (
    result.status === "success" &&
    isArchived &&
    !isViewingVersion &&
    (allowEdit ?? true)
  ) {
    archiveButton = (
      <UnarchiveEntityItemButton
        item={result.entityItem}
        className={`${TOOLBAR_BUTTON_CLASS} border-input`}
        onRefresh={() => void result.refetch()}
      />
    );
  }
  const archiveAction = toolbar === false ? null : archiveButton;

  // Shown only for an item with a `cg:version-history` link (the selector draws nothing otherwise),
  // and not while it is being edited.
  const versionAction =
    result.status === "success" && toolbar !== false && !isEditing ? (
      <EntityItemVersionSelector
        entityItem={result.entityItem}
        selectedVersionHref={selectedVersionHref}
        onSelectVersion={selectVersion}
      />
    ) : null;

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
  } else if (result.status === "success" && isViewingVersion) {
    // A historical version: read-only (no templates, no relation links), its content links
    // pointing at the files of that version.
    let versionContent: ReactNode;
    if (version.data) {
      versionContent = (
        <EntityItemAutoVariation
          key={version.data.selfLink.href}
          entityItem={version.data}
          refetch={result.refetch}
          allowEdit={false}
        />
      );
    } else if (version.isError) {
      versionContent = <ErrorPage onRetry={() => void version.refetch()} />;
    } else {
      versionContent = <EntityItemSkeleton />;
    }
    content = (
      <div className="flex h-full min-h-0 flex-col gap-4">
        {version.data && (
          <HistoricalVersionNotice
            version={version.data}
            onBackToCurrent={() => selectVersion(undefined)}
            className={contentPadding === true ? undefined : "mx-4 mt-4"}
          />
        )}
        <div className="min-h-0 flex-1">{versionContent}</div>
      </div>
    );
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
          {toolbar?.actions} {editAction} {archiveAction} {deleteAction} {versionAction}{" "}
          {graphAction}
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
