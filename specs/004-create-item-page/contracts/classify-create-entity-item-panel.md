# Contract: Create item page

**Requirements**: FR-001 – FR-010, FR-020, FR-021

## `ClassifyCreateEntityItemPanel` (`@contentgrid/features/entity-item-create`)

**File**: `packages/features/src/entity-item-create/classify-create-entity-item-panel.tsx`

```ts
export interface ClassifyCreateEntityItemPanelProps {
  /** Called on Continue with the chosen entity; the caller opens its create form. */
  readonly onSelect: (profile: ProfileEntity) => void;
  readonly onCancel: () => void;
}
```

- Loads entities with `useLoadedProfileEntities()` (constitution VIII) and keeps those with `profile.createTemplate !== null` inline, in sidebar order (research D11). Passes those `ProfileEntity`s to `CreateEntityItemProfileSelectorList`; the view never builds options.
- Loading → `LoadingPage`; no creatable entity → message "There is nothing you can create." with Cancel and a disabled Continue.
- Card: title "Create Item", subtitle "Select the entity you want to create.", `CreateEntityItemProfileSelectorList` (`label="Entity"`), section label "Upload a file (optional)", `FileUploadZone`, footer Cancel (ghost) and Continue (disabled until an entity is chosen).
- The drop zone is bound to the store: `initialFile` and `setInitialFile` from `useCreateEntityItemState` — returning to the page shows the file still attached.
- Selecting an entity marks it (check mark); Continue calls `onSelect(profile)` and the route navigates.
- Cancel: `onCancel()` only; never writes the store.
- A centred card (`bg-card` container). The application logo is not rendered.

## Pending create file store

**File**: `packages/features/src/entity-item-create/state/create-entity-item-state.ts`

```ts
export const useCreateEntityItemState: UseBoundStore<{
  initialFile: File | null;
  setInitialFile: (file: File | null) => void; // null clears
}>;
```

Same idiom as `useEntityDisplayPreferencesStore`: components subscribe with a selector; non-React code (the create container's mount and submit handlers) uses `useCreateEntityItemState.getState()`. Not exported from the package index.

## Create container prefill

**File**: `packages/features/src/entity-item-create/create-entity-item-container.tsx`

- In `CreateEntityItemContainerReady`: `const [initialValues] = useState(() => { const file = useCreateEntityItemState.getState().initialFile; ... })`.
- First `fields.find(f => f.kind === "file")` receives the file; with no file field nothing is shown and the store is untouched.
- After a successful create (normal and continuous mode): `setInitialFile(null)`, then `formState.reset({})` so a continuous-create reset starts empty instead of restoring the prefilled file (`reset` takes an optional new baseline).
- When the user clears that file field: the container wraps the form's `setValue` for the first file field; an empty value calls `setInitialFile(null)` before setting it (no effect, so `reset({})` does not trigger it).
- Pass `initialValues` to `useHalFormsFieldState` (`hal-forms/state/use-hal-forms-field-state.ts`).

## `useHalFormsFieldState.reset`

**File**: `packages/features/src/hal-forms/state/use-hal-forms-field-state.ts` (shared with `HalFormsContainer` and the collection filter dialog)

- `reset(initialValues?: FieldValueMap)`. With an argument it first replaces `initialValuesRef`, so `isDirty` compares against the new baseline after the reset.
- Without an argument it behaves as before: back to the values the hook was seeded with.
- Tests: the existing `reset()` test (no argument, restores the seeded values) stays; a new test covers `reset({})` replacing the baseline.

## Routes (apps — routing only)

**Files**: `apps/navigator/src/routes/_app/~create.tsx`, `apps/navigator-experimental/src/routes/_app/~create.tsx`

```tsx
export const Route = createFileRoute("/_app/~create")({ component: CreateItemRoute });
// onSelect → navigate({ to: "/$entity/~create", params: { entity: profile.name }, search: {} })
// onCancel   → history.back() when there is history, else navigate({ to: "/" })
```

Route trees regenerated (`routeTree.gen.ts`). `~create` does not clash with `$entity` because `~` is not a valid profile name prefix (same convention as `~configuration`).

## Create form header entity switch (User Story 4)

**Files**: `packages/features/src/entity-item-create/create-entity-item-profile-selector.tsx` (NEW), `packages/features/src/entity-item-create/create-entity-item-header.tsx`, `packages/views/src/entity-item-create/entity-item-create-view.tsx`

```ts
export interface CreateEntityItemProfileSelectorProps {
  readonly profiles: readonly ProfileEntity[];
  readonly selectedProfile: ProfileEntity;
  readonly onSelect: (profile: ProfileEntity) => void;
}
```

- Same entity list as `ClassifyCreateEntityItemPanel` (`useLoadedProfileEntities()` filtered inline on `createTemplate` by `CreateEntityItemHeader`), rendered below the title "New <entity>" as an `IconBadgeOptionPicker` labelled "Type", only when another entity can be created.
- Below the title, the header shows a hint about changing the type (only when another entity can be picked) and how many required fields are still empty, which `CreateEntityItemContainer` reports through `onRequiredFieldsProgressChange` before the form first shows. The count is a status message, so screen readers announce each change.
- Drawn by `CreateEntityItemHeader` inside `CreateEntityItemPanel`; picking an entity calls the panel's `onProfileChange`, and the view opens that entity's create form (`openCreateItem`).
- `CreateEntityItemPanel` renders `<CreateEntityItemContainer key={profile.name} … />` so the form resets on switch; the header above it stays mounted, keeping focus on the "Type" dropdown.
- Unsaved changes: handled by the existing `useUnsavedChangesGuard` in `CreateEntityItemPanel` — no new code.
- For an entity without a `create-form` template the panel draws no header; the container says the user can't create it.

## Create form action bar

**File**: `packages/features/src/entity-item-create/create-entity-item-form.tsx`

- Below the fields: Cancel at the left; the "Create another" toggle (continuous-create mode) and the submit button at the right. The submit button shows the entity's icon and "Create" over `profile.title`, and is named "Create <title>". Ctrl+Enter (⌘+Enter on a Mac) submits from anywhere in the form.
- With "Create another" on, the toggle counts the items created in a row (read with the switch as "N created"); turning it off resets the count.
- When wide only the fields scroll and the bar stays in view; when narrow the bar sticks to the bottom of the page.
- A create form without fields shows "<title> has no fields" and "It's created as is." with the action bar in a card, in place of the field list.
- Every field's description sits between its label and its control, and stays visible next to an error.

## Sidebar

**File**: `packages/features/src/layout/sidebar-layout.tsx` — `SidebarCreateItemButton` navigates to `/~create`; its look is the `primary` variant of `sidebarMenuButtonVariants` (`packages/ui/src/primitives/sidebar.tsx`).

## Tests

- `classify-create-entity-item-panel.test.tsx`: lists only entities with a create template; Continue disabled until an entity is chosen, then opens it; empty state.
- `create-entity-item-container.test.tsx`: pending file fills the first file field; no file field → no value and store untouched; successful create clears the store; clearing the file field clears the store.
- e2e (`apps/navigator/tests/e2e/navigator.spec.ts`): point `goToClassifyCreateInstancePage` at `/~create`; sidebar → choose entity → Continue → create form shown; switch entity from the create form's header.
