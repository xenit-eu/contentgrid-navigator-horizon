import { useCallback, useId } from "react";
import type { FieldValue, FieldValueMap } from "@contentgrid/navigator-data";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@contentgrid/ui";
import type { RelationItemClickHandler, RelationItemCreateHandler } from "../../entity-item";
import type { HalFormsField } from "../model/hal-forms-field";
import type { FieldRow, FieldSection, LayoutSchema } from "../model/layout-schema";
import type { FieldState } from "../state/field-error";
import { HalFormsFieldRenderer } from "./hal-forms-field-renderer";

export interface HalFormsContainerProps {
  readonly fields: readonly HalFormsField[];
  readonly layout: LayoutSchema;
  readonly values: FieldValueMap;
  readonly onChange: (name: string, value: FieldValue) => void;
  readonly fieldState: Readonly<Record<string, FieldState>>;
  readonly onFieldFocus?: (fieldName: string) => void;
  readonly onFieldBlur?: (fieldName: string) => void;
  /** Opens a linked item, as legacy's relation "details" action. */
  readonly onRelationItemClick?: RelationItemClickHandler;
  /** Fired from a relation picker's "Create" button with the target entity's profile name. */
  readonly onRelationItemCreateNew?: RelationItemCreateHandler;
  /** Where the form's file preview is shown; absent when the form has none. */
  readonly filePreview?: HalFormsFilePreview;
  /**
   * The names of the fields to mark Modified: the edit form passes the fields whose value differs
   * from the loaded one. Absent (create and search forms): no field is marked.
   */
  readonly modifiedFields?: ReadonlySet<string>;
  /**
   * `card` draws the sections in one bordered card, each under a header row with its title, and
   * says what `*` means in the first header when a field is required (the create form). `default` draws a section's
   * title, if any, above its rows and a line between sections.
   */
  readonly variant?: "default" | "card";
}

/**
 * The `card` variant's frame. Light: a soft sky tint, with every control (the ones that carry
 * `border-input`) filled white so it stands out from it. Dark: the muted surface, and the controls
 * keep their own dark fill.
 */
const CARD_FRAME_CLASSES =
  "rounded-xl border bg-(--sky-50)/55 text-card-foreground shadow-sm dark:bg-muted [&_:where(.border-input)]:bg-background";

/**
 * Where a form's file preview is shown, which decides how its file fields look:
 * - `dialog`: a file field with a picked file gets a "Preview file" button that calls `onOpen`,
 *   and clicking the picked file itself calls it too.
 * - `beside`: the preview sits next to the form as the large drop area, so the file fields' empty
 *   drop zones shrink to one line. When set, clicking a field's picked file, or its "Preview file"
 *   button, calls `onSelect`, and `previewedFieldName` is highlighted. The highlighted field has
 *   no "Preview file" button: its file is already the one shown.
 */
export type HalFormsFilePreview =
  | { readonly placement: "dialog"; readonly onOpen: (fieldName: string) => void }
  | {
      readonly placement: "beside";
      readonly onSelect?: (fieldName: string) => void;
      readonly previewedFieldName?: string;
    };

/** What a file field's "Preview file" button calls, or `undefined` when it gets none. */
function filePreviewHandler(
  filePreview: HalFormsFilePreview | undefined,
  fieldName: string,
): ((fieldName: string) => void) | undefined {
  if (filePreview?.placement === "dialog") return filePreview.onOpen;
  if (filePreview?.placement === "beside" && filePreview.previewedFieldName !== fieldName)
    return filePreview.onSelect;
  return undefined;
}

/**
 * Renders the field list, section by section — walks `layout.sections[].rows` ->
 * `HalFormsFieldRenderer` for each field name in each row (ADR-004): a two-field row renders
 * inside a 2-col grid; a one-field row renders full width.
 *
 * A missing lookup (a row naming a field absent from `fields`) is silently skipped rather than
 * thrown — `resolveHalFormsFields` reconciles its rows against `fields` before this ever runs,
 * but a future multi-source layout has no such guarantee.
 */
