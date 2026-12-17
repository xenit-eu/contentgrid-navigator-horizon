# packages/navigator-data — CLAUDE.md

Package: `@contentgrid/navigator-data`
Purpose: Navigator-side HAL data access layer. Composes the seven
`@contentgrid/*` core packages (Layer 1) into TanStack Query hooks, an
ETag/`If-Match` policy, model-enrichment accessors for HAL-Forms templates
(`CreateHalFormTemplate`, `UpdateHalFormTemplate`, `ProfileAttribute`, `ProfileRelation`), Zod-
validated app config, and MSW handler fixtures. This is Layer 2 of the
two-layer dependency model.

**Per ADR-004:** the rendering-projection bridge
(`HalFormsField`/`resolveHalFormsFields`/`useHalFormsFieldState`/`HalFormsFieldRenderer`) lives in
`packages/features/src/hal-forms/`. This package keeps only model enrichment — it has no
rendering-projection or `kind`-dispatch logic of its own. It re-exports a handful of
`@contentgrid/hal-forms` types (`HalFormsProperty`,
`HalFormsTemplate`, alongside the pre-existing `createValues`/`HalFormValues`) purely so
`packages/features`/`packages/ui` can type template data they receive without importing
`@contentgrid/hal-forms` directly (their CLAUDE.md forbidden-imports rules).

Platform-wide conventions (HAL structure, HTTP semantics, error types):
see root [`CLAUDE.md`](../../CLAUDE.md).
Dependency model rationale: [ADR-007](../../docs/adr/ADR-007-two-layer-dependency-model.md).

---

## peerDependency policy

([ADR-007](../../docs/adr/ADR-007-two-layer-dependency-model.md))

All seven `@contentgrid/*` Layer-1 packages are `peerDependencies`:

```
@contentgrid/hal                   ^0.4.4
@contentgrid/hal-forms             ^0.4.4
@contentgrid/typed-fetch           ^0.4.4
@contentgrid/fetch-hooks           ^0.4.4
@contentgrid/fetch-hook-authentication ^0.4.4
@contentgrid/problem-details       ^0.4.4
@contentgrid/uri-template          ^0.4.4
```

Rule: do NOT move these to `dependencies`. Do NOT re-implement anything
they provide.

Why: `peerDependencies` keeps Xenit as the single source of truth. Re-vendoring
or re-implementing Layer-1 functionality creates a fork — backend changes would
land twice. Declaring as `peerDeps` also prevents duplicate React/TanStack
instances in consumer bundles.

TanStack Query and React are also `peerDependencies` for the same deduplication
reason — only one instance of each must exist at runtime.

---

## Dependency capability map

These are the Layer-1 packages (see ADR-007 and the peerDep rule above) — use what they expose; do not re-implement it.

| Package                                      | Concern it owns                             | Key exports                                                                                                                                                                                                                                    | Check before hand-rolling   |
| -------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `@contentgrid/hal`                           | HAL parsing & link resolution               | `HalObject` (incl. `.self`), `HalSlice`, `HalEmbedded`, `HalError`, `Link`, `SimpleLink`, `Links` (`findLink`, `findLinks`, `requireSingleLink`)                                                                                               | `build/index.d.ts`          |
| `@contentgrid/hal` `/rels`                   | Link-relation helpers                       | `createRelations`, `createRelation`, `ianaRelations`, `LinkRelation` type                                                                                                                                                                      | `build/rels/index.d.ts`     |
| `@contentgrid/hal` `/shape`                  | POJO shape types                            | `HalObjectShape`, `LinkShape`, `LinksShape`, `HalEmbeddedShape`, `HalSliceShape`                                                                                                                                                               | `build/shape/index.d.ts`    |
| `@contentgrid/hal` `/curies`                 | CURIE registry                              | `Curie`, `CurieRegistry`                                                                                                                                                                                                                       | `build/curies/index.d.ts`   |
| `@contentgrid/hal-forms`                     | HAL-FORMS template resolution & errors      | `resolveTemplate`, `resolveTemplateRequired`, `HalFormsTemplate`, `HalFormsProperty` (incl. `multiValue`, `options.isInline()`, `options.isRemote()`), `HalTemplateNotFoundError`, `InvalidHalFormsOptionError`                                | `build/index.d.ts`          |
| `@contentgrid/hal-forms` `/values`           | Immutable form value manager                | `createValues`, `HalFormValues` (`withValue`, `withoutValue`, `withValues`, `valueMap`)                                                                                                                                                        | `build/values/index.d.ts`   |
| `@contentgrid/hal-forms` `/codecs`           | Request body encoding                       | default `HalFormsCodecs`, `Coders` namespace                                                                                                                                                                                                   | `build/codecs/index.d.ts`   |
| `@contentgrid/hal-forms` `/shape`            | Shape types for templates                   | `HalFormsTemplateShape`, `HalFormsPropertyShape`, `HalFormsPropertyType`                                                                                                                                                                       | `build/shape.d.ts`          |
| `@contentgrid/typed-fetch`                   | Phantom-typed fetch client & requests       | `createTypedFetch`, `createRequest`, `Representation.json`, `TypedRequestSpec`, `TypedRequest`, `TypedResponse`                                                                                                                                | `build/index.d.ts`          |
| `@contentgrid/fetch-hooks`                   | Composable request hooks                    | `createHook` (default), `compose`, `FetchHooksError`, `UsageError`                                                                                                                                                                             | `build/index.d.ts`          |
| `@contentgrid/fetch-hooks` `/request`        | Header mutation hooks                       | `setHeader`, `appendHeader`                                                                                                                                                                                                                    | `build/request.d.ts`        |
| `@contentgrid/fetch-hooks` `/value-provider` | Value resolution                            | `ValueProvider` type, `ValueProviderResolver` (namespace: `constant`, `cached`, `fn`, `fromValueProvider`)                                                                                                                                     | `build/value-provider.d.ts` |
| `@contentgrid/fetch-hook-authentication`     | OIDC bearer auth hook                       | `createBearerAuthenticationHook` (default), `AuthenticationTokenSupplier`, `AuthenticationToken`, `createCompositeTokenSupplier`, `CompositeTokenSupplierBuilder`, `createContentgridTokenExchangeTokenSupplier`, `createCachingTokenSupplier` | `build/index.d.ts`          |
| `@contentgrid/problem-details`               | `application/problem+json` parsing & errors | `checkResponse`, `fromResponse`, `ProblemDetailError`, `ProblemDetail`                                                                                                                                                                         | `build/index.d.ts`          |
| `@contentgrid/uri-template`                  | URI Template expand / match                 | `UriTemplate` (default — `expand`, `match`, `variables`, `template`)                                                                                                                                                                           | `build/index.d.ts`          |

> Map tracks the `0.4.x` line (all seven pinned at `0.4.4`, range `^0.4.4`).

---

## HAL hook conventions

Hooks in this package wrap TanStack Query. Follow these conventions:

**Hooks directory layout:**

Hooks are grouped into subfolders under `src/hooks/` by the kind of resource they target:

```
src/hooks/
  profile/     # profile schema queries
  collection/  # entity collection queries and pagination helpers
  item/        # single entity-item queries and item mutations (create/update/delete/content)
  relation/    # relation read queries and relation mutations
  preview/     # content-preview query (useContentPreview, contentPreviewVersion) — see Content preview and renditions
  preferences/ # backend-provided display-preference defaults (useEntityDisplayDefaults)
  context.tsx  # NavigatorDataProvider / useNavigatorData
  index.ts     # single public barrel — all hooks re-exported from here
```

Always import via the barrel (`@contentgrid/navigator-data`), not from the subfolder path directly. Add new hooks to the subfolder that matches their resource type and re-export from `index.ts`.

**Hook naming:**

All hooks are **generic** — they accept an accessor instance (e.g. `profileEntity`) as a parameter
rather than being specialised to a single entity type. The noun suffix reflects the accessor, not an
entity name like `invoice`.

- Collection queries: `useEntityItemCollection`, `useEntityItemCollectionInfiniteScroll`,
  `useTypeahead`, `useSearchParamSuggestions` (suggestions + counts for several search parameters
  at once, keyed `queryKeys.searchParamSuggestions.byUrl` under the `EntitySearch` root)
- Single-item queries: `useEntityItem`
- Profile queries: `useProfileEntity`, `useProfileEntities`
- Relation read queries: `useEntityItemToOneRelation`, `useEntityItemToManyRelation`
  (supports default, URL-pagination, and relation-scoped search via `RelationCollectionParams`),
  `useEntityItemToManyRelationInfinite` ("load more" over a to-many relation)
