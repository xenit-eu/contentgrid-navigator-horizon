import type { ProfileEntity } from "@contentgrid/navigator-data";
import { BreadcrumbItem, BreadcrumbPage, BreadcrumbSeparator } from "@contentgrid/ui";
import { CollectionBreadcrumb } from "./collection-breadcrumb";
import { HomeBreadcrumb } from "./home-breadcrumb";

/** The create page's trail: Home › collection › New <entity>. */
export function EntityItemCreateBreadcrumbs({
  profileEntity,
}: Readonly<{ profileEntity: ProfileEntity | undefined }>) {
  return (
    <HomeBreadcrumb>
      <CollectionBreadcrumb profileEntity={profileEntity}>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>New {profileEntity?.title}</BreadcrumbPage>
        </BreadcrumbItem>
      </CollectionBreadcrumb>
    </HomeBreadcrumb>
  );
}
