import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { UseMutationOptions } from "@tanstack/react-query";
import type { EntityItem } from "../../accessors/entity-item";
import { addIfMatchHeader, fetchVoid } from "../../api/hal-client";
import { queryKeys } from "../../query-keys";
import { useNavigatorData } from "../context";

export interface UseUnarchiveEntityItemOptions {
  readonly mutationOptions?: Omit<UseMutationOptions<void, Error, void>, "mutationFn">;
}

/**
 * Mutation hook that unarchives an archived entity item (`entityItem.canUnarchive`): a PUT built by
 * `unarchiveEntityItemRequest()` (`archived: false`, retention period cleared), conditional on the
 * item's ETag. 412 and every other failure surface to the caller; nothing is retried.
 *
 * On success, like `useUpdateEntityItem`, it invalidates the item (re-fetched with its new values
 * and ETag before the mutation settles) and the entity's collections, then calls the caller's
 * `onSuccess`.
 */
export function useUnarchiveEntityItem(
  entityItem: EntityItem,
  options?: UseUnarchiveEntityItemOptions,
) {
  const { apiFetch } = useNavigatorData();
  const queryClient = useQueryClient();
  const { profileEntity } = entityItem;
  const { onSuccess, ...restMutationOptions } = options?.mutationOptions ?? {};

  return useMutation({
    mutationFn: async () => {
      const req = addIfMatchHeader(entityItem.unarchiveEntityItemRequest(), entityItem.etag);
      await fetchVoid(apiFetch, req);
    },
    onSuccess: async (data, variables, onMutateResult, context) => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.entityItem.byUrl(profileEntity, entityItem.selfLink.href),
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.entityItemCollection.forEntity(profileEntity),
      });
      await onSuccess?.(data, variables, onMutateResult, context);
    },
    ...restMutationOptions,
  });
}
