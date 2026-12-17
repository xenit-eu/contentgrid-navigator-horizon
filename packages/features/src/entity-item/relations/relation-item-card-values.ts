import {
  AttributeKind,
  type EntityItem,
  type EntityItemAttribute,
} from "@contentgrid/navigator-data";
import { type ColumnVisibilityConfig, buildColumns } from "../../preferences";

/** The most key values a linked-item card shows besides its title. */
export const RELATION_CARD_MAX_VALUES = 3;

function isEmpty(attr: EntityItemAttribute): boolean {
  switch (attr.value.kind) {
    case AttributeKind.PLAIN: {
      const { value } = attr.value;
      return value === null || value === "" || (Array.isArray(value) && value.length === 0);
    }
    case AttributeKind.CONTENT:
      return attr.value.metadata === null;
    default:
      return true;
  }
}

/**
 * The key values a linked-item card shows under its title: the item's collection-table columns
 * (`buildColumns(item.profileEntity, visibility)`, so the card follows the table's columns and
 * their order, whatever that is), minus the id column, the attribute the title shows
 * (`titleAttributeName`) and empty values; at most {@link RELATION_CARD_MAX_VALUES} are returned.
 */
export function selectRelationCardValues(
  item: EntityItem,
  visibility: ColumnVisibilityConfig,
  titleAttributeName: string | undefined,
): EntityItemAttribute[] {
  const values: EntityItemAttribute[] = [];
  for (const { key } of buildColumns(item.profileEntity, visibility)) {
    if (key === "id" || key === titleAttributeName) continue;
    const attr = item.findAttribute(key);
    if (attr && !isEmpty(attr)) values.push(attr);
    if (values.length === RELATION_CARD_MAX_VALUES) break;
  }
  return values;
}
