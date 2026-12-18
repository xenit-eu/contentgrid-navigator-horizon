import {
  type SubmitEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import {
  type CreateHalFormTemplate,
  type EntityItem,
  type FieldValue,
  type ProfileEntity,
  getValidationFieldErrors,
  toProblemDisplayModel,
  useCreateEntityItem,
} from "@contentgrid/navigator-data";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  useContainerWidthAtLeast,
} from "@contentgrid/ui";
import type { RelationItemClickHandler, RelationItemCreateHandler } from "../entity-item";
import {
  type FieldValidationError,
  type HalFormsContainerHandle,
  type HalFormsFilePreview,
  isEmptyFieldValue,
  resolveHalFormsFields,
  toServerFieldErrors,
  useHalFormsFieldState,
} from "../hal-forms";
import { PAGE_GUTTER_X } from "../layout";
import {
  ProblemAlert,
  type RelationConflictAlertProps,
  type ValidationAlertProps,
  type ValidationFieldLink,
} from "../problem-details";
import { capitalizeFirstLetter } from "../string-utils";
import { CreateEntityItemFilePreview } from "./create-entity-item-file-preview";
import { CreateEntityItemForm } from "./create-entity-item-form";
import { useCreateEntityItemState } from "./state/create-entity-item-state";

/** How many of the form's required fields have a value. */
export interface RequiredFieldsProgress {
  readonly filled: number;
  readonly total: number;
}

export interface CreateEntityItemContainerProps {
  readonly profile: ProfileEntity;
  /** Fired after the item is created; typically used to navigate to the new item. */
  readonly onCreated?: (item: EntityItem) => void;
  /** Renders a cancel button at the left of the action bar when provided. */
  readonly onCancel?: () => void;
  /**
   * Fired whenever the form's dirty state changes. This form has no router or
   * navigation-guard knowledge itself — it stays usable outside a routed context and
   * in tests without one; a caller that wants to warn on navigating away with unsaved
   * changes (see `useUnsavedChangesGuard` in `@contentgrid/features/unsaved-changes-guard`)
   * tracks this signal and owns the guard itself.
   */
  readonly onDirtyChange?: (isDirty: boolean) => void;
  /** Fired whenever the number of required fields, or of those filled in, changes. */
  readonly onRequiredFieldsProgressChange?: (progress: RequiredFieldsProgress) => void;
  /** Opens a linked item, as legacy's relation "details" action. */
  readonly onRelationItemClick?: RelationItemClickHandler;
  /** Fired from a relation picker's "Create" button with the target entity's profile name. */
  readonly onRelationItemCreateNew?: RelationItemCreateHandler;
  /**
   * Fires for a `duplicate` validation error (HTTP 400): another item already holds the value.
   * Receives the conflicting item's href.
   */
  readonly onConflictingItemClick?: ValidationAlertProps["onConflictingItemClick"];
  /**
   * Fires for a `missing-relation-target` validation error (HTTP 400): a linked href no longer
   * resolves to an entity item. Receives the dangling href.
   */
  readonly onMissingRelationTargetClick?: ValidationAlertProps["onMissingRelationTargetClick"];
  /**
   * Fires for an `allowed-values` validation error (HTTP 400). Receives the allowed values from
   * the problem body.
   */
  readonly onAllowedValuesClick?: ValidationAlertProps["onAllowedValuesClick"];
  /**
   * Fires for a `type`/`type-format` validation error (HTTP 400). Receives the expected/actual
   * type info from the problem body.
   */
  readonly onExpectedTypeClick?: ValidationAlertProps["onExpectedTypeClick"];
  /**
   * Opens the item that already holds a link, from a `blindRelationOverwrite` error (HTTP 409):
   * a relation set by this create is already linked elsewhere. Receives that item.
   */
  readonly onViewLinkedItem?: RelationConflictAlertProps["onViewLinkedItem"];
  /**
   * Fires for a `requiredRelation` entity-level error (HTTP 409). Receives the affected
   * relation name.
   */
  readonly onRequiredRelationClick?: RelationConflictAlertProps["onRequiredRelationClick"];
}

const CONTINUOUS_CREATE_KEY = "contentgrid-continuous-create";

