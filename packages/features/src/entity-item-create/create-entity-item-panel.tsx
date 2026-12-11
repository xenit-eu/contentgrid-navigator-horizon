import { useRef, useState } from "react";
import type { EntityItem, ProfileEntity } from "@contentgrid/navigator-data";
import { UnsavedChangesDialog, useContainerWidthAtLeast } from "@contentgrid/ui";
import type { RelationItemClickHandler, RelationItemCreateHandler } from "../entity-item";
import type { RelationConflictAlertProps, ValidationAlertProps } from "../problem-details";
import { useUnsavedChangesGuard } from "../unsaved-changes-guard";
import {
  CreateEntityItemContainer,
  type RequiredFieldsProgress,
} from "./create-entity-item-container";
import { CreateEntityItemHeader } from "./create-entity-item-header";

export interface CreateEntityItemPanelProps {
  readonly profile: ProfileEntity;
  /**
   * Called with another creatable entity picked in the header's "Type" dropdown; the caller opens
   * its create form.
   */
  readonly onProfileChange: (profile: ProfileEntity) => void;
  /** Fired after the item is created, once any unsaved-changes block has been lifted. */
  readonly onCreated?: (item: EntityItem) => void;
  /** Renders a cancel button at the left of the action bar when provided. */
  readonly onCancel?: () => void;
  /** Opens a linked item, as legacy's relation "details" action. */
  readonly onRelationItemClick?: RelationItemClickHandler;
  /** Fired from a relation picker's "Create" button with the target entity's profile name. */
  readonly onRelationItemCreateNew?: RelationItemCreateHandler;
  /** See `CreateEntityItemContainerProps`' doc comment of the same name. */
  readonly onConflictingItemClick?: ValidationAlertProps["onConflictingItemClick"];
  /** See `CreateEntityItemContainerProps`' doc comment of the same name. */
  readonly onMissingRelationTargetClick?: ValidationAlertProps["onMissingRelationTargetClick"];
  /** See `CreateEntityItemContainerProps`' doc comment of the same name. */
  readonly onAllowedValuesClick?: ValidationAlertProps["onAllowedValuesClick"];
  /** See `CreateEntityItemContainerProps`' doc comment of the same name. */
  readonly onExpectedTypeClick?: ValidationAlertProps["onExpectedTypeClick"];
  /** See `CreateEntityItemContainerProps`' doc comment of the same name. */
  readonly onViewLinkedItem?: RelationConflictAlertProps["onViewLinkedItem"];
  /** See `CreateEntityItemContainerProps`' doc comment of the same name. */
  readonly onRequiredRelationClick?: RelationConflictAlertProps["onRequiredRelationClick"];
}

/**
 * App-agnostic create-item content: unsaved-changes guard, the page header
 * (`CreateEntityItemHeader`, only for an entity the user can create) and
 * `CreateEntityItemContainer` below it. Another `profile` starts a new, empty form while the header
 * stays, so focus stays on its "Type" dropdown after a switch. When wide only the fields scroll;
 * when narrow the page scrolls, so nothing here has a fixed height (the same `side-by-side` width
 * the container measures). No toolbar of its own — the caller wraps this in whatever layout
 * (e.g. `BreadCrumbsToolBarLayout`) the route needs, and that layout owns the surrounding padding.
 * All routing / navigation is supplied by the caller through `onCreated`, `onCancel` and
 * `onProfileChange` — this component performs no navigation itself.
 */
export function CreateEntityItemPanel({
  profile,
  onProfileChange,
  onCreated,
  onCancel,
  onRelationItemClick,
  onRelationItemCreateNew,
  onConflictingItemClick,
  onMissingRelationTargetClick,
  onAllowedValuesClick,
  onExpectedTypeClick,
  onViewLinkedItem,
  onRequiredRelationClick,
}: Readonly<CreateEntityItemPanelProps>) {
  const [isDirty, setIsDirty] = useState(false);
  const [requiredFieldsProgress, setRequiredFieldsProgress] = useState<RequiredFieldsProgress>();
  // Another entity starts a new, empty form: what the previous form reported no longer applies.
  const [formProfileName, setFormProfileName] = useState(profile.name);
  if (formProfileName !== profile.name) {
    setFormProfileName(profile.name);
    setIsDirty(false);
    setRequiredFieldsProgress(undefined);
  }
  const unsavedChangesGuard = useUnsavedChangesGuard(isDirty);
  const layoutRef = useRef<HTMLDivElement>(null);
  const isNarrow = !useContainerWidthAtLeast(layoutRef, "side-by-side");

  return (
    <div
      ref={layoutRef}
      className={isNarrow ? "flex flex-col gap-6" : "flex h-full min-h-0 flex-col gap-6"}
    >
      <UnsavedChangesDialog
        open={unsavedChangesGuard.isBlocked}
        onConfirm={unsavedChangesGuard.confirmNavigation}
        onCancel={unsavedChangesGuard.cancelNavigation}
      />
      {profile.createTemplate && (
        <CreateEntityItemHeader
          profile={profile}
          onProfileChange={onProfileChange}
          requiredFieldsProgress={requiredFieldsProgress}
        />
      )}
      <div className={isNarrow ? undefined : "min-h-0 flex-1"}>
        <CreateEntityItemContainer
          key={profile.name}
          profile={profile}
          onDirtyChange={setIsDirty}
          onRequiredFieldsProgressChange={setRequiredFieldsProgress}
          onCreated={
            onCreated && ((item) => unsavedChangesGuard.withoutBlocking(() => onCreated(item)))
          }
          onCancel={onCancel && (() => unsavedChangesGuard.withoutBlocking(onCancel))}
          onRelationItemClick={onRelationItemClick}
          onRelationItemCreateNew={onRelationItemCreateNew}
          onConflictingItemClick={onConflictingItemClick}
          onMissingRelationTargetClick={onMissingRelationTargetClick}
          onAllowedValuesClick={onAllowedValuesClick}
          onExpectedTypeClick={onExpectedTypeClick}
          onViewLinkedItem={onViewLinkedItem}
          onRequiredRelationClick={onRequiredRelationClick}
        />
      </div>
    </div>
  );
}
