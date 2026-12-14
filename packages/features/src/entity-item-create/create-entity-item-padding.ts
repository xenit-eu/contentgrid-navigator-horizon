import type { ProfileEntity } from "@contentgrid/navigator-data";

/**
 * Whether the create page keeps its standard padding. A create form with a file field gets none:
 * its file preview runs to the page edge and the form pads its own column.
 */
export function createEntityItemPadding(profileEntity: ProfileEntity | undefined): boolean {
  const createTemplate = profileEntity?.createTemplate;
  if (!createTemplate) return true;
  const hasFileField = createTemplate.userDefinedProperties.some((property) => property.isContent);
  return !hasFileField;
}
