import type { EntityItem, ProfileEntity } from "@contentgrid/navigator-data";
import { BreadcrumbItem, BreadcrumbPage, BreadcrumbSeparator } from "@contentgrid/ui";
import { CollectionBreadcrumb } from "./collection-breadcrumb";
import { HomeBreadcrumb } from "./home-breadcrumb";
import { ItemBreadcrumb } from "./item-breadcrumb";

/** The knowledge graph's trail: Home › collection › item › Graph. */
export function EntityGraphBreadcrumbs({
  profileEntity,
  entityItem,
}: Readonly<{
  profileEntity: ProfileEntity | undefined;
  entityItem: EntityItem | undefined;
}>) {
  return (
    <HomeBreadcrumb>
      <CollectionBreadcrumb profileEntity={profileEntity}>
        <ItemBreadcrumb entityItem={entityItem}>
          {entityItem && (
            <>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Graph</BreadcrumbPage>
              </BreadcrumbItem>
            </>
          )}
        </ItemBreadcrumb>
      </CollectionBreadcrumb>
    </HomeBreadcrumb>
  );
}
