import { Fragment, type ReactNode, type SubmitEvent } from "react";
import { CheckIcon } from "@phosphor-icons/react";
import type { FieldValue, FieldValueMap } from "@contentgrid/navigator-data";
import { Button } from "@contentgrid/ui";
import {
  type FieldState,
  HalFormsContainer,
  type HalFormsField,
  type LayoutSchema,
} from "../../hal-forms";

interface EditEntityItemFormProps {
  readonly fields: readonly HalFormsField[];
  readonly layout: LayoutSchema;
  readonly values: FieldValueMap;
  readonly fieldState: Readonly<Record<string, FieldState>>;
  /** The fields whose value differs from the loaded one: marked Modified. */
  readonly modifiedFields: ReadonlySet<string>;
  readonly onFieldChange: (name: string, value: FieldValue) => void;
  readonly onFieldBlur: (name: string) => void;
  readonly onSubmit: (event: SubmitEvent) => void;
  readonly isSaving: boolean;
  /** False when saving again cannot succeed, e.g. the item no longer exists. */
  readonly canSave: boolean;
  readonly onCancel: () => void;
  /** Rendered above the fields — the error that has no field to show on. */
  readonly nonFieldErrorAlert?: ReactNode;
  /** The file fields, rendered below the other fields. */
  readonly contentFields: ReactNode;
  /** More buttons, drawn just left of Save changes. */
  readonly extraActions?: ReactNode;
  /** A line above the buttons in the action bar, e.g. what to do while Save is disabled. */
  readonly saveNote?: ReactNode;
  /** How many fields differ from the loaded item, files included; the bar's "n fields changed". */
  readonly changedCount: number;
  /** How many fields show an error; the bar's "n to fix". */
  readonly toFixCount: number;
}

/**
 * The parts of the bar's status line, "2 fields changed" and "1 to fix", each only above 0; no
 * parts (nothing to show) when both are 0.
 */
export function formStatusParts(changedCount: number, toFixCount: number): string[] {
  return [
    changedCount > 0 && `${changedCount} ${changedCount === 1 ? "field" : "fields"} changed`,
    toFixCount > 0 && `${toFixCount} to fix`,
  ].filter((part) => part !== false);
}

/**
 * The design's action buttons (`.b`): 36px high, 8px radius, 14px side padding, 8px between icon
 * and label, 13.5px semibold, no shadow. Local to this bar: the shared Button sizes differ.
 */
export const BAR_BUTTON_CLASS =
  "h-9 gap-2 rounded-sm px-3.5 has-[>svg]:px-3.5 text-[13.5px] font-semibold shadow-none";

/**
 * Owns the `<form>` tag, the field list (via `HalFormsContainer`) and the action bar — no
 * form state or mutation logic of its own (that's `edit-entity-item-container.tsx`).
 */
export function EditEntityItemForm({
  fields,
  layout,
  values,
  fieldState,
  modifiedFields,
  onFieldChange,
  onFieldBlur,
  onSubmit,
  isSaving,
  canSave,
  onCancel,
  nonFieldErrorAlert,
  contentFields,
  extraActions,
  saveNote,
  changedCount,
  toFixCount,
}: Readonly<EditEntityItemFormProps>) {
  const statusParts = formStatusParts(changedCount, toFixCount);
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {nonFieldErrorAlert}

      <HalFormsContainer
        fields={fields}
        layout={layout}
        values={values}
        onChange={onFieldChange}
        onFieldBlur={onFieldBlur}
        fieldState={fieldState}
        modifiedFields={modifiedFields}
      />

      {contentFields}

      {/* The action bar: pinned to the bottom, and the full width of the card around the form. The
          section that holds the form sets `--edit-bleed-x`, `--edit-bleed-b` and `--edit-radius` to
          that card's padding and corner radius. */}
      <div
        data-slot="edit-action-bar"
        className="sticky bottom-0 z-10 -mx-[var(--edit-bleed-x,0px)] -mb-[var(--edit-bleed-b,0px)] rounded-b-[var(--edit-radius,0px)] border-t bg-background px-5 py-3.5"
      >
        {saveNote && <div className="mb-2.5">{saveNote}</div>}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            className={`${BAR_BUTTON_CLASS} shrink-0 text-dim`}
            onClick={onCancel}
            disabled={isSaving}
          >
            Cancel
          </Button>
          {/* The status line takes the space between the buttons and wraps inside it, so a narrow
              card keeps Save changes on the same row. */}
          {/* Read as "2 fields changed · 1 to fix"; a narrow bar breaks only between the parts. */}
          <span
            data-slot="edit-status"
            className="ml-auto min-w-0 text-right text-[13px] text-muted-foreground"
          >
            {statusParts.map((part, index) => (
              <Fragment key={part}>
                {index > 0 && " "}
                <span className="whitespace-nowrap">
                  {index < statusParts.length - 1 ? `${part} ·` : part}
                </span>
              </Fragment>
            ))}
          </span>
          {extraActions}
          <Button
            type="submit"
            className={`${BAR_BUTTON_CLASS} shrink-0`}
            disabled={isSaving || !canSave}
          >
            <CheckIcon aria-hidden />
            {isSaving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>
    </form>
  );
}
