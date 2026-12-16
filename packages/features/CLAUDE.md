# packages/features — CLAUDE.md

Package: `@contentgrid/features` (private — not published to npm)
Purpose: Feature modules for the Navigator. Each feature carries an explicit
stability flag that controls which app tracks can import it. Features are the
unit of promotion between tracks.

Platform-wide conventions: see root [`CLAUDE.md`](../../CLAUDE.md).
Three-track model: [ADR-006](../../docs/adr/ADR-006-three-track-delivery-model.md).
Views layer above features (navigation context, layer rules): [ADR-018](../../docs/adr/ADR-018-views-layer.md), [`packages/views/CLAUDE.md`](../views/CLAUDE.md).

---

## Directory layout

```
packages/features/
  src/
    <feature-name>/       # one directory per feature
      package.json        # MUST contain "x-stability" field
      index.ts            # public API of the feature
      ...
  index.ts                # barrel (re-exports stable features; subject to track rules)
```

Each feature is a subdirectory under `src/`. Features are NOT separate workspace
packages — they share the `@contentgrid/features` package and are distinguished
by subdirectory path.

---

## x-stability flag

([ADR-006](../../docs/adr/ADR-006-three-track-delivery-model.md))

Every feature directory MUST have a `package.json` containing an `x-stability`
field. Allowed values (exact strings):

```
"x-stability": "experimental"
"x-stability": "candidate"
"x-stability": "stable"
```

Promotion path:

```
experimental → candidate → stable
```

Rules:

- The field must be present on every feature — enforced by the ESLint rule below
  (a missing/invalid `x-stability` is a lint error).
