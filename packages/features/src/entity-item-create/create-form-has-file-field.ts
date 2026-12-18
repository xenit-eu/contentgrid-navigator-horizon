import type { ProfileEntity } from "@contentgrid/navigator-data";

/**
 * Whether the entity's create form has a file field. Such a create page has no standard padding:
 * its file preview runs to the page edge, and the header and form column pad themselves.
 */
export function createFormHasFileField(profileEntity: ProfileEntity | undefined): boolean {
  // Must agree with the container, which shows the preview for fields of kind "file".
  // It does: resolveHalFormsFields turns exactly the isContent properties into "file" fields.
  return (
    profileEntity?.createTemplate?.userDefinedProperties.some((property) => property.isContent) ??
    false
  );
}
