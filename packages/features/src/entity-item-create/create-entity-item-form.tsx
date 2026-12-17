import type { ReactNode, Ref, SubmitEvent } from "react";
import type { FieldValue, FieldValueMap } from "@contentgrid/navigator-data";
import { Button, Label, Switch } from "@contentgrid/ui";
import type { RelationItemClickHandler, RelationItemCreateHandler } from "../entity-item";
import type {
  HalFormsContainerHandle,
  HalFormsField,
  HalFormsFilePreview,
  LayoutSchema,
} from "../hal-forms";
import { HalFormsContainer } from "../hal-forms";
import type { FieldState } from "../hal-forms/state/field-error";

export interface CreateEntityItemFormProps {
  /** The field list, e.g. to move focus to one of its fields. */
  readonly fieldsRef: Ref<HalFormsContainerHandle>;
  /** Already resolved by the caller (`create-entity-item-container.tsx`) via
   * `resolveHalFormsFields` — kept as a prop here rather than re-resolved from a
   * `createTemplate` prop, since the container already needs the same `fields`/`layout` for its
   * own annotation logic; resolving it twice from the same input would just be redundant work for
   * no independent-usability benefit (this component is only ever rendered by that container). */
  readonly fields: readonly HalFormsField[];
  readonly layout: LayoutSchema;
  readonly values: FieldValueMap;
  readonly fieldState: Readonly<Record<string, FieldState>>;
  readonly onFieldChange: (name: string, value: FieldValue) => void;
  /** Forwarded to `HalFormsContainer`'s `onFieldFocus` — the container uses it to show a focused
   * file field in the preview beside the form. */
  readonly onFieldFocus?: (name: string) => void;
  /** Marks a field touched on blur — see `useHalFormsFieldState`'s `touchField`. Shows a
   * required-and-empty field's error as soon as the user leaves it, without waiting for submit. */
  readonly onFieldBlur?: (name: string) => void;
  /** Opens a linked item, as legacy's relation "details" action. */
  readonly onRelationItemClick?: RelationItemClickHandler;
  /** Fired from a relation picker's "Create" button with the target entity's profile name. */
  readonly onRelationItemCreateNew?: RelationItemCreateHandler;
  /** See `HalFormsContainer`'s `filePreview`. */
  readonly filePreview?: HalFormsFilePreview;
  readonly onSubmit: (event: SubmitEvent) => void;
  readonly isSubmitting: boolean;
  /** Renders a cancel button next to submit when provided. */
  readonly onCancel?: () => void;
  /** Rendered as the first child inside the `<form>`, above the field list: the alert for a failed
   * create, computed by `create-entity-item-container.tsx`. */
  readonly errorAlert?: ReactNode;
  /** "Keep creating entities" toggle state, persisted per session by the container — see
   * `create-entity-item-container.tsx`'s `CONTINUOUS_CREATE_KEY`. */
  readonly continuousCreate: boolean;
  readonly onContinuousCreateChange: (value: boolean) => void;
}

/**
 * Owns the `<form>` tag, the field list (via `HalFormsContainer`), and the submit/cancel
 * buttons — entity-specific chrome only, no HAL-Forms parsing, form state, or mutation logic of
 * its own (that's `create-entity-item-container.tsx`, which resolves `fields`/`layout` and
 * renders this component).
 *
 * In a wide `@container` the form fills the height it is given and only the fields scroll, so the
 * alert above them and the actions below stay in view.
 */
export function CreateEntityItemForm({
  fieldsRef,
  fields,
  layout,
  values,
  fieldState,
  onFieldChange,
  onFieldFocus,
  onFieldBlur,
  onRelationItemClick,
  onRelationItemCreateNew,
  filePreview,
  onSubmit,
  isSubmitting,
  onCancel,
  errorAlert,
  continuousCreate,
  onContinuousCreateChange,
}: Readonly<CreateEntityItemFormProps>) {
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="space-y-4 @side-by-side:flex @side-by-side:min-h-0 @side-by-side:flex-col"
    >
      {errorAlert}

      <div className="scrollbar-subtle @side-by-side:min-h-0 @side-by-side:overflow-y-auto @side-by-side:pr-1">
        <HalFormsContainer
          ref={fieldsRef}
          fields={fields}
          layout={layout}
          values={values}
          onChange={onFieldChange}
          onFieldFocus={onFieldFocus}
          onFieldBlur={onFieldBlur}
          onRelationItemClick={onRelationItemClick}
          onRelationItemCreateNew={onRelationItemCreateNew}
          filePreview={filePreview}
          fieldState={fieldState}
        />
      </div>

      <div className="flex items-center gap-6 @side-by-side:border-t @side-by-side:pt-3">
        <div className="flex gap-2">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Creating…" : "Create"}
          </Button>
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Switch
            id="continuous-create"
            checked={continuousCreate}
            onCheckedChange={onContinuousCreateChange}
          />
          <Label htmlFor="continuous-create" className="text-muted-foreground font-normal">
            Keep creating entities
          </Label>
        </div>
      </div>
    </form>
  );
}
