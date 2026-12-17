import type { ProblemDisplayModel, ValidationFieldDisplay } from "@contentgrid/navigator-data";
import { AlertButton, AlertList, AlertListItem, Button, pluralize } from "@contentgrid/ui";
import { ProblemAlertFrame } from "./problem-alert-frame";

/** What a field's name in the alert becomes: its label, as a link. */
export interface ValidationFieldLink {
  readonly label: string;
  readonly onClick: () => void;
}

export interface ValidationAlertProps {
  readonly model: Extract<ProblemDisplayModel, { kind: "validation" }>;
  readonly className?: string;
  /** Renders a dismiss button and fires this when clicked. */
  readonly onClose?: () => void;
  /** The link a field's name becomes, e.g. its label, moving focus to the field. A field it gives
   * none for, such as one that isn't on screen, shows its name as plain text. */
  readonly fieldLink?: (field: string) => ValidationFieldLink | undefined;
  /** Fires for a `duplicate` field error. */
  readonly onConflictingItemClick?: (url: string, field?: string) => void;
  /** Fires for a `missingRelationTarget` field error. */
  readonly onMissingRelationTargetClick?: (url: string, field?: string) => void;
  /** Fires for an `allowedValues` field error. */
  readonly onAllowedValuesClick?: (allowedValues: readonly unknown[], field?: string) => void;
  /** Fires for a `type` or `typeFormat` field error. */
  readonly onExpectedTypeClick?: (info: {
    readonly field?: string;
    readonly expectedType: string;
    readonly actualType?: string;
    readonly formatError?: string;
  }) => void;
}

function FieldActionButton({ label, onClick }: Readonly<{ label: string; onClick: () => void }>) {
  return <AlertButton onClick={onClick}>{label}</AlertButton>;
}

function FieldName({
  name,
  fieldLink,
}: Readonly<{ name: string; fieldLink?: ValidationAlertProps["fieldLink"] }>) {
  const link = fieldLink?.(name);
  if (!link) {
    return <span className="font-medium">{name}: </span>;
  }
  return (
    <>
      <Button
        type="button"
        variant="link"
        className="h-auto p-0 align-baseline font-medium text-current underline"
        onClick={link.onClick}
      >
        {link.label}
      </Button>
      :{" "}
    </>
  );
}

function ValidationFieldRow({
  field,
  fieldLink,
  onConflictingItemClick,
  onMissingRelationTargetClick,
  onAllowedValuesClick,
  onExpectedTypeClick,
}: Readonly<{
  field: ValidationFieldDisplay;
  fieldLink?: ValidationAlertProps["fieldLink"];
  onConflictingItemClick?: ValidationAlertProps["onConflictingItemClick"];
  onMissingRelationTargetClick?: ValidationAlertProps["onMissingRelationTargetClick"];
  onAllowedValuesClick?: ValidationAlertProps["onAllowedValuesClick"];
  onExpectedTypeClick?: ValidationAlertProps["onExpectedTypeClick"];
}>) {
  return (
    <AlertListItem>
      <span>
        {field.field && <FieldName name={field.field} fieldLink={fieldLink} />}
        {field.message}
      </span>
      {field.kind === "duplicate" && onConflictingItemClick && (
        <FieldActionButton
          label="View conflicting item"
          onClick={() => onConflictingItemClick(field.conflictingItem, field.field)}
        />
      )}
      {field.kind === "missingRelationTarget" && onMissingRelationTargetClick && (
        <FieldActionButton
          label="View missing item"
          onClick={() => onMissingRelationTargetClick(field.missingItem, field.field)}
        />
      )}
      {field.kind === "allowedValues" && onAllowedValuesClick && (
        <FieldActionButton
          label="View allowed values"
          onClick={() => onAllowedValuesClick(field.allowedValues, field.field)}
        />
      )}
      {field.kind === "type" && onExpectedTypeClick && (
        <FieldActionButton
          label="View expected type"
          onClick={() =>
            onExpectedTypeClick({
              field: field.field,
              expectedType: field.expectedType,
              actualType: field.actualType,
            })
          }
        />
      )}
      {field.kind === "typeFormat" && onExpectedTypeClick && (
        <FieldActionButton
          label="View expected type"
          onClick={() =>
            onExpectedTypeClick({
              field: field.field,
              expectedType: field.expectedType,
              formatError: field.formatError,
            })
          }
        />
      )}
    </AlertListItem>
  );
}

/**
 * Renders an `input/validation` problem (HTTP 400): how many fields need attention, then one row
 * per `errors[]` entry, with an action button when the field kind has a matching callback.
 */
export function ValidationAlert({
  model,
  className,
  onClose,
  fieldLink,
  onConflictingItemClick,
  onMissingRelationTargetClick,
  onAllowedValuesClick,
  onExpectedTypeClick,
}: Readonly<ValidationAlertProps>) {
  return (
    <ProblemAlertFrame
      title={attentionTitle(countNamedFields(model.fields))}
      // Nothing to list: the server's own text is the only explanation there is.
      description={model.fields.length === 0 ? model.detail || model.title : undefined}
      problem={model}
      onClose={onClose}
      className={className}
    >
      {model.fields.length > 0 && (
        <AlertList>
          {model.fields.map((field, index) => (
            <ValidationFieldRow
              // Field errors have no stable id; index is fine since the list is static per render.
              key={`${field.field ?? ""}-${index}`}
              field={field}
              fieldLink={fieldLink}
              onConflictingItemClick={onConflictingItemClick}
              onMissingRelationTargetClick={onMissingRelationTargetClick}
              onAllowedValuesClick={onAllowedValuesClick}
              onExpectedTypeClick={onExpectedTypeClick}
            />
          ))}
        </AlertList>
      )}
    </ProblemAlertFrame>
  );
}

/** How many different fields the errors name. An error without a field names none. */
function countNamedFields(fields: readonly ValidationFieldDisplay[]): number {
  const names = fields.map((field) => field.field).filter(Boolean);
  return new Set(names).size;
}

/**
 * "3 fields need attention", "1 field needs attention"; a generic title when the errors name no
 * field.
 */
function attentionTitle(count: number): string {
  if (count === 0) return "Some fields need attention";
  return `${count} ${pluralize(count, "field")} ${count === 1 ? "needs" : "need"} attention`;
}
