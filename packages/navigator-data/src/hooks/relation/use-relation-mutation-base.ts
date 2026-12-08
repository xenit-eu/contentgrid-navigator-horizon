import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { UseMutationOptions } from "@tanstack/react-query";
import type { EntityItemToManyRelation } from "../../accessors/entity-item-to-many-relation";
import type { EntityItemToOneRelation } from "../../accessors/entity-item-to-one-relation";
import { fetchVoid } from "../../api/hal-client";
import { queryKeys } from "../../query-keys";
import { useNavigatorData } from "../context";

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
 * - The precondition, from `relation.withPrecondition`: on a to-one relation `If-Match` with the
 *   relation's own ETag, or `If-None-Match: *` when setting an empty slot; on a to-many relation
 *   none (not a conditional-request resource)
 * - `fetchVoid` for the mutation (all three ops return 204)
 * - `onSettled` → invalidation of `relation.invalidationKey` (the relation's reads) and of the
 *   source item
 * - Composition of caller `onSuccess` / `onSettled` LAST
 *
 * Both relation classes have `withPrecondition` and `invalidationKey`, so nothing here branches on
 * cardinality.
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
      // Build op-specific request (PUT / POST / DELETE with text/uri-list body), made
      // conditional by the relation itself — see withPrecondition on each relation class.
      const req = await relation.withPrecondition(buildRequest(input), queryClient, apiFetch);

      // Execute mutation — 204 No Content.
      await fetchVoid(apiFetch, req);
    },
    onSuccess: async (_, input, onMutateResult, context) => {
      // Compose caller's onSuccess LAST.
      await onSuccess?.(_, input, onMutateResult, context);
    },
    onSettled: async (_, error, input, context, mutation) => {
      // Invalidate the relation's reads so the read hook refetches after mutation. Runs on BOTH
      // success and error so stale caches are always busted. On a to-one relation that is its read
      // key; on a to-many relation every cached page (see invalidationKey on each class).
      await queryClient.invalidateQueries({ queryKey: relation.invalidationKey });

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