function readInitialContinuousCreate(): boolean {
  return (
    typeof window !== "undefined" && window.sessionStorage.getItem(CONTINUOUS_CREATE_KEY) === "true"
  );
}

/**
 * Smart component: gates on `profile.createTemplate`, runs `useCreateEntityItem`, and maps
 * server validation errors into server-sourced `FieldValidationError[]` via the `hal-forms`
 * feature. Without a create template it says the user can't create this entity, in place of the
 * form. Renders `CreateEntityItemForm` (the `<form>`/chrome-only component) once a create
 * template is available. Rendered by `CreateEntityItemPanel`, the package's public entry point
 * for both apps' route files.
 */
export function CreateEntityItemContainer(props: Readonly<CreateEntityItemContainerProps>) {
  const createTemplate = props.profile.createTemplate;

  if (!createTemplate) {
    return (
      <p className="text-sm text-muted-foreground">
        You can't create {props.profile.pluralName.toLowerCase()}.
      </p>
    );
  }

  return <CreateEntityItemContainerReady {...props} createTemplate={createTemplate} />;
}

function CreateEntityItemContainerReady({
  profile,
  createTemplate,
  onCreated,
  onCancel,
  onDirtyChange,
  onRequiredFieldsProgressChange,
  onRelationItemClick,
  onRelationItemCreateNew,
  onConflictingItemClick,
  onMissingRelationTargetClick,
  onAllowedValuesClick,
  onExpectedTypeClick,
  onViewLinkedItem,
  onRequiredRelationClick,
}: Readonly<CreateEntityItemContainerProps & { createTemplate: CreateHalFormTemplate }>) {
  const { fields, layout } = useMemo(() => resolveHalFormsFields(createTemplate), [createTemplate]);
  const [externalErrors, setExternalErrors] = useState<Record<string, FieldValidationError[]>>({});
  const fileFields = useMemo(() => fields.filter((field) => field.kind === "file"), [fields]);
  // The view drops the page padding exactly when there is a file field; see the layout below.
  const hasFileField = fileFields.length > 0;
  // The file attached on the Create Item page goes into the first file field, read once on
  // mount. Without a file field it is kept for a later create form.
  const fileFieldName = fileFields[0]?.name;
  // The file field shown in the preview: the first one, until the user picks a file in another.
  const [previewFieldName, setPreviewFieldName] = useState(fileFieldName);
  // The preview dialog, opened from a file field's preview button when the view is narrow.
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  // The view's own width, not the window's, so opening or closing the sidebar counts.
  const layoutRef = useRef<HTMLDivElement>(null);
  const fieldsRef = useRef<HalFormsContainerHandle>(null);
  const isNarrow = !useContainerWidthAtLeast(layoutRef, "side-by-side");
  // The dialog only exists while the view is narrow. Widening the view closes it, so narrowing it
  // again doesn't reopen a dialog the user never asked for.
  if (!isNarrow && isPreviewOpen) setIsPreviewOpen(false);
  const [initialValues] = useState(() => {
    const { initialFile } = useCreateEntityItemState.getState();
    return initialFile && fileFieldName ? { [fileFieldName]: initialFile } : undefined;
  });
  const formState = useHalFormsFieldState({ fields, initialValues, externalErrors });
  const { setValue } = formState;
  // Removing the file from the file field also drops the attached file from the store, so it
  // isn't offered again on the next create form. This runs on user edits only, not on a value
  // effect: the form's own reset after a create clears the field without going through here.
  const handleFieldChange = useCallback(
    (name: string, value: FieldValue) => {
      if (name === fileFieldName && !value)
        useCreateEntityItemState.getState().setInitialFile(null);
      if (value instanceof File) setPreviewFieldName(name);
      setValue(name, value);
    },
    [fileFieldName, setValue],
  );
  const [continuousCreateMode, setContinuousCreateModeState] = useState<boolean>(
    readInitialContinuousCreate,
  );
  // The items created in a row with "Create another" on: bumped on each continuous-create reset,
  // back to 0 when the toggle is turned off.
  const [continuousCreateCount, setContinuousCreateCount] = useState(0);

  useEffect(() => {
    onDirtyChange?.(formState.isDirty);
  }, [formState.isDirty, onDirtyChange]);

  const requiredFields = fields.filter((field) => field.required);
  const filledRequiredCount = requiredFields.filter(
    (field) => !isEmptyFieldValue(formState.values[field.name]),
  ).length;
  // A layout effect, so the header gets the count before the form first shows and doesn't jump.
  useLayoutEffect(() => {
    onRequiredFieldsProgressChange?.({ filled: filledRequiredCount, total: requiredFields.length });
  }, [filledRequiredCount, requiredFields.length, onRequiredFieldsProgressChange]);

  // After a continuous-create reset the user starts the next item from the first field.
  useEffect(() => {
    if (continuousCreateCount > 0) fieldsRef.current?.focusFirstField();
  }, [continuousCreateCount]);

  const createMutation = useCreateEntityItem(profile);

  function setContinuousCreateMode(value: boolean) {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(CONTINUOUS_CREATE_KEY, String(value));
    }
    setContinuousCreateModeState(value);
    if (!value) setContinuousCreateCount(0);
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    setExternalErrors({});
    // Clears a previous failed attempt's alert immediately, before client-side validation runs.
    // Without this, a submit blocked by validate() (e.g. a required field newly left empty)
    // returns early without ever calling the mutation again, so createMutation.isError/error
    // would otherwise still be "true"/stale from the LAST server round-trip — showing an old
    // server error alongside the new, unrelated client-side validation errors.
    createMutation.reset();
    if (!formState.validate()) return;

    const values = formState.buildValues(createTemplate.template);
    createMutation.mutate(values, {
      onSuccess: (item) => {
        toast.success(
          `${capitalizeFirstLetter(profile.singularName)} has been successfully created!`,
          // In continuous-create mode the form stays put instead of following `onCreated` (see
          // below) — this action is the only way to reach the item that toast is about, without
          // waiting to finish the whole create session first.
          onCreated ? { action: { label: "View", onClick: () => onCreated(item) } } : undefined,
        );
        // The just-submitted values are now safely saved — nothing about them is
        // "unsaved" anymore, so isDirty (and onDirtyChange) must reflect that even if
        // the caller doesn't navigate away immediately (e.g. an embedding that stays
        // mounted after create instead of redirecting).
        useCreateEntityItemState.getState().setInitialFile(null);
        // Reset to an empty baseline, not the values this form was opened with — the initial
        // file it may have been prefilled with was just used.
        formState.reset({});
        setPreviewFieldName(fileFieldName);
        if (continuousCreateMode) {
          setContinuousCreateCount((count) => count + 1);
        } else {
          onCreated?.(item);
        }
      },
      onError: (error) => {
        setExternalErrors(toServerFieldErrors(getValidationFieldErrors(error)));
      },
    });
  }

  // A validation problem shows both on its fields and in the alert, which lists every field that
  // needs attention.
  const formAlertError = createMutation.error
    ? toProblemDisplayModel(createMutation.error)
    : undefined;
  // A field on this form is named by its label in the alert, as a link that moves focus to it.
  const fieldLink = useCallback(
    (name: string): ValidationFieldLink | undefined => {
      const field = fields.find((candidate) => candidate.name === name);
      if (!field) return undefined;
      return { label: field.label, onClick: () => fieldsRef.current?.focusField(name) };
    },
    [fields],
  );

  // Focusing a file field shows it in the preview beside the form.
  const handleFieldFocus = useCallback(
    (name: string) => {
      if (fileFields.some((field) => field.name === name)) setPreviewFieldName(name);
    },
    [fileFields],
  );

  const handleFilePreview = useCallback((name: string) => {
    setPreviewFieldName(name);
    setIsPreviewOpen(true);
  }, []);

  // Narrow screens open the preview in a dialog from a file field's "Preview file" button. Wide
  // screens show it beside the form; with several file fields, the user switches it by clicking a
  // field's picked file or its "Preview file" button, and the field it shows is highlighted. A single file field is always the
  // one shown, so there is nothing to switch or tell apart.
  const hasSeveralFileFields = fileFields.length > 1;
  let filePreview: HalFormsFilePreview | undefined;
  if (previewFieldName && isNarrow) {
    filePreview = { placement: "dialog", onOpen: handleFilePreview };
  } else if (previewFieldName) {
    filePreview = {
      placement: "beside",
      onSelect: hasSeveralFileFields ? setPreviewFieldName : undefined,
      previewedFieldName: hasSeveralFileFields ? previewFieldName : undefined,
    };
  }

  const form = (
    <CreateEntityItemForm
      fieldsRef={fieldsRef}
      fields={fields}
      layout={layout}
      values={formState.values}
      fieldState={formState.fieldState}
      onFieldChange={handleFieldChange}
      onFieldBlur={formState.touchField}
      onRelationItemClick={onRelationItemClick}
      onRelationItemCreateNew={onRelationItemCreateNew}
      onFieldFocus={handleFieldFocus}
      filePreview={filePreview}
      onSubmit={handleSubmit}
      isSubmitting={createMutation.isPending}
      profile={profile}
      onCancel={onCancel}
      continuousCreate={continuousCreateMode}
      onContinuousCreateChange={setContinuousCreateMode}
      continuousCreateCount={continuousCreateCount}
      errorAlert={
        formAlertError && (
          <ProblemAlert
            model={formAlertError}
            profile={profile}
            action="create"
            fieldLink={fieldLink}
            onConflictingItemClick={onConflictingItemClick}
            onMissingRelationTargetClick={onMissingRelationTargetClick}
            onAllowedValuesClick={onAllowedValuesClick}
            onExpectedTypeClick={onExpectedTypeClick}
            onViewLinkedItem={onViewLinkedItem}
            onRequiredRelationClick={onRequiredRelationClick}
          />
        )
      }
    />
  );

  const previewField = fileFields.find((field) => field.name === previewFieldName);
  const previewFile =
    previewFieldName === undefined ? undefined : formState.values[previewFieldName];
  // Only one of the dialog and the side panel is mounted, so the file is read and the PDF engine
  // started once.
  const preview = previewFieldName !== undefined && (
    <CreateEntityItemFilePreview
      fileFields={fileFields}
      fieldName={previewFieldName}
      // Beside the form the user switches by clicking a file in the form; the dialog covers the
      // form, so there the preview switches itself.
      onFieldNameChange={isNarrow ? setPreviewFieldName : undefined}
      file={previewFile instanceof File ? previewFile : undefined}
      onFileChange={
        previewField?.readOnly
          ? undefined
          : (file) => handleFieldChange(previewFieldName, file ?? undefined)
      }
    />
  );

  return (
    // The `@container` the `@side-by-side:` classes below measure. A container query can't size the
    // container itself, so its full height when wide comes from `isNarrow`. The form has the same
    // width with or without a preview beside it, which takes the rest of the row.
    <div ref={layoutRef} className={isNarrow ? "@container" : "@container h-full"}>
      <div
        className={hasFileField ? "flex @side-by-side:h-full" : "flex gap-6 @side-by-side:h-full"}
      >
        <div
          className={
            hasFileField
              ? // The view drops the page padding for a form with a file field, so the form column
                // adds the page gutter itself. `box-content` keeps that padding outside the max width.
                `box-content w-full max-w-xl min-w-0 pb-6 ${PAGE_GUTTER_X} @side-by-side:flex @side-by-side:flex-col`
              : "w-full max-w-xl min-w-0 @side-by-side:flex @side-by-side:flex-col"
          }
        >
          {form}
        </div>
        {preview && isNarrow && (
          <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
            <DialogContent className="flex h-[80vh] flex-col gap-0 p-0 sm:max-w-3xl">
              <DialogHeader className="border-b p-4">
                <DialogTitle>Preview file</DialogTitle>
                <DialogDescription className="sr-only">
                  The file picked in the form, before it is saved.
                </DialogDescription>
              </DialogHeader>
              <div className="min-h-0 flex-1">{preview}</div>
            </DialogContent>
          </Dialog>
        )}
        {preview && !isNarrow && (
          <aside
            aria-label="File preview"
            className="min-w-0 flex-1 overflow-hidden border-t border-l bg-muted"
          >
            {preview}
          </aside>
        )}
      </div>
    </div>
  );
}
