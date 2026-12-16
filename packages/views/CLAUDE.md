# packages/views — CLAUDE.md

Package: `@contentgrid/views` (private — not published to npm)
Purpose: the layer between the apps and `@contentgrid/features`. Each view declares its own explicit props
(what to show), optionally takes state (how), loads its main data, draws its toolbar and places features or
child views.

Spec: [`specs/005-views-layer/`](../../specs/005-views-layer/spec.md). Decision: [ADR-018](../../docs/adr/ADR-018-views-layer.md).

---

## Layer rules

```
apps  ->  views  ->  features  ->  ui  (navigator-data is usable by every layer above ui)
```

- Views import `@contentgrid/navigator-data`, `@contentgrid/features` and `@contentgrid/ui`. Features,
  `navigator-data` and `ui` never import views.
- **Only views call `useViewNavigation()`; no router in views or features.** Every click that opens something,
  including one reported by a feature through a callback prop that its view wires up, calls it
  ([contract](../../specs/005-views-layer/contracts/navigation-context.md)). One-page-only actions stay props.
- Each view declares its own explicit props (e.g. `entityName` + `itemId`, `toolbar?: ViewToolbarConfiguration`
  where `ViewToolbarConfiguration = { actions?: ReactNode } | false | undefined`) and calls navigator-data's
  hooks itself. No shared props or target type ([contract](../../specs/005-views-layer/contracts/view-props-and-state.md)).
- A view that has list state (filters, sort, page, …) takes it bundled as an optional `state` / `onStateChange`
  pair — never as separate top-level props — and exports its own state type for it; with neither `state` nor
  `onStateChange` passed, the view MUST still work correctly, keeping that state internally. A view with no
  such state exports no state type and takes neither prop.
- Exporting a preload is per view, not a requirement every view meets: a view MAY export its own small preload
  function (e.g. `preloadEntityItemDetail(ctx, entityName, itemId)`) for a route that wants to start loading
  before mount. Where one exists, the route loader calls it directly; it fills the cache via navigator-data's
  ensure helpers, never rejects, and returns while the API client is absent
  ([contract](../../specs/005-views-layer/contracts/view-data-loading.md)).
- Views draw the toolbar; features fill the space they get ([contract](../../specs/005-views-layer/contracts/view-toolbar.md)).
- Each view MUST be its own `exports` entry, so its stability tag can be resolved per view (tag moves here
  in a later PR).

## Navigation

- `NavigationProvider` is supplied by the host; `useViewNavigation()` throws in development without one.
- `ChildNavigationProvider` gives a child view its own navigation object; any call it doesn't override
  goes to the parent's navigation.
- The app's real `Navigation`, `RouterNavigationProvider` (backed by `@tanstack/react-router`), lives in
  each app's own `src/routes/-router-navigation-provider.tsx` — not in this package. The leading `-` keeps
  TanStack Router's file-based router from treating it as a route. Views and features never import
  `@tanstack/react-router`; only `apps/*` and the host code in `src/shells/` may.
- Every `open*` takes a trailing optional `options?: NavigationOptions` (`{ openInNewTab?: boolean }`, default
  `false`). The view decides — the item detail view's "create missing relation target" passes
  `{ openInNewTab: true }` — and a host that can't open tabs may ignore it. The recording fake records `options`
  as the last element of `args` only when it was passed. `openEntityItemCollection` also honours
  `{ restoreState: false }` (default `true`): the sidebar passes it to open a fresh list instead of the remembered one.
