import {
  type Ref,
  type SubmitEvent,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
} from "react";
import { toast } from "sonner";
import {
  type ContentChangeResults,
  type ContentChanges,
  type FieldValueMap,
  getValidationFieldErrors,
  isProblemWithStatus,
  isValidationProblem,
  toProblemDisplayModel,
  useApplyContentChanges,
  useUpdateEntityItem,
} from "@contentgrid/navigator-data";
import { Button, UnsavedChangesDialog } from "@contentgrid/ui";
import {
  HalFormsContainer,
  resolveHalFormsFields,
  toServerFieldErrors,
  useHalFormsFieldState,
} from "../../hal-forms";
import { ProblemAlert } from "../../problem-details";
import { capitalizeFirstLetter } from "../../string-utils";
import { useUnsavedChangesGuard } from "../../unsaved-changes-guard";
import {
  changedFileMetadataValues,
  contentMetadataFieldNames,
  initialFormValues,
  layoutWithoutArchiveFields,
  layoutWithoutContentMetadata,
  metadataFieldsLayout,
  startingMetadataValues,
  storedMetadataValues,
} from "./content-metadata-fields";
import { EditContentFields, contentAttributeLabel } from "./edit-content-fields";
import { BAR_BUTTON_CLASS, EditEntityItemForm } from "./edit-entity-item-form";
import type { EditableEntityItem } from "./editable-entity-item";
import { withContentChange } from "./with-content-change";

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
  /** Files picked or removed in the form, applied on Save (see `useEntityItemContext`). */
  readonly pendingContent: ContentChanges;
  readonly onPendingContentChange: (pendingContent: ContentChanges) => void;
  /** The message of each failed file change, by attribute name; shown on that attribute's card. */
  readonly contentFailures: ReadonlyMap<string, string>;
  readonly onContentFailuresChange: (contentFailures: ReadonlyMap<string, string>) => void;
  /** Hears whether the form is saving, so the content preview can stop taking files meanwhile. */
  readonly onSavingChange?: (isSaving: boolean) => void;
  /** See `EditContentFields`. */
  readonly previewedContentAttributeName?: string;
  readonly onPreview?: (attributeName: string) => void;
  readonly ref?: Ref<EditEntityItemFormHandle>;
}

/**
 * The update form for an item, prefilled from `item.updateFormValues`; a save is conditional on
 * `item`'s ETag. On a version conflict (412) Save is disabled, and the alert offers "Reload
 * latest", which asks the caller to reload the item, or "Keep my text to copy it", which closes
 * the alert and leaves the input to copy; Reload latest then sits next to Save, with a line on
 * how to go on.
 * Navigating away or cancelling with unsaved changes asks for confirmation first.
 *
 * Each file's filename and mimetype fields show under its file field, not in the field list.
 * Picked and removed files wait until Save; meanwhile those fields show the picked file. The
 * metadata is saved first, with the stored filename and mimetype of every changed file, so a file
 * that changed since the form was opened fails the save with 412 before any file is sent; then the
 * file changes are applied, a picked file under the name in its filename field. When one of them
 * fails, a toast names it, the failure shows on its file's card, and the form moves onto the item
 * as it is stored now, keeping only the failed changes (each file under the name and media type it
 * was sent under), so Save tries just those again. Cancel does nothing while Save runs.
 *
 * While Save runs the file fields are read-only (`EditContentFields`' `disabled`), and
 * `onSavingChange` tells the content preview to stop taking files too.
 */