export function HalFormsContainer({
  fields,
  layout,
  values,
  onChange,
  fieldState,
  onFieldFocus,
  onFieldBlur,
  onRelationItemClick,
  onRelationItemCreateNew,
  filePreview,
  modifiedFields,
  variant = "default",
}: Readonly<HalFormsContainerProps>) {
  const fieldsByName = new Map(fields.map((field) => [field.name, field] as const));

  // One root element for both variants, so anything attached to the field list's root applies to
  // either.
  return (
    <div className={variant === "card" ? CARD_FRAME_CLASSES : "mb-2"}>
      {layout.sections.map((section, sectionIndex) =>
        variant === "card" ? (
          <CardFieldSection
            key={section.title ?? sectionIndex}
            section={section}
            showRequiredFieldsNote={sectionIndex === 0 && fields.some((field) => field.required)}
            fieldsByName={fieldsByName}
            values={values}
            onChange={onChange}
            fieldState={fieldState}
            onFieldFocus={onFieldFocus}
            onFieldBlur={onFieldBlur}
            onRelationItemClick={onRelationItemClick}
            onRelationItemCreateNew={onRelationItemCreateNew}
            filePreview={filePreview}
            modifiedFields={modifiedFields}
          />
        ) : (
          <div
            key={section.title ?? sectionIndex}
            className={sectionIndex < layout.sections.length - 1 ? "border-b pb-4" : undefined}
          >
            <FieldSectionLayout
              section={section}
              fieldsByName={fieldsByName}
              values={values}
              onChange={onChange}
              fieldState={fieldState}
              onFieldFocus={onFieldFocus}
              onFieldBlur={onFieldBlur}
              onRelationItemClick={onRelationItemClick}
              onRelationItemCreateNew={onRelationItemCreateNew}
              filePreview={filePreview}
              modifiedFields={modifiedFields}
            />
          </div>
        ),
      )}
    </div>
  );
}

/**
 * One section's optional header (title/description, FR-025/FR-026) plus its rows. A collapsible
 * section (FR-027) wraps its rows in a single `Accordion` item — the section's rows
 * collapse/expand together as one unit, never per-row — with the title as the toggle trigger and
 * the description rendered below it, outside the button, so it isn't part of the button's
 * accessible name; the content region points at it via `aria-describedby`, same as a described
 * row does. Expanded by default (FR-027), same as `ActionableAccordion` — a search form's
 * relation-traversal sections (the only collapsible ones this feature produces, see
 * `generate-search-form-layout.ts`) must not hide an active relation filter (e.g. one applied
 * from a deep link) behind a closed header. A
 * non-collapsible (or untitled — the only shape this feature produced before sections existed)
 * section just renders its header, if any, followed by its rows with no collapse behavior.
 */
