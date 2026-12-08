import { type QueryClient, queryOptions } from "@tanstack/react-query";
import type { Link } from "@contentgrid/hal";
import type { HalFormsTemplate } from "@contentgrid/hal-forms";
import { resolveTemplate } from "@contentgrid/hal-forms";
import halFormCodecs from "@contentgrid/hal-forms/codecs";
import { createValues } from "@contentgrid/hal-forms/values";
import { ProblemDetailError, checkResponse } from "@contentgrid/problem-details";
import type { TypedFetch } from "../api/client";
import { CONTENT_TYPE_URI_LIST } from "../api/content-types";
import { addIfMatchHeader, addIfNoneMatchAnyHeader, fetchHal } from "../api/hal-client";
import type { RelationDeleteRequestSpec, RelationUpdateRequestSpec } from "../api/requests";
import { queryKeys } from "../query-keys";
import type { EntityItemShape } from "../shapes";
import type { QueryOptionsOverride } from "../utils/query-options-override";
// type-only import: avoids a hard runtime cycle (entity-item.ts will import this file).
// The EntityItem class is accessed via a lazy import() in the static queryFn.
import type { EntityItem } from "./entity-item";
import type ProfileEntity from "./entity-profile";
import type { ProfileRelation } from "./relation-profile";

/**
 * A to-one relation as a resource of its own, from its `text/uri-list` representation: which
 * entity item it links to and the relation's OWN ETag. That ETag versions the relation (the link),
 * not the linked entity item — it is the one to send on a set/clear of this relation, and the
 * linked item's `EntityItem.etag` is never valid there.
 */
export interface ToOneRelationResource {
  /** URI of the linked entity item; `null` when the slot is empty. */
  readonly targetUri: string | null;
  /** The relation's own ETag; `null` when the slot is empty or the server sent none. */
  readonly etag: string | null;
}

/**
 * What the read of a to-one relation shows: the relation resource and the entity item it links to,
 * kept in one query entry so a later set/clear is conditional on exactly the relation the user saw,
 * however long ago it was read. The to-one counterpart of the `EntityItemCollection` a to-many read
 * gives.
 */
export class ToOneRelationSlot {
  constructor(
    /** The relation resource the read saw: the linked URI and the relation's own ETag. */
    public readonly resource: ToOneRelationResource,
    /**
     * The linked entity item; `null` when the slot is empty, or when it is linked but the linked
     * item cannot be read (404: deleted, or ABAC deny).
     */
    public readonly target: EntityItem | null,
  ) {}

  /** An empty slot. */
  static empty(): ToOneRelationSlot {
    return new ToOneRelationSlot({ targetUri: null, etag: null }, null);
  }

  /**
   * Whether the slot links an item — also when that item cannot be read (`target === null`).
   * A linked slot offers Change/Unlink, an empty one Link.
   */
  get isLinked(): boolean {
    return this.resource.targetUri !== null;
  }
}

// matches ENTITY_ITEM_STALE_TIME in entity-item.ts
const RELATION_STALE_TIME = 30 * 1000;

/**
 * A to-one relation on an entity item, joining the `cg:relation` navigation link with the
 * `ProfileRelation` schema metadata and the item's HAL-FORMS relation templates.
 *
 * Provides typed read queries (fetching the related entity item) and request builders
 * for mutating the relation (`set-<name>`, `clear-<name>`).
 *
 * The `source` item is carried so the mutation layer can re-fetch the parent after
 * mutation. It is NOT the `If-Match` source: a to-one relation has its own ETag, read from its
 * `text/uri-list` representation — see {@link EntityItemToOneRelation.resourceQuery}.
 *
 * @example
 * ```typescript
 * const rel = item.getToOneRelation("supplier");
 * if (rel?.canSet) {
 *   const req = rel.setRelationRequest("https://api.example.com/suppliers/sup-001");
 *   await fetchVoid(apiFetch, req);
 * }
 * ```
 */
export class EntityItemToOneRelation {
  // ========================================
  // Static Query Options Factory
  // ========================================

