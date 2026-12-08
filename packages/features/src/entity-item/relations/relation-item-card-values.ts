import {
  AttributeKind,
  type EntityItem,
  type EntityItemAttribute,
} from "@contentgrid/navigator-data";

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
 * The key values a linked-item card shows under its title: the attributes the item's entity shows
 * as columns (`isVisible`, from its display preferences), in the order of the collection table
 * (the entity's own attributes, then its audit attributes). The id column, the attribute the title
 * shows (`titleAttributeName`) and empty values are skipped; at most
 * {@link RELATION_CARD_MAX_VALUES} are returned.
 */
export function selectRelationCardValues(
  item: EntityItem,
  isVisible: (columnName: string) => boolean,
  titleAttributeName: string | undefined,
): EntityItemAttribute[] {
  const { userDefinedAttributes, auditAttributes } = item.profileEntity;
  const values: EntityItemAttribute[] = [];
  for (const { name } of [...userDefinedAttributes, ...auditAttributes]) {
    if (name === titleAttributeName || !isVisible(name)) continue;
    const attr = item.findAttribute(name);
    if (attr && !isEmpty(attr)) values.push(attr);
    if (values.length === RELATION_CARD_MAX_VALUES) break;
  }
  return values;
}
