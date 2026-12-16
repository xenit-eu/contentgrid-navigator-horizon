import type { Link } from "@contentgrid/hal";
import type ProfileEntity from "./accessors/entity-profile";

const ENTITY_ITEM_KEY = "EntityItem";
const ENTITY_COLLECTION_KEY = "EntitySearch";
const ENTITY_PROFILE_KEY = "ProfileEntity";
const PROFILE_ROOT_KEY = "ProfileRoot";
const ENTITY_DISPLAY_DEFAULTS_KEY = "EntityDisplayDefaults";
const TO_ONE_RELATION_KEY = "ToOneRelation";
const TO_MANY_RELATION_KEY = "ToManyRelation";
const TYPEAHEAD_SUGGESTIONS_KEY = "TypeaheadSuggestions";
const COLLECTION_PAGE_KEY = "CollectionPage";
const COLLECTION_FILTERS_KEY = "CollectionFilters";
const COLLECTION_SORT_KEY = "CollectionSort";
const CONTENT_PREVIEW_KEY = "ContentPreview";
const VERSION_HISTORY_KEY = "EntityItemVersionHistory";
const ENTITY_ITEM_VERSION_KEY = "EntityItemVersion";

/**
 * Centralized TanStack Query key factories for all navigator-data queries.
 *
 * Key hierarchy is designed for prefix-based invalidation:
 * - `entityItemCollection.all()` invalidates every collection query across all entity types.
 * - `entityItemCollection.forEntity(p)` is a prefix of both `byUrl` and `infiniteByUrl`
 *   → a single `invalidateQueries` call busts all paged and infinite-scroll queries for that entity.
 *
 * Usage in mutations:
 * ```typescript
 * queryClient.invalidateQueries({ queryKey: queryKeys.entityItemCollection.forEntity(profileEntity) });
 * ```
 */