  /**
   * Returns TanStack Query options for reading the to-one relation at the given relation URL.
   *
   * Reads the relation through its `text/uri-list` representation first (see
   * `fetchRelationResource`), which yields both the target's URI and the relation's own ETag, then
   * fetches the target. Both are returned together as a {@link ToOneRelationSlot}, so a later
   * set/clear is conditional on exactly the relation resource this query showed.
   *
   * The slot is empty when the relation GET answers 404 (`resource.targetUri === null`). When the
   * slot is filled but the target GET answers 404, `target` is `null` while `resource.targetUri`
   * is kept. All other errors are rethrown.
   */
  public static fetchQuery(
    apiFetch: TypedFetch,
    url: string,
    targetProfileEntity: ProfileEntity,
    relationName: string,
    override: QueryOptionsOverride<ToOneRelationSlot, Error> = {},
  ) {
    return queryOptions({
      queryKey: queryKeys.toOneRelation.byUrl(relationName, url),
      queryFn: async (): Promise<ToOneRelationSlot> => {
        const resource = await EntityItemToOneRelation.fetchRelationResource(apiFetch, url);
        if (resource.targetUri === null) {
          return new ToOneRelationSlot(resource, null);
        }
        try {
          const { object, etag } = await fetchHal<EntityItemShape>(
            apiFetch,
            new Request(resource.targetUri),
          );
          // Lazy import breaks the runtime cycle: entity-item.ts will import this module,
          // so we cannot import it at module load time.
          const { EntityItem: EntityItemClass } = await import("./entity-item");
          return new ToOneRelationSlot(
            resource,
            new EntityItemClass(object, targetProfileEntity, etag),
          );
        } catch (e) {
          // The slot is filled, but the target is not readable (deleted, or ABAC deny reads as 404).
          if (e instanceof ProblemDetailError && e.problemDetail.status === 404) {
            return new ToOneRelationSlot(resource, null);
          }
          throw e;
        }
      },
      staleTime: RELATION_STALE_TIME,
      gcTime: 5 * 60 * 1000,
      retry: 3,
      ...override,
    });
  }

  /**
   * Returns TanStack Query options for the to-one relation resource ({@link ToOneRelationResource})
   * on its own, without the linked item. A set/clear takes its precondition from the read query's
   * {@link ToOneRelationSlot}; this is only its fallback when nothing has read the relation, so it
   * is never considered fresh: fetching it always asks the server.
   */
  public static resourceQuery(apiFetch: TypedFetch, url: string, relationName: string) {
    return queryOptions({
      queryKey: queryKeys.toOneRelation.resourceByUrl(relationName, url),
      queryFn: () => EntityItemToOneRelation.fetchRelationResource(apiFetch, url),
      staleTime: 0,
    });
  }