function FieldSectionLayout({
  section,
  fieldsByName,
  values,
  onChange,
  fieldState,
  onFieldFocus,
  onFieldBlur,
  onRelationItemClick,
  onRelationItemCreateNew,
  filePreview,
  modifiedFields,
}: Readonly<{
  section: FieldSection;
  fieldsByName: ReadonlyMap<string, HalFormsField>;
  values: FieldValueMap;
  onChange: (name: string, value: FieldValue) => void;
  fieldState: Readonly<Record<string, FieldState>>;
  onFieldFocus?: (fieldName: string) => void;
  onFieldBlur?: (fieldName: string) => void;
  onRelationItemClick?: RelationItemClickHandler;
  onRelationItemCreateNew?: RelationItemCreateHandler;
  filePreview?: HalFormsFilePreview;
  modifiedFields?: ReadonlySet<string>;
}>) {
  const descriptionId = useId();
  const header =
    section.title || section.description ? (
      <div className="space-y-1">
        {section.title && <p className="text-sm font-semibold">{section.title}</p>}
        {section.description && (
          <p className="text-sm text-muted-foreground">{section.description}</p>
        )}
      </div>
    ) : null;

  const rows = (
    <FieldSectionRows
      rows={section.rows}
      footnote={section.footnote}
      fieldsByName={fieldsByName}
      values={values}
      onChange={onChange}
      fieldState={fieldState}
      onFieldFocus={onFieldFocus}
      onFieldBlur={onFieldBlur}
      onRelationItemClick={onRelationItemClick}
      onRelationItemCreateNew={onRelationItemCreateNew}
      filePreview={filePreview}
      modifiedFields={modifiedFields}
    />
  );

  if (!section.isCollapsible) {
    return (
      <div className="space-y-4">
        {header}
        {rows}
      </div>
    );
  }

  return (
    <Accordion type="single" collapsible defaultValue="section" className="mt-4">
      <AccordionItem value="section" className="border-none">
        <AccordionTrigger type="button" className="py-0 hover:no-underline">
          {section.title && <span className="text-sm font-semibold">{section.title}</span>}
        </AccordionTrigger>
        {section.description && (
          <p id={descriptionId} className="mt-1 text-sm text-muted-foreground">
            {section.description}
          </p>
        )}
        <AccordionContent
          className="mt-4 px-1"
          aria-describedby={section.description ? descriptionId : undefined}
        >
          {rows}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

/** The field-rendering inputs every level below `HalFormsContainer` passes straight through. */
interface FieldListProps {
  readonly fieldsByName: ReadonlyMap<string, HalFormsField>;
  readonly values: FieldValueMap;
  readonly onChange: (name: string, value: FieldValue) => void;
  readonly fieldState: Readonly<Record<string, FieldState>>;
  readonly onFieldFocus?: (fieldName: string) => void;
  readonly onFieldBlur?: (fieldName: string) => void;
  readonly onRelationItemClick?: RelationItemClickHandler;
  readonly onRelationItemCreateNew?: RelationItemCreateHandler;
  readonly filePreview?: HalFormsFilePreview;
  readonly modifiedFields?: ReadonlySet<string>;
}

function FieldSectionRows({
  rows,
  footnote,
  ...fieldListProps
}: Readonly<{ rows: readonly FieldRow[]; footnote?: string } & FieldListProps>) {
  // More space between fields than inside one, so each help text reads as part of its own field.
  return (
    <div className="space-y-5">
      {rows.map((row, index) => (
        <FieldRowLayout key={index} row={row} {...fieldListProps} />
      ))}
      {footnote && <p className="text-xs leading-snug text-muted-foreground">{footnote}</p>}
    </div>
  );
}

/** What the `*` on a form field means, for a form's header. */
export function RequiredFieldsNote() {
  return (
    <span className="text-[13px] font-normal text-muted-foreground">
      {/* The asterisk is read out here (RequiredMarker hides it from assistive technology). */}
      Fields marked <span className="text-destructive">*</span> are required
    </span>
  );
}

/**
 * One section of the `card` variant: a header row with the section's title (and, for the first
 * section, what `*` means), then its rows. Sections are divided by a line.
 */
function CardFieldSection({
  section,
  showRequiredFieldsNote,
  ...fieldListProps
}: Readonly<{ section: FieldSection; showRequiredFieldsNote: boolean } & FieldListProps>) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={section.title ? titleId : undefined}
      className="border-t first:border-t-0"
    >
      {(section.title || showRequiredFieldsNote) && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b px-[18px] py-3.5">
          <h2 id={titleId} className="text-sm font-bold">
            {section.title}
          </h2>
          {showRequiredFieldsNote && <RequiredFieldsNote />}
        </div>
      )}
      <div className="px-[18px] pt-4 pb-5">
        <FieldSectionRows rows={section.rows} footnote={section.footnote} {...fieldListProps} />
      </div>
    </section>
  );
}

/**
 * One row's fields — side by side in a 2-col grid for a two-field row, full width otherwise. A
 * row's `description` renders once below its fields; the row then becomes a `group` described by
 * it, so assistive tech reads it for every field in the row without it repeating visually.
 */