- Mutations — create: `useCreateEntityItem`, update: `useUpdateEntityItem`,
  delete: `useDeleteEntityItem`, relation set (to-one): `useSetToOneRelation`,
  relation add (to-many): `useAddToManyRelation`, relation clear: `useClearRelation`,
  delete relation item: `useDeleteRelationItem`, unlink from to-many: `useUnlinkRelation`,
  binary content: `useUploadContent`, `useDownloadContent`, `useApplyContentChanges` (the update
  form's queued file changes)
- Derived / convenience: `useRecentlyCreated`, `useRecentlyModified`

`useEntityItem` supports two modes — choose based on what you know at call time:

- **Known profile** `{ profileEntity, entityId }` — use when the profile is already in scope.
  The item URL is expanded from `profileEntity.itemUrl(entityId)` (URI template; no string concatenation).
  Query is disabled when `entityId` is `undefined`.
- **Discover profile** `{ url }` — use when only the full item URL is known (e.g. from a relation link).
  The hook calls `profile.describes(SimpleLink.to(url))` against every loaded profile to find the match.
  Query is disabled until the matching profile is available.

Both modes always call `useProfileEntities()` (Rules of Hooks). Results are cached so there is no extra
network cost in known-profile mode.

**Accessor and static factory naming:**

Accessor classes wrap a parsed HAL resource and co-locate their TanStack Query factories:

| Class                      | Wraps                                       | Static query factory                                                                                              |
| -------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `ProfileEntity`            | `/profile/{plural}` HAL-FORMS profile       | `profileByLinkQuery(apiFetch, link)`                                                                              |
| `ProfileAttribute`         | `blueprint:attribute` embedded resource     | —                                                                                                                 |
| `ProfileRelation`          | `blueprint:relation` embedded resource      | —                                                                                                                 |
| `SearchHalFormTemplate`    | `_templates.search` HAL-FORMS template      | —                                                                                                                 |
| `CreateHalFormTemplate`    | `_templates.create-form` HAL-FORMS template | —                                                                                                                 |
| `UpdateHalFormTemplate`    | an item's `_templates.default` (update)     | — (via `entityItem.updateTemplate`; prefill values from `entityItem.updateFormValues`)                            |
| `EntityItem`               | `/{plural}/{id}` HAL entity-item resource   | `fetchByUrlQuery(apiFetch, url, profileEntity)`                                                                   |
| `EntityItemCollection`     | `/{plural}` HAL entity-collection resource  | `fetchByUrlQuery(apiFetch, url, profileEntity)`, `infiniteQuery(apiFetch, url, profileEntity)`                    |
| `EntityItemToOneRelation`  | to-one relation link on an entity item      | `fetchQuery(apiFetch, url, targetProfileEntity)` → `ToOneRelationSlot` (`isLinked`, `target`, `resource`)         |
| `EntityItemToManyRelation` | to-many relation link on an entity item     | `fetchQuery(apiFetch, url, targetProfileEntity)` → `EntityItemCollection` (keys under `toManyRelation` namespace) |

`UpdateHalFormTemplate.contentMetadataPropertyNames(attr)` names a content attribute's
`<attr>.filename`/`<attr>.mimetype` properties (each `undefined` when the template lacks it).

Standalone query factories (system-level, not tied to one entity):

- `profileRootQuery(apiFetch, profileUrl)` — query options for `/profile`

**Request builder naming:**

Methods that encode HAL-FORMS values into a `Request` object follow the pattern
`<verb><Resource>Request`. They do **not** call `apiFetch` — that happens in the hook or query function.

- `profileEntity.searchEntityRequest(values)` → `Request` for `_templates.search`
- `profileEntity.createEntityItemRequest(values)` → `Request` for `_templates.create-form`
- `entityItem.editEntityRequest(values)` → `Request` for `_templates.default`
- `entityItem.getToOneRelation(name)?.setRelationRequest(targetHref)` → `Request` for `_templates.set-<rel>` (PUT, text/uri-list; via `EntityItemToOneRelation`)
- `entityItem.getToManyRelation(name)?.addRelationRequest(targetHrefs)` → `Request` for `_templates.add-<rel>` (POST, text/uri-list, one href per line; via `EntityItemToManyRelation`)
- `entityItem.getToOneRelation(name)?.clearRelationRequest()` or `entityItem.getToManyRelation(name)?.clearRelationRequest()` → `Request` for `_templates.clear-<rel>` (DELETE, no body)
- `entityItem.uploadContentRequest(attrName, file, contentEtag, filename?, mimetype?)` → hand-built PUT `Request` to the `cg:content` link, conditional on the content's own ETag; the file is stored under `filename` and `mimetype` when given (binary exception — no HAL-FORMS template)
- `entityItem.downloadContentRequest(attrName, opts?)` → hand-built GET `Request` to the `cg:content` link (binary exception — no HAL-FORMS template)
- `entityItem.deleteContentRequest(attrName, contentEtag)` → hand-built DELETE `Request` to the `cg:content` link with `If-Match` carrying the content's own ETag (binary exception)

**URL construction — never concatenate by hand:**

- `profileEntity.collectionUrl` — the entity collection URL (e.g. `/invoices`); read directly from the `describes` collection link.
- `profileEntity.itemUrl(entityId)` — expands the item URI template (e.g. `/{plural}/{id}`) via `@contentgrid/uri-template`.
- Follow HAL `next`/`prev`/`self` links directly for pagination — never construct cursor URLs.

**Return shape:**

- Queries return the standard TanStack Query result shape:
  `{ data, isLoading, isError, error, refetch }`.
- `data` for collection hooks is `EntityItemCollection` (wraps a `HalSlice`).
- `data` for item hooks is `EntityItem` (wraps a `HalObject`).
- Do NOT unwrap or reshape inside the hook — leave that to the consumer.

**Rules-of-Hooks safety — multi-mode hooks call the TanStack hook exactly once:**

`useEntityItemCollection`, `useEntityItemCollectionInfiniteScroll`, and `useEntityItem` accept
several parameter shapes (by-url / default / by-search; known-profile / discover-profile). They
MUST resolve those shapes into plain values first, then call the underlying TanStack hook once,
unconditionally. NEVER branch into separate `return useQuery(...)` arms — calling a hook inside an
`if` / early `return` changes hook order between renders (a Rules-of-Hooks violation; React and
SonarCloud both flag "React Hook is called conditionally").

- Collection hooks resolve params via the hookless helper `resolveCollectionRequest(params) →
{ url, enabled }`, then make a single `useQuery` / `useInfiniteQuery` call passing `enabled`.
  Add new param modes inside that helper — never as a new hook-call site.
- Disable a query with `enabled: false`, never by skipping the hook call. Disabled when:
  `searchValues === undefined` (search mode), `entityId === undefined` (`useEntityItem` known
  mode), or the required link/profile is not yet resolved.
- `useEntityItem` calls `useProfileEntities()` first (both modes — cached), resolves `url` and
  `profileEntity` in plain code, then makes one `useQuery` (`enabled: !!url && !!profileEntity`).
- `useProfileEntity` must NOT pass an unresolved link to `ProfileEntity.profileByLinkQuery`
  (computing a queryKey from `undefined` throws). Until the `cg:entity` link is found, pass a
  placeholder `queryKey` + `enabled: false`.
- `useProfileEntities` fans out over the profile-root `cg:entity` links with `useQueries` and
  returns the per-entity result array via `combine`; consumers read each result's own state.

**Query-options factories, retry, and placeholder data:**

- Factories (`fetchByUrlQuery`, `infiniteQuery`, `profileByLinkQuery`, `profileRootQuery`) return
  TanStack `queryOptions` / `infiniteQueryOptions`. The hook spreads them and may add `enabled`.
  Never call `apiFetch` outside the `queryFn`.
- Retry belongs to the `QueryClient` (production: default of 3; tests: `retry: false` via
  `makeQueryClient`). Prefer NOT to bake `retry` into a factory — a baked-in value overrides the
  QueryClient and makes error paths untestable without fake timers. `profileRootQuery` omits it on
  purpose; `fetchByUrlQuery`, `infiniteQuery`, and `profileByLinkQuery` still hardcode `retry: 3`,
  so when testing THEIR error paths advance fake timers (`vi.useFakeTimers()` +
  `vi.runAllTimersAsync()`) to flush backoff.
- Collection queries use `placeholderData: keepPreviousData` for smooth page-to-page transitions.
  In tests assert on `isSuccess` / `isError`, not just `!!data` — placeholder data can be present
  transiently before the real result resolves.

---

## Search request example

Always build search values from the profile's search template — never construct URLs or property names manually.

```typescript
import { createValues } from "@contentgrid/hal-forms/values";
import { ProfileAttributeSearchType } from "@contentgrid/navigator-data";

// 1. Load the profile (cached; cheap to call)
const { data: profile } = useProfileEntity({ name: "invoice" });

const searchTemplate = profile?.searchTemplate;

// 2. Discover available search properties from the template — never hardcode names.
//    Example: find the first prefix-match property and apply a filter value.
const prefixProperty = searchTemplate?.getSearchPropertiesByType(
  ProfileAttributeSearchType.prefixMatch,
)[0];

// 3. Discover available sort options from the template — never hardcode sort strings.
//    Example: pick the first descending sort option.
const sortOption = searchTemplate?.sortOptions?.find((opt) => opt.direction === "desc");

// 4. Build search values, setting only the fields we have values for.
const searchValues =
  searchTemplate && prefixProperty && sortOption
    ? createValues(searchTemplate.template)
        .withValue(prefixProperty.property.name, "ABC")
        .withValue(searchTemplate.sortProperty!.name, [sortOption.value])
    : undefined;

// 5. Pass to the collection hook — undefined disables the query.
const { data: collection } = useEntityItemCollection({
  profileEntity: profile!,
  searchValues,
});
```

**Rules:**

- Use `searchTemplate.searchProperties` / `getSearchPropertiesByType()` to find filter fields — do not hardcode property names.
- Use `searchTemplate.sortOptions` to find sort values — do not construct sort strings like `"field,asc"` by hand.
- Range bounds: read `searchProperty.bound` (`{ side, inclusive }`) and `searchTemplate.getRange(groupKey)` (inclusive `~from`/`~until`/`~gte`/`~lte` preferred, strict `~after`/`~before`/`~gt`/`~lt` as fallback); `searchTemplate.isSupersededBound(prop)` says which bound a form should drop. Never classify a parameter by its name suffix or by comparing `searchType` strings — use the `ProfileAttributeSearchType` enum and these accessors.
- `_sort` is always multi-value: pass `[sortOption.value]` (an array), never a plain string.
- `searchValues = undefined` disables the query (no fetch). Intentional when prerequisites are missing.

**Error handling:**

- All non-2xx responses throw `ProblemDetailError` (re-exported from `@contentgrid/problem-details`
  via `src/api/problem-details/index.ts`). Read the RFC 9457 detail via `error.problemDetail`
  (`{ type, title, detail, status, ... }`). Do NOT manually inspect raw `response.status`.
- Surface the parsed problem detail via TanStack Query's `error` field.
- 412 (ETag mismatch) must be handled at the call site: re-fetch, re-apply, retry. The hook must not swallow or auto-retry 412. Detect via `isProblemWithStatus(error, 412)` (see
  [Problem-detail handling](#problem-detail-handling) below) rather than a raw `instanceof` +
  `.problemDetail.status` check.

**HAL contract tests (ADR-014):**

- MSW handler fixtures live alongside hooks in this package and are exported
  for consumer reuse.
- When adding or changing a hook, update the corresponding MSW fixture so
  contract tests catch shape drift.
- See [ADR-014](../../docs/adr/ADR-014-hal-contract-tests-msw.md).

---

## HAL-FORMS affordance rules

These rules prevent the systemic deviations identified in an earlier HAL-FORMS audit.
The current codebase encapsulates most of the correct behaviour in the accessor layer — the
rules below explain where and why.

**1. Drive mutations from `_templates` — never hardcode method, target, or Content-Type.**

Templates: `default` (update), `delete`, `set-<relation>` (to-one),
`add-<relation>`/`clear-<relation>` (to-many), `create-form` (profile-level create).

Where to find this now:

- `entityItem.defaultTemplate` — the update template; `null` when not permitted (see rule 2).
- `profileEntity.createTemplate` — the create template; `null` when not permitted.
- `entityItem.editEntityRequest(values)` and `profileEntity.createEntityItemRequest(values)`
  already encode via `halFormCodecs` internally — do not re-implement encoding in a hook or feature.
- Build values with `createValues(template)` (re-exported from `@contentgrid/navigator-data`);
  values are immutable — update with `.withValue(name, val)` / `.withoutValue(name)`.

**What exists:**

All mutation hooks and relation accessors are implemented. Use the table below as a reference:

| Operation                         | Template key        | Hook                    | Notes                                                                                                                       |
| --------------------------------- | ------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Update                            | `default`           | `useUpdateEntityItem`   | `entityItem.defaultTemplate` + `editEntityRequest(values)`                                                                  |
| Delete entity item                | `delete`            | `useDeleteEntityItem`   | `entityItem.canDelete` gate; also removes it from global collection cache                                                   |
| Delete entity item from relation  | `delete` (on item)  | `useDeleteRelationItem` | Same as Delete but also invalidates the relation read key; use when the item lives inside a relation context                |
| Unlink item from to-many relation | — (no template yet) | `useUnlinkRelation`     | **Removes the link only — the target entity is NOT deleted.** Workaround: `unlinkItemRequest` on `EntityItemToManyRelation` |
| Set to-one relation               | `set-<rel>`         | `useSetToOneRelation`   | `getToOneRelation(name)?.setRelationRequest(targetHref)` via `EntityItemToOneRelation`                                      |
| Add to-many relation              | `add-<rel>`         | `useAddToManyRelation`  | `getToManyRelation(name)?.addRelationRequest(targetHrefs)` via `EntityItemToManyRelation`                                   |
| Clear relation (all items / slot) | `clear-<rel>`       | `useClearRelation`      | `getToOneRelation(name)?.clearRelationRequest()` or `getToManyRelation(name)?.clearRelationRequest()`                       |

Binary content (PUT to `cg:content`) has no HAL-FORMS template — see the **Content exception**
section below.

**Relation accessor design — two-class split:**

`EntityItemToOneRelation` and `EntityItemToManyRelation` are distinct cardinality-specific classes.
`entityItem.getToOneRelation(name)` returns `EntityItemToOneRelation | undefined`;
`entityItem.getToManyRelation(name)` returns `EntityItemToManyRelation | undefined`;
`entityItem.getRelation(name)` returns either or `undefined`.
`entityItem.toOneRelations` and `entityItem.toManyRelations` return the full lists.

Each class carries:

- `name` — the relation name (matches the `name` field on the `cg:relation` link)
- `link` — the `cg:relation` navigation link on the source item
- `profileRelation` — the `ProfileRelation` schema (cardinality, target entity name, title)
- `source` — the source `EntityItem`. **Never used for `If-Match` on a relation mutation** —
  `relation.source.etag` is the source entity item's ETag, which is the wrong etag for any relation
  request (see "Relation mutation hooks" below).

`EntityItemToOneRelation` key members:

- `canSet / canClear` — boolean capability flags derived from `set-<rel>` / `clear-<rel>` template presence (ABAC gate)
- `setRelationRequest(uri)` — throws `Error` if `setTemplate` is null (ABAC deny)
- `clearRelationRequest()` — throws `Error` if `clearTemplate` is null
- Static `fetchQuery(apiFetch, url, targetProfileEntity, relationName)` → reads the relation as
  `text/uri-list`, then fetches the linked item, and returns both as one `ToOneRelationSlot`;
  cached under `queryKeys.toOneRelation.byUrl(relationName, url)`.
  Empty slot (relation GET 404) → `isLinked === false`, `target === null`. Filled slot whose
  linked item answers 404 (deleted, ABAC deny) → `isLinked === true`, `target === null`: still
  linked, so UIs offer Change/Unlink, not Link.
- `ToOneRelationSlot` — the to-one counterpart of the `EntityItemCollection` a to-many read gives:
  `isLinked` (the slot links an item, readable or not), `target` (the linked `EntityItem`, or `null`)
  and `resource` (below, for the precondition). `ToOneRelationSlot.empty()` builds an empty slot.
  Callers read `isLinked`, never `resource.targetUri`.
- `ToOneRelationResource` — `{ targetUri, etag }`: the relation itself — which item it links and the
  relation's OWN ETag. That ETag versions the link, not the linked item (`EntityItem.etag` of the
  target is a different resource's ETag and is never sent on a relation set/clear).
- `resourceQuery(apiFetch)` (and static `resourceQuery(apiFetch, url, relationName)`) → query options for
  the relation resource alone under `resourceByUrl`, `staleTime: 0` (always fetched) — only the
  mutation's fallback when nothing has read the relation. Both it and
  `fetchQuery` read the resource through the private `fetchRelationResource`: a GET with
  `Accept: text/uri-list` (no redirect); 404 → `{ targetUri: null, etag: null }` (empty slot).

`EntityItemToManyRelation` key members:

- `canAdd / canClear` — boolean capability flags derived from `add-<rel>` / `clear-<rel>` template presence (ABAC gate)
- `addRelationRequest(uris)` — throws `Error` if `addTemplate` is null
- `clearRelationRequest()` — throws `Error` if `clearTemplate` is null
- Static `fetchQuery(apiFetch, url, targetProfileEntity, relationName)` → returns `EntityItemCollection`; cached under `queryKeys.toManyRelation.byUrl(relationName, url)`

Members both relation classes have, so relation mutation hooks never branch on cardinality
(`instanceof`):

- `withPrecondition(request, queryClient, apiFetch)` → `Promise<Request>`: the request made
  conditional on the relation as the user last saw it. To-one: `If-Match` with the relation's own
  ETag, `If-None-Match: *` when setting an empty slot, nothing when clearing one (see "Relation
  mutation hooks" below). To-many: the request unchanged — not a conditional-request resource.
- `invalidationKey` — the query key to invalidate after the relation changes. To-one: its read key
  (`toOneRelation.byUrl`). To-many: `toManyRelation.forRelationName` (every page, the infinite
  query and searches — an add/clear/unlink can shift items across pages).

**Relation read hooks:**

- `useEntityItemRelationTargets(entityItem, { enabled? })` → `{ relations: RelationTargets[], isPending }`
  — every relation the item exposes, loaded in parallel (`useQueries`) with the same keys as the
  two single-relation hooks below. to-one entries carry `target` (`null` = empty slot), to-many
  entries the first `collection` page (server default size, never sliced). Used by the
  knowledge graph (spec 007).
- `useEntityItemToManyRelationInfinite(relation)` → `UseInfiniteQueryResult` — all targets of a
  to-many relation, following `nextHref` only; keyed under `toManyRelation.infiniteByUrl`.

- `useEntityItemToOneRelation(relation, options?)` → `UseQueryResult<ToOneRelationSlot, Error>`:
  whether the slot is filled is `isLinked`; `target` is the linked item, `null` when the slot is
  empty or the linked item is not readable. Set/clear take their precondition from its `resource`. Disabled until the target profile resolves from
  `useProfileEntities()`.
- `useEntityItemToManyRelation(relation, params?, options?)` → `UseQueryResult<EntityItemCollection, Error>`.
  Supports three modes via the `params` discriminated union (`RelationCollectionParams`):
  - **Default** (`params` omitted) — fetches the relation's first page via `relation.link.href`.
  - **By URL** (`{ url }`) — fetches a specific page. Use `collection.nextHref` / `collection.prevHref`
    to paginate through either the base collection or a search result.
  - **By search** (`{ searchValues }`) — relation-scoped search. Internally fetches the base
    collection first (typically a cache hit from a co-mounted default-mode call) to extract
    `internalRelationParams`, injects them into the search template via `withHiddenParams`, and runs
    the encoded scoped URL. `searchValues: undefined` disables the query. See the workaround note in
    the "To-many relation collection resolution" section.

  All modes are disabled until the target profile resolves. Pass `{ enabled: false }` as the
  third argument to keep it from fetching (e.g. while another view of the relation is shown).

- `useEntityItemToManyRelationInfinite(relation, { enabled? })` → TanStack infinite query result
  whose `data.pages` are `EntityItemCollection`s: the first page from `relation.link.href`, each
  further page (`fetchNextPage`/`hasNextPage`) from the previous page's HAL `next` link. Built on
  `EntityItemToManyRelation.infiniteQuery`, keyed under `toManyRelation.infiniteByUrl` — inside the
  `forRelationName` prefix, so every relation mutation's existing invalidation refreshes it too.
  Disabled until the target profile resolves.

**Relation mutation hooks:**

**Conceptual vocabulary — link vs. delete:**

| Concept                        | What it means                                                                                  | Target entity deleted? |
| ------------------------------ | ---------------------------------------------------------------------------------------------- | ---------------------- |
| **Set** (to-one)               | Replace the to-one slot with a different target entity                                         | No                     |
| **Add** (to-many)              | Create one or more links to existing target entities                                           | No                     |
| **Clear**                      | Remove the link(s): empties the to-one slot OR removes **all** members from a to-many relation | No                     |
| **Unlink** (to-many, per-item) | Remove a single item's link from a to-many relation                                            | No                     |
| **Delete**                     | Permanently destroy the target entity (also removes it from any relation)                      | Yes                    |

Use **Clear** when you want to remove everything from a relation at once.
Use **Unlink** when you want to remove a specific item from a to-many relation without deleting it.
Use **Delete** (via `useDeleteRelationItem`) when the entity itself should be destroyed.

All relation mutation hooks accept `(relation, options?)` — no `targetProfile` param; it is resolved
internally the same way the read hooks do it (`useProfileEntities()` + `getTargetProfile`). They
return `UseMutationResult<void, Error, TInput>`.

`useSetToOneRelation` / `useAddToManyRelation` / `useClearRelation` are built on the shared
`useRelationMutationBase`. Only to-one relations (one-to-one, many-to-one) have an `ETag`; to-many
relations (one-to-many, many-to-many) have none, so `useAddToManyRelation` and `useClearRelation` on
a to-many relation are correctly unconditional.

**To-one relations send `If-Match` with the relation's own ETag** (`useSetToOneRelation`, and
`useClearRelation` on a to-one relation). Per the
[platform conditional-requests guide](https://docs.contentgrid.com/guides/09_app_api/05_conditional_requests/index.html),
a to-one relation is its own conditional-request resource, separate from both the source and the
target entity item. Its ETag is read from the relation's `text/uri-list` representation: a GET on
the relation link with `Accept: text/uri-list` does **not** redirect, answers with a `text/uri-list`
body holding the one linked entity-item URI, and carries the relation's own `ETag`. (A default/HAL
GET answers 302 to the target; a browser cannot read that redirect's headers, and the followed
response's `ETag` is the target item's — never valid for the relation.)

- `EntityItemToOneRelation.fetchQuery` (the read behind `useEntityItemToOneRelation`) does that
  `text/uri-list` GET, then fetches the target URI from its body, and keeps the relation resource
  (`ToOneRelationResource`) in its own data (`ToOneRelationSlot.resource`), next to the linked item.
  `relation.withPrecondition` reads it with `queryClient.getQueryData(queryKeys.toOneRelation.byUrl(...))` —
  NOT `fetchQuery`, which would refetch once the read is stale and send the server's current ETag
  instead of the one the user saw. The ETag lives as long as the read it belongs to (the read hook
  observes it, so it is not garbage-collected while shown), so the precondition is the relation the
  user was shown, however long ago; a concurrent change answers 412. Only when nothing has read the
  relation is the resource fetched (`relation.resourceQuery`) just before the mutation.
- Preconditions: a linked relation → `If-Match: <relation ETag>`; an empty slot (404) on a set
  (PUT) → `If-None-Match: *`, so a concurrent link is not overwritten; an empty slot on a clear
  (DELETE) → none (`If-None-Match: *` is PUT-only). A linked relation without an ETag → none.
- `apiFetch` sets `Accept` to the HAL types only when the request has no `Accept` of its own, which
  is what lets the relation resource be read as `text/uri-list` through `apiFetch`.
- Do NOT send `relation.source.etag` (the source item's) or the target item's `etag` instead.

`useDeleteRelationItem` is unaffected — it deletes the target entity item and gates `If-Match` on
that item's own etag (`item.etag`), which is correct. `useUnlinkRelation` sends no `If-Match`: the
to-many per-item endpoint is not a conditional-request resource. The request
builders (`setRelationRequest` / `addRelationRequest` / `clearRelationRequest`) never attach
`If-Match` themselves regardless — that responsibility always belongs to the mutation hook.

- `useSetToOneRelation(relation, options?)` — TInput `string`; on settle, invalidates `queryKeys.toOneRelation.byUrl` for the relation read key AND `queryKeys.entityItem.byUrl` for the source item.
- `useAddToManyRelation(relation, options?)` — TInput `string[]`; on settle, invalidates `queryKeys.toManyRelation.byUrl` for the relation read key AND `queryKeys.entityItem.byUrl` for the source item.
- `useClearRelation(relation, options?)` — TInput `void`; what differs by cardinality comes from the relation's own `withPrecondition` / `invalidationKey`. On a **to-one** relation: empties the slot. On a **to-many** relation: removes **all** member links at once. On settle, invalidates the corresponding relation read key AND `queryKeys.entityItem.byUrl` for the source item.
- `useDeleteRelationItem(relation, options?)` — TInput `EntityItem`; **permanently deletes the target entity**. Accepts `EntityItemToOneRelation | EntityItemToManyRelation`. On success: removes `entityItem.byUrl`, invalidates `entityItemCollection.forEntity`, and invalidates the relation read key (`toOneRelation.byUrl` for to-one; `toManyRelation.forRelationName` for to-many).
- `useUnlinkRelation(relation, options?)` — TInput `EntityItem`; **removes a single item's link — target entity is NOT deleted**. Only accepts `EntityItemToManyRelation`. Workaround using `unlinkItemRequest` (no HAL-FORMS template yet — replace when the server adds one). On settle: invalidates `toManyRelation.forRelationName` (all pages, because item removal can shift pages) AND `entityItem.byUrl` for the source item.

**Relation query-key namespaces:**

```ts
queryKeys.toOneRelation.all(); // root — every to-one relation read
queryKeys.toOneRelation.forRelationName(relName); // prefix — all to-one reads of that relation name
queryKeys.toOneRelation.byUrl(relName, relationUrl); // exact key for one to-one relation read
queryKeys.toOneRelation.resourceByUrl(relName, relationUrl); // the relation resource alone: the mutation's fallback when unread (under byUrl)
queryKeys.toManyRelation.all(); // root — every to-many relation read (paged + infinite)
queryKeys.toManyRelation.forRelationName(relName); // prefix — all pages/infinite lists of that relation name
queryKeys.toManyRelation.byUrl(relName, relationUrl); // exact key for one to-many page
queryKeys.toManyRelation.infiniteByUrl(relName, relationUrl); // "load more" list (useEntityItemToManyRelationInfinite)
```

Keys are by **relation name + URL**, not by target profile. `useDeleteEntityItem` invalidates both
`*.all()` roots (not awaited) because any relation may have listed the deleted item.

Root strings are `"ToOneRelation"` / `"ToManyRelation"` — distinct from `"EntityItem"`, so there is
no prefix collision with `entityItem.forEntityName`.

**Relation hook cache behaviour:**

- `useSetToOneRelation`: `onSettled` → invalidate `queryKeys.toOneRelation.byUrl` for the relation link URL (lazy refetch of the relation read); AND invalidate `queryKeys.entityItem.byUrl` for the source item (lazy refetch — the op may bump the source item's ETag). No `setQueryData`. No target item (`byUrlForName`) or collection invalidation.
- `useAddToManyRelation`: `onSettled` → invalidate `queryKeys.toManyRelation.byUrl` for the relation link URL; AND invalidate `queryKeys.entityItem.byUrl` for the source item. No `setQueryData`. No target item or collection invalidation.
- `useClearRelation`: `onSettled` → invalidate the corresponding relation read key (`toOneRelation.byUrl` or `toManyRelation.byUrl`); AND invalidate `queryKeys.entityItem.byUrl` for the source item. No `setQueryData`. No target item or collection invalidation.
- The source item invalidation is UNCONDITIONAL — `relation.source.profileEntity` and `relation.source.selfLink.href` are always available, unlike `targetProfile` which requires profile queries to settle.
- Rationale for relation read key: a relation set/add/clear changes the relation-link response — the relation response cache needs busting.
- Rationale for source item invalidation: the server may bump the ETag on the source item as part of the operation. A lazy refetch keeps the cached ETag valid and prevents a 412 on the next mutation against the same source item.
- 409 `integrity/blind-relation-overwrite` from `useSetToOneRelation`: unlink the existing relation first (`useClearRelation`), then set.

**2. Gate every operation on template/link presence — never assume permission.**

Template absence is the platform's per-item ABAC signal. Rendering or invoking an operation
whose template is absent bypasses permission boundaries silently.

Rules:

- `entityItem.defaultTemplate !== null` → update is permitted.
- `profileEntity.createTemplate !== null` → create is permitted.
- Expose capability as a named boolean (`canUpdate`, `canCreate`, …) derived from template
  presence. Feature components must read the flag — not re-check raw templates.

> `entityItem.defaultTemplate !== null → update is permitted (canUpdate getter)`.
> `entityItem.deleteTemplate !== null → delete is permitted (canDelete getter)`.
> Both `canUpdate` and `canDelete` are implemented as boolean getters on `EntityItem`.
> `canCreate` is not yet implemented.
> `entityItem.toReadOnly()` returns a copy without `_templates` and with `isReadOnly: true`, so
> every gate above is `false`; the gates without a template (`canUploadContent`,
> `toMany.canUnlinkItem`) check `isReadOnly`, and the to-many read hooks return the linked items
> of a read-only item read-only too. Links stay, so content and relations can still be shown.
> A collection row's `cg:` links resolve through the page's `curies`, so
> `EntityItemCollection.items` copies them into each row's own `_links`; without that, a
> read-only copy of a row loses its content and relation links.
> Relation capability is exposed on `EntityItemToOneRelation` / `EntityItemToManyRelation`
> (obtained via `entityItem.getToOneRelation(name)` / `entityItem.getToManyRelation(name)`):
> `toOne.canSet`, `toOne.canClear`, `toMany.canAdd`, `toMany.canClear` — boolean flags derived from template presence.
> 409 `integrity/blind-relation-overwrite` must be handled at the call site: unlink the existing relation first (`useClearRelation`), then set the new one (`useSetToOneRelation`).

**3. URLs only from links — never string-built.**

| What you need      | How to get it — current API                                                                     |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| Collection URL     | `profileEntity.collectionUrl` (from the `describes` collection link)                            |
| Item URL           | `profileEntity.itemUrl(entityId)` (URI-template expansion via `@contentgrid/uri-template`)      |
| Content URL        | `entityItem.contentLinks` / `entityItem.halItem.links.findLink(cgRels.content, attrName)?.href` |
| Next/prev page URL | `EntityItemCollection.nextHref` / `prevHref` from the HAL slice                                 |

Do NOT derive URLs via string transforms such as `href.replace(/\/profile\//, "/")`,
`${collectionHref}/${id}`, `${itemHref}/${relationName}`, or `.split("/").pop()`.

**4. IDs from the `id` field — never parsed from hrefs.**

Read `item.id`. Do NOT call `selfHref.split("/").pop()` or any
href-parsing idiom. URL structure is an implementation detail the server can change.

**5. Model-enrichment accessors (`CreateHalFormTemplate`, `UpdateHalFormTemplate`,
`ProfileAttribute`, `ProfileRelation`) must expose full template property metadata — never a lossy
subset.**

`CreateHalFormTemplate.userDefinedProperties`/`toOneRelationProperties`/`toManyRelationProperties`
and `UpdateHalFormTemplate.userDefinedProperties` (attribute properties of both are the shared
`FormAttributeProperty`, built by `toFormAttributeProperty`) carry the raw `HalFormsProperty` (`options.inline`/`options.link`, `required`, `regex`, `readOnly`,
etc.) alongside profile-derived metadata (`profileAttribute`/`profileRelation`). Do NOT narrow
what these accessors expose — the rendering-projection bridge that consumes them
(`resolveHalFormsFields` in `packages/features/src/hal-forms/model/`, ADR-004)
carries the raw `HalFormsProperty` straight through onto its own `HalFormsField.property` field
precisely so a renderer can reach anything this package's accessors exposed; a lossy accessor
here becomes a lossy field there, with no way to recover the dropped data downstream.

**6. No hardcoded attribute names — discover roles via profile constraints.**

- Content attributes: use `attr.isContent` on a `ProfileAttribute` instance. Do NOT check
  `attr.type === ProfileAttributeType.content` — `ProfileAttributeType` has no `content` member
  (the enum is `string | long | double | boolean | date | datetime | object`). `isContent` is
  true when `type === object` **and** the attribute has embedded `blueprint:attribute` children
  (`attribute-profile.ts:74-79`). Do NOT probe for sub-field names like `filename`, `mimetype`,
  or `length`.
- Audit fields: use `profileEntity.auditAttributes` and `profileEntity.userDefinedAttributes`
  which are already classified by constraint type (`created-date`, `created-by`,
  `modified-date`, `modified-by`). Do NOT key logic to literal names like `created_date`.
- Attribute names are customer-defined; only the constraint type is stable across applications.

---

## Problem-detail handling

Location: `src/api/problem-details/` — `constants.ts` (problem `type` URIs),
`index.ts` (typed problem shapes + barrel), `guards.ts` (narrowing helpers),
`display-model.ts` (UI-facing bridge). Everything is re-exported from the
package barrel (`@contentgrid/navigator-data`) — consumers never import the
subfolder path directly, and never import `@contentgrid/problem-details`
themselves (this package re-exports `ProblemDetailError`, `ProblemDetail`,
`checkResponse` from it so there is a single import surface).

**Typed problem shapes (`constants.ts` + `index.ts`):**

- `ContentGridProblemType` — string-literal constants for every ContentGrid
  problem `type` URI (e.g. `ContentGridProblemType.INTEGRITY_REQUIRED_RELATION`).
  Use these as the discriminant — never hardcode a `type` URI inline.
- `ContentGridProblemDetail` — a discriminated union (on `type`) covering every
  known problem: `ValidationProblemDetail` (400, wraps `errors[]`), the four
  query-parameter problems (400), the four request-body problems (400), the
  three header problems (400), `UnsatisfiedVersionProblem` (412), the four
  not-found problems (404), `BlindRelationOverwriteProblem` and
  `RequiredRelationProblem` (409).
- **Opaque responses carry no `type`** — a masked `403` (deny-by-default
  gateway hides unknown endpoints/relations/methods this way) and a Spring
  Boot default `500` error page are NOT `application/problem+json`. They
  surface as the bare `ProblemDetail` base with `type: undefined`. Never
  assume a `403` carries a typed problem body.
- `ValidationFieldError` — the per-entry shape inside `ValidationProblemDetail.errors[]`.
  Uses `field` (not `property`) — an earlier Navigator generation used
  `property` + `invalid_value`; that shape is intentionally NOT modelled here.

**Guards (`guards.ts`) — narrow an unknown caught error:**

| Guard                                | Narrows to                                                      | Use when                                                                                                          |
| ------------------------------------ | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `isProblemDetailError(error)`        | `ProblemDetailError<ProblemDetail>`                             | Distinguishing a `ProblemDetailError` from a plain `Error` (pre-fetch ABAC/affordance guards throw plain `Error`) |
| `isProblemOfType(error, type)`       | `ProblemDetailError<Extract<ContentGridProblemDetail, {type}>>` | Narrowing to one specific typed member                                                                            |
| `isProblemWithStatus(error, status)` | `ProblemDetailError<ProblemDetail>`                             | Status-based checks that must also work for opaque (typeless) problems, e.g. 412, 403                             |
| `isValidationProblem(error)`         | `ProblemDetailError<ValidationProblemDetail>`                   | Any `input/validation` problem                                                                                    |
| `getValidationFieldErrors(error)`    | `readonly ValidationFieldError[]`                               | Extracting per-field errors for a form; returns `[]` for any non-validation error                                 |

Mutation/query functions in this package reject with either a `ProblemDetailError`
(every non-2xx HTTP response) or a plain `Error` (pre-fetch affordance/ABAC
guards, network failures) — the accurate common supertype is `Error`. Do NOT
type a hook's error as `ProblemDetailError` directly; keep it `Error` and
narrow at the call site with these guards.

**Display-model bridge (`display-model.ts`) — for UI consumers:**

- `toProblemDisplayModel(error: unknown): ProblemDisplayModel` maps ANY caught
  error — plain `Error`, opaque problem, or any `ContentGridProblemDetail`
  member — to a flat, presentation-ready `ProblemDisplayModel` (plain object,
  discriminated on `kind`, no HAL objects or class instances). It groups
  related problem types (e.g. all four not-found problems → `kind: "notFound"`)
  and preserves the raw `type` URI on every variant so a UI can offer a
  "view problem type" documentation link (RFC 9457 §3.1.1: dereferencing
  `type` should show human-readable docs).
- Unrecognized problem `type`s (a future addition this module hasn't been
  updated for) and unrecognized `errors[]` field-error `type`s fall back to
  `kind: "unknown"` / `kind: "unknownField"` rather than throwing — forward-compat
  by design.
- This is what `packages/features/src/problem-details` (`ProblemAlert` and the
  kind-specific `*Alert` components) consumes to render errors generically.
  Do NOT hand-roll problem-detail rendering in a feature from the raw
  `ContentGridProblemDetail` — build a `ProblemDisplayModel` first.

---

## ETag / conditional-request pattern

The platform uses ETags for optimistic concurrency (RFC 9110). Source of truth: the
[platform conditional-requests guide](https://docs.contentgrid.com/guides/09_app_api/05_conditional_requests/index.html).
Problem type for a failed precondition: `unsatisfied-version` (HTTP 412; `actual_version` holds the
resource's current version).

**Resources that support conditional requests — each has its OWN ETag:**

| Resource        | URL shape                            | ETag source in this package                                                           |
| --------------- | ------------------------------------ | ------------------------------------------------------------------------------------- |
| entity-item     | `/{plural}/{id}`                     | `entityItem.etag` (from `fetchHal`)                                                   |
| to-one relation | `/{plural}/{id}/{relation}`          | the read's `ToOneRelationSlot.resource` (GET with `Accept: text/uri-list`)            |
| entity-content  | `/{plural}/{id}/{content-attribute}` | `ContentDownload.etag` (from `useDownloadContent`); passed as `contentEtag` on upload |

Never send one resource's ETag to another — the entity item's ETag is NOT valid for its content or
its to-one relations, and the ETag of the response a to-one relation redirects to belongs to the
target entity item, not the relation. To-many relations (and their per-item endpoints) are not
conditional-request resources.

**Obtaining an ETag:** GET/HEAD/PUT/PATCH responses carry an `ETag` header, and the new value can be
used right away. A POST that creates a resource returns the new resource's ETag. DELETE returns none.

**Headers:**

| Method(s)          | Header               | Effect                                                                              |
| ------------------ | -------------------- | ----------------------------------------------------------------------------------- |
| GET, HEAD          | `If-Match: <e>`      | 412 unless the resource has ETag `<e>`                                              |
| GET, HEAD          | `If-None-Match: <e>` | 304 Not Modified when the resource still has ETag `<e>`                             |
| PUT, PATCH, DELETE | `If-Match: <e>`      | 412 unless the resource has ETag `<e>`                                              |
| PUT                | `If-None-Match: *`   | Create only if the resource does not exist yet, else 412 — **not for entity-items** |

`If-Modified-Since` / `If-Unmodified-Since` are not supported.

Canonical flow (entity item):

1. **GET** `/{plural}/{id}` — capture the `ETag` response header.
   Store the ETag value exactly as received (including surrounding quotes).
2. **PUT, PATCH, or DELETE** `/{plural}/{id}` — send `If-Match: <stored-ETag>`.
3. **On 412** — the item was modified concurrently. Re-fetch to get the
   current state + new ETag, re-apply the user's changes, and retry.

Rules:

- Always send `If-Match` on mutating requests for entity items.
- Content uploads are conditional on the content's own ETag (`If-Match`), or `If-None-Match: *`
  when the attribute holds no file — see the Content exception section.
- Do NOT strip or modify the ETag value — the platform compares verbatim.
- Do NOT store ETags permanently (session state only).
- Do NOT parse or construct ETag values — treat them as opaque strings.

**Fetch helpers and ETag capture (`src/api/hal-client.ts`):**

| Helper           | Returns                       | Calls `response.json()` | Use when                                                                                                                                                                 |
| ---------------- | ----------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `fetchHal`       | `{ object: HalObject, etag }` | yes                     | GET — need the ETag for subsequent mutations                                                                                                                             |
| `fetchHalObject` | `HalObject` (no ETag)         | yes                     | POST that returns 201 + body (create); not exported from `api/index.ts` — import from `api/hal-client`. The server does return the new item's ETag; this helper drops it |
| `fetchHalSlice`  | `HalSlice` (no ETag)          | yes (via `fetchHal`)    | Collection queries                                                                                                                                                       |
| `fetchVoid`      | `void`                        | no                      | 204 No Content — item PUT / DELETE / relation set/add/clear / content PUT; calls `checkResponse`, discards body                                                          |

Both `fetchHal` and `fetchHalObject` call `response.json()` and will **throw on a 204 No Content
response** (empty body). Mutations that return 204 — item PUT, DELETE, relation set/add/clear, content PUT —
must use `fetchVoid(apiFetch, request)` instead. `fetchVoid` is implemented and exported from
`src/api/hal-client.ts` — it calls `checkResponse` and discards the body, making it 204-safe.

**Attaching `If-Match` to a mutation request:**

Request builders (`editEntityRequest`, `setRelationRequest`, etc.) return a bare `Request` with no
conditional header. (Exception: `uploadContentRequest` takes `contentEtag` and sets `If-Match` /
`If-None-Match: *` itself.) The hook attaches it before calling `apiFetch` via `addIfMatchHeader` from
`src/api/hal-client.ts`:

```typescript
import { addIfMatchHeader } from "../api/hal-client";

// addIfMatchHeader handles the null-etag case internally — returns the request unchanged when etag is null
const req = addIfMatchHeader(baseReq, entityItem.etag);
```

For a create-only PUT (`If-None-Match: *`, e.g. setting an empty to-one slot) use
`addIfNoneMatchAnyHeader(baseReq)` from the same module. Don't copy the header-merging code by hand.

`useDeleteRelationItem` deletes the target entity item itself, so it sends the **target** item's
own `item.etag`. `useUnlinkRelation` sends no `If-Match` on its DELETE to the to-many relation's
per-item endpoint — that endpoint is not a conditional-request resource (do NOT send
`relation.source.etag` there; it belongs to the source item). The relation accessors never attach
`If-Match` in their request builders. For
`useSetToOneRelation` / `useClearRelation` on a to-one relation, the base sends the relation's own
ETag (from the read's `ToOneRelationSlot.resource`), or `If-None-Match: *` when setting an empty slot — see "Relation mutation hooks" above; `relation.source.etag` is not a
valid substitute. To-many relations are not conditional-request resources, so `useAddToManyRelation` /
`useClearRelation` on them send none.

Send the stored ETag verbatim — quotes included. Skip the header only when `etag === null`
(e.g. an item built from a collection page, or right after a create — the create response does
carry the new item's ETag, but `fetchHalObject` drops it).

**Error class for 412:**

All non-2xx responses surface as `ProblemDetailError` (see
[Problem-detail handling](#problem-detail-handling) above, `src/api/problem-details/`). Check the
status with `isProblemWithStatus(error, 412)` rather than a raw `instanceof` + `.problemDetail.status`
check — it also works for opaque (typeless) 412s.

---

## Mutation hook authoring recipe

Use `useCreateEntityItem` (`src/hooks/use-create-entity.ts`) as the canonical reference. Generalized pattern for any entity-item mutation:

**Options interface:**

```typescript
export interface UseXxxOptions {
  readonly mutationOptions?: Omit<UseMutationOptions<TData, Error, TVariables>, "mutationFn">;
}
```

**Hook body:**

```typescript
export function useXxx(/* accessor(s) */, options?: UseXxxOptions) {
  const { apiFetch } = useNavigatorData();   // use apiFetch for HAL; use contentFetch for binary content (see Content exception)
  const queryClient = useQueryClient();

  const { onSuccess, ...restMutationOptions } = options?.mutationOptions ?? {};

  return useMutation({
    mutationFn: async (values) => {
      // 1. Build Request from accessor (template-driven, never hardcode)
      const baseReq = entityItem.editEntityRequest(values);

      // 2. Attach If-Match when etag is available (send verbatim, quotes included)
      const req =
        entityItem.etag !== null
          ? new Request(baseReq, {
              headers: { ...Object.fromEntries(baseReq.headers), "If-Match": entityItem.etag },
            })
          : baseReq;

      // 3a. Response has a body (create) — use fetchHal to capture new ETag.
      //     An item PUT (update) answers 204: fetchVoid, then invalidate the item's
      //     `entityItem.byUrl` key so it is re-fetched with its new ETag (`useUpdateEntityItem`).
      const { object, etag } = await fetchHal<EntityItemShape>(apiFetch, req);
      return new EntityItem(object, profileEntity, etag);

      // 3b. 204 No Content (delete / relation / content) — use fetchVoid (204-safe)
      await fetchVoid(apiFetch, req);
    },
    onSuccess: async (item, variables, onMutateResult, context) => {
      const { href } = item.selfLink;

      // 4. Populate the item cache with the fresh value + new ETag
      queryClient.setQueryData(
        queryKeys.entityItem.byUrl(profileEntity, href),
        item,
      );

      // 5. Invalidate collections so lists reflect the change
      //    Collection key string is "EntitySearch" (query-keys.ts:5)
      await queryClient.invalidateQueries({
        queryKey: queryKeys.entityItemCollection.forEntity(profileEntity),
      });

      // 6. Compose caller's onSuccess LAST
      await onSuccess?.(item, variables, onMutateResult, context);
    },
    ...restMutationOptions,
  });
}
```

**Key invariants:**

- `useNavigatorData()` provides both `apiFetch` (HAL client) and `contentFetch` (binary client, no `Accept: application/hal+json`). Use `apiFetch` for standard HAL mutations; use `contentFetch` only for binary content — see the Content exception section below.
- `onSuccess` composition order: cache → invalidate → caller. Never fire caller `onSuccess` before cache is consistent.
- 412 must bubble to the caller (`onError`); the hook must not auto-retry.
  Check with `isProblemWithStatus(error, 412)`.
- Tests: use `makeQueryClient()` (zero-arg; `test-utils.tsx` already sets `queries.retry: false`, and TanStack mutations do not retry by default) + `makeWrapper` + MSW handler factories. Extend `contract.test.ts` (ADR-014).

---

## Content exception

Binary content operations (PUT/GET/HEAD/DELETE to `cg:content` links) have **no HAL-FORMS
template or codec**. They are the one allowed case where a `Request` is constructed by hand. The
HEAD (in `useApplyContentChanges`) is the download request with its method changed, to read the
content's own ETag before a PUT or DELETE.

Implemented hooks: `useUploadContent`, `useDownloadContent` and `useApplyContentChanges`
(`src/hooks/item/use-content.ts`).

**Rules:**

- The presence of the `cg:content` link is the ABAC gate — if the link is absent, the operation is
  not permitted. Use `entityItem.canUploadContent(attrName)` (boolean) before invoking the hook.
  URL always comes from `entityItem.contentLink(attrName)?.href` via `cgRels.content` — never
  string-built.
- Build the `Request` via `entityItem.uploadContentRequest(attrName, file, contentEtag)` or
  `entityItem.downloadContentRequest(attrName, opts)` — do NOT construct the Request by hand in
  hook or feature code.
- Use `contentFetch` (not `apiFetch`) for the binary PUT/GET — `contentFetch` omits the
  `Accept: application/hal+json` header that `apiFetch` adds.
- `contentFetch` is wired into `NavigatorDataContextValue` alongside `apiFetch`; access it via
  `useNavigatorData()`.
- Upload (PUT) sends the file as `multipart/form-data` and is always conditional on the
  **content's own ETag** — never the entity item's ETag (per the
  [platform conditional-requests guide](https://docs.contentgrid.com/guides/09_app_api/05_conditional_requests/index.html),
  entity-content is its own conditional-request resource). Callers pass `contentEtag` in
  `UploadContentVariables`: `If-Match: <contentEtag>` when given (replace only the file the caller
  last saw), `If-None-Match: *` when `null` (store only if the attribute has no file yet). Either
  way a concurrent change answers 412 instead of being overwritten; the hook then invalidates the
  item query. It goes through `contentFetch.withUploadProgress(setProgress)` — an XHR adapter with
  fetch's contract (honours `signal`, rejects on network error/timeout/abort, keeps every exposed
  response header, so the PUT's new content `ETag` is readable) — then re-fetches the parent item
  via `apiFetch` to capture the fresh ETag and update the item cache.
- Download (GET) returns the blob + metadata as `ContentDownload`; `isPartial: true` when the
  response is 206 (Range request); `etag` is the content's own ETag — the value to pass as
  `contentEtag` when replacing that file.
- `useApplyContentChanges(entityItem)` applies the update form's queued file changes
  (`ContentChanges`: attribute name → `ContentChange { file, filename?, mimetype? }`, with `file`
  the `File` to store or `null` to remove), one after the other, each picked file under the
  change's `filename`/`mimetype` when given, else the file's own. The content's
  ETag is read with a HEAD on the `cg:content` link just before each PUT/DELETE (404 → no file:
  `If-None-Match: *` on the PUT, nothing sent for a removal); the PUT goes through
  `uploadContentRequest`, the DELETE through `deleteContentRequest`. A failed change doesn't stop
  the others. One map, `ContentChangeResults`, follows every change by attribute name: `progress`
  (0–100) while a file is stored, `error` when a change failed. The hook returns it as `results`
  while it runs, and the mutation resolves with it. Once settled it invalidates the item's `entityItem.byUrl` and the entity's collections. The
  caller saves the metadata first, conditional on the item's ETag — that is what catches a file
  changed since the form was opened, because the item's ETag changes with its file.
- Content helpers live in `src/api/content-types.ts`: `parseContentDisposition(header)`.
- 412/415 surface as `ProblemDetailError`; the hook does not auto-retry.

---

## Content preview and renditions

`useContentPreview(entityItem, attributeName, options?)` (`src/hooks/preview/use-content-preview.ts`)
turns a content attribute into something displayable for the content preview (spec
`002-pdf-viewer`): the stored file directly when it is a PDF (`kind: "pdf"`), an image or a video
(`kind: "image" | "video"`, the file as a `Blob`), or — for any other file, when a rendition
endpoint is configured — the platform's PDF rendition of it. Each carries the content's own `etag`
from the download response (`null` for a rendition, whose responses don't carry it); a viewer keys
on it, so a different file never shows in a viewer left over from the previous one.

**Rules:**

- Throws synchronously (during render, not inside `queryFn`) when `attributeName` does not name a
  content attribute of the item — a caller programming error, not a state to render around.
- Query key: `queryKeys.contentPreview.byUrl(link.href, contentPreviewVersion(entityItem, attributeName))`
  — its own root, never invalidated by an entity item or collection mutation. The version is the
  **entity item's** ETag (the item's content metadata changes with its file), not the content's own
  ETag; for an item without an ETag (taken from a collection page) it is a string built from the
  content attribute's metadata (file name, size, type). A re-upload onto the same attribute
  therefore produces a new key automatically (a stale preview is never served after a re-upload),
  and it is NOT invalidated by any relation/entity-item cache invalidation. Without an ETag, a
  replacement with the same name, size and type is not detected.
  `contentPreviewVersion` is exported next to `useContentPreview`; use it wherever the same
  version is needed (e.g. as a viewer key).
- **Uses `contentFetch` for everything — the stored download AND every rendition request/poll.**
  Never `apiFetch`. `contentFetch` uses `createExtensionAwareTokenSupplier` (`src/auth/token-supplier.ts`):
  the application origin gets the user's access token; any other origin (the rendition service) gets an
  extension token from the application's token exchange endpoint, cached per user and origin and cleared
  when the user changes — the user's own token never leaves the application origin (research.md §8.3 of
  spec 002-pdf-viewer, revised by ACC-3292). Rendition config is delivered like
  `apiBaseUrl`/OIDC — through `RuntimeAppConfig`/Liaison, not a separate client.
- `retry: false`, `staleTime: Infinity`, `gcTime: 300_000` — a failed download/rendition is not
  silently retried (the caller's Retry action is `refetch()`); a specific ETag's content never goes
  stale on its own.
- Mimetype classification: `nativePreviewKind`/`needsRendition` (`src/preview/content-mimetype.ts`)
  — pure string functions; `nativePreviewKind` returns `"pdf"`/`"image"`/`"video"` for a file shown
  as it is, and `needsRendition` is true exactly when it returns `undefined`.
- Rendition protocol: `requestRendition(fetch, uriTemplate, contentHref, options)`
  (`src/preview/rendition-job.ts`) is a pure async state machine, no React/TanStack — expands the
  configured `{?url}` URI template with `@contentgrid/uri-template` (the content href passed only as
  the template's opaque `url` value, never otherwise built into a path), then follows the
  `202 + Location` → poll → terminal contract in `specs/002-pdf-viewer/contracts/rendition-service.md`.
  Poll-first-then-wait: a job that already finished is never delayed by a sleep. Honours `signal`
  throughout (an aborted request rejects with a named `AbortError` `DOMException`, not a plain
  `Error`). `RenditionTimeoutError` when no terminal answer arrives within the ceiling;
  `RenditionProtocolError` only for a genuine protocol violation — a `202` with no `Location`
  header, or an unexpected 2xx status (not `200`/`202`) — identically on the initial request
  and on a poll. Any other failure (a typed or opaque problem, a network error) propagates
  unchanged in both phases (`ProblemDetailError` or a plain `Error`) rather than being
  wrapped, so the real problem detail still reaches display code.
- `RENDITION_INVALID_CONVERSION` (`src/api/problem-details/constants.ts`) is a problem `type` from
  the rendition service, not the ContentGrid Application API — modeled (interface +
  `ContentGridProblemDetail` union member) purely so `isProblemOfType` narrows it uniformly, but
  deliberately given no dedicated `ProblemDisplayModel` kind — `toProblemDisplayModel` falls through
  to `kind: "unknown"` for it.
- Configuration: `RuntimeAppConfig.renditionUriTemplate` (a `{?url}` URI template), `renditionPollIntervalMs`
  (default 2000), `renditionTimeoutMs` (default 60000) — from Liaison `config.js`'s `v1.renditionUriTemplate`
  etc. (`auth/auth-config.ts`), the dev-config override, or `VITE_RENDITION_URI_TEMPLATE` (env fallback for
  `renditionUriTemplate` only — the two numeric fields have no env fallback). Invalid values (a
  `renditionUriTemplate` missing `{?url}`, an interval below 250ms, a timeout below the effective interval)
  are dropped with a `console.warn`, never thrown — a misconfigured rendition endpoint must not block
  the rest of the app. `useAppAuth()` reads the validated config and fills in the two defaults,
  producing `NavigatorDataContextValue.renditionUriTemplate`/`renditionPolling` — `useContentPreview` treats
  `renditionUriTemplate === undefined` as "renditions disabled" (`{ kind: "unavailable" }`), never as a
  transient error.
- Tests: `test-fixtures/msw/handlers.ts`'s `createRenditionHandlers({ url, jobUrl, pendingPolls,
outcome })` simulates one rendition job (`"ready" | "invalid-conversion" | "error" | "never"`); use
  `vi.useFakeTimers()` + `vi.advanceTimersByTimeAsync`/`runAllTimersAsync` to flush the poll interval
  in a hook test — `onUnhandledFrame: "error"` (`test-setup.ts`) means every poll must be matched.

---

## To-many relation collection resolution

**How the server resolves to-many relation links**

When you GET a `cg:relation` link on an entity item (e.g. `GET /invoices/123/products`), the server
**302-redirects** to the target entity's own collection URL with an internal scoping parameter:

```
GET /invoices/123/products
→ 302 → /products?_internal_invoice__products=019d2aee-7ee9-73ca-ab78-4b93eb888882&_size=20&_cursor=…
```

The `_internal_*` param is generated by the server and scopes the products collection to only the
items linked to that specific invoice. This is NOT an implementation detail to be re-created — it
comes from the server in the `self` link of the collection response.

**Reading the scoping params**

`EntityItemCollection.halSlice.self.href` contains the full resolved URL. The params to extract are
everything **except** `_cursor`, `_size`, and `_sort`:

```typescript
const internalRelationParams = collection.internalRelationParams;
// e.g. { "_internal_invoice__products": "019d2aee-7ee9-73ca-ab78-4b93eb888882" }
```

`EntityItemCollection.internalRelationParams` is a getter that performs this filtering. Never derive
scoping params from the original `relation.link.href` — they are only available after the first fetch.

**Profile link on the collection**

The collection response contains `_links.profile` (IANA profile link relation) pointing directly to
the target entity's profile URL (e.g. `/profile/products`). This is an alternative to resolving the
target profile via `useProfileEntities()` when the collection is already loaded.

**Relation-scoped search**

Use `useEntityItemToManyRelation(relation, { searchValues })` — the hook handles scoping
internally. Do NOT re-implement the scoping logic in feature or hook code.

Internally the hook:

1. Fetches the base relation collection (typically a cache hit) to read `internalRelationParams`.
2. Calls `SearchHalFormTemplate.withHiddenParams(internalRelationParams)` to inject the scoping
   params as hidden HAL-FORMS properties — the codec only encodes declared template properties,
   so this step is required.
3. Encodes by calling `createValues(scopedTemplate.template).withValues(searchValues.valueMap)` so
   hidden property defaults are pre-populated before the caller's values are layered on top.
4. Fetches the encoded scoped URL as the search result.

For pagination of search results use `{ url: collection.nextHref }` — the server includes the
`_internal_*` scoping params in `next`/`prev` links, so no re-encoding is needed.

**Per-item unlink (temporary workaround)**

The server does NOT yet emit a per-item HAL-FORMS delete template for to-many relation members.
Until it does, `EntityItemToManyRelation` exposes:

- `canUnlinkItem: boolean` — `true` unless the source item is read-only (no template to gate on;
  server returns 403 if ABAC denies the operation)
- `unlinkItemRequest(itemId: string): Request` — builds `DELETE ${this.link.href}/${itemId}`

`relation.link.href` is the **original** relation navigation link (e.g. `/invoices/123/products`),
not the resolved `_internal_*` URL. The server accepts DELETE on the original relation path.

When the server adds a per-item template, replace `unlinkItemRequest` with a template-driven
implementation and add a proper `canUnlinkItem` gate derived from template presence.

**Do NOT** use `unlinkItemRequest` as a model for other URL construction — it is an explicit,
contained workaround.

---

## What belongs here vs. elsewhere

Belongs here:

- TanStack Query hooks for HAL resources.
- ETag / `If-Match` policy implementation.
- Model-enrichment accessors for HAL-Forms templates (`CreateHalFormTemplate`,
  `UpdateHalFormTemplate`, `ProfileAttribute`, `ProfileRelation`) — "what the backend requires."
- Zod-validated app config + presets.
- MSW handler fixtures (exported for consumers).

Does NOT belong here:

- UI components — those go in `packages/ui`.
- Feature-specific business logic — that goes in `packages/features/<name>/`.
- The rendering-projection bridge (`HalFormsField`/`resolveHalFormsFields`/
  `HalFormsFieldRenderer`/`HalFormsContainer`, ADR-004) — "how it renders" is a
  `packages/features/src/hal-forms/` concern, not this package's.
- Re-implementations of anything in `@contentgrid/hal`, `@contentgrid/hal-forms`,
  or the other Layer-1 packages.

---

## Forbidden imports

- Do NOT import from `packages/ui` (`@contentgrid/ui`). This is the data
  layer — it has no UI knowledge.
- Do NOT import from `apps/*`. This is a shared package.
- Do NOT import from `packages/features/*`. Features depend on
  `navigator-data`, not the other way around.
