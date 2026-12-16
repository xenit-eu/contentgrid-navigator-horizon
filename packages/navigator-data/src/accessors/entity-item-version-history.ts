import { infiniteQueryOptions } from "@tanstack/react-query";
import { HalSlice } from "@contentgrid/hal";
import type { TypedFetch } from "../api/client";
import { cgRels } from "../api/contentgrid-rels";
import { fetchHalSlice } from "../api/hal-client";
import { queryKeys } from "../query-keys";

/**
 * The revision metadata the server generates for one version of a versioned entity item: on each
 * entry of its version history and, grouped under `revision`, on the historical item itself.
 */
export interface EntityItemRevision {
  /** 1 for the first version, counting up with every change. */
  readonly revisionNumber: number;
  /** What the change was, as the server words it (e.g. "Baseline", "Metadata updated"). */
  readonly label: string;
  /** When this version was made; `null` when the server sent no readable date. */
  readonly createdAt: Date | null;
}

/** One entry of a version history: the revision and the link to the historical item. */
export interface EntityItemVersion extends EntityItemRevision {
  /** The historical item's own `self` link; never built from the revision number. */
  readonly href: string;
}

/** Revision metadata as the server sends it. */
interface RevisionShape {
  readonly revisionNumber?: unknown;
  readonly label?: unknown;
  readonly createdAt?: unknown;
}

/**
 * Reads revision metadata from the server's shape, or `null` when it has no revision number.
 * Shared by the history entries and the historical item's `revision` object.
 */
export function parseRevision(data: unknown): EntityItemRevision | null {
  if (data === null || typeof data !== "object") return null;
  const { revisionNumber, label, createdAt } = data as RevisionShape;
  if (typeof revisionNumber !== "number") return null;
  let date: Date | null = null;
  if (typeof createdAt === "string") {
    const parsed = new Date(createdAt);
    date = Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return {
    revisionNumber,
    label: typeof label === "string" ? label : "",
    createdAt: date,
  };
}

/**
 * One page of an entity item's version history: the resource its `cg:version-history` link
 * points at. Embeds one `cg:version` entry per version the user may read, newest first, and says
 * which of them is the item's current state through its `cg:current-version` link (on every page,
 * so the current version is never guessed from the highest number shown).
 */
export class EntityItemVersionHistory {
  /**
   * Infinite query options over the history starting at the item's `cg:version-history` href,
   * following each page's `next` link.
   *
   * @param currentVersionHref - The item's own `cg:current-version` href (or its ETag when it has
   *   none). It is part of the key, so an update — which makes a new version and moves that link —
   *   loads the history again without any invalidation.
   */
  public static infiniteQuery(
    apiFetch: TypedFetch,
    historyHref: string,
    currentVersionHref: string,
  ) {
    return infiniteQueryOptions({
      queryKey: queryKeys.entityItemVersionHistory.byUrl(historyHref, currentVersionHref),
      queryFn: async ({ pageParam }) => {
        const url = pageParam ?? historyHref;
        const slice = await fetchHalSlice(apiFetch, new Request(url));
        return new EntityItemVersionHistory(slice);
      },
      getNextPageParam: (lastPage) => lastPage.nextHref ?? undefined,
      initialPageParam: undefined as string | undefined,
      staleTime: 30 * 1000,
    });
  }

  public constructor(public readonly halSlice: HalSlice<unknown>) {}

  /** The versions on this page, newest first, as the server orders them. */
  public get versions(): readonly EntityItemVersion[] {
    return this.halSlice.findItems(cgRels.version).flatMap((entry) => {
      const revision = parseRevision(entry.data);
      const href = safeSelfHref(entry);
      if (revision === null || href === undefined) return [];
      return [{ ...revision, href }];
    });
  }

  /** The href of the version that is the item's current state, or `null` when none is readable. */
  public get currentVersionHref(): string | null {
    return this.halSlice.links.findLink(cgRels["current-version"])?.href ?? null;
  }

  /** The next (older) page of the history, or `null` on the last page. */
  public get nextHref(): string | null {
    return this.halSlice.next?.href ?? null;
  }

  /** The number of versions across all pages, when the server says so. */
  public get totalCount(): number | undefined {
    const page = (this.halSlice.data as { page?: { total_items_exact?: number } }).page;
    return page?.total_items_exact;
  }
}

/** The entry's `self` href, or `undefined` when it has none (`HalObject.self` throws then). */
function safeSelfHref(entry: { readonly self: { readonly href: string } }): string | undefined {
  try {
    return entry.self.href;
  } catch {
    return undefined;
  }
}
