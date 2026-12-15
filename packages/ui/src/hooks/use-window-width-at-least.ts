import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}

/**
 * Whether the browser window is at least `minWidth` px wide, like a `min-width` media query.
 * Updates as the window is resized. Unlike `useContainerWidthAtLeast`, the window's width does not
 * depend on a sidebar or a split pane.
 */
export function useWindowWidthAtLeast(minWidth: number): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.innerWidth >= minWidth,
    () => false,
  );
}
