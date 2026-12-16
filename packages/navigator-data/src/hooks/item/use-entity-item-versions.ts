import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { EntityItem } from "../../accessors/entity-item";
import { EntityItemVersionHistory } from "../../accessors/entity-item-version-history";
import { fetchHal } from "../../api/hal-client";
import { queryKeys } from "../../query-keys";
import type { EntityItemShape } from "../../shapes";
import { useNavigatorData } from "../context";

/**
 * The version history of an entity item, newest first: the pages of its `cg:version-history`
 * link, each further page from the previous page's `next` link (`fetchNextPage`/`hasNextPage`).
 *
 * Disabled when the item has no `cg:version-history` link (its entity keeps no versions) or is
 * itself a historical version. The key holds the item's `cg:current-version` href (its ETag when
 * it has none), so after an update — which makes a new version — the refetched item asks for the
 * history again and the new version shows up without any invalidation.
 */
export function useEntityItemVersionHistory(entityItem: EntityItem | undefined) {
  const { apiFetch } = useNavigatorData();
  const historyHref = entityItem?.isHistoricalVersion
    ? undefined
    : entityItem?.versionHistoryLink?.href;
  const currentVersion = entityItem?.currentVersionLink?.href ?? entityItem?.etag ?? "";

  return useInfiniteQuery({
    ...EntityItemVersionHistory.infiniteQuery(apiFetch, historyHref ?? "", currentVersion),
    enabled: historyHref !== undefined,
  });
}

/**
 * One historical version of an entity item, by the `self` href of its version history entry,
 * of `entityItem` as a read-only `EntityItem` (`EntityItem.fromRevision`) whose `cg:content` links point at the
 * files of that version. Disabled while `entityItem` or `versionHref` is `undefined`.
 *
 * A version never changes once it exists, so it never goes stale.
 */
export function useEntityItemVersion(
  entityItem: EntityItem | undefined,
  versionHref: string | undefined,
) {
  const { apiFetch } = useNavigatorData();
  const profileEntity = entityItem?.profileEntity;

  return useQuery({
    queryKey: queryKeys.entityItemVersion.byUrl(profileEntity?.name ?? "", versionHref ?? ""),
    queryFn: async () => {
      const { object } = await fetchHal<EntityItemShape>(apiFetch, new Request(versionHref!));
      return EntityItem.fromRevision(object, profileEntity!);
    },
    enabled: versionHref !== undefined && profileEntity !== undefined,
    staleTime: Infinity,
  });
}
