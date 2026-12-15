import type { ReactNode } from "react";
import { ErrorPage, LoadingPage, NotAvailablePage } from "@contentgrid/features/app-info-pages";
import {
  type ProfileEntity,
  ensureProfileEntity,
  useProfileEntity,
} from "@contentgrid/navigator-data";
import type { AppRouterContext } from "../router-shell";

// ---------------------------------------------------------------------------
// Route loader — shared by both apps' $entity.tsx route files.
// ---------------------------------------------------------------------------

export async function ensureEntityProfileLoaded(
  context: AppRouterContext,
  entityName: string,
): Promise<{ profileEntity?: ProfileEntity | null }> {
  const { queryClient, apiFetch, profileUrl } = context;
  // apiFetch/profileUrl are null until the router-context bridge in main.tsx
  // fires (auth-gated) — skip prefetching until then and let
  // EntityProfileGate's own useProfileEntity() fetch normally. A prefetch
  // failure here is swallowed the same way: an uncaught beforeLoad rejection
  // would block EntityProfileGate's component from mounting at all, skipping
  // its own LoadingPage/ErrorPage handling entirely.
  if (!apiFetch || !profileUrl) return {};
  try {
    const profileEntity = await ensureProfileEntity(queryClient, apiFetch, profileUrl, {
      name: entityName,
    });
    return { profileEntity };
  } catch {
    return {};
  }
}

/**
 * Gate for the /$entity and settings /~configuration/$entity subtrees: resolves the entity's
 * profile once and gates the pages below it, so an unknown entity name shows one consistent
 * not-available page instead of each page independently loading and silently rendering blank.
 * Takes plain props; each app's `EntityGateRoute` (in its `$entity` route files) wires it to the
 * router and to `useViewNavigation()`, and chooses where its back button goes.
 */
export function EntityProfileGate({
  entityName,
  backLabel,
  onBack,
  children,
}: Readonly<{
  entityName: string;
  /** The unknown-entity page's button label, e.g. "Back to home". */
  backLabel: string;
  /** Called by that button; the route decides where it goes. */
  onBack: () => void;
  children: ReactNode;
}>) {
  const {
    data: profile,
    isPending,
    isError,
    refetch,
  } = useProfileEntity({
    name: entityName,
  });

  if (isPending) {
    return <LoadingPage />;
  }

  // A fetch failure (network/server error) is distinct from "not found" —
  // the former can be tried again, the latter is a dead end pointing the user back.
  if (isError) {
    return <ErrorPage onRetry={() => void refetch()} />;
  }

  if (!profile) {
    return <NotAvailablePage name={entityName} backLabel={backLabel} onBack={onBack} />;
  }

  return children;
}
