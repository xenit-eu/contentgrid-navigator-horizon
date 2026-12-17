import { Input } from "../../primitives/input";
import { DESCRIPTION_PLACEHOLDER_CLASSES, FieldShell, fieldAriaProps } from "./field-shell";

export interface TextRendererProps {
  readonly name: string;
  readonly label: string;
  readonly required: boolean;
  readonly readOnly: boolean;
  readonly description?: string;
  readonly value: string | undefined;
  readonly onChange: (value: string) => void;
  readonly error?: string;
  /** See `FieldShellProps.modified`. */
  readonly modified?: boolean;
  /** Reserved for a future client-side pattern check — not yet enforced by this input. */
  readonly regex?: RegExp;
  readonly maxLength?: number;
  /** HAL-FORMS `email` wire type — sets the native input's `type` so the browser applies its own
   * format validation/keyboard hint; unset renders a plain `type="text"` input. */
  readonly format?: "email";
  readonly onFocus?: () => void;
  readonly onBlur?: () => void;
}

export function TextRenderer({
  name,
  label,
  required,
  readOnly,
  description,
  value,
  onChange,
  error,
  modified,
  maxLength,
  format,
  onFocus,
  onBlur,
}: Readonly<TextRendererProps>) {
  return (
    <FieldShell
      name={name}
      label={label}
      required={required}
      description={description}
      descriptionInPlaceholder
      error={error}
      modified={modified}
    >
      <Input
        id={name}
        name={name}
        placeholder={description}
        className={DESCRIPTION_PLACEHOLDER_CLASSES}
        type={format ?? "text"}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
        readOnly={readOnly}
        required={required}
        maxLength={maxLength && maxLength > 0 ? maxLength : undefined}
        onFocus={onFocus}
        onBlur={onBlur}
        {...fieldAriaProps(name, error, description)}
      />
    </FieldShell>
  );
}
