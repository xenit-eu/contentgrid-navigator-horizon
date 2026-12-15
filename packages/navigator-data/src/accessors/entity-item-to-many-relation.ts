import { infiniteQueryOptions } from "@tanstack/react-query";
import type { Link } from "@contentgrid/hal";
import type { HalFormsTemplate } from "@contentgrid/hal-forms";
import { resolveTemplate } from "@contentgrid/hal-forms";
import halFormCodecs from "@contentgrid/hal-forms/codecs";
import { createValues } from "@contentgrid/hal-forms/values";
import type { TypedFetch } from "../api/client";
import { fetchHalSlice } from "../api/hal-client";
import type { RelationDeleteRequestSpec, RelationUpdateRequestSpec } from "../api/requests";
import { queryKeys } from "../query-keys";
import type { EntityItemShape } from "../shapes";
import type { QueryOptionsOverride } from "../utils/query-options-override";
import type { EntityItem } from "./entity-item";
import { EntityItemCollection } from "./entity-item-collection";
import type ProfileEntity from "./entity-profile";
import type { ProfileRelation } from "./relation-profile";

/**
 * A to-many relation on an entity item, joining the `cg:relation` navigation link
 * with the `ProfileRelation` schema metadata and the item's HAL-FORMS relation templates.
 *
 * Exposes typed access to the `add-<rel>` and `clear-<rel>` templates and
 * the static/instance `fetchQuery` factories for fetching the related collection.
 *
 * @example
 * ```typescript
 * const rel = item.getToManyRelation("lineItems");
 * if (rel?.canAdd) {
 *   const req = rel.addRelationRequest(["https://api.example.com/line-items/li-001"]);
 *   await fetchVoid(apiFetch, req);
 * }
 * ```
 */
export class EntityItemToManyRelation {
  // ========================================
  // Static Query Options Factory
  // ========================================

  /**
   * Query options factory for fetching a to-many relation collection by URL.
   *
   * Delegates to `EntityItemCollection.fetchByUrlQuery` but overrides the query key
   * to the `toManyRelation` namespace so relation reads and mutation invalidations
   * do not collide with regular entity-item collection queries.
   *
   * @param apiFetch - Authenticated TypedFetch instance
   * @param url - The relation href (from the `cg:relation` link on the source item)
   * @param targetProfileEntity - Profile of the target entity type
   * @param override - Optional query options to override defaults
   */
  public static fetchQuery(
    apiFetch: TypedFetch,
    url: string,
    targetProfileEntity: ProfileEntity,
    relationName: string,
    override: QueryOptionsOverride<EntityItemCollection, Error> = {},
  ) {
    const base = EntityItemCollection.fetchByUrlQuery(apiFetch, url, targetProfileEntity, override);
    // Override queryKey to the to-many relation namespace AFTER spreading base (which already
    // contains the override options). This ensures our namespace key always wins even if a
    // caller passed a custom queryKey in override.
    return {
      ...base,
      queryKey: queryKeys.toManyRelation.byUrl(relationName, url),
    };
  }

  /**
   * Infinite query options factory for a "load more" view of a to-many relation: the first
   * page is fetched from `url` (the relation href), each further page from the previous
   * page's HAL `next` link.
   *
   * Same page fetching as `EntityItemCollection.infiniteQuery`, but keyed under the
   * `toManyRelation` namespace (see `fetchQuery`), so relation mutations invalidate it.
   *
   * @param apiFetch - Authenticated TypedFetch instance
   * @param url - The relation href (from the `cg:relation` link on the source item)
   * @param targetProfileEntity - Profile of the target entity type
   * @param relationName - Relation name, used for the query key namespace
   */
  public static infiniteQuery(
    apiFetch: TypedFetch,
    url: string,
    targetProfileEntity: ProfileEntity,
    relationName: string,
  ) {
    return infiniteQueryOptions({
      queryKey: queryKeys.toManyRelation.infiniteByUrl(relationName, url),
      queryFn: async ({ pageParam }) => {
        const slice = await fetchHalSlice<EntityItemShape>(apiFetch, new Request(pageParam ?? url));
        return new EntityItemCollection(slice, targetProfileEntity);
      },
      getNextPageParam: (lastPage) => lastPage.nextHref ?? undefined,
      initialPageParam: undefined as string | undefined,
    });
  }

  // ========================================
  // Constructor
  // ========================================

  constructor(
    public readonly name: string,
    public readonly link: Link,
    public readonly profileRelation: ProfileRelation,
    public readonly source: EntityItem,
  ) {}

  // ========================================
  // Instance Query Factory
  // ========================================

