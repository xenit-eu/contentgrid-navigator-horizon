import { describe, expect, it, vi } from "vitest";
import {
  AttributeKind,
  type EntityItem,
  type EntityItemAttribute,
  EntityItemAttributeContent,
  EntityItemAttributePlain,
} from "@contentgrid/navigator-data";
import { type ColumnVisibilityConfig, buildColumns } from "../../preferences";
import { RELATION_CARD_MAX_VALUES, selectRelationCardValues } from "./relation-item-card-values";

vi.mock("../../preferences", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../preferences")>();
  return { ...actual, buildColumns: vi.fn(actual.buildColumns) };
});

function plain(name: string, value: string | number | boolean | null | string[]) {
  return { value: new EntityItemAttributePlain(name, value) } as EntityItemAttribute;
}

function makeItem(
  attributes: Record<string, EntityItemAttribute>,
  audit: readonly string[] = [],
): EntityItem {
  return {
    profileEntity: {
      userDefinedAttributes: Object.keys(attributes)
        .filter((name) => !audit.includes(name))
        .map((name) => ({ name })),
      auditAttributes: audit.map((name) => ({ name })),
    },
    findAttribute: (name: string) => attributes[name],
  } as unknown as EntityItem;
}

function visibility(isVisible: (name: string) => boolean = () => true): ColumnVisibilityConfig {
  return { visibleColumns: [], isVisible };
}

const all = visibility();
const names = (values: EntityItemAttribute[]) => values.map((attr) => attr.value.name);

describe("selectRelationCardValues", () => {
  it("takes its order from buildColumns: own attributes, then audit attributes", () => {
    const item = makeItem(
      { created: plain("created", "x"), a: plain("a", "1"), b: plain("b", "2") },
      ["created"],
    );
    expect(names(selectRelationCardValues(item, all, undefined))).toEqual(["a", "b", "created"]);
  });

  it("skips the title attribute, the id and attributes that are not visible columns", () => {
    const item = makeItem({
      id: plain("id", "line-1"),
      title: plain("title", "Support"),
      amount: plain("amount", 10),
      hidden: plain("hidden", "no"),
    });
    const visible = visibility((name) => name !== "hidden");
    expect(names(selectRelationCardValues(item, visible, "title"))).toEqual(["amount"]);
    // The id column buildColumns emits is skipped even when the item has no such attribute.
    const withoutIdAttribute = makeItem({ title: plain("title", "S"), amount: plain("amount", 1) });
    expect(names(selectRelationCardValues(withoutIdAttribute, visible, "title"))).toEqual([
      "amount",
    ]);
  });

  it("skips empty values: null, empty text, empty sets, a missing file", () => {
    const item = makeItem({
      a: plain("a", null),
      b: plain("b", ""),
      c: plain("c", []),
      d: {
        value: new EntityItemAttributeContent("d", null, { href: "x" } as never),
      } as EntityItemAttribute,
      e: plain("e", false),
      f: plain("f", 0),
    });
    expect(names(selectRelationCardValues(item, all, undefined))).toEqual(["e", "f"]);
  });

  it("returns at most three values", () => {
    const item = makeItem({
      a: plain("a", "1"),
      b: plain("b", "2"),
      c: plain("c", "3"),
      d: plain("d", "4"),
    });
    expect(RELATION_CARD_MAX_VALUES).toBe(3);
    expect(names(selectRelationCardValues(item, all, undefined))).toEqual(["a", "b", "c"]);
  });

  it("skips attributes of other kinds", () => {
    const nested = { value: { kind: AttributeKind.NESTED, name: "n" } } as EntityItemAttribute;
    const item = makeItem({ n: nested, a: plain("a", "1") });
    expect(names(selectRelationCardValues(item, all, undefined))).toEqual(["a"]);
  });

  it("follows whatever order buildColumns returns, not its own", () => {
    const item = makeItem({ a: plain("a", "1"), b: plain("b", "2"), c: plain("c", "3") });
    vi.mocked(buildColumns).mockReturnValueOnce([
      { key: "c", header: "C" },
      { key: "id", header: "ID" },
      { key: "a", header: "A" },
    ]);
    expect(names(selectRelationCardValues(item, all, undefined))).toEqual(["c", "a"]);
    expect(buildColumns).toHaveBeenLastCalledWith(item.profileEntity, all);
  });
});
