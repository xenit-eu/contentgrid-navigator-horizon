import { type ReactNode, useState } from "react";
import { InfoIcon } from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { Label } from "../../primitives/label";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../../primitives/tooltip";

export interface FieldShellProps {
  readonly name: string;
  readonly label: string;
  readonly required: boolean;
  readonly description?: string;
  readonly error?: string;
  /** Keeps the label as the control's accessible name but hides it visually — for a field whose
   *  surrounding group heading already names it (e.g. a search form's exact-match filter under
   *  its attribute's section title). */
  readonly hideLabel?: boolean;
  /** The control shows the description as its placeholder, so no info icon is drawn for it. */
  readonly descriptionInPlaceholder?: boolean;
  /** The value differs from the one the form was loaded with: the label gets a "Modified" tag and
   *  the control an amber border (an error's red border still wins). Default `false`. */
  readonly modified?: boolean;
  readonly children: ReactNode;
}

/** Shared across every renderer that marks a field required — `FieldShell` below and
 * `BooleanRenderer` (whose checkbox-beside-label layout doesn't use `FieldShell`). */
export function RequiredMarker() {
  return (
    <span aria-hidden="true" className="text-destructive">
      *
    </span>
  );
}

/**
 * A field's label row: the label and anything that follows it (an info icon), then, while the
 * field is `modified`, the small amber "Modified" tag (the edit form). The tag sits beside the
 * `<label>`, not in it, so the field's accessible name stays the label's text.
 */
export function LabelRow({
  modified,
  children,
}: Readonly<{ modified?: boolean; children: ReactNode }>) {
  return (
    <div className="flex items-center gap-1.5">
      {children}
      {modified && (
        <span className="ml-0.5 text-[10.5px] leading-none font-bold tracking-[0.08em] text-warning uppercase">
          Modified
        </span>
      )}
    </div>
  );
}

/** Amber border for every control inside a modified field (the ones that carry `border-input`).
 * `:where()` keeps the specificity of a plain class, so the focus ring's and the error's borders,
 * which carry a state variant, still win. */
const MODIFIED_CONTROL_CLASS = "[&_:where(.border-input)]:border-warning";

/** Id of `FieldShell`'s label — for a control that is not a labelable element (e.g. a
 * `role="group"`) and so must point at the label with `aria-labelledby` instead. */
export function fieldLabelId(name: string): string {
  return `${name}-label`;
}

function fieldDescriptionId(name: string): string {
  return `${name}-description`;
}

/** `aria-invalid`/`aria-describedby` for a field's own input control — shared by every
 * single-input renderer in this directory (spread directly onto the control element). The
 * control is described by its description and its error, whichever are shown. */
export function fieldAriaProps(
  name: string,
  error: string | undefined,
  description?: string,
): { readonly "aria-invalid": boolean; readonly "aria-describedby": string | undefined } {
  const describedBy = [description && fieldDescriptionId(name), error && `${name}-error`]
    .filter(Boolean)
    .join(" ");
  return {
    "aria-invalid": !!error,
    "aria-describedby": describedBy || undefined,
  };
}

/** For a control showing the description as its placeholder: a faint tone, gone once focused. */
export const DESCRIPTION_PLACEHOLDER_CLASSES =
  "placeholder:text-muted-foreground/60 focus:placeholder:text-transparent";

/**
 * A field's description as hidden text, so screen readers read it with the control
 * (`fieldAriaProps`). On screen it is the control's placeholder or a `FieldInfo` icon.
 */
export function FieldDescription({
  name,
  description,
}: Readonly<Pick<FieldShellProps, "name" | "description">>) {
  if (!description) return null;
  return (
    <span id={fieldDescriptionId(name)} className="sr-only">
      {description}
    </span>
  );
}

/**
 * An info button after a field's label that shows its description on hover, keyboard focus, or a
 * click or tap (which keeps it open until a click elsewhere or Escape). Screen readers already
 * read the description with the control.
 */
export function FieldInfo({
  label,
  description,
}: Readonly<{ label: string; description?: string }>) {
  const [isOpen, setIsOpen] = useState(false);
  if (!description) return null;
  return (
    <TooltipProvider>
      <Tooltip open={isOpen} onOpenChange={setIsOpen}>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={`About ${label}`}
            // A click would close the tooltip by default; here it toggles it, so a tap works too.
            onClick={(event) => {
              event.preventDefault();
              setIsOpen((open) => !open);
            }}
            className="inline-flex cursor-pointer rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <InfoIcon className="size-4" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs">
          {description}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

/** A field's error, shown below its control. */
export function FieldError({ name, error }: Readonly<Pick<FieldShellProps, "name" | "error">>) {
  if (!error) return null;
  return (
    <p id={`${name}-error`} className="text-sm text-destructive">
      {error}
    </p>
  );
}

/**
 * Shared label/required-marker/description/error chrome (the label with an info icon for the
 * description, unless the control shows it as its placeholder, then the control, then the error)
 * for the input-per-row
 * form-renderers in this directory (everything except `BooleanRenderer`, whose
 * checkbox-beside-label layout doesn't fit this above-the-input shape).
 */
export function FieldShell({
  name,
  label,
  required,
  description,
  error,
  hideLabel,
  descriptionInPlaceholder = false,
  modified,
  children,
}: Readonly<FieldShellProps>) {
  return (
    <div className={cn("space-y-1.5", modified && MODIFIED_CONTROL_CLASS)}>
      <LabelRow modified={modified && !hideLabel}>
        <Label id={fieldLabelId(name)} htmlFor={name} className={hideLabel ? "sr-only" : undefined}>
          {label}
          {required && <RequiredMarker />}
        </Label>
        {!descriptionInPlaceholder && !hideLabel && (
          <FieldInfo label={label} description={description} />
        )}
      </LabelRow>
      <FieldDescription name={name} description={description} />
      {children}
      <FieldError name={name} error={error} />
    </div>
  );
}
