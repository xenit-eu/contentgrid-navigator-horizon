import { describe, expect, it } from "vitest";
import { HalObject, type Link } from "@contentgrid/hal";
import type { HalObjectShape } from "@contentgrid/hal/shape";
import type { EntityItemShape, ProfileEntityShape } from "../shapes";
import { sortRetentionPeriods } from "./archiving";
import { EntityItem } from "./entity-item";
import ProfileEntity from "./entity-profile";

const BLUEPRINT_ATTRIBUTE_REL = "https://contentgrid.cloud/rels/blueprint/attribute";
const BLUEPRINT_CONSTRAINT_REL = "https://contentgrid.cloud/rels/blueprint/constraint";
const BLUEPRINT_RELATION_REL = "https://contentgrid.cloud/rels/blueprint/relation";
const CG_RELATION_REL = "https://contentgrid.cloud/rels/contentgrid/relation";
const CG_CONTENT_REL = "https://contentgrid.cloud/rels/contentgrid/content";

// Alphabetical, as the platform sends them.
const PERIODS = ["1 year", "30 days", "5 years", "6 months", "indefinitely"];

function attribute(name: string, type: string, constraints: unknown[] = []) {
  return {
    name,
    type,
    title: name,
    description: "",
    readOnly: false,
    required: false,
    _embedded: { [BLUEPRINT_CONSTRAINT_REL]: constraints },
  };
}

function makeProfile({ archivable = true } = {}): ProfileEntity {
  const attributes = [
    attribute("id", "string"),
    attribute("title", "string"),
    attribute("document", "object"),
    ...(archivable
      ? [
          attribute("archived", "boolean"),
          attribute("retention_period", "string", [{ type: "allowed-values", values: PERIODS }]),
        ]
      : []),
  ];
  const json = {
    name: "operational-record",
    description: "",
    _links: {
      self: { href: "/profile/operational-records" },
      describes: [
        { href: "/operational-records", name: "collection" },
        { href: "/operational-records/{id}", name: "item", templated: true },
      ],
    },
    _embedded: {
      [BLUEPRINT_ATTRIBUTE_REL]: attributes,
      [BLUEPRINT_RELATION_REL]: [
        {
          name: "department",
          title: "Department",
          description: "",
          many_source_per_target: true,
          many_target_per_source: false,
          required: false,
          _links: { "blueprint:target-entity": { href: "/profile/departments" } },
        },
      ],
    },
  };
  return new ProfileEntity(
    { href: "/profile/operational-records", name: "operational-record" } as unknown as Link,
    new HalObject<ProfileEntityShape>(json as unknown as HalObjectShape<ProfileEntityShape>),
  );
}

function makeItem(
  data: Record<string, unknown>,
  profile = makeProfile(),
  { withTemplates = true } = {},
): EntityItem {
  const json = {
    id: "1",
    title: "Record",
    archived: false,
    retention_period: null,
    ...data,
    _links: {
      self: { href: "/operational-records/1" },
      [CG_RELATION_REL]: [{ href: "/operational-records/1/department", name: "department" }],
      [CG_CONTENT_REL]: [{ href: "/operational-records/1/document", name: "document" }],
    },
    ...(withTemplates
      ? {
          _templates: {
            default: {
              method: "PUT",
              target: "https://api.example.com/operational-records/1",
              contentType: "application/json",
              properties: [
                { name: "archived", type: "checkbox" },
                { name: "title", type: "text", required: true },
                {
                  name: "retention_period",
                  type: "text",
                  options: { inline: PERIODS, maxItems: 1, minItems: 0 },
                },
              ],
            },
            delete: { method: "DELETE", properties: [] },
            "set-department": {
              method: "PUT",
              contentType: "text/uri-list",
              target: "/operational-records/1/department",
              properties: [],
            },
          },
        }
      : {}),
  };
  return new EntityItem(
    new HalObject<EntityItemShape>(json as unknown as HalObjectShape<EntityItemShape>),
    profile,
    '"etag-1"',
  );
}

