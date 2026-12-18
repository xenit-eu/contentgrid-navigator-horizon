import { type KeyboardEvent, type ReactNode, type Ref, type SubmitEvent, useId } from "react";
import {
  ArrowCircleLeftIcon,
  CircleNotchIcon,
  CursorClickIcon,
  StackIcon,
} from "@phosphor-icons/react";
import type { FieldValue, FieldValueMap, ProfileEntity } from "@contentgrid/navigator-data";
import {
  Button,
  Card,
  Switch,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@contentgrid/ui";
import type { RelationItemClickHandler, RelationItemCreateHandler } from "../entity-item";
import type {
  HalFormsContainerHandle,
  HalFormsField,
  HalFormsFilePreview,
  LayoutSchema,
} from "../hal-forms";
import { HalFormsContainer } from "../hal-forms";
import type { FieldState } from "../hal-forms/state/field-error";
import { resolveEntityCardIcon, useEntityDisplayPreferences } from "../preferences";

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
  /** The entity being created: the submit button shows its icon and title. */
  readonly profile: ProfileEntity;
  /** Renders a cancel button at the left of the action bar when provided. */
  readonly onCancel?: () => void;
  /** Rendered as the first child inside the `<form>`, above the field list: the alert for a failed
   * create, computed by `create-entity-item-container.tsx`. */
  readonly errorAlert?: ReactNode;
  /** "Create another" toggle state, persisted per session by the container — see
   * `create-entity-item-container.tsx`'s `CONTINUOUS_CREATE_KEY`. */
  readonly continuousCreate: boolean;
  readonly onContinuousCreateChange: (value: boolean) => void;
  /** How many items were created in a row with "Create another" on; shown in its pill. */
  readonly continuousCreateCount: number;
}

/** The square at the start of the Cancel and submit buttons that holds their icon. */
const ICON_TILE_CLASSES = "flex size-7 shrink-0 items-center justify-center rounded-md p-0";

/** Cancel: a bordered card on a light background, a slate fill on a dark one. */
const CANCEL_BUTTON_CLASSES =
  "border border-border bg-background shadow-xs hover:bg-button-hover dark:border-transparent dark:bg-input/60 dark:shadow-none dark:hover:bg-button-hover";
/** The icon tile inside Cancel. */
const CANCEL_ICON_TILE_CLASSES = "bg-muted text-muted-foreground dark:bg-background/60";
/** The "Create another" pill, in the brand's ocean blue (no theme token holds it in dark mode):
 * faded while off, full while on. */
const CREATE_ANOTHER_OFF_CLASSES =
  "border-(--sky-tint-line) bg-(--sky-50)/60 text-foreground dark:border-transparent dark:bg-(--ocean)/15";
const CREATE_ANOTHER_ON_CLASSES =
  "border-(--ocean) bg-(--sky-50) text-(--ocean) dark:border-transparent dark:bg-(--ocean) dark:text-white";