function FieldRowLayout({ row, ...fieldListProps }: Readonly<{ row: FieldRow } & FieldListProps>) {
  const descriptionId = useId();
  const {
    fieldsByName,
    values,
    fieldState,
    onChange,
    onFieldFocus,
    onFieldBlur,
    onRelationItemClick,
    onRelationItemCreateNew,
    filePreview,
    modifiedFields,
  } = fieldListProps;
  const fields = (
    <div className={row.fieldNames.length > 1 ? "grid grid-cols-2 gap-4" : undefined}>
      {row.fieldNames.map((name) => {
        const field = fieldsByName.get(name);
        if (!field) return null;
        return (
          <HalFormsFormField
            key={name}
            field={field}
            value={values[name]}
            fieldState={fieldState[name]}
            onChange={onChange}
            onFieldFocus={onFieldFocus}
            onFieldBlur={onFieldBlur}
            onRelationItemClick={onRelationItemClick}
            onRelationItemCreateNew={onRelationItemCreateNew}
            onFilePreview={filePreviewHandler(filePreview, name)}
            onFileClick={
              filePreview?.placement === "dialog" ? filePreview.onOpen : filePreview?.onSelect
            }
            filePreviewed={
              filePreview?.placement === "beside" && filePreview.previewedFieldName === name
            }
            compactFileDropZone={filePreview?.placement === "beside"}
            modified={modifiedFields?.has(name) ?? false}
          />
        );
      })}
    </div>
  );

  if (!row.description) return fields;

  return (
    <div role="group" aria-describedby={descriptionId} className="space-y-1.5">
      {fields}
      <p id={descriptionId} className="text-sm text-muted-foreground">
        {row.description}
      </p>
    </div>
  );
}

/**
 * Per-field wrapper giving the memoized `HalFormsFieldRenderer` a referentially stable curried
 * `onChange`/`onFocus`/`onBlur`. The container's own callbacks are keyed by name, not by field,
 * so every field needs its own curried closure — a fresh closure per render would give every
 * field a "changed" prop regardless of `memo`, re-rendering ALL fields on one field's keystroke.
 * `useCallback` keeps each one stable while the container's callbacks (`useHalFormsFieldState`'s
 * `setValue`/`touchField` are `useCallback`-stable for the same reason) and `name` don't change.
 * `filePreviewed` is a plain boolean for the same reason: when the previewed field changes, only
 * the two file fields whose highlight changes re-render.
 */
function HalFormsFormField({
  field,
  value,
  fieldState,
  onChange,
  onFieldFocus,
  onFieldBlur,
  onRelationItemClick,
  onRelationItemCreateNew,
  onFilePreview,
  onFileClick,
  filePreviewed,
  compactFileDropZone,
  modified,
}: Readonly<{
  field: HalFormsField;
  value: FieldValue;
  fieldState: FieldState | undefined;
  onChange: (name: string, value: FieldValue) => void;
  onFieldFocus?: (fieldName: string) => void;
  onFieldBlur?: (fieldName: string) => void;
  onRelationItemClick?: RelationItemClickHandler;
  onRelationItemCreateNew?: RelationItemCreateHandler;
  onFilePreview?: (fieldName: string) => void;
  onFileClick?: (fieldName: string) => void;
  filePreviewed: boolean;
  compactFileDropZone?: boolean;
  modified: boolean;
}>) {
  const { name } = field;
  const handleChange = useCallback((v: FieldValue) => onChange(name, v), [onChange, name]);
  const handleFocus = useCallback(() => onFieldFocus?.(name), [onFieldFocus, name]);
  const handleBlur = useCallback(() => onFieldBlur?.(name), [onFieldBlur, name]);
  const handleFilePreview = useCallback(() => onFilePreview?.(name), [onFilePreview, name]);
  const handleFileClick = useCallback(() => onFileClick?.(name), [onFileClick, name]);

  return (
    <HalFormsFieldRenderer
      field={field}
      value={value}
      onChange={handleChange}
      fieldState={fieldState}
      onFocus={onFieldFocus && handleFocus}
      onBlur={onFieldBlur && handleBlur}
      onRelationItemClick={onRelationItemClick}
      onRelationItemCreateNew={onRelationItemCreateNew}
      onFilePreview={onFilePreview && handleFilePreview}
      onFileClick={onFileClick && handleFileClick}
      filePreviewed={filePreviewed}
      compactFileDropZone={compactFileDropZone}
      modified={modified}
    />
  );
}