export const queryKeys = {
  entityItem: {
    /** Prefix key — invalidates ALL cached entity items for one entity type. */
    forEntity: (profileEntity: ProfileEntity) => [ENTITY_ITEM_KEY, profileEntity.name] as const,
    /** Exact key for a single entity item by its self URL. */
    byUrl: (profileEntity: ProfileEntity, url: string) =>
      [ENTITY_ITEM_KEY, profileEntity.name, url] as const,
    /**
     * Exact key for a single entity item by entity name string and URL.
     * Use when only the entity name is known (e.g. derived from a relation's target profile link)
     * and a full ProfileEntity is not available. Key shape is identical to `byUrl`.
     */
    byUrlForName: (entityName: string, url: string) => [ENTITY_ITEM_KEY, entityName, url] as const,
    /**
     * Prefix key — invalidates ALL cached entity items for one entity type by name string.
     * Use when only the entity name is known. Key shape is identical to `forEntity`.
     */
    forEntityName: (entityName: string) => [ENTITY_ITEM_KEY, entityName] as const,
  },

  entityItemCollection: {
    /** Prefix key — invalidates ALL collection queries across all entity types. */
    all: () => [ENTITY_COLLECTION_KEY] as const,
    /** Prefix key — invalidates ALL paged and infinite-scroll collections for one entity type. */
    forEntity: (profileEntity: ProfileEntity) =>
      [ENTITY_COLLECTION_KEY, profileEntity.name] as const,
    /** Exact key for a single paged collection URL. */
    byUrl: (profileEntity: ProfileEntity, url: string) =>
      [ENTITY_COLLECTION_KEY, profileEntity.name, url] as const,
    /** Exact key for an infinite-scroll query starting at a URL. */
    infiniteByUrl: (profileEntity: ProfileEntity, url: string) =>
      [ENTITY_COLLECTION_KEY, profileEntity.name, url, "infinite"] as const,
  },

  entityProfile: {
    /** Prefix key — invalidates ALL entity profiles. */
    all: () => [ENTITY_PROFILE_KEY] as const,
    /** Exact key for a specific profile link. */
    byLink: (link: Link) => [ENTITY_PROFILE_KEY, link.name, link.href] as const,
  },

  profileRoot: {
    /** Exact key for the profile root at a given URL. */
    byUrl: (profileUrl: string) => [PROFILE_ROOT_KEY, profileUrl] as const,
  },

  /**
   * Backend-provided display-preference defaults (icon/color/cardStyle/etc.), one batch fetch
   * per backend. Deliberately its own root — not nested under `profileRoot` — so invalidating
   * one doesn't invalidate the other. Not yet used by a live query: `useEntityDisplayDefaults`
   * is currently stubbed pending a backend contract (see hooks/preferences/).
   */
  entityDisplayDefaults: {
    /** Exact key for one backend's display-preference defaults, by profile URL. */
    byProfileUrl: (profileUrl: string) => [ENTITY_DISPLAY_DEFAULTS_KEY, profileUrl] as const,
  },

  toOneRelation: {
    /** Root key — invalidates EVERY cached to-one relation query (all relation names). */
    all: () => [TO_ONE_RELATION_KEY] as const,
    /** Prefix key — invalidates ALL cached to-one relation queries for a given relation name. */
    forRelationName: (relationName: string) => [TO_ONE_RELATION_KEY, relationName] as const,
    /** Exact key for a specific to-one relation by relation name and relation URL. */
    byUrl: (relationName: string, relationUrl: string) =>
      [TO_ONE_RELATION_KEY, relationName, relationUrl] as const,
  },

  toManyRelation: {
    /** Root key — invalidates EVERY cached to-many relation query (paged and infinite). */
    all: () => [TO_MANY_RELATION_KEY] as const,
    /** Prefix key — invalidates ALL cached to-many relation queries for a given relation name. */
    forRelationName: (relationName: string) => [TO_MANY_RELATION_KEY, relationName] as const,
    /** Exact key for a specific to-many relation by relation name and relation URL. */
    byUrl: (relationName: string, relationUrl: string) =>
      [TO_MANY_RELATION_KEY, relationName, relationUrl] as const,
    /**
     * Exact key for a "load more" (infinite) query over a to-many relation, starting at the
     * relation URL. Nested under `forRelationName` (and `byUrl`), so every relation mutation's
     * existing prefix invalidation refreshes it too.
     */
    infiniteByUrl: (relationName: string, relationUrl: string) =>
      [TO_MANY_RELATION_KEY, relationName, relationUrl, "infinite"] as const,
  },

  typeaheadSuggestions: {
    /**
     * Exact key for a single typeahead suggestions query (`useTypeahead`), by URL.
     *
     * Deliberately its OWN root — not nested under `entityItemCollection` — even though a
     * typeahead request and the table's own collection request can encode to the identical
     * URL (e.g. re-typing a value that's already committed for the same field). Sharing
     * `entityItemCollection.byUrl` in that case would put two `useQuery` observers with
     * different retry/staleTime/gcTime on one cache entry, where the last one to register
     * wins. A separate root makes that collision structurally impossible, regardless of
     * whether the two URLs ever happen to match.
     *
     * Trade-off: unlike collection queries, these are NOT covered by
     * `entityItemCollection.forEntity(...)` invalidation on create/update/delete mutations —
     * suggestions rely on their own short `staleTime` (see `useTypeahead`) to pick up changes
     * instead of being invalidated immediately.
     */
    byUrl: (profileEntity: ProfileEntity, url: string) =>
      [TYPEAHEAD_SUGGESTIONS_KEY, profileEntity.name, url] as const,
  },

  searchParamSuggestions: {
    /**
     * Exact key for one `useSearchParamSuggestions` request (a per-parameter suggestion/count
     * search), by URL.
     *
     * Nested under `entityItemCollection.forEntity(...)` — unlike `typeaheadSuggestions` — so a
     * create/update/delete invalidation refreshes the result counts the search bar shows. The
     * trailing `"suggestions"` segment keeps it a different cache entry from the table's own
     * `entityItemCollection.byUrl` even when both encode the same URL (the same way
     * `infiniteByUrl` stays apart), so the two queries' option sets never share one entry.
     */
    byUrl: (profileEntity: ProfileEntity, url: string) =>
      [ENTITY_COLLECTION_KEY, profileEntity.name, url, "suggestions"] as const,
  },

  collectionPage: {
    /** Exact key for the remembered current-page href of one entity's collection. */
    byEntityName: (entityName: string) => [COLLECTION_PAGE_KEY, entityName] as const,
  },

  collectionFilters: {
    /** Exact key for the remembered active filter values of one entity's collection. */
    byEntityName: (entityName: string) => [COLLECTION_FILTERS_KEY, entityName] as const,
  },

  collectionSort: {
    /** Exact key for the remembered active sort value of one entity's collection. */
    byEntityName: (entityName: string) => [COLLECTION_SORT_KEY, entityName] as const,
  },

  /**
   * `useContentPreview`'s query key — one entry per content link + version combination.
   *
   * The version (`contentPreviewVersion(entityItem, attributeName)`) is part of the key (not
   * just the link href) so that re-uploading a file onto the same content attribute produces
   * a new key automatically: it is the item's ETag, or for an item without one a string built
   * from the content attribute's metadata. A stale preview is never served from cache after a
   * re-upload. Deliberately its own root — never invalidated by
   * an entity item or collection mutation; see `packages/navigator-data/CLAUDE.md`
   * "Content preview and renditions".
   */
  /**
   * An entity item's version history (`useEntityItemVersionHistory`). Its own root: the key holds
   * the item's `cg:current-version` href, so an update — which makes a new version and moves that
   * link — produces a new key and the history loads again without being invalidated.
   */
  entityItemVersionHistory: {
    /** Exact key for one item's history, as of the item's current version. */
    byUrl: (historyHref: string, currentVersionHref: string) =>
      [VERSION_HISTORY_KEY, historyHref, currentVersionHref] as const,
  },

  /**
   * One historical version of an entity item (`useEntityItemVersion`). Its own root, never
   * invalidated: a version never changes once it exists.
   */
  entityItemVersion: {
    /** Exact key for one historical version, by its `self` href. */
    byUrl: (entityName: string, versionHref: string) =>
      [ENTITY_ITEM_VERSION_KEY, entityName, versionHref] as const,
  },

  contentPreview: {
    /** Exact key for one content link's preview, scoped to the content's current version. */
    byUrl: (href: string, version: string) => [CONTENT_PREVIEW_KEY, href, version] as const,
  },
};
