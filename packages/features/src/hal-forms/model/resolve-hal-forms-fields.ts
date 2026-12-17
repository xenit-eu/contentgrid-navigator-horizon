import type {
  CreateFormRelationToManyProperty,
  CreateFormRelationToOneProperty,
  FormAttributeProperty,
  HalFormsProperty,
  ProfileEntity,
  SearchHalFormTemplateProperty,
  UpdateHalFormTemplate,
} from "@contentgrid/navigator-data";
import {
  CreateHalFormTemplate,
  ProfileAttributeSearchType,
  SearchHalFormTemplate,
} from "@contentgrid/navigator-data";
import type { EnumOption } from "@contentgrid/ui";
import { formatFieldName } from "../../format-field-name";
import { directionLabel, generateSearchFormLayout } from "./generate-search-form-layout";
import type { HalFormsField } from "./hal-forms-field";
import type { FieldRow, FieldSection, LayoutSchema } from "./layout-schema";

export interface ResolvedHalFormsFields {
  readonly fields: readonly HalFormsField[];
  readonly layout: LayoutSchema;
}

/**
 * Pure bridge: `CreateHalFormTemplate | UpdateHalFormTemplate | SearchHalFormTemplate` ->
 * `HalFormsField[]` + a `LayoutSchema`, for `render/hal-forms-container.tsx` (ADR-004). One
 * per-property `kind` mapping shared by the create and update forms and a search template (see
 * `research.md`'s parity decision).
 *
 * The layout is always the default, one field per row in template order (FR-009) unless noted:
 * - a create template: the "Attributes", "Relations" and "Content" (file fields) sections, each
 *   left out when it has no fields (`createFormSections`);
 * - an update template: one untitled section;
 * - a search template: `generateSearchFormLayout`'s generated default, pairing `~before`/`~after`
 *   range variants (FR-018/FR-021).
 *
 * `autocompleteFieldNames` (FR-017) opts a field into the `autocomplete` kind instead of the
 * plain `text` kind its wire type would otherwise produce. There is no schema-level signal
 * (e.g. a `blueprint:attribute` constraint) marking a property as autocomplete-eligible today —
 * this is the caller-supplied opt-in `data-model.md` reserves for that until one exists. Has no
 * effect on a field that isn't `text` in the first place (e.g. it never turns an `enum` or
 * `number` field into an autocomplete one).
 */
export function resolveHalFormsFields(
  template: CreateHalFormTemplate | UpdateHalFormTemplate | SearchHalFormTemplate,
  autocompleteFieldNames?: readonly string[],
): ResolvedHalFormsFields {
  const isSearchTemplate = template instanceof SearchHalFormTemplate;
  const resolvedFields: HalFormsField[] = isSearchTemplate
    ? resolveSearchFields(template)
    : resolveEntityFormFields(template);
  const fields = applyAutocompleteOverride(resolvedFields, autocompleteFieldNames);

  let layout: LayoutSchema;
  if (isSearchTemplate) layout = generateSearchFormLayout(template, fields);
  else if (template instanceof CreateHalFormTemplate)
    layout = { sections: createFormSections(template, fields) };
  else layout = { sections: [{ rows: oneFieldPerRow(fields) }] };

  return { fields, layout };
}

function applyAutocompleteOverride(
  fields: readonly HalFormsField[],
  autocompleteFieldNames: readonly string[] | undefined,
): HalFormsField[] {
  if (!autocompleteFieldNames || autocompleteFieldNames.length === 0) return [...fields];

  const opted = new Set(autocompleteFieldNames);
  return fields.map((field) => {
    if (field.kind !== "text" || !opted.has(field.name)) return field;
    return {
      name: field.name,
      label: field.label,
      required: field.required,
      readOnly: field.readOnly,
      description: field.description,
      property: field.property,
      kind: "autocomplete",
      multiValue: false,
    };
  });
}

function oneFieldPerRow(fields: readonly HalFormsField[]): FieldRow[] {
  return fields.map((field) => ({ fieldNames: [field.name] }));
}

/**
 * A create form's sections: the attributes, then the relations, then the file fields, each in
 * template order. A section without fields is left out.
 */
function createFormSections(
  template: CreateHalFormTemplate,
  fields: readonly HalFormsField[],
): FieldSection[] {
  const attributeFields = fields.filter(
    (field) => field.kind !== "relation" && field.kind !== "file",
  );
  const relationFields = fields.filter((field) => field.kind === "relation");
  const fileFields = fields.filter((field) => field.kind === "file");

  const sections: FieldSection[] = [
    { title: "Attributes", rows: oneFieldPerRow(attributeFields) },
    {
      title: "Relations",
      rows: oneFieldPerRow(relationFields),
      footnote: `Relations chosen here are linked when the ${template.profileEntity.title.toLowerCase()} is created.`,
    },
    { title: "Content", rows: oneFieldPerRow(fileFields) },
  ];
  return sections.filter((section) => section.rows.length > 0);
}

/** A create template's attributes and relations — or an update template's attributes, the only
 * properties it has — in the template's own property order. */
