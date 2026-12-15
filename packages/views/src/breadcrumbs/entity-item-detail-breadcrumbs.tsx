import type { EntityItem, ProfileEntity } from "@contentgrid/navigator-data";
import { BreadcrumbItem, BreadcrumbPage, BreadcrumbSeparator } from "@contentgrid/ui";
import { CollectionBreadcrumb } from "./collection-breadcrumb";
import { HomeBreadcrumb } from "./home-breadcrumb";
import { ItemBreadcrumb } from "./item-breadcrumb";

/**
 * The item page's trail: Home › collection › item. While the item is edited an "Edit" crumb
 * follows it, and the item crumb becomes a link whose click calls `onCancelEdit`.
 */
export function EntityItemDetailBreadcrumbs({
  profileEntity,
  entityItem,
  isEditing = false,
  onCancelEdit,
}: Readonly<{
  profileEntity: ProfileEntity | undefined;
  entityItem: EntityItem | undefined;
  isEditing?: boolean;
  onCancelEdit?: () => void;
}>) {
  return (
    <HomeBreadcrumb>
      <CollectionBreadcrumb profileEntity={profileEntity}>
        <ItemBreadcrumb entityItem={entityItem} onNavigate={onCancelEdit}>
          {isEditing && entityItem && (
            <>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Edit</BreadcrumbPage>
              </BreadcrumbItem>
            </>
          )}
        </ItemBreadcrumb>
      </CollectionBreadcrumb>
    </HomeBreadcrumb>
  );
}