- Do NOT use any value other than the three listed above.
- **Pre-GA exception:** while the product is pre-GA, the promotion ladder is
  suspended. A new feature may start at any tier (typically `stable` directly)
  and the generic build (`apps/navigator`) is not gated by stability tier — see
  the [ADR-006 amendment](../../docs/adr/ADR-006-three-track-delivery-model.md#amendment-2026-09-23-stability-gate-suspended-pre-ga).
  "A new feature starts at `experimental`" and "generic imports only `stable`"
  apply again from production go-live.
- The generic build (`apps/navigator`) enforces feature stability via an ESLint
  rule (`apps/navigator/eslint.config.js`, `@contentgrid/no-unstable-features`).
  It is wired and running; it is currently configured to allow all tiers
  (pre-GA), so today it only catches an invalid/typo `x-stability` value.
- The CI bundle audit fails the generic build if `experimental` or `candidate`
  feature code appears in the generic bundle — not yet wired.

---

## Page layout

Page frames (`PageLayout`, `BreadCrumbsToolBarLayout`, `SideBarLayout`) and the app shells (router, auth, profile gate,
sidebar) live in `@contentgrid/views`, not here. Only `RightSidePanelLayout`, `EntityIconBadge` and
`EntityProfileSelector` remain in `src/layout/`, because features use them. Features do not import `@tanstack/react-router` — the one exception is
`unsaved-changes-guard` (its home is open question 3 of the views spec) and the edit-form tests that exercise it.

([ADR-018](../../docs/adr/ADR-018-views-layer.md), `specs/005-views-layer/contracts/view-toolbar.md`)

- A feature draws no toolbar, breadcrumbs or page actions, and takes no props for them. The view
  above it draws them (`@contentgrid/views`).
- A feature fills the space it is given: root `h-full min-h-0`, no outer page padding, and no
  window-sized units (`vh`, `svh`) or fixed widths. The view (or host) owns padding and scrolling.
- A feature receives the main object it shows (`ProfileEntity`, `EntityItem`) from its view and
  never loads it again; it loads follow-up data (relations, content) itself by following links.
- A feature never reads navigation: user actions leave through callback props.

---

## Promotion workflow

([ADR-006](../../docs/adr/ADR-006-three-track-delivery-model.md),
[migration roadmap](../../docs/contentgrid-navigator-migration-roadmap.md))

**Pre-GA: this workflow is suspended.** Since `apps/navigator` currently
imports features at any tier, there is nothing to promote — pick the tier that
matches the feature's actual maturity (typically `stable`) and move on. The
workflow below applies again once the stability gate is reinstated at
production go-live.

Promotion = a PR that:

1. Flips `x-stability` in the feature's `package.json`
   (e.g. `"experimental"` → `"candidate"`, or `"candidate"` → `"stable"`).
2. For promotion to `stable`: confirms the feature is on `apps/navigator`'s
   allowed stability tiers (the lint enforcement above is wired).

No code moves between directories. No fork drift. The feature code stays in
`packages/features/<name>/`.

**Dependency check before opening a promotion PR:**
Run `pnpm --filter <feature> exec contentgrid-stability check` (or inspect the
transitive `x-stability` graph manually) to confirm all dependencies of the
feature are at or above the target stability tier. A feature cannot be `stable`
if any of its dependencies are `experimental` or `candidate`. This check is
graph-aware — work through the full dependency chain, not just direct deps.

Note: `contentgrid-stability check` is the planned CLI (referenced in ADR-006).
It is not yet implemented as of the current phase; do the graph check manually
until the lint enforcement above wires it.

---

## What belongs in a feature vs. in packages/ui or packages/navigator-data

- If a component is only used in ONE feature → it lives inside
  `packages/features/<feature>/`, not in `packages/ui`.
- If a component is reused across multiple features or tracks → it belongs in
  `packages/ui/src/patterns/`.
- If logic touches HAL, ETags, or TanStack Query hooks → it belongs in
  `packages/navigator-data`, not in the feature.
- **Every HAL-Forms-driven form renders through the `hal-forms` feature**
  (`src/hal-forms/`, ADR-004 amended 2026-10-01) — the create form and the search/filter
  form today, and any new form (e.g. an update form). Resolve fields with
  `resolveHalFormsFields`, render them with `HalFormsContainer`, and keep their state in
  `useHalFormsFieldState`. The feature that owns the form keeps only its chrome (submit,
  cancel, alerts, the request it sends). Do NOT add a feature-local field type, `kind`
  switch or field-state hook; to support a new property shape, add a `kind` to
  `HalFormsField`, map it in `resolveHalFormsFields` and render it in
  `HalFormsFieldRenderer`.

---

## `entity-search-bar` feature (`src/entity-search-bar/`)

The single search bar on the entity item collection page (spec
`specs/003-single-search-bar-entity-item-collection/`): active-filter chips, a
search-parameter selector with a suggestions popover, and quick filters. `x-stability: stable`
(its importer, `entity-item-collection`, is stable).

- **Controlled by the collection's `filters`** (the `s.<param>` URL state) through
  `onFiltersChange` — it shares that state with the advanced filter dialog; it keeps no filter
  state of its own and adds no URL keys.
- **`util/` vs `components/`**: every model (search-parameter descriptors, selector groups,
  suggestion chips/groups, active-filter chips, quick filters, date presets) is built by a pure
  function in `util/` with a sibling test; `use-entity-search-bar.ts` only orchestrates;
  components render finished models and pick icons (`components/search-icons.tsx`).
- **Fields come from `resolveHalFormsFields`**, so the bar offers exactly the dialog's
  parameters. The number quick filter renders through `HalFormsContainer` +
  `useHalFormsFieldState`. `valueKindOf` in `util/build-search-param-descriptors.ts` holds the one
  switch on a field's `kind`, mapping it to the feature's own `valueKind`;
  `util/build-quick-filters.ts` then picks a quick-filter type from that `valueKind`. This is a
  documented deviation from the "no feature-local `kind` switch" rule above (see the spec's
  `plan.md`, Complexity Tracking); do not add a second switch on `field.kind`.
- **Editing an applied filter**: clicking a chip loads a single selectable parameter into the main
  bar (selected, value in the focused input; Enter replaces the filter) or opens the quick filter
  covering all its parameters. The quick-filter popovers are controlled by the hook
  (`openQuickFilter`) so a chip can open them.
- **Inclusion**: `searchAttributes` in `EntityDisplayPreferences` (edited next to "Visible
  columns") limits the selector, suggestions and quick filters; chips always show every active
  filter, and relation parameters are always included. Import `useSearchAttributeInclusion` by
  file path (`../preferences/use-search-attribute-inclusion`), not through `../preferences`, so
  this feature doesn't pull in the preferences feature's configuration components.

---

## `entity-graph` feature (spec 007 — knowledge graph)

`src/entity-graph/` (`x-stability: "stable"`, pre-GA), exported as `@contentgrid/features/entity-graph`.
`EntityGraph({ profileEntity, itemId, trail, onTrailChange, onOpenItem, onOpenGraph, onOpenCollection, … })`
draws the canvas, legend and details panel and no page chrome. The `@contentgrid/views/entity-graph`
view resolves the root, draws the toolbar and wires every callback to navigation; the app owns
the URL (`graphSearchValidator` / `searchToTrail` / `trailToSearch` for the `trail` search param).
Layering:

- `util/` (pure, no JSX/hooks/ui): ids, the navigation reducer (`graph-state.ts`), the model
  builder (`build-graph-model.ts`: last 2 focus items expanded, ≤10 targets per to-many relation +
  overflow node, ≤50 nodes), the ui-prop mapper, URL validation, and the entity-type filter
  (`graph-entity-type-filter.ts`: legend types + dropping hidden types' targets; focus and trail
  always stay). The view keeps the hidden types; reaching a type from the details panel (opening
  its relation row, clicking one of its items) switches it back on.
- Content nodes (`util/graph-content.ts`): the content attributes holding a file (metadata present)
  of the expanded items and of their drawn relation targets are `content` nodes linked to their
  item; they count against the node budget. The legend never filters an expanded item's files; a
  hidden target's files go with it. Selecting one (node, its edge, or the outline) shows `GraphContentPanel` — the
  entity-item feature's `ContentPreviewPanel` — in the details panel.
- `hooks/use-graph-items.ts`: trail + pinned items by identity (`profileEntity.itemUrl(id)`).
- `components/`: details panel, trail breadcrumb, overflow list, remove-link / delete dialogs,
  relations outline (keyboard/AT list view).
- Rendering is the `KnowledgeGraph` pattern from `@contentgrid/ui`; this feature never imports
  `@xyflow/react` or Radix.

Shared pieces added alongside: `preferences/resolve-entity-display-preferences.ts` +
`useEntityDisplayPreferencesResolver()` (display preferences for many entity types at once), and
`entity-item/components/entity-item-details-body.tsx` (`EntityItemSections` through
`useEntityItemSectionProps`, for the graph's details panel — no relation "Jump to" row;
`onRelationExpand` reports a relation row being opened).

---

## `entity-item-archive` feature (record archiving)

`src/entity-item-archive/` (`x-stability: "stable"`), exported as `@contentgrid/features/entity-item-archive`.
An entity is archivable when its profile has a boolean `archived` and a `retention_period` attribute
(`navigator-data`'s `archiving.ts`, the only place that knows those names).

- `ArchiveEntityItemButton` — "Mark as archived" (`label`/`destructive` props: the item page's toolbar
  draws it as a red "Mark as record" in Delete's place), shown only when `item.canArchive` (archivable, not
  archived or read-only, update template has both properties). A dialog requires one retention period
  (shortest first, `item.retentionPeriodOptions`), then `useUpdateEntityItem` sends
  `item.archiveFormValues(period)`: the item's current values with `archived: true` and the period.
  403 shows in the dialog; 412 closes it and reloads the item.
- `UnarchiveEntityItemButton` — "Unarchive" after a confirmation, shown only when `item.canUnarchive`: the
  server still sends this archived item an update template (only admins get one under the archiving
  policies). `useUnarchiveEntityItem` sends `archived: false` and clears the retention period, encoded
  with that raw template (`unarchiveEntityItemRequest`), which the archive lock otherwise hides.
- `ArchivedItemNotice` — the read-only banner: "This … was marked as archived 3 days ago, by Sam Peeters,
  and can no longer be changed. Retention period: 6 months." The date and user are the item's last
  modification (`lastModified` from `entity-item/attributes/audit-history.tsx`).
- An archived item is read-only for everyone, admins included, although the server still sends its
  `default`/`delete` templates: `EntityItem` treats it as locked (`isLocked`; templates read as absent,
  no upload or unlink), and `EntityItemDetailView` passes `allowEdit={false}` and hides Edit/Delete.
- The edit and create forms hide the `archived` and `retention_period` fields (the edit form still
  sends their stored values); the create form sends `archived: false`, since the policies test
  `archived != true`, which an unset value fails.

---

## `entity-item-version-history` feature (version history)

`src/entity-item-version-history/` (`x-stability: "stable"`), exported as
`@contentgrid/features/entity-item-version-history`. Driven only by the item's `cg:version-history`
link (an entity that keeps versions; every update makes a new version on the server).

- `EntityItemVersionSelector({ entityItem, selectedVersionHref, onSelectVersion })` — the toolbar's
  version picker ("Version 2 · current"), listing the history newest first (number, label, date,
  "Current" badge), "Load older versions" following `next`. Renders nothing without the link.
  Choosing the current version reports `undefined`.
- `HistoricalVersionNotice({ version, onBackToCurrent })` — the banner above an older version, with
  "Back to current version".
- `ContentPreviewPanel` shows "No file" without loading anything when the item has no `cg:content`
  link for the attribute: a historical version has none for a file it doesn't hold.

---

## peerDep policy

Features consume `packages/ui` and `packages/navigator-data` via the workspace
protocol. React and react-dom are inherited as peerDeps. Do not declare
`@contentgrid/hal` or other Layer-1 packages as direct deps in a feature — go
through `@contentgrid/navigator-data` instead.

---

## Forbidden imports

- Do NOT import from `apps/*`.
- Do NOT import `@contentgrid/hal`, `@contentgrid/hal-forms`, or other
  `@contentgrid/*` Layer-1 packages directly. Use the hooks and types exported
  from `@contentgrid/navigator-data`.
- Do NOT import a `candidate` or `experimental` feature from within a feature
  that is itself `stable` (that would break the dependency chain invariant).