export function EditEntityItemContainer({
  item,
  onClose,
  onRefresh,
  pendingContent,
  onPendingContentChange,
  contentFailures,
  onContentFailuresChange,
  onSavingChange,
  previewedContentAttributeName,
  onPreview,
  ref,
}: Readonly<EditEntityItemContainerProps>) {
  const { updateTemplate } = item;
  // With file changes queued, the file step refreshes the item once it is done.
  const updateMutation = useUpdateEntityItem(item, {
    invalidateOnSuccess: pendingContent.size === 0,
  });
  const contentMutation = useApplyContentChanges(item);
  const { fields, layout } = useMemo(() => {
    const resolved = resolveHalFormsFields(updateTemplate);
    return {
      fields: resolved.fields,
      layout: layoutWithoutArchiveFields(item, layoutWithoutContentMetadata(item, resolved.layout)),
    };
  }, [item, updateTemplate]);
  const [initialValues] = useState(() => initialFormValues(item, pendingContent));
  const formState = useHalFormsFieldState({
    fields,
    initialValues,
    externalErrors: toServerFieldErrors(getValidationFieldErrors(updateMutation.error)),
  });

  useSyncFileMetadataFields(item, pendingContent, formState.setValues);

  const isSaving = updateMutation.isPending || contentMutation.isPending;
  useEffect(() => {
    onSavingChange?.(isSaving);
    return () => onSavingChange?.(false);
  }, [isSaving, onSavingChange]);

  const isDirty = formState.isDirty || pendingContent.size > 0;
  // A picked or removed file counts once, not again through its filename and mimetype fields.
  // The same set drives the Modified tags and the count, so they cannot disagree.
  const fileMetadataFields = new Set(
    [...pendingContent.keys()].flatMap((attributeName) =>
      contentMetadataFieldNames(item, attributeName),
    ),
  );
  const modifiedFields = new Set(
    [...formState.dirtyFields].filter((name) => !fileMetadataFields.has(name)),
  );
  const changedCount = modifiedFields.size + pendingContent.size;
  const toFixCount = Object.values(formState.fieldState).filter(
    (state) => state.errors.length > 0,
  ).length;
  const unsavedChangesGuard = useUnsavedChangesGuard(isDirty);
  const [isConfirmingCancel, setIsConfirmingCancel] = useState(false);
  const [isAlertClosed, setIsAlertClosed] = useState(false);
  // Leaving mid-save would unmount the form before the file requests and their follow-up ran.
  const cancel = () => {
    if (isSaving) return;
    if (isDirty) setIsConfirmingCancel(true);
    else onClose();
  };
  useImperativeHandle(ref, () => ({ cancel }));

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    // Clears a previous attempt's errors before client-side validation can return early.
    updateMutation.reset();
    // Each attempt's alert starts open.
    setIsAlertClosed(false);
    if (!formState.validate()) return;

    // Each Save reports its own failures.
    onContentFailuresChange(new Map());
    // The file fields are read-only from here on, but a failure is judged against what was sent.
    const sentChanges = withPickedFileMetadata(pendingContent);
    updateMutation.mutate(valuesToSave(), {
      onSuccess: () => {
        if (sentChanges.size === 0) {
          finishSave();
          return;
        }
        contentMutation.mutate(sentChanges, {
          onSuccess: (results) => handleContentChangesSaved(results, sentChanges),
        });
      },
    });
  }

  /** The form values, with the stored filename and mimetype of every changed file: the file
   * requests set those, and until they succeed the stored file keeps its own. */
  function valuesToSave() {
    const storedMetadata = [...pendingContent.keys()].flatMap((attributeName) =>
      Object.entries(storedMetadataValues(item, attributeName)),
    );
    return storedMetadata.reduce(
      (values, [name, storedValue]) =>
        storedValue === undefined ? values.withoutValue(name) : values.withValue(name, storedValue),
      formState.buildValues(updateTemplate.template),
    );
  }

  /** The file changes, each picked file with the name and media type in its filename and mimetype
   * fields, which the file is stored under. */
  function withPickedFileMetadata(changes: ContentChanges): ContentChanges {
    const textOf = (fieldName: string | undefined) => {
      const value = fieldName === undefined ? undefined : formState.values[fieldName];
      return typeof value === "string" && value !== "" ? value : undefined;
    };
    return new Map(
      [...changes].map(([attributeName, { file }]) => {
        const names = updateTemplate.contentMetadataPropertyNames(attributeName);
        const change = file
          ? { file, filename: textOf(names.filename), mimetype: textOf(names.mimetype) }
          : { file };
        return [attributeName, change] as const;
      }),
    );
  }

  function handleContentChangesSaved(results: ContentChangeResults, sentChanges: ContentChanges) {
    const failedChanges = [...sentChanges].filter(
      ([attributeName]) => results.get(attributeName)?.error !== undefined,
    );
    if (failedChanges.length === 0) {
      finishSave();
      return;
    }
    const messages = new Map<string, string>();
    for (const [attributeName] of failedChanges) {
      const { title } = toProblemDisplayModel(results.get(attributeName)?.error);
      const label = contentAttributeLabel(item, attributeName);
      toast.error(`Changes saved, but the file of ${label} was not: ${title}`);
      messages.set(attributeName, `This file was not saved: ${title}. Save to try again.`);
    }
    // The metadata is saved already: the form moves onto the latest version of the item, with
    // only the failed changes still waiting. A kept change carries the name and media type it was
    // sent under, so the reseeded fields show what the user typed.
    onPendingContentChange(new Map(failedChanges));
    // After the pending change, which drops the failures of the files it touched.
    onContentFailuresChange(messages);
    onRefresh();
  }

  function finishSave() {
    toast.success(
      `${capitalizeFirstLetter(item.profileEntity.singularName)} has been successfully updated!`,
    );
    onClose();
  }

  function handleContentChange(attributeName: string, file: File | null) {
    onPendingContentChange(withContentChange(pendingContent, item, attributeName, file));
    // A picked file comes into view in the content preview.
    if (file) onPreview?.(attributeName);
  }

  function handleKeepMyText() {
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
        modifiedFields={modifiedFields}
        onFieldChange={formState.setValue}
        onFieldBlur={formState.touchField}
        onSubmit={handleSubmit}
        isSaving={isSaving}
        changedCount={changedCount}
        toFixCount={toFixCount}
        canSave={!isProblemWithStatus(updateMutation.error, 404) && !isVersionConflict}
        onCancel={cancel}
        extraActions={
          showReloadPrompt && (
            <Button
              type="button"
              variant="outline"
              className={BAR_BUTTON_CLASS}
              onClick={onRefresh}
            >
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
              onKeepMyText={handleKeepMyText}
              onReloadLatest={onRefresh}
            />
          )
        }
        contentFields={
          <EditContentFields
            item={item}
            pendingContent={pendingContent}
            contentFailures={contentFailures}
            onContentChange={handleContentChange}
            contentResults={contentMutation.isPending ? contentMutation.results : undefined}
            disabled={isSaving}
            renderMetadataFields={(attributeName) => (
              <HalFormsContainer
                fields={fields}
                layout={metadataFieldsLayout(item, attributeName)}
                values={formState.values}
                onChange={formState.setValue}
                onFieldBlur={formState.touchField}
                fieldState={formState.fieldState}
                modifiedFields={modifiedFields}
              />
            )}
            previewedContentAttributeName={previewedContentAttributeName}
            onPreview={onPreview}
          />
        }
      />
    </>
  );
}

/**
 * Keeps the filename and mimetype fields in step with the file changes, whether they were made in
 * the form or in the content preview: a changed file's fields show the picked file (none for a
 * removed one), and a change that is taken back shows the values the form started with.
 */
function useSyncFileMetadataFields(
  item: EditableEntityItem,
  pendingContent: ContentChanges,
  setValues: (values: FieldValueMap) => void,
) {
  const [previousPendingContent, setPreviousPendingContent] = useState(pendingContent);
  if (pendingContent === previousPendingContent) return;

  // Updating state while rendering, as React's docs describe for a value that follows a prop.
  setPreviousPendingContent(pendingContent);
  const attributeNames = new Set([...previousPendingContent.keys(), ...pendingContent.keys()]);
  for (const attributeName of attributeNames) {
    const change = pendingContent.get(attributeName);
    if (change === previousPendingContent.get(attributeName)) continue;
    setValues(
      change === undefined
        ? startingMetadataValues(item, attributeName)
        : changedFileMetadataValues(item, attributeName, change),
    );
  }
}