function resolveEntityFormFields(
  template: CreateHalFormTemplate | UpdateHalFormTemplate,
): HalFormsField[] {
  const relationProperties =
    template instanceof CreateHalFormTemplate ? template.relationProperties : [];
  const fieldsByName = new Map<string, HalFormsField>([
    ...template.userDefinedProperties.map(
      (prop) => [prop.property.name, attributeHalFormsField(prop)] as const,
    ),
    ...relationProperties.map((prop) => [prop.property.name, relationHalFormsField(prop)] as const),
  ]);
  return template.template.properties.flatMap((property) => fieldsByName.get(property.name) ?? []);
}

function relationHalFormsField(
  prop: CreateFormRelationToOneProperty | CreateFormRelationToManyProperty,
): HalFormsField {
  const { property, profileRelation, isRequired } = prop;
  return {
    kind: "relation",
    name: property.name,
    label: property.prompt ?? profileRelation?.title ?? formatFieldName(property.name),
    required: isRequired,
    readOnly: property.readOnly,
    description: profileRelation?.description || undefined,
    property,
    toMany: property.multiValue,
  };
}

/** Fields every kind mapping needs, before the `kind`-specific branch decides the rest. */
interface FieldMappingInput {
  readonly name: string;
  readonly label: string;
  readonly required: boolean;
  readonly readOnly: boolean;
  readonly description: string | undefined;
  readonly property: HalFormsProperty;
}

function attributeHalFormsField(prop: FormAttributeProperty): HalFormsField {
  const { property, profileAttribute, isRequired, isContent } = prop;
  const base: FieldMappingInput = {
    name: property.name,
    label: property.prompt ?? profileAttribute?.title ?? formatFieldName(property.name),
    required: isRequired,
    readOnly: property.readOnly,
    description: profileAttribute?.description || undefined,
    property,
  };

  if (isContent) {
    return { ...base, kind: "file", multiple: property.multiValue };
  }

  return mapToHalFormsField(base, property);
}

/**
 * Search-property counterpart of `attributeHalFormsField`. A search property is never content
 * (content attributes aren't searchable), so a non-string-searchable one always goes through the
 * shared `mapToHalFormsField` switch, same as a non-content create property does.
 *
 * A prefix-match or full-text property, though, always resolves to the `autocomplete` kind
 * (FR-017) — every such property in the existing `filter-sidebar.tsx`/`TypeaheadTextFilter`
 * mechanism this is meant to reach parity with (FR-023) already gets suggest-as-you-type
 * behavior, so this isn't an opt-in the way it is for a create-form field (see
 * `applyAutocompleteOverride`) — it's the direct analog of what the property already does
 * today. `searchContext` carries everything `useTypeahead` needs — the caller (e.g.
 * `entity-item-collection-browser.tsx`) reads it off the field rather than re-deriving the same
 * `SearchHalFormTemplateProperty`/`ProfileEntity` lookup itself; that caller still owns the
 * actual `useTypeahead` call (see `HalFormsFieldRenderer`'s doc comment for why this render layer
 * never fetches anything itself).
 *
 * Every search field is labelled by its `property.prompt`, which the server already words per
 * variant — a range bound's prompt names its attribute and direction (e.g. "Datetime: After",
 * "Friends: Age: Min"). Only a property without a prompt falls back to the attribute name, with
 * the direction word appended for a range bound so its two bounds stay distinguishable. No field of
 * a range attribute (`isInRangeGroup`) carries the attribute's description itself — it is shown
 * once, on the range row `generate-search-form-layout.ts` builds (`rangeAttributeRows`).
 *
 * Search-only filtering happens in `resolveSearchFields`, ported from
 * `packages/features/src/search/filter-properties.ts`'s `buildFilterProperties`: the `hidden`
 * wire type (internal relation-scoping params, never user-facing) is excluded entirely, and a
 * redundant sibling for the same `groupKey` — a broader exact-match once a narrower
 * prefix/full-text variant exists, or a strict range bound once its inclusive equivalent exists
 * — is suppressed. Unlike that module, this returns `HalFormsField[]` (carrying the raw
 * `property`), not the `@contentgrid/ui`-shaped `SearchFilterProperty` view model, which
 * deliberately can't carry a `HalFormsProperty` at all (`packages/ui` may not import
 * `@contentgrid/navigator-data` types).
 */
function searchPropertyHalFormsField(
  sp: SearchHalFormTemplateProperty,
  profileEntity: ProfileEntity,
  isInRangeGroup: boolean,
): HalFormsField {
  const { property, profileAttribute, groupKey } = sp;
  const attributeLabel = profileAttribute?.title ?? formatFieldName(groupKey);
  const direction = directionLabel(sp);
  const base: FieldMappingInput = {
    name: property.name,
    label:
      property.prompt ??
      (direction ? `${attributeLabel} ${direction.toLowerCase()}` : attributeLabel),
    required: false,
    readOnly: false,
    // The relation's own description belongs on that relation's section header
    // (`generate-search-form-layout.ts`'s `groupRowsIntoSections`), not repeated on every one of
    // its fields — `profileAttribute` never resolves for a relation-traversal property (see this
    // function's own doc comment), so such a field simply has no description of its own. A range
    // attribute's description likewise lives on its range row instead.
    description: isInRangeGroup ? undefined : profileAttribute?.description || undefined,
    property,
  };

  if (isStringSearchable(sp)) {
    return {
      ...base,
      kind: "autocomplete",
      multiValue: false,
      searchContext: { profileEntity, searchProperty: sp },
    };
  }

  return mapToHalFormsField(base, property);
}