describe("archiving", () => {
  it("is offered only on entities with an `archived` boolean and a `retention_period`", () => {
    expect(makeProfile().archiveAttributes).toEqual({
      archivedAttributeName: "archived",
      retentionPeriodAttributeName: "retention_period",
    });
    expect([...makeProfile().archiveAttributeNames]).toEqual(["archived", "retention_period"]);
    expect(makeProfile({ archivable: false }).archiveAttributes).toBeNull();
    expect(makeItem({}, makeProfile({ archivable: false })).canArchive).toBe(false);
  });

  it("lists the retention periods shortest first", () => {
    expect(makeItem({}).retentionPeriodOptions).toEqual([
      "30 days",
      "6 months",
      "1 year",
      "5 years",
      "indefinitely",
    ]);
    expect(sortRetentionPeriods(["forever", "1 year", "30 days"])).toEqual([
      "30 days",
      "1 year",
      "forever",
    ]);
  });

  describe("an active item", () => {
    const item = makeItem({ title: "Active", retention_period: "1 year" });

    it("can be archived and keeps its templates", () => {
      expect(item.isArchived).toBe(false);
      expect(item.isLocked).toBe(false);
      expect(item.canArchive).toBe(true);
      expect(item.canUpdate).toBe(true);
      expect(item.canDelete).toBe(true);
      expect(item.getToOneRelation("department")?.canSet).toBe(true);
      expect(item.canUploadContent("document")).toBe(true);
    });

    it("archives with its current values, `archived` true and the chosen retention period", () => {
      expect(item.archiveFormValues("5 years").valueMap).toEqual({
        archived: true,
        title: "Active",
        retention_period: "5 years",
      });
    });

    it("cannot be archived without update permission", () => {
      const withoutTemplates = makeItem({}, makeProfile(), { withTemplates: false });
      expect(withoutTemplates.canArchive).toBe(false);
      expect(() => withoutTemplates.archiveFormValues("30 days")).toThrow();
    });

    it("cannot be unarchived", () => {
      expect(item.canUnarchive).toBe(false);
      expect(() => item.unarchiveEntityItemRequest()).toThrow();
    });

    it("cannot be archived from a read-only copy", () => {
      expect(item.toReadOnly().canArchive).toBe(false);
    });
  });

  describe("an archived item", () => {
    // The server still sends the templates (to admins); the Navigator ignores them.
    const item = makeItem({ archived: true, retention_period: "6 months" });

    it("is archived, locked and shows its retention period", () => {
      expect(item.isArchived).toBe(true);
      expect(item.isLocked).toBe(true);
      expect(item.isReadOnly).toBe(false);
      expect(item.retentionPeriod).toBe("6 months");
    });

    it("offers no change, whatever templates it carries", () => {
      expect(item.halItem.data._templates).toBeDefined();
      expect(item.canArchive).toBe(false);
      expect(item.canUpdate).toBe(false);
      expect(item.defaultTemplate).toBeNull();
      expect(item.updateTemplate).toBeNull();
      expect(item.canDelete).toBe(false);
      expect(item.getToOneRelation("department")?.canSet).toBe(false);
      expect(item.canUploadContent("document")).toBe(false);
      expect(() => item.editEntityRequest({} as never)).toThrow();
    });

    it("can be unarchived by a user the server still offers the update form (admin)", async () => {
      expect(item.canUnarchive).toBe(true);
      const request = item.unarchiveEntityItemRequest();
      expect(request.method).toBe("PUT");
      // The retention period is cleared (left out of the PUT); `archived` goes back to false.
      expect(await request.json()).toEqual({ archived: false, title: "Record" });
    });

    it("cannot be unarchived without an update form, or from a read-only copy", () => {
      const withoutTemplates = makeItem(
        { archived: true, retention_period: "6 months" },
        makeProfile(),
        { withTemplates: false },
      );
      expect(withoutTemplates.canUnarchive).toBe(false);
      expect(() => withoutTemplates.unarchiveEntityItemRequest()).toThrow();
      expect(item.toReadOnly().canUnarchive).toBe(false);
    });

    it("keeps its links, so its content and relations can still be shown", () => {
      expect(item.contentLink("document")).not.toBeNull();
      expect(item.getToOneRelation("department")).toBeDefined();
    });
  });

  it("counts only `archived === true` as archived", () => {
    expect(makeItem({ archived: null }).isArchived).toBe(false);
    expect(makeItem({ archived: "true" }).isArchived).toBe(false);
    expect(makeItem({ retention_period: "" }).retentionPeriod).toBeNull();
  });
});
