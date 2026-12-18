import { PAGE_GUTTER_X } from "@contentgrid/features/layout";

/** How much of the standard page padding a page's content gets. */
export type PagePadding = boolean | "vertical" | "bottom";

/** The class names for a page's content padding; see `PageLayoutProps.padded`. */
export function pagePaddingClass(padding: PagePadding): string | undefined {
  switch (padding) {
    case true:
      return `${PAGE_GUTTER_X} py-6`;
    case "vertical":
      return "py-6";
    case "bottom":
      return "pb-6";
    case false:
      return undefined;
  }
}