- Beyond the item/collection functions, `Navigation` has `openClassifyCreate` (the sidebar's "Create"),
  `openSettings` (the user menu's "Settings", with an optional `hrefFor.settings`) and `openEntityConfiguration`
  (a settings card); `openEditItem` arrives with the page that needs it.
- `openItemGraph(entityName, id, options?)` is optional: a host with a knowledge-graph page provides it, and the item
  page's toolbar shows a Graph action only then (an icon-only button, the last action on the right) (`ChildNavigationProvider` forwards it like the rest).
- `goBack()` goes to the previous page in history and returns `false` when there is none (or the host can't go
  back), so the view picks its own fallback: `if (!navigation.goBack()) { navigation.openHome(); }`. It takes no
  options. The recording fake records it and returns `false`.
- `NavigationLink` (from `../navigation`) renders a real `<a href>` when `Navigation.hrefFor` gives one —
  so cmd/middle-click, "copy link" and screen-reader link semantics work — falling back to a `<button>`
  otherwise; a plain left click calls `onNavigate()` itself, every other click is left to the browser.
- `@contentgrid/views/recording-navigation` ships `createRecordingNavigation()` and `withRecordingNavigation()` (Storybook decorator)
  for stories and tests. Assert on `calls`, never on the router.

## Layout and shells

- `src/layout/` holds the page frames: `PageLayout`, `BreadCrumbsToolBarLayout` and `SideBarLayout`. They take plain
  props only — `SideBarLayout` gets its routed page as `children`, the active entity, `onOpenHome` / `onOpenEntity` /
  `onOpenCreate` / `onOpenSettings`, optional `homeHref` / `entityHref` (real `<a href>` links; a plain click still goes
  through the callback, see `handleNavigationClick`).
- `src/shells/` is host code and the **only** place in this package that may import `@tanstack/react-router`:
  `router-shell` (`mountNavigatorApp`, `AppRouterContext`), `auth-shell`, `entity-profile-gate` and
  `sidebar-shell`. `SidebarShell` wires `SideBarLayout` to the router (active entity, outlet) and to
  `useViewNavigation()`. The dev-only app-selector link was dropped (the `/config` route is still reachable by URL). `EntityProfileGate` is
  router-free (`entityName`, `backLabel`, `onBack`, `children`); each app's `$entity` route files read the param and wire it, the settings routes going back to Settings and the others to Home. Each shell is its own `exports` entry (`@contentgrid/views/<name>`). The app's own
  `Navigation` stays in `apps/*/src/routes/`.
- `EntityOverviewView` (`entity-overview`) and `NotFoundView` (`not-found`) are the two small views around the
  features' `EntityCountOverview` and `NotFoundPage`; those take callback props and never read navigation.
- `useUnsavedChangesGuard` and the create form still use the router from `@contentgrid/features`; where they live is
  [open question 3](../../specs/005-views-layer/spec.md) and is not decided here.
- `RightSidePanelLayout`, `EntityIconBadge` and `EntityProfileSelector` (the toolbar's entity dropdown, used by the
  create form and the entity configuration page) stay in `@contentgrid/features/layout`: features import them, and
  a feature may not import a view.

## Views

- `@contentgrid/views/entity-item-detail`: `EntityItemDetailView(ViewProps & EntityItemTarget)`, opened by
  `{ entityName, itemId }` or by `{ itemUrl }`. The view resolves the target itself with `useEntityItemTarget`
  (`src/hooks/`), which finds the profile by name or through `describesUrl`, never by reading the name from the
  link. Both modes share `useEntityItem`'s cache key. The view draws the loading, error and not-found states and
  the toolbar, then hands the loaded `entityItem` to `EntityItemAutoVariation` from
  `@contentgrid/features/entity-item`. The toolbar is drawn from the `EntityItemTargetResult` in every state,
  each crumb as soon as it is known. `ViewProps`/`ViewToolbarConfiguration` live in `src/types/view.tsx`;
  `EntityItemTarget`/`EntityItemTargetResult` next to the hook. Edit and Delete are toolbar actions: Edit
  (outline button, pencil; "Cancel edit" while editing) sits left of Delete, each only when the item has
  its update (`isEditableEntityItem`) or delete template. The view owns the `EntityItemEditHandle` ref it
  passes as `editHandleRef` and follows `onEditingChange` to swap the label and hide Delete; with
  `toolbar={false}` the feature draws its own Edit and Delete. The relation-problem dialog lives in the view; relation
  "create new" goes through `navigation.openCreateItem`. `preloadEntityItemDetail` covers the by-name mode only.

  Version history: when the item has a `cg:version-history` link the toolbar shows
  `EntityItemVersionSelector` (just left of the Graph icon, hidden while editing). The chosen version's `self` href
  is view state (reset when another item opens); the view loads it with `useEntityItemVersion` and shows
  it through `EntityItemAutoVariation` with `allowEdit={false}`, under `HistoricalVersionNotice`, with
  Edit, Delete and the archive actions hidden.
  Toolbar order: Edit, Mark as record (or Delete), version selector, Graph. An item that can be archived
  (`canArchive`) gets a red "Mark as record" button in Delete's place and no Delete.

- `@contentgrid/views/entity-item-collection`: `EntityItemCollectionView(ViewProps & EntityItemCollectionTarget &
{ state?, onStateChange? })`, opened by `{ entityName }` or `{ collectionUrl }`. The view resolves only the profile
  (`useProfileEntityTarget`) and owns the `CollectionViewState` (`filters`, `sort`, `pageUrl`), controlled or internal;
  the `entity-item-collection` feature gets the loaded profile and the state, and fetches the page itself. A link
  starts as the shown page, with the filter values it carries for the search template's own fields. Toolbar: Home ›
  collection, plus a "New <entity>" create action (plus icon) gated on `profileEntity.createTemplate`. The page title
  (entity name, count pill, "Filtered from N items") is drawn by the feature, which has the result and the filters.
  `preloadEntityItemCollection(ctx, entityName)` preloads only the profile; the feature fetches the page itself.

- `@contentgrid/views/entity-configuration-overview`: `EntityConfigurationOverviewView()`, the settings page
  around the preferences feature's `EntityConfigurationOverview`; a card opens
  `navigation.openEntityConfiguration`.
- `@contentgrid/views/entity-configuration-detail`: `EntityConfigurationDetailView(ViewProps & { entityName })`.
  Resolves the profile (`useProfileEntityTarget`), draws a Settings › entity toolbar with an `EntityProfileSelector`
  (every entity; picking one calls `openEntityConfiguration`) and a card (title,
  `EntityColorBadge`, Close → `openSettings`) around `EntityConfigurationPanel`: preview tabs next to the
  feature's `EntityDisplaySettingsForm`. The item preview is `EntityItemDetailView` (the first item,
  `toolbar={false}`) and the collection preview the feature's `EntityItemCollectionBrowser`, both `allowEdit={false}`
  and stretched to the card's remaining height so the whole page shows; the create tab is the feature's placeholder
  `EntityCreateFormPreview`.
- `@contentgrid/views/entity-item-create`: `EntityItemCreateView(ViewProps & { entityName })`. Resolves the profile
  (`useProfileEntityTarget`), draws a Home › collection › Create <entity> toolbar with the feature's
  `CreateEntityItemProfileSelector` (picking one calls `openCreateItem`) and places `CreateEntityItemPanel`, keyed
  on the entity. Created → `openItem`, Cancel → `openEntityItemCollection`; a relation's item, "create new" and the item an
  "already linked" alert names open in a new tab. The form's unsaved-changes guard still needs a router (open question 3), so it has no story.
- `@contentgrid/views/entity-graph`: `EntityGraphView(ViewProps & { entityName, itemId, state?, onStateChange? })`, the
  knowledge graph of one item (spec 007). `EntityGraphViewState` is `{ trail }`, the path explored after the root (the
  app keeps it in the `trail` search param with the re-exported `graphSearchValidator` / `searchToTrail` /
  `trailToSearch`). Resolves the root with `useEntityItemTarget`, draws Home › collection › item › Graph
  (`EntityGraphBreadcrumbs`) and the loading, error and not-found states, then places the feature's `EntityGraph` keyed
  on the root. Opening an item, a collection or another item's graph goes through navigation; the relation-problem
  dialog is the item page's. `preloadEntityGraph` is the item detail preload.
- `@contentgrid/views/classify-create-entity-item`: `ClassifyCreateEntityItemView()`, the general create page
  around `ClassifyCreateEntityItemPanel`. Continue → `openCreateItem`; Cancel → `goBack()`, else `openHome`.

## Breadcrumbs

- `src/breadcrumbs/` builds every trail from the same crumbs: `HomeBreadcrumb`, `SettingsBreadcrumb` (the root of
  the settings trails), `CollectionBreadcrumb` and `ItemBreadcrumb`, each rendering its `children` crumbs after
  itself. Crumbs are 13px plain text (no icon badge): muted links, the current page semibold in the
  foreground colour. The bar around them (`BreadCrumbsToolBarLayout`) is white, at least 56px high, with
  the actions on the right. A crumb with children is a link; the last one
  is the current page. A crumb draws nothing until its data is known, so pages nest them without conditions. Each
  page has its own export (`EntityItemCollectionBreadcrumbs`, `EntityItemDetailBreadcrumbs`,
  `EntityItemCreateBreadcrumbs`, `EntityConfigurationBreadcrumbs`); each view draws its
  own toolbar around it.

## Testing

Vitest + Testing Library next to the code (`views` project in the root `vitest.config.ts`). Stories render in a
fixed-size box for the visual snapshots ([ADR-009](../../docs/adr/ADR-009-visual-regression-playwright-snapshots.md)).
