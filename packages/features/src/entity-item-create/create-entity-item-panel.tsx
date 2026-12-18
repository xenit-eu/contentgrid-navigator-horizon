import { useEffect, useRef, useState } from "react";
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
 * The create page's content: the header, the form and the unsaved-changes guard. Switching the
 * entity starts a new, empty form under a new header, which puts focus back on the "Type"
 * dropdown. Navigation is left to the caller, through `onCreated`, `onCancel` and
 * `onProfileChange`. The caller drops its layout's padding when the create form has a file field
 * (`createFormHasFileField`); the form column, with the header at its top, then adds the page
 * gutter itself.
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
  // The entity last picked in the "Type" dropdown. The header is drawn again with each new form,
  // so once the picked entity's form is open, focus goes back to the dropdown.
  const [pickedProfileName, setPickedProfileName] = useState<string>();
  if (formProfileName !== profile.name) {
    setFormProfileName(profile.name);
    setIsDirty(false);
    setRequiredFieldsProgress(undefined);
    // Opened another way, e.g. from the sidebar or with Back: focus stays where the user put it.
    if (pickedProfileName !== profile.name) setPickedProfileName(undefined);
  }
  const isPickedType = pickedProfileName === profile.name;
  const typeTriggerRef = useRef<HTMLButtonElement>(null);
  const unsavedChangesGuard = useUnsavedChangesGuard(isDirty);
  const isLeaveDialogOpen = unsavedChangesGuard.isBlocked;
  const layoutRef = useRef<HTMLDivElement>(null);
  const isNarrow = !useContainerWidthAtLeast(layoutRef, "side-by-side");

  // Once the picked entity's form is open, focus goes to its dropdown. A "Leave" dialog still
  // closing then would take focus away again, so `handleLeaveDialogCloseAutoFocus` moves it back.
  useEffect(() => {
    if (isPickedType) typeTriggerRef.current?.focus();
  }, [isPickedType]);

  function handleProfileChange(next: ProfileEntity) {
    setPickedProfileName(next.name);
    onProfileChange(next);
  }

  function handleLeaveDialogCancel() {
    setPickedProfileName(undefined);
    unsavedChangesGuard.cancelNavigation();
  }

  // The dialog would return focus to the dropdown of the form it replaced, which is gone.
  function handleLeaveDialogCloseAutoFocus(event: Event) {
    if (!isPickedType) return;
    event.preventDefault();
    typeTriggerRef.current?.focus();
  }

  return (
    // Narrow, the page scrolls: a fixed height would let the sticky action bar cover the last fields.
    <div ref={layoutRef} className={isNarrow ? undefined : "h-full min-h-0"}>
      <UnsavedChangesDialog
        open={isLeaveDialogOpen}
        onConfirm={unsavedChangesGuard.confirmNavigation}
        onCancel={handleLeaveDialogCancel}
        onCloseAutoFocus={handleLeaveDialogCloseAutoFocus}
      />
      <CreateEntityItemContainer
        key={profile.name}
        profile={profile}
        header={
          <CreateEntityItemHeader
            profile={profile}
            onProfileChange={handleProfileChange}
            requiredFieldsProgress={requiredFieldsProgress}
            typeTriggerRef={typeTriggerRef}
          />
        }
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
  );
}
