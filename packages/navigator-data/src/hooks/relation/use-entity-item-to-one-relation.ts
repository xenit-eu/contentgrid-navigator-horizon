import { useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import {
  EntityItemToOneRelation,
  type ToOneRelationValue,
} from "../../accessors/entity-item-to-one-relation";
import type { QueryOptionsOverride } from "../../utils/query-options-override";
import { useNavigatorData } from "../context";
import { useProfileEntities } from "../profile/use-profile-entity";

export interface UseEntityItemToOneRelationOptions {
  readonly queryOptionsOverride?: Readonly<QueryOptionsOverride<ToOneRelationValue, Error>>;
}

/**
 * Reads a to-one relation: its relation resource (linked URI and the relation's own ETag) together
 * with the linked entity item, as a {@link ToOneRelationValue}. Set/clear mutations take their
 * precondition from this data, so they are conditional on what this hook showed.
 *
 * The query is disabled until the target entity's profile has been resolved from
 * the loaded profile list. While the target profile is unavailable, a stable
 * placeholder query key is used so TanStack Query does not throw.
 *
 * - empty slot: `resource.targetUri === null`, `target === null`;
 * - linked: `target` is the linked item;
 * - linked, but the linked item is not readable (404): `resource.targetUri` set, `target === null`.
 *
 * @param relation - The to-one relation instance from `entityItem.getToOneRelation(name)`
 * @param options  - Optional TanStack Query overrides
 *
 * @example
 * ```typescript
 * const rel = item.getToOneRelation("supplier");
 * const { data } = useEntityItemToOneRelation(rel!);
 * if (data?.target) {
 *   console.log(data.target.id);
 * }
 * ```
 */
export function useEntityItemToOneRelation(
  relation: EntityItemToOneRelation,
  options?: UseEntityItemToOneRelationOptions,
): UseQueryResult<ToOneRelationValue, Error> {
  const { apiFetch } = useNavigatorData();

  // Always call useProfileEntities — Rules of Hooks require it unconditionally.
  // Results are cached so there is no extra network cost when called repeatedly.
  const profileResults = useProfileEntities();

  const targetProfile = relation.profileRelation.getTargetProfile(
    profileResults.flatMap((r) => r.data ?? []),
  );

  return useQuery({
    // When targetProfile is undefined (not yet resolved), use a stable placeholder
    // queryKey + a queryFn that never runs, and disable the query via `enabled: false`.
    // This mirrors the pattern in use-profile-entity.ts for unresolved entity links.
    ...(targetProfile
      ? relation.fetchQuery(apiFetch, targetProfile)
      : {
          queryKey: ["ToOneRelation", relation.name, null] as const,
          queryFn: (): Promise<ToOneRelationValue> =>
            Promise.reject(new Error("target profile not resolved")),
        }),
    enabled: !!targetProfile,
    ...options?.queryOptionsOverride,
  });
}
