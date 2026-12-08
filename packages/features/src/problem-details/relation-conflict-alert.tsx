import type { ReactNode } from "react";
import {
  type EntityItem,
  type ProblemDisplayModel,
  type ProfileRelation,
  useEntityItem,
  useLoadedProfileEntities,
} from "@contentgrid/navigator-data";
import { AlertButton, Button } from "@contentgrid/ui";
import { useEntityItemHeading } from "../entity-item/variations/item-reference/use-entity-item-heading";
import { ProblemAlertFrame } from "./problem-alert-frame";

export interface RelationConflictAlertProps {
  readonly model: Extract<
    ProblemDisplayModel,
    { kind: "blindRelationOverwrite" | "requiredRelation" }
  >;
  /** The relation the user was linking; its target entity names the item in the title. */
  readonly relation?: ProfileRelation;
  readonly className?: string;
  /** Renders a dismiss button and fires this when clicked. */
  readonly onClose?: () => void;
  /** Opens the item that already holds the link (the caller opens it in a new tab). */
  readonly onViewLinkedItem?: (item: EntityItem) => void;
  /** Fires for a `requiredRelation` problem (HTTP 409). */
  readonly onRequiredRelationClick?: (affectedRelation: string) => void;
}

/**
 * Renders the two HTTP 409 relation-integrity problems, in orange since the user can resolve
 * them: an item that is already linked elsewhere (the item holding it is loaded only now, to
 * name it and link to it), or a delete/unlink blocked by a required relation.
 */
export function RelationConflictAlert({
  model,
  relation,
  className,
  onClose,
  onViewLinkedItem,
  onRequiredRelationClick,
}: Readonly<RelationConflictAlertProps>) {
  if (model.kind === "requiredRelation") {
    return (
      <ProblemAlertFrame
        tone="warning"
        title="This item is still needed"
        description="A required link elsewhere points to it. Remove that link first, then try again."
        problem={model}
        onClose={onClose}
        className={className}
        actions={
          onRequiredRelationClick && (
            <AlertButton onClick={() => onRequiredRelationClick(model.affectedRelation)}>
              View affected relation
            </AlertButton>
          )
        }
      />
    );
  }

  return (
    <AlreadyLinkedAlert
      model={model}
      relation={relation}
      onViewLinkedItem={onViewLinkedItem}
      onClose={onClose}
      className={className}
    />
  );
}

/** "This order is already linked", named by the linked entity's singular name from the loaded profiles. */
function AlreadyLinkedAlert({
  model,
  relation,
  onViewLinkedItem,
  onClose,
  className,
}: Readonly<
  Pick<RelationConflictAlertProps, "relation" | "onViewLinkedItem" | "onClose" | "className"> & {
    model: Extract<ProblemDisplayModel, { kind: "blindRelationOverwrite" }>;
  }
>) {
  const { profiles } = useLoadedProfileEntities();
  const linked = relation?.getTargetProfile(profiles)?.singularName ?? "item";
  return (
    <ProblemAlertFrame
      tone="warning"
      title={`This ${linked} is already linked`}
      description={
        model.existingItem ? (
          <LinkedElsewhere url={model.existingItem} onView={onViewLinkedItem} />
        ) : (
          <UnlinkFirst />
        )
      }
      problem={model}
      onClose={onClose}
      className={className}
    />
  );
}

/**
 * Loads the item that already holds the link, to name it and offer to open it. While it loads,
 * or when it can't be read (deleted, or not allowed), the sentence leaves the name out.
 */
function LinkedElsewhere({
  url,
  onView,
}: Readonly<{ url: string; onView?: (item: EntityItem) => void }>) {
  // Discover mode finds the item's entity from the loaded profiles; no retries for an alert.
  const { data: item } = useEntityItem({ url }, { queryOptionsOverride: { retry: false } });
  if (!item) return <UnlinkFirst />;
  return <NamedLinkedItem item={item} onView={onView} />;
}

/** Its own component so the heading hook only runs once the item has loaded. */
function NamedLinkedItem({
  item,
  onView,
}: Readonly<{ item: EntityItem; onView?: (item: EntityItem) => void }>) {
  const { title } = useEntityItemHeading(item);
  return (
    <>
      {/* The name's renderer draws a block element; inline-block keeps it in the sentence. */}
      <UnlinkFirst holder={<span className="inline-block">{title}</span>} />
      {onView && (
        <>
          {" "}
          <Button
            variant="link"
            size="xs"
            className="h-auto p-0 align-baseline"
            onClick={() => onView(item)}
          >
            View {title}
          </Button>
        </>
      )}
    </>
  );
}

function UnlinkFirst({ holder = "another item" }: Readonly<{ holder?: ReactNode }>) {
  return <>It's linked to {holder}. Unlink it first, then link it here.</>;
}
