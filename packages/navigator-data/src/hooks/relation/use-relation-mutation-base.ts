import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { UseMutationOptions } from "@tanstack/react-query";
import type { EntityItemToManyRelation } from "../../accessors/entity-item-to-many-relation";
import {
  EntityItemToOneRelation,
  type ToOneRelationResource,
  type ToOneRelationValue,
} from "../../accessors/entity-item-to-one-relation";
import { addIfMatchHeader, fetchVoid } from "../../api/hal-client";
import { queryKeys } from "../../query-keys";
import { useNavigatorData } from "../context";

/**
 * Makes a set/clear of a to-one relation conditional on the relation resource as the caller last saw it:
 * - linked: `If-Match` with the relation's own ETag (when the server sent one);
 * - empty, set (PUT): `If-None-Match: *` — only link if the slot is still empty, else 412;
 * - empty, clear (DELETE): unconditional — there is no ETag, and `If-None-Match: *` is PUT-only.
 */
function withToOneRelationPrecondition(request: Request, resource: ToOneRelationResource): Request {
  if (resource.targetUri !== null) {
    return addIfMatchHeader(request, resource.etag);
  }
  if (request.method === "PUT") {
    return new Request(request, {
      headers: { ...Object.fromEntries(request.headers), "If-None-Match": "*" },
    });
  }
  return request;
}

/**
 * Parameters for the shared relation-mutation helper.
 *
 * @internal Not exported from `hooks/index.ts`.
 */
type RelationMutationBaseParams<
  TRelation extends EntityItemToOneRelation | EntityItemToManyRelation,
  TInput,
> = {
  /**
   * The bound relation object (carries source item, link, profile metadata, and templates).
   */
  readonly relation: TRelation;
  /**
   * Build the op-specific `Request` from the mutation input. Called inside `mutationFn`.
   * The relation's request builders throw early when the template is absent (ABAC deny).
   */
  readonly buildRequest: (input: TInput) => Request;
  /**
   * Caller-supplied mutation options (`onSuccess` / `onSettled` are extracted and
   * composed — they must not appear in `mutationOptions` directly).
   */
  readonly mutationOptions?: Omit<UseMutationOptions<void, Error, TInput>, "mutationFn">;
};

/**
 * Shared implementation for `useSetToOneRelation`, `useAddToManyRelation`, and
 * `useClearRelation`.
 *
 * Encapsulates:
 * - Preconditions for to-one relations only, from the relation resource itself (its
 *   `text/uri-list` representation): `If-Match` with the relation's ETag, or `If-None-Match: *`
 *   when setting an empty slot. To-many relations are not conditional-request resources
 * - `fetchVoid` for the mutation (all three ops return 204)
 * - `onSettled` → relation read-key invalidation only (relation responses must
 *   be refetched; entity items themselves do not change when a relation is set/cleared)
 * - Composition of caller `onSuccess` / `onSettled` LAST
 *
 * The target entity name is derived synchronously from
 * `relation.profileRelation.targetProfileLink?.name` — no profile query needed.
 * Read-key invalidation is skipped only when `targetProfileLink` is absent
 * (degenerate profile without a target-entity link).
 *
 * @internal Not exported from `hooks/index.ts`.
 */
export function useRelationMutationBase<
  TRelation extends EntityItemToOneRelation | EntityItemToManyRelation,
  TInput,
>({ relation, buildRequest, mutationOptions }: RelationMutationBaseParams<TRelation, TInput>) {
  const { apiFetch } = useNavigatorData();
  const queryClient = useQueryClient();

  const { onSuccess, onSettled, ...restMutationOptions } = mutationOptions ?? {};

  return useMutation<void, Error, TInput>({
    mutationFn: async (input) => {
      // Build op-specific request (PUT / POST / DELETE with text/uri-list body).
      const baseReq = buildRequest(input);

      // To-one relations (one-to-one, many-to-one) are their own conditional-request resource,
      // so the precondition comes from the relation resource ITSELF (its `text/uri-list`
      // representation) — never from relation.source.etag (the source item's) or the linked item's
      // ETag, which version other resources. It is taken from the read hook's data as it is, however
      // stale: that is what the user was shown, so a concurrent change answers 412. Only when nothing
      // has read the relation is the resource fetched.
      //
      // To-many relations (one-to-many, many-to-many) are not conditional-request resources,
      // so add/clear on them is correctly unconditional.
      const req =
        relation instanceof EntityItemToOneRelation
          ? withToOneRelationPrecondition(
              baseReq,
              queryClient.getQueryData<ToOneRelationValue>(
                queryKeys.toOneRelation.byUrl(relation.name, relation.link.href),
              )?.resource ?? (await queryClient.fetchQuery(relation.resourceQuery(apiFetch))),
            )
          : baseReq;

      // Execute mutation — 204 No Content.
      await fetchVoid(apiFetch, req);
    },
    onSuccess: async (_, input, onMutateResult, context) => {
      // Compose caller's onSuccess LAST.
      await onSuccess?.(_, input, onMutateResult, context);
    },
    onSettled: async (_, error, input, context, mutation) => {
      // Invalidate the relation read key so the read hook refetches after mutation.
      // Runs on BOTH success and error so stale caches are always busted.
      // relation.name is always available — no profile lookup needed.
      //
      // to-many uses the forRelationName prefix (all cached pages), not byUrl for
      // just the base link: once a caller has paged past page 1 (useAddToManyRelation)
      // or is about to reset back to page 1 (useClearRelation), the currently-viewed
      // page's cache key is a different URL than relation.link.href, so a byUrl-only
      // invalidation would silently miss it — same rationale as useUnlinkRelation /
      // useDeleteRelationItem, which already invalidate this way for to-many.
      const readKey =
        relation instanceof EntityItemToOneRelation
          ? queryKeys.toOneRelation.byUrl(relation.name, relation.link.href)
          : queryKeys.toManyRelation.forRelationName(relation.name);
      await queryClient.invalidateQueries({ queryKey: readKey });

      // Invalidate the source item's entityItem cache entry unconditionally.
      // Relation set/add/clear may bump the source item's ETag — a lazy refetch keeps
      // the cached ETag valid and avoids a 412 on the next entity-item operation.
      // relation.source.profileEntity and relation.source.selfLink.href are always available.
      await queryClient.invalidateQueries({
        queryKey: queryKeys.entityItem.byUrl(
          relation.source.profileEntity,
          relation.source.selfLink.href,
        ),
      });

      // Compose caller's onSettled LAST.
      await onSettled?.(_, error, input, context, mutation);
    },
    ...restMutationOptions,
  });
}