  /**
   * Instance convenience wrapper around the static `fetchQuery`.
   * Uses `this.link.href` as the URL.
   */
  public fetchQuery(apiFetch: TypedFetch, targetProfileEntity: ProfileEntity) {
    return EntityItemToManyRelation.fetchQuery(
      apiFetch,
      this.link.href,
      targetProfileEntity,
      this.name,
    );
  }

  /**
   * The query key to invalidate after this relation changes: every cached read of it
   * (`toManyRelation.forRelationName`) — all pages, the infinite query and searches, since an
   * add/clear/unlink can shift items across pages. The to-one relation has the same member, so a
   * relation mutation does not branch on cardinality.
   */
  get invalidationKey() {
    return queryKeys.toManyRelation.forRelationName(this.name);
  }

  /**
   * Returns `request` as it is. To-many relations (and their per-item endpoints) are not
   * conditional-request resources, so an add/clear on them is unconditional. The to-one relation
   * has the same member, where it adds the relation's own precondition.
   */
  public withPrecondition(request: Request): Promise<Request> {
    return Promise.resolve(request);
  }

  // ========================================
  // Template Getters
  // ========================================

  /** The HAL-FORMS `add-<rel>` template, or `null` when absent (ABAC deny). */
  get addTemplate(): HalFormsTemplate<RelationUpdateRequestSpec> | null {
    return resolveTemplate(this.source.halItem.data, `add-${this.name}`);
  }

  /** Whether the current user is permitted to add to this to-many relation. */
  get canAdd(): boolean {
    return this.addTemplate !== null;
  }

  /** The HAL-FORMS `clear-<rel>` template, or `null` when absent (ABAC deny). */
  get clearTemplate(): HalFormsTemplate<RelationDeleteRequestSpec> | null {
    return resolveTemplate(this.source.halItem.data, `clear-${this.name}`);
  }

  /** Whether the current user is permitted to clear this to-many relation. */
  get canClear(): boolean {
    return this.clearTemplate !== null;
  }

  // ========================================
  // Per-item unlink (temporary workaround)
  // ========================================

  /**
   * Always `true` — the server does not yet emit a per-item delete template for to-many
   * relation members, so there is no HAL-FORMS gate to check. The server returns 403 if
   * ABAC denies the operation.
   *
   * Replace with a template-presence check when the server adds the template. `false` when the
   * source item is read-only (`EntityItem.toReadOnly()`).
   */
  get canUnlinkItem(): boolean {
    return !this.source.isReadOnly;
  }

  /**
   * Build a DELETE request to remove a single item from this to-many relation.
   *
   * **Workaround**: constructs `DELETE ${this.link.href}/${item.id}` by hand because the
   * server does not yet emit a per-item delete template. `this.link.href` is the original
   * `cg:relation` navigation link (e.g. `/invoices/123/products`), NOT the resolved
   * `_internal_*` collection URL. The server accepts DELETE on the original relation path.
   *
   * Do NOT use this method as a model for other URL construction.
   * Remove and replace with a template-driven approach when the template lands.
   */
  public unlinkItemRequest(item: EntityItem): Request {
    return new Request(`${this.link.href}/${item.id}`, { method: "DELETE" });
  }

  // ========================================
  // Request Builders
  // ========================================

  /**
   * Encode an "add" Request for this to-many relation using the HAL-FORMS codec.
   *
   * The `add-<rel>` template property must have `options: {}` so the codec treats
   * the value as multi-value (one URL per line in `text/uri-list`).
   *
   * @param uris - The hrefs of the target entity items to add
   * @returns Request ready to be sent with `fetchVoid(apiFetch, req)`
   * @throws {Error} if the `add-<rel>` template is absent (ABAC deny)
   */
  public addRelationRequest(uris: readonly string[]): Request {
    const template = this.addTemplate;
    if (template === null) {
      throw new Error(`Relation operation 'add' not permitted for '${this.name}': template absent`);
    }
    const codec = halFormCodecs.requireCodecFor(template);
    const prop = template.properties[0];
    if (!prop) {
      throw new Error(
        `add-${this.name} template has no properties; cannot encode uri-list request`,
      );
    }
    return codec.encode(createValues(template).withValue(prop.name, uris));
  }

  /**
   * Encode a "clear" Request for this to-many relation using the HAL-FORMS codec.
   *
   * @returns Request ready to be sent with `fetchVoid(apiFetch, req)`
   * @throws {Error} if the `clear-<rel>` template is absent (ABAC deny)
   */
  public clearRelationRequest(): Request {
    const template = this.clearTemplate;
    if (template === null) {
      throw new Error(
        `Relation operation 'clear' not permitted for '${this.name}': template absent`,
      );
    }
    const codec = halFormCodecs.requireCodecFor(template);
    return codec.encode(createValues(template));
  }
}
