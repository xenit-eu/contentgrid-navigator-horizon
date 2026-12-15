import type { ReactNode } from "react";
import { EntityItemReference } from "@contentgrid/features/entity-item";
import type { EntityItem } from "@contentgrid/navigator-data";
import {
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@contentgrid/ui";
import { NavigationLink, useViewNavigation } from "../navigation";
import { BREADCRUMB_TITLE_MAX_CHAR_LENGTH } from "./collection-breadcrumb";

/**
 * One item, shown as its title: the current page when it is last, a link to the item when crumbs
 * follow it (`children`). A click on that link calls `onNavigate`, by default `openItem`. A long
 * title is truncated, with the full title on hover. Draws nothing until the item has loaded — but
 * it still counts as a following crumb, so the collection before it stays a link while the item
 * loads or after it failed.
 */
export function ItemBreadcrumb({
  entityItem,
  onNavigate,
  children,
}: Readonly<{
  entityItem: EntityItem | undefined;
  onNavigate?: () => void;
  children?: ReactNode;
}>) {
  const navigation = useViewNavigation();
  if (!entityItem) return null;

  const title = (
    <EntityItemReference
      item={entityItem}
      titleOnly
      titleMaxCharLength={BREADCRUMB_TITLE_MAX_CHAR_LENGTH}
    />
  );
  const entityName = entityItem.profileEntity.name;

  return (
    <>
      <BreadcrumbSeparator />
      <BreadcrumbItem>
        {children ? (
          <BreadcrumbLink asChild>
            <NavigationLink
              href={navigation.hrefFor?.item(entityName, entityItem.id)}
              onNavigate={onNavigate ?? (() => navigation.openItem(entityName, entityItem.id))}
            >
              {title}
            </NavigationLink>
          </BreadcrumbLink>
        ) : (
          <BreadcrumbPage>{title}</BreadcrumbPage>
        )}
      </BreadcrumbItem>
      {children}
    </>
  );
}
