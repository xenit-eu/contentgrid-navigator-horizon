import { useState } from "react";
import { LinkBreakIcon as LinkBreak, PlusIcon, ShuffleSimpleIcon } from "@phosphor-icons/react";
import {
  type EntityItem,
  type EntityItemToOneRelation,
  type ProfileEntity,
  isProblemWithStatus,
  toProblemDisplayModel,
  useClearRelation,
  useEntityItemToOneRelation,
  useSetToOneRelation,
} from "@contentgrid/navigator-data";
import {
  ActionableAccordion,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  Skeleton,
} from "@contentgrid/ui";
import { useEntityDisplayPreferences } from "../../preferences";
import { ProblemAlert } from "../../problem-details";
import { EntityItemAttributeSummary } from "../variations/attribute-summary/entity-item-attribute-summary";
import { EntityItemReference } from "../variations/item-reference/entity-item-reference";
import type {
  RelationItemClickHandler,
  RelationItemCreateHandler,
  RelationProblemHandlers,
  RelationSectionDisplayProps,
} from "./relation-handlers";
import { RelationItemSearchDialog } from "./relation-item-search-dialog";
import { type RelationLayout, useRelationLayout } from "./relation-layout";

export function RelationToOneSection({
  relation,
  profiles,
  onItemClick,
  onCreateNew,
  onMissingRelationTargetClick,
  onViewLinkedItem,
  variant,
  open,
  onOpenChange,
}: Readonly<{
  relation: EntityItemToOneRelation;
  profiles: readonly ProfileEntity[];
  onItemClick?: RelationItemClickHandler;
  onCreateNew?: RelationItemCreateHandler;
}> &
  RelationSectionDisplayProps &
  Pick<RelationProblemHandlers, "onMissingRelationTargetClick" | "onViewLinkedItem">) {
  const linkedItem = useEntityItemToOneRelation(relation);
  // A slot can be filled while its linked item cannot be read (404: deleted, or ABAC deny); it is
  // still linked, so it offers Change/Unlink, never Link.
  const isLinked = linkedItem.isSuccess && linkedItem.data.resource.targetUri !== null;
  const target = linkedItem.isSuccess ? linkedItem.data.target : null;
  const {
    mutate: clearRelation,
    isPending: isClearing,
    error: clearError,
  } = useClearRelation(relation);
  const {
    mutate: setRelation,
    reset: resetSetRelation,
    isPending: isSetting,
    error: setError,
  } = useSetToOneRelation(relation);
  // `setError` is shown inside the link dialog, which stays open until linking succeeds — except a
  // 412 (someone else changed the relation): that closes the dialog and is shown in the section,
  // above the refetched value.
  const isSetConflict = isProblemWithStatus(setError, 412);
  const mutationError = clearError;
  const [linkOpen, setLinkOpen] = useState(false);
  const targetProfile = relation.profileRelation.getTargetProfile(profiles);
  const title = relation.profileRelation.title ?? relation.name;
  const layout = useRelationLayout();

  return (
    <ActionableAccordion
      title={title}
      variant={variant}
      open={open}
      onOpenChange={onOpenChange}
      actions={
        <>
          {relation.canSet && targetProfile && linkedItem.isSuccess && (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={isSetting}
                onClick={() => {
                  resetSetRelation();
                  setLinkOpen(true);
                }}
              >
                {isLinked ? (
                  <>
                    <ShuffleSimpleIcon className="size-4" />
                    Change
                  </>
                ) : (
                  <>
                    <PlusIcon className="size-4" />
                    Link
                  </>
                )}
              </Button>
              <RelationItemSearchDialog
                multiple={false}
                targetProfile={targetProfile}
                open={linkOpen}
                onOpenChange={(open) => {
                  setLinkOpen(open);
                  if (!open) resetSetRelation();
                }}
                isLinking={isSetting}
                linkError={setError}
                relation={relation}
                onViewLinkedItem={onViewLinkedItem}
                onSelect={(item) =>
                  setRelation(item.selfLink.href, {
                    onSuccess: () => setLinkOpen(false),
                    // Closes without resetting, so the section can show the 412.
                    onError: (error) => {
                      if (isProblemWithStatus(error, 412)) setLinkOpen(false);
                    },
                  })
                }
                onCreateNew={onCreateNew}
              />
            </>
          )}
          {relation.canClear && isLinked && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  disabled={isClearing}
                >
                  <LinkBreak className="size-4" />
                  {isClearing ? "Unlinking…" : "Unlink"}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Unlink {title}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will remove the link to this {title}. The linked item will not be deleted.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => clearRelation()}>Unlink</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </>
      }
    >
      {mutationError && (
        <ProblemAlert
          model={toProblemDisplayModel(mutationError)}
          profile={relation.source.profileEntity}
          action="edit"
          relation={relation.profileRelation}
          onMissingRelationTargetClick={onMissingRelationTargetClick}
          onViewLinkedItem={onViewLinkedItem}
        />
      )}
      {isSetConflict && (
        <ProblemAlert
          model={toProblemDisplayModel(setError)}
          profile={relation.source.profileEntity}
          action="edit"
          relation={relation.profileRelation}
          onClose={resetSetRelation}
        />
      )}
      {linkedItem.isPending && <Skeleton className="h-12 w-full rounded-md" />}
      {linkedItem.isError && (
        <ProblemAlert
          model={toProblemDisplayModel(linkedItem.error)}
          profile={targetProfile}
          action="view"
          onTryAgain={() => void linkedItem.refetch()}
        />
      )}
      {linkedItem.isSuccess && !isLinked && (
        <p className="text-sm text-muted-foreground">No item linked</p>
      )}
      {isLinked && target === null && (
        <p className="text-sm text-muted-foreground">Linked item is not accessible</p>
      )}
      {target !== null && (
        <LinkedItem
          item={target}
          layout={layout}
          onClick={
            onItemClick ? (item) => onItemClick(item.profileEntity.name, item.id) : undefined
          }
        />
      )}
    </ActionableAccordion>
  );
}

/**
 * The linked item as its reference (icon, name, subtitle). When the pane has room for it
 * (`layout.toOneSummaryColumns`), a grid of further attributes follows, leaving out the ones the
 * reference already shows.
 */
function LinkedItem({
  item,
  layout,
  onClick,
}: Readonly<{ item: EntityItem; layout: RelationLayout; onClick?: (item: EntityItem) => void }>) {
  const { nameAttribute, subtitleAttribute } = useEntityDisplayPreferences(item.profileEntity);
  const columns = layout.toOneSummaryColumns;
  const shownByReference = [nameAttribute?.name, subtitleAttribute?.name].filter(
    (name): name is string => name !== undefined,
  );

  return (
    <div className="space-y-3 rounded-md border p-2">
      <EntityItemReference
        item={item}
        size="default"
        onClick={onClick ? () => onClick(item) : undefined}
        className="p-1"
      />
      {columns !== 0 && (
        <EntityItemAttributeSummary
          item={item}
          columns={columns}
          count={layout.toOneSummaryCount}
          excludeAttributeNames={shownByReference}
          className="px-1 pb-1"
        />
      )}
    </div>
  );
}
