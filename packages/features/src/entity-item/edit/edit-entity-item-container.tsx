import { type Ref, type SubmitEvent, useImperativeHandle, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  getValidationFieldErrors,
  isProblemWithStatus,
  isValidationProblem,
  toProblemDisplayModel,
  useUpdateEntityItem,
} from "@contentgrid/navigator-data";
import { Button, UnsavedChangesDialog } from "@contentgrid/ui";
import { resolveHalFormsFields, toServerFieldErrors, useHalFormsFieldState } from "../../hal-forms";
import { ProblemAlert } from "../../problem-details";
import { capitalizeFirstLetter } from "../../string-utils";
import { useUnsavedChangesGuard } from "../../unsaved-changes-guard";
import { EditEntityItemForm } from "./edit-entity-item-form";
import type { EditableEntityItem } from "./editable-entity-item";

/** Lets a control outside the form (e.g. a cancel button in a section header) cancel it. */
export interface EditEntityItemFormHandle {
  /** Same as the form's Cancel: asks for confirmation first when there are unsaved changes. */
  readonly cancel: () => void;
}

interface EditEntityItemContainerProps {
  readonly item: EditableEntityItem;
  /** Leaves edit mode: after the save, once the item has been reloaded, or on Cancel (confirmed
   * first when there are unsaved changes). */
  readonly onClose: () => void;
  /** Fired from a version conflict's "Reload latest": the caller reloads the item and passes it
   * back down. */
  readonly onRefresh: () => void;
  readonly ref?: Ref<EditEntityItemFormHandle>;
}

/**
 * The update form for an item, prefilled from `item.updateFormValues`; a save is conditional on
 * `item`'s ETag. On a version conflict (412) Save is disabled, and the alert offers "Reload
 * latest", which asks the caller to reload the item, or "Keep my text to copy it", which closes
 * the alert and leaves the input to copy; Reload latest then sits next to Save, with a line on
 * how to go on.
 * Navigating away or cancelling with unsaved changes asks for confirmation first.
 */
export function EditEntityItemContainer({
  item,
  onClose,
  onRefresh,
  ref,
}: Readonly<EditEntityItemContainerProps>) {
  const { updateTemplate } = item;
  const updateMutation = useUpdateEntityItem(item, {
    mutationOptions: {
      onSuccess: () => {
        toast.success(
          `${capitalizeFirstLetter(item.profileEntity.singularName)} has been successfully updated!`,
        );
        onClose();
      },
    },
  });
  const { fields, layout } = useMemo(() => resolveHalFormsFields(updateTemplate), [updateTemplate]);
  const formState = useHalFormsFieldState({
    fields,
    initialValues: item.updateFormValues ?? undefined,
    externalErrors: toServerFieldErrors(getValidationFieldErrors(updateMutation.error)),
  });

  const unsavedChangesGuard = useUnsavedChangesGuard(formState.isDirty);
  const [isConfirmingCancel, setIsConfirmingCancel] = useState(false);
  const [isAlertClosed, setIsAlertClosed] = useState(false);
  const cancel = () => (formState.isDirty ? setIsConfirmingCancel(true) : onClose());
  useImperativeHandle(ref, () => ({ cancel }));

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    // Clears a previous attempt's errors before client-side validation can return early.
    updateMutation.reset();
    // Each attempt's alert starts open.
    setIsAlertClosed(false);
    if (!formState.validate()) return;

    updateMutation.mutate(formState.buildValues(updateTemplate.template));
  }

  function handleAlertClosed() {
    setIsAlertClosed(true);
  }

  const isVersionConflict = isProblemWithStatus(updateMutation.error, 412);
  // Once the conflict alert is closed, its Reload latest moves next to Save, with a line on why
  // Save is disabled.
  const showReloadPrompt = isAlertClosed && isVersionConflict;

  // A validation problem shows on its fields; every other error goes in the alert.
  const formAlertError =
    updateMutation.error && !isValidationProblem(updateMutation.error)
      ? toProblemDisplayModel(updateMutation.error)
      : undefined;

  return (
    <>
      <UnsavedChangesDialog
        open={unsavedChangesGuard.isBlocked || isConfirmingCancel}
        onConfirm={unsavedChangesGuard.isBlocked ? unsavedChangesGuard.confirmNavigation : onClose}
        onCancel={
          unsavedChangesGuard.isBlocked
            ? unsavedChangesGuard.cancelNavigation
            : () => setIsConfirmingCancel(false)
        }
      />
      <EditEntityItemForm
        fields={fields}
        layout={layout}
        values={formState.values}
        fieldState={formState.fieldState}
        onFieldChange={formState.setValue}
        onFieldBlur={formState.touchField}
        onSubmit={handleSubmit}
        isSaving={updateMutation.isPending}
        canSave={!isProblemWithStatus(updateMutation.error, 404) && !isVersionConflict}
        onCancel={cancel}
        extraActions={
          showReloadPrompt && (
            <Button type="button" variant="outline" onClick={onRefresh}>
              Reload latest
            </Button>
          )
        }
        saveNote={
          showReloadPrompt && (
            <p role="status" className="text-sm text-muted-foreground">
              Someone else changed this {item.profileEntity.singularName.toLowerCase()}. Reload the
              latest version or cancel to continue.
            </p>
          )
        }
        nonFieldErrorAlert={
          formAlertError && (
            <ProblemAlert
              model={formAlertError}
              profile={item.profileEntity}
              action="edit"
              onClose={handleAlertClosed}
              onReloadLatest={onRefresh}
            />
          )
        }
      />
    </>
  );
}