function isStringSearchable(sp: SearchHalFormTemplateProperty): boolean {
  return (
    sp.searchType === ProfileAttributeSearchType.prefixMatch ||
    sp.searchType === ProfileAttributeSearchType.fullText
  );
}

function resolveSearchFields(template: SearchHalFormTemplate): HalFormsField[] {
  const properties = template.searchProperties.filter((sp) => sp.property.type !== "hidden");
  const surviving = properties.filter((sp) => !isRedundantSearchField(sp, properties, template));
  // Same "has a range variant" test `generateSearchFormLayout` uses to keep an attribute's rows
  // together and put its description on the range row, so no field of it repeats that text.
  const rangeGroupKeys = new Set(
    surviving.filter((sp) => sp.bound !== undefined).map((sp) => sp.groupKey),
  );
  return surviving.map((sp) =>
    searchPropertyHalFormsField(sp, template.profileEntity, rangeGroupKeys.has(sp.groupKey)),
  );
}

/** `undefined` for HAL-FORMS' "no maximum" (`Infinity`), so a field never carries `Infinity`. */
function finiteMaxItems(maxItems: number): number | undefined {
  return Number.isFinite(maxItems) ? maxItems : undefined;
}

/**
 * Shared `kind` switch for both a create and a search property's non-content mapping.
 *
 * A property with `options` holding inline or remote choices is an `enum`. Options without
 * either (only `minItems`/`maxItems`) offer no choices: a multi-valued one is a free-text
 * `text-multi` field, and a single-valued one (`maxItems: 1`) falls through to the plain type
 * switch below.
 */
function mapToHalFormsField(base: FieldMappingInput, property: HalFormsProperty): HalFormsField {
  const { options } = property;
  if (options) {
    // Read before the type guards below, which narrow `options` to the no-choices variant.
    const maxItems = finiteMaxItems(options.maxItems);
    const { minItems } = options;
    if (options.isInline() || options.isRemote()) {
      return {
        ...base,
        kind: "enum",
        options: resolveInlineOptions(property) ?? [],
        multiValue: property.multiValue,
        maxItems,
      };
    }
    if (property.multiValue) {
      return { ...base, kind: "text-multi", maxItems, minItems };
    }
  }

  switch (property.type) {
    case "checkbox":
      return { ...base, kind: "boolean" };
    case "date":
      return { ...base, kind: "datetime", includesTime: false };
    case "datetime":
    case "datetime-local":
      return { ...base, kind: "datetime", includesTime: true };
    case "number":
    case "range":
      return { ...base, kind: "number" };
    case "email":
      return {
        ...base,
        kind: "text",
        format: "email",
        regex: property.regex,
        maxLength: property.maxLength > 0 ? property.maxLength : undefined,
      };
    default:
      return {
        ...base,
        kind: "text",
        regex: property.regex,
        maxLength: property.maxLength > 0 ? property.maxLength : undefined,
      };
  }
}

/**
 * Ported from `filter-properties.ts`'s `isRedundantExactMatch`/`isRedundantStrictRangeBound`: an
 * exact-match property is redundant once a narrower (prefix/full-text) sibling exists for the
 * same `groupKey`. A `datetime` exact-match property is also redundant once a range sibling
 * exists: its input is minute precision, so it would practically never equal a stored
 * timestamp, and the range pair covers the real use case. A `date` or number exact-match
 * property is kept next to its range siblings ("everything due on 24 Sep" is a real query) —
 * `generate-search-form-layout.ts` keeps their rows together. A range bound is redundant when
 * the template prefers another bound on the same side (`SearchHalFormTemplate.isSupersededBound`:
 * a strict `~after` once an inclusive `~from` exists).
 */
function isRedundantSearchField(
  sp: SearchHalFormTemplateProperty,
  allProperties: readonly SearchHalFormTemplateProperty[],
  template: SearchHalFormTemplate,
): boolean {
  if (sp.bound) return template.isSupersededBound(sp);
  if (sp.searchType !== ProfileAttributeSearchType.exactMatch) return false;

  const isDatetime = sp.property.type === "datetime" || sp.property.type === "datetime-local";
  return allProperties.some(
    (other) =>
      other.groupKey === sp.groupKey &&
      (isStringSearchable(other) || (isDatetime && other.bound !== undefined)),
  );
}

function resolveInlineOptions(property: HalFormsProperty): readonly EnumOption[] | undefined {
  const { options } = property;
  if (!options) return undefined;
  if (options.isInline() && options.inline.length > 0) {
    return options.inline.map((value) => {
      const option = options.toOption(value);
      return { value: option.value, label: option.prompt };
    });
  }
  return undefined;
}