  /**
   * GETs the to-one relation with `Accept: text/uri-list`. Unlike the default (HAL) GET, which
   * answers with a 302 to the target whose headers a browser cannot read, this representation does
   * not redirect: its body is the one stored entity-item URI and its `ETag` is the relation's own —
   * the one to send as `If-Match` on a set/clear of this relation. (The target entity item's ETag
   * is NOT valid for that.) A 404 means the slot is empty (or reading it is denied).
   */
  private static async fetchRelationResource(
    apiFetch: TypedFetch,
    url: string,
  ): Promise<ToOneRelationResource> {
    let response: Response;
    try {
      response = await apiFetch(
        new Request(url, { headers: { Accept: CONTENT_TYPE_URI_LIST } }),
      ).then(checkResponse);
    } catch (e) {
      if (e instanceof ProblemDetailError && e.problemDetail.status === 404) {
        return { targetUri: null, etag: null };
      }
      throw e;
    }
    const etag = response.headers.get("ETag");
    // text/uri-list (RFC 2483): one URI per line, `#` lines are comments. A to-one relation holds
    // at most one URI; resolve it against the relation URL in case the server sends it relative.
    const line = (await response.text())
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l !== "" && !l.startsWith("#"));
    return { targetUri: line === undefined ? null : new URL(line, url).href, etag };
  }

  // ========================================
  // Constructor & Instance Properties
  // ========================================

  constructor(
    /** The relation name (e.g. "supplier"). */
    public readonly name: string,
    /** The `cg:relation` navigation link on the source item. */
    public readonly link: Link,
    /** Profile schema metadata for this relation. */
    public readonly profileRelation: ProfileRelation,
    /** The source entity item; used for template lookup and parent re-fetch (not for `If-Match`). */
    public readonly source: EntityItem,
  ) {}

  // ========================================
  // Instance Query Factory
  // ========================================

  /**
   * Returns TanStack Query options for reading this relation (resource and linked item) via its link href.
   *
   * Delegates to the static factory using `this.link.href`.
   */
  public fetchQuery(apiFetch: TypedFetch, targetProfileEntity: ProfileEntity) {
    return EntityItemToOneRelation.fetchQuery(
      apiFetch,
      this.link.href,
      targetProfileEntity,
      this.name,
    );
  }

  /**
   * Returns TanStack Query options for this relation's resource (via `this.link.href`).
   * See the static {@link EntityItemToOneRelation.resourceQuery}.
   */
  public resourceQuery(apiFetch: TypedFetch) {
    return EntityItemToOneRelation.resourceQuery(apiFetch, this.link.href, this.name);
  }

  /**
   * The query key to invalidate after this relation changes: its read
   * (`toOneRelation.byUrl`), with the fallback resource nested under it. The to-many relation has
   * the same member, so a relation mutation does not branch on cardinality.
   */
  get invalidationKey() {
    return queryKeys.toOneRelation.byUrl(this.name, this.link.href);
  }

  /**
   * Makes a set/clear `request` of this relation conditional on the relation as the user last saw
   * it. A to-one relation is a conditional-request resource of its own, so the precondition comes
   * from the relation resource ITSELF — never from `source.etag` or the linked item's ETag, which
   * version other resources:
   * - linked: `If-Match` with the relation's own ETag (none when the server sent none);
   * - empty, set (PUT): `If-None-Match: *` — only link if the slot is still empty, else 412;
   * - empty, clear (DELETE): unconditional — there is no ETag, and `If-None-Match: *` is PUT-only.
   *
   * The resource is taken from the read query's {@link ToOneRelationSlot} as it is, however stale:
   * that is what the user was shown, so a concurrent change answers 412. (Not `fetchQuery`, which
   * would refetch a stale read and send the server's current ETag instead.) Only when nothing has
   * read the relation is the resource fetched ({@link resourceQuery}).
   */
  public async withPrecondition(
    request: Request,
    queryClient: QueryClient,
    apiFetch: TypedFetch,
  ): Promise<Request> {
    const resource =
      queryClient.getQueryData<ToOneRelationSlot>(
        queryKeys.toOneRelation.byUrl(this.name, this.link.href),
      )?.resource ?? (await queryClient.fetchQuery(this.resourceQuery(apiFetch)));
    if (resource.targetUri !== null) {
      return addIfMatchHeader(request, resource.etag);
    }
    if (request.method === "PUT") {
      return addIfNoneMatchAnyHeader(request);
    }
    return request;
  }

  // ========================================
  // Private Template Access
  // ========================================

  private get halItemData() {
    return this.source.halItem.data;
  }

  // ========================================
  // Template Getters
  // ========================================

  /**
   * The HAL-FORMS template for setting (replacing) this to-one relation.
   *
   * Returns `null` when the `set-<name>` template is absent (ABAC deny).
   */
  get setTemplate(): HalFormsTemplate<RelationUpdateRequestSpec> | null {
    return resolveTemplate(this.halItemData, `set-${this.name}`);
  }

  /**
   * Whether the current user is permitted to set (replace) this to-one relation.
   *
   * Derived from `set-<name>` template presence — the platform omits the template
   * when the ABAC policy denies the operation for this item/user combination.
   */
  get canSet(): boolean {
    return this.setTemplate !== null;
  }

  /**
   * The HAL-FORMS template for clearing this relation.
   *
   * Returns `null` when the `clear-<name>` template is absent (ABAC deny).
   */
  get clearTemplate(): HalFormsTemplate<RelationDeleteRequestSpec> | null {
    return resolveTemplate(this.halItemData, `clear-${this.name}`);
  }

  /**
   * Whether the current user is permitted to clear this relation.
   *
   * Derived from `clear-<name>` template presence — the platform omits the template
   * when the ABAC policy denies the operation for this item/user combination.
   */
  get canClear(): boolean {
    return this.clearTemplate !== null;
  }

  // ========================================
  // Request Builders
  // ========================================

  /**
   * Encode a "set" Request for this to-one relation using the HAL-FORMS codec.
   *
   * Does NOT attach a precondition — the mutation hook adds it from the relation resource the read query saw (see `fetchQuery`).
   *
   * @param uri - The href of the target entity item
   * @returns Request ready to be sent with apiFetch
   * @throws {Error} if the `set-<name>` template is absent (ABAC deny)
   */
  setRelationRequest(uri: string): Request {
    const template = this.setTemplate;
    if (template === null) {
      throw new Error(`Relation operation 'set' not permitted for '${this.name}': template absent`);
    }
    const codec = halFormCodecs.requireCodecFor(template);
    const prop = template.properties[0];
    if (!prop) {
      throw new Error(
        `set-${this.name} template has no properties; cannot encode uri-list request`,
      );
    }
    return codec.encode(createValues(template).withValue(prop.name, uri));
  }

  /**
   * Encode a "clear" Request for this relation using the HAL-FORMS codec.
   *
   * Does NOT attach a precondition — the mutation hook adds it from the relation resource the read query saw (see `fetchQuery`).
   *
   * @returns Request ready to be sent with apiFetch
   * @throws {Error} if the `clear-<name>` template is absent (ABAC deny)
   */
  clearRelationRequest(): Request {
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
