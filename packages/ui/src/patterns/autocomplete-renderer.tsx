import { useEffect, useState } from "react";
import type { KeyboardEvent } from "react";
import { cn } from "../lib/utils";
import { Input } from "../primitives/input";
import { Label } from "../primitives/label";
import { Popover, PopoverAnchor, PopoverContent } from "../primitives/popover";
import {
  DESCRIPTION_PLACEHOLDER_CLASSES,
  FieldDescription,
  FieldError,
  RequiredMarker,
  fieldAriaProps,
} from "./form-renderers/field-shell";

export interface AutocompleteRendererProps {
  readonly name: string;
  readonly label: string;
  readonly required: boolean;
  readonly readOnly: boolean;
  readonly description?: string;
  /** The committed value — only ever updated through `onChange`, never while typing. Plain text
   * (not `FieldValue`), so this pattern has no `@contentgrid/navigator-data` dependency and can
   * ship through the shadcn registry on its own. */
  readonly value: string | undefined;
  /** Fires only on commit: selecting a suggestion, pressing Enter, or leaving the field — never
   * per keystroke, so a search form doesn't refetch its collection for every half-typed value. */
  readonly onChange: (value: string) => void;
  readonly error?: string;
  /** Matching suggestions for the current query — supplied by the caller (e.g. the feature layer
   * calling `useTypeahead`), never fetched by this component. */
  readonly suggestions: readonly string[];
  readonly isLoading?: boolean;
  /** Fires on every keystroke so the caller can (typically, debounced) re-fetch `suggestions`. */
  readonly onQueryChange: (query: string) => void;
  readonly onFocus?: () => void;
  readonly onBlur?: () => void;
}

/**
 * Suggest-as-you-type field kind (FR-017), descriptor-agnostic per `packages/ui/CLAUDE.md` —
 * takes only plain scalar props, never fetches its own suggestions. Extracted from
 * `filter-sidebar.tsx`'s existing inline `TypeaheadTextFilter` combobox (`Popover` + `Input` +
 * `aria-autocomplete="list"` + arrow/enter/escape keyboard nav) into a standalone pattern other
 * forms can reuse, wrapped in the same label/description/error chrome every other renderer in
 * `form-renderers/` uses (`FieldShell`'s pieces).
 *
 * Keeps that filter's draft/commit split: `typedValue` is what's in the input box, updated on
 * every keystroke alongside `onQueryChange` (for suggestions), while `value` is the committed
 * value, pushed through `onChange` only by `commit` — on selecting a suggestion, Enter, or
 * blur. Escape reverts the draft to `value`. Committing also resets the query, so the
 * suggestions query never ends up scoped to exactly the committed value (which would encode to
 * the same request as the caller's own filtered collection query).
 */
export function AutocompleteRenderer({
  name,
  label,
  required,
  readOnly,
  description,
  value,
  onChange,
  error,
  suggestions,
  isLoading = false,
  onQueryChange,
  onFocus,
  onBlur,
}: Readonly<AutocompleteRendererProps>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const committedValue = value ?? "";
  const [typedValue, setTypedValue] = useState(committedValue);

  // Follow the committed value when it changes from outside (e.g. "Clear all", a deep link) —
  // typing never changes it, so this doesn't clobber a draft in progress.
  useEffect(() => {
    setTypedValue(committedValue);
  }, [committedValue]);

  // While a new query loads, `suggestions` can still hold the previous query's results — treat
  // them as not actionable, so neither the list nor keyboard nav can pick a stale suggestion.
  const visibleSuggestions = isLoading ? [] : suggestions;
  const hasSuggestions = visibleSuggestions.length > 0;
  const showPopover = open && (hasSuggestions || isLoading);
  const listboxId = `${name}-listbox`;
  const optionId = (index: number) => `${listboxId}-option-${index}`;

  function closePopover() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function commit(next: string) {
    if (next !== committedValue) onChange(next);
    onQueryChange("");
  }

  function selectSuggestion(suggestion: string) {
    setTypedValue(suggestion);
    commit(suggestion);
    closePopover();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case "ArrowDown":
        if (!hasSuggestions) return;
        event.preventDefault();
        setOpen(true);
        setActiveIndex((i) => (i + 1) % visibleSuggestions.length);
        break;
      case "ArrowUp":
        if (!hasSuggestions) return;
        event.preventDefault();
        setOpen(true);
        setActiveIndex((i) => (i <= 0 ? visibleSuggestions.length - 1 : i - 1));
        break;
      case "Enter":
        event.preventDefault();
        if (hasSuggestions && activeIndex >= 0) {
          selectSuggestion(visibleSuggestions[activeIndex]);
        } else {
          commit(typedValue);
          closePopover();
        }
        break;
      case "Escape":
        setTypedValue(committedValue);
        onQueryChange("");
        closePopover();
        break;
      default:
        break;
    }
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>
        {label}
        {required && <RequiredMarker />}
      </Label>
      <FieldDescription name={name} description={description} />
      <Popover open={showPopover} onOpenChange={setOpen}>
        <PopoverAnchor asChild>
          <Input
            id={name}
            name={name}
            placeholder={description}
            className={DESCRIPTION_PLACEHOLDER_CLASSES}
            role="combobox"
            aria-expanded={showPopover}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
            autoComplete="off"
            value={typedValue}
            readOnly={readOnly}
            required={required}
            onChange={(event) => {
              const nextValue = event.target.value;
              setTypedValue(nextValue);
              onQueryChange(nextValue);
              setOpen(!!nextValue);
              setActiveIndex(-1);
            }}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              onFocus?.();
              if (hasSuggestions) setOpen(true);
            }}
            onBlur={() => {
              commit(typedValue);
              closePopover();
              onBlur?.();
            }}
            {...fieldAriaProps(name, error, description)}
          />
        </PopoverAnchor>
        <PopoverContent
          align="start"
          className="w-[var(--radix-popover-trigger-width)] p-1"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onFocusOutside={(event) => event.preventDefault()}
        >
          {isLoading && (
            <p role="status" className="py-2 text-center text-sm text-muted-foreground">
              Loading…
            </p>
          )}
          {hasSuggestions && (
            // WAI-ARIA combobox-with-listbox pattern: focus stays on the input, which points at
            // this listbox (`aria-controls`) and at the highlighted option
            // (`aria-activedescendant`), so a screen reader follows the arrow-key navigation.
            <ul
              id={listboxId}
              role="listbox" // NOSONAR: no native-element alternative for an async, custom-styled combobox popup
              aria-label={`${label} suggestions`}
              className="max-h-48 overflow-y-auto"
            >
              {visibleSuggestions.map((suggestion, index) => (
                // Not a <button>: keyboard navigation happens on the input via
                // aria-activedescendant, so a focusable element here would only duplicate that
                // path and trip axe's "nested-interactive" rule.
                <li
                  key={suggestion}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === activeIndex}
                  tabIndex={-1}
                  className={cn(
                    "rounded-sm px-2 py-1.5 text-sm hover:bg-accent",
                    index === activeIndex && "bg-accent",
                  )}
                  // Keep the input's onBlur (which commits the draft) from firing before onClick.
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => selectSuggestion(suggestion)}
                  // Never focused in normal use (focus stays on the input); mirrored so Enter/Space
                  // still work if a screen reader's virtual cursor does land here.
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      selectSuggestion(suggestion);
                    }
                  }}
                >
                  {suggestion}
                </li>
              ))}
            </ul>
          )}
        </PopoverContent>
      </Popover>
      <FieldError name={name} error={error} />
    </div>
  );
}