/**
 * Owns the `<form>` tag, the field list (via `HalFormsContainer`), and the action bar below it:
 * Cancel at the left, the "Create another" toggle and the submit button at the right —
 * entity-specific chrome only, no HAL-Forms parsing, form state, or mutation logic of
 * its own (that's `create-entity-item-container.tsx`, which resolves `fields`/`layout` and
 * renders this component).
 *
 * In a wide `@container` the form fills the height it is given and only the fields scroll, so the
 * alert above them and the action bar below stay in view. In a narrow one the page scrolls, and the action bar sticks to
 * the bottom of the view.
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
  profile,
  onCancel,
  errorAlert,
  continuousCreate,
  onContinuousCreateChange,
  continuousCreateCount,
}: Readonly<CreateEntityItemFormProps>) {
  const { preferences } = useEntityDisplayPreferences(profile);
  const EntityIcon = resolveEntityCardIcon(preferences.icon);
  // The "N created" count, read with the "Create another" switch.
  const createdCountId = useId();

  // Ctrl+Enter (⌘+Enter on a Mac) submits from anywhere in the form, so entering many items in a
  // row needs no mouse. Ignored while a create is still in flight, like the disabled submit button,
  // and from a popup the form opened (e.g. a relation picker), which React passes on to the form
  // though it sits outside it on the page.
  function handleSubmitShortcut(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || isSubmitting) return;
    if (!event.currentTarget.contains(event.target as Node)) return;
    event.preventDefault();
    event.currentTarget.requestSubmit();
  }

  // With no fields there is nothing to scroll past, so the bar doesn't stick.
  const actionBar = (
    <div
      className={`flex items-center gap-3 border-t py-3 ${fields.length === 0 ? "" : "sticky bottom-0 bg-background"}`}
    >
      {onCancel && (
        <Button
          type="button"
          variant="secondary"
          onClick={onCancel}
          className={`h-10 gap-2.5 rounded-lg pr-4 pl-1.5 ${CANCEL_BUTTON_CLASSES}`}
        >
          <span className={`${ICON_TILE_CLASSES} ${CANCEL_ICON_TILE_CLASSES}`}>
            <ArrowCircleLeftIcon className="size-4" aria-hidden />
          </span>
          Cancel
        </Button>
      )}

      <div className="ml-auto flex min-w-0 items-center gap-3">
        {/* The whole pill is the switch's label, so a click anywhere on it flips the switch. */}
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <label
                className={`flex h-10 cursor-pointer items-center gap-2 rounded-lg border pr-3 pl-1.5 text-sm font-medium transition-all duration-200 select-none hover:brightness-110 active:scale-[0.97] ${continuousCreate ? CREATE_ANOTHER_ON_CLASSES : CREATE_ANOTHER_OFF_CLASSES}`}
              >
                <span
                  className={`flex h-7 items-center rounded-md px-1 ${continuousCreate ? "bg-(--ocean)/10 dark:bg-white/5" : "bg-(--sky-50) dark:bg-white/5"}`}
                >
                  <Switch
                    aria-label="Create another"
                    aria-describedby={continuousCreateCount > 0 ? createdCountId : undefined}
                    checked={continuousCreate}
                    onCheckedChange={onContinuousCreateChange}
                    className="border-(--ocean)/25 dark:border-white/25"
                  />
                </span>
                Create another
                {continuousCreateCount > 0 && (
                  <span
                    id={createdCountId}
                    className="flex items-center gap-1 rounded-full bg-(--ocean)/10 px-1.5 py-0.5 text-xs tabular-nums dark:bg-white/15 [&_svg]:size-3"
                  >
                    <StackIcon weight="bold" aria-hidden />
                    {continuousCreateCount}
                    <span className="sr-only"> created</span>
                  </span>
                )}
              </label>
            </TooltipTrigger>
            <TooltipContent side="top">
              {continuousCreate
                ? "Stays on until you turn it off."
                : "Turn on to create several in a row."}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        {/* A long title is cut short with an ellipsis. */}
        <Button
          type="submit"
          disabled={isSubmitting}
          aria-keyshortcuts="Control+Enter Meta+Enter"
          className="h-10 min-w-0 shrink gap-2.5 rounded-lg pr-4 pl-1.5 text-left"
        >
          <span className={`${ICON_TILE_CLASSES} bg-primary-foreground/15 text-primary-foreground`}>
            {isSubmitting ? (
              <CircleNotchIcon className="size-4 animate-spin" aria-hidden />
            ) : (
              <EntityIcon aria-hidden className="size-5" />
            )}
          </span>
          <span className="flex min-w-0 flex-col leading-none">
            <span className="text-[9px] font-bold tracking-[0.18em] uppercase opacity-85">
              {isSubmitting ? "Creating…" : "Create"}
            </span>{" "}
            {/* The space keeps "Create" and the title two words in the button's name. */}
            <span className="truncate text-sm" title={profile.title}>
              {profile.title}
            </span>
          </span>
        </Button>
      </div>
    </div>
  );

  return (
    <form
      onSubmit={onSubmit}
      onKeyDown={handleSubmitShortcut}
      noValidate
      className="space-y-4 @side-by-side:flex @side-by-side:min-h-0 @side-by-side:flex-col"
    >
      {errorAlert}

      {/* 4px of room inside the scroll area, so a focused field's ring isn't cut off at its edges; the
          negative margin keeps the fields lined up with the header. */}
      {fields.length > 0 && (
        <div className="scrollbar-subtle @side-by-side:-mt-1 @side-by-side:-ml-1 @side-by-side:min-h-0 @side-by-side:overflow-y-auto @side-by-side:p-1">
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
      )}

      {fields.length === 0 ? (
        <NoFieldsCard entityTitle={profile.title}>{actionBar}</NoFieldsCard>
      ) : (
        actionBar
      )}
    </form>
  );
}

/** Shown in place of the fields when the create form has none, with the action bar inside. */
function NoFieldsCard({
  entityTitle,
  children,
}: Readonly<{ entityTitle: string; children: ReactNode }>) {
  return (
    <Card className="gap-4 px-6 pt-5 pb-1">
      <div className="flex items-center gap-3.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary [&_svg]:size-4">
          <CursorClickIcon weight="duotone" aria-hidden />
        </span>
        <div className="flex flex-col gap-0.5">
          <p>
            <strong className="font-semibold">{entityTitle}</strong> has no fields
          </p>
          <p className="text-sm text-muted-foreground">It's created as is.</p>
        </div>
      </div>
      {children}
    </Card>
  );
}
