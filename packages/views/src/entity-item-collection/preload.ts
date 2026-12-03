import { ensureProfileEntity } from "@contentgrid/navigator-data";
import type { AppRouterContext } from "../shells/router-shell";

/** For the list route's loader: caches the view's profile before mount; never rejects. */
export async function preloadEntityItemCollection(
  ctx: AppRouterContext,
  entityName: string,
): Promise<void> {
  const { apiFetch, profileUrl, queryClient } = ctx;
  if (!apiFetch || !profileUrl) {
    return;
  }
  try {
    await ensureProfileEntity(queryClient, apiFetch, profileUrl, { name: entityName });
  } catch {
    // A rejection would prevent the route from mounting, the view shows the error instead.
  }
}
