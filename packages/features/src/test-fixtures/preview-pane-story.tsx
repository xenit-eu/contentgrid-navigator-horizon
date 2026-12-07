import { type ReactNode, useEffect, useState } from "react";
import { QueryClient, QueryClientProvider, useIsFetching } from "@tanstack/react-query";
import { NavigatorDataProvider, type TypedFetch } from "@contentgrid/navigator-data";
import {
  PREVIEW_PROFILE_URL,
  type PreviewPaneFixtureOptions,
  createPreviewPaneFetch,
} from "./preview-pane";

/**
 * Whether the stories' requests have all finished and stayed so for a moment. A request starts
 * only once the one before it is answered (profiles, then the item, then its relations), so
 * "nothing is fetching" alone can be true between two of them.
 */
export function useSettled(delayMs = 300) {
  const fetching = useIsFetching();
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (fetching > 0) {
      setSettled(false);
      return;
    }
    const timer = setTimeout(() => setSettled(true), delayMs);
    return () => clearTimeout(timer);
  }, [fetching, delayMs]);
  return settled;
}

/** The sample backend from `createPreviewPaneFetch`, behind a fresh query client. */
export function PreviewPaneProviders({
  options,
  children,
}: Readonly<{ options?: PreviewPaneFixtureOptions; children: ReactNode }>) {
  const [queryClient] = useState(() => new QueryClient());
  const [apiFetch] = useState(() => createPreviewPaneFetch(options) as unknown as TypedFetch);
  const [contentFetch] = useState(() =>
    Object.assign(createPreviewPaneFetch(options) as unknown as TypedFetch, {
      withUploadProgress: () => apiFetch,
    }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <NavigatorDataProvider
        apiFetch={apiFetch}
        contentFetch={contentFetch}
        profileUrl={PREVIEW_PROFILE_URL}
      >
        {children}
      </NavigatorDataProvider>
    </QueryClientProvider>
  );
}
