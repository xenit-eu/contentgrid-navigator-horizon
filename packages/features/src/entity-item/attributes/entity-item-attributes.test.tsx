import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  type EntityItem,
  type EntityItemAttribute,
  EntityItemAttributeNested,
  EntityItemAttributePlain,
  type ProfileAttribute,
  ProfileAttributeType,
  type ProfileEntity,
} from "@contentgrid/navigator-data";
import {
  EntityItemAttributes,
  EntityItemAuditTrail,
  hasAuditTrail,
} from "./entity-item-attributes";

function makeProfileAttribute(overrides: Partial<ProfileAttribute> = {}): ProfileAttribute {
  return {
    name: "attr",
    title: "Attr",
    type: ProfileAttributeType.string,
    isCreatedDate: false,
    isModifiedDate: false,
    isCreatedBy: false,
    isModifiedBy: false,
    isContent: false,
    ...overrides,
  } as unknown as ProfileAttribute;
}

function makeProfile(attributes: { name: string; title: string }[]): ProfileEntity {
  return { attributes } as unknown as ProfileEntity;
}

function makeItem(
  userDefinedAttributes: EntityItemAttribute[],
  audit: {
    createdDate?: EntityItemAttribute;
    createdBy?: EntityItemAttribute;
    modifiedDate?: EntityItemAttribute;
    modifiedBy?: EntityItemAttribute;
  } = {},
  profile: ProfileEntity = makeProfile([]),
): EntityItem {
  return { userDefinedAttributes, ...audit, profileEntity: profile } as unknown as EntityItem;
}

describe("EntityItemAttributes", () => {
  it("renders nothing but the empty wrapper when there are no attributes", () => {
    const { container } = render(<EntityItemAttributes item={makeItem([])} />);
    expect(container.querySelector("dl")).toBeNull();
  });

  it("renders created date and creator on one row", () => {
    render(
      <EntityItemAttributes
        item={makeItem([], {
          createdBy: {
            value: new EntityItemAttributePlain("createdBy", "jane@example.com"),
            profileAttribute: makeProfileAttribute({ name: "createdBy", isCreatedBy: true }),
          },
          createdDate: {
            value: new EntityItemAttributePlain("createdAt", "2016-01-01T00:00:00.000Z"),
            profileAttribute: makeProfileAttribute({ name: "createdAt", isCreatedDate: true }),
          },
        })}
      />,
    );
    expect(screen.getByText("Attr: jane@example.com")).toBeInTheDocument();
    expect(screen.getAllByText(/^Attr: /)).toHaveLength(2);
  });

  it("renders the created row and modified row separately", () => {
    render(
      <EntityItemAttributes
        item={makeItem([], {
          createdDate: {
            value: new EntityItemAttributePlain("createdAt", "2016-01-01T00:00:00.000Z"),
            profileAttribute: makeProfileAttribute({ name: "createdAt", isCreatedDate: true }),
          },
          modifiedDate: {
            value: new EntityItemAttributePlain("modifiedAt", "2016-02-01T00:00:00.000Z"),
            profileAttribute: makeProfileAttribute({ name: "modifiedAt", isModifiedDate: true }),
          },
        })}
      />,
    );
    expect(screen.getAllByText(/^Attr: /)).toHaveLength(2);
  });

  it("only draws a connecting line before the last timeline entry", () => {
    const { container } = render(
      <EntityItemAttributes
        item={makeItem([], {
          createdDate: {
            value: new EntityItemAttributePlain("createdAt", "2016-01-01T00:00:00.000Z"),
            profileAttribute: makeProfileAttribute({ name: "createdAt", isCreatedDate: true }),
          },
          modifiedDate: {
            value: new EntityItemAttributePlain("modifiedAt", "2016-02-01T00:00:00.000Z"),
            profileAttribute: makeProfileAttribute({ name: "modifiedAt", isModifiedDate: true }),
          },
        })}
      />,
    );
    expect(container.querySelectorAll(".bg-muted-foreground\\/30")).toHaveLength(1);
  });

  it("leaves the timeline out when auditTrail is off", () => {
    const item = makeItem([], {
      createdDate: {
        value: new EntityItemAttributePlain("createdAt", "2016-01-01T00:00:00.000Z"),
        profileAttribute: makeProfileAttribute({ name: "createdAt", isCreatedDate: true }),
      },
    });
    render(<EntityItemAttributes item={item} auditTrail={false} />);
    expect(screen.queryByText(/^Attr: /)).not.toBeInTheDocument();
  });

  it("filters nested attributes out of the list", () => {
    const { container } = render(
      <EntityItemAttributes
        item={makeItem(
          [
            {
              value: new EntityItemAttributePlain("name", "Acme"),
              profileAttribute: makeProfileAttribute({ name: "name" }),
            },
            { value: new EntityItemAttributeNested("address", { city: "Ghent" }) },
          ],
          {},
          makeProfile([{ name: "name", title: "Name" }]),
        )}
      />,
    );
    expect(screen.queryByText("address")).not.toBeInTheDocument();
    expect(container.querySelectorAll("dt")).toHaveLength(1);
    expect(container.querySelectorAll("dd")).toHaveLength(1);
  });

  it("shows the profile title as the row label, falling back to the raw name", () => {
    render(
      <EntityItemAttributes
        item={makeItem(
          [
            {
              value: new EntityItemAttributePlain("supplier_name", "Acme"),
              profileAttribute: makeProfileAttribute({ name: "supplier_name" }),
            },
            {
              value: new EntityItemAttributePlain("untitled_field", "raw"),
              profileAttribute: makeProfileAttribute({ name: "untitled_field" }),
            },
          ],
          {},
          makeProfile([{ name: "supplier_name", title: "Supplier name" }]),
        )}
      />,
    );
    expect(screen.getByText("Supplier name")).toBeInTheDocument();
    expect(screen.getByText("untitled_field")).toBeInTheDocument();
  });

  it("draws no chip row above the list: the item's header shows the true/false pills", () => {
    render(
      <EntityItemAttributes
        item={makeItem(
          [
            {
              value: new EntityItemAttributePlain("active", true),
              profileAttribute: makeProfileAttribute({
                name: "active",
                title: "Active",
                type: ProfileAttributeType.boolean,
              }),
            },
          ],
          {},
          makeProfile([{ name: "active", title: "Active" }]),
        )}
      />,
    );
    // The only pill is the value's own, in the list.
    expect(screen.getAllByText("True")).toHaveLength(1);
    expect(screen.getByText("Active")).toBeInTheDocument();
  });

  it("renders boolean values as True, False and Not set pills", () => {
    render(
      <EntityItemAttributes
        item={makeItem(
          [
            {
              value: new EntityItemAttributePlain("active", true),
              profileAttribute: makeProfileAttribute({
                name: "active",
                type: ProfileAttributeType.boolean,
              }),
            },
            {
              value: new EntityItemAttributePlain("verified", false),
              profileAttribute: makeProfileAttribute({
                name: "verified",
                type: ProfileAttributeType.boolean,
              }),
            },
            {
              value: new EntityItemAttributePlain("archived", null),
              profileAttribute: makeProfileAttribute({
                name: "archived",
                type: ProfileAttributeType.boolean,
              }),
            },
          ],
          {},
          makeProfile([
            { name: "active", title: "Active" },
            { name: "verified", title: "Verified" },
            { name: "archived", title: "Archived" },
          ]),
        )}
      />,
    );
    expect(screen.getByText("True").closest('[data-slot="status-pill"]')).toHaveClass(
      "text-[#266B49]",
    );
    expect(screen.getByText("False").closest('[data-slot="status-pill"]')).toHaveClass(
      "text-[#B3261E]",
    );
    expect(screen.getByText("Not set").closest('[data-slot="status-pill"]')).toHaveClass(
      "text-[#3C5667]",
    );
    expect(screen.queryByText("—")).not.toBeInTheDocument();
  });

  it("lists each attribute as a label and a value, the last row without a divider", () => {
    const { container } = render(
      <EntityItemAttributes
        item={makeItem(
          [
            {
              value: new EntityItemAttributePlain("name", "Acme"),
              profileAttribute: makeProfileAttribute({ name: "name" }),
            },
            {
              value: new EntityItemAttributePlain("notes", null),
              profileAttribute: makeProfileAttribute({ name: "notes" }),
            },
          ],
          {},
          makeProfile([
            { name: "name", title: "Name" },
            { name: "notes", title: "Notes" },
          ]),
        )}
      />,
    );
    expect(container.querySelector("dt")).toHaveTextContent("Name");
    expect(container.querySelector("dd")).toHaveTextContent("Acme");
    expect(container.querySelector("dl")).toHaveClass(
      "grid-cols-[minmax(120px,200px)_minmax(0,1fr)]",
      "max-sm:grid-cols-[112px_minmax(0,1fr)]",
    );
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("gives the content-focus panel's list a 130px label column", () => {
    const { container } = render(
      <EntityItemAttributes
        panel
        item={makeItem([
          {
            value: new EntityItemAttributePlain("name", "Acme"),
            profileAttribute: makeProfileAttribute({ name: "name" }),
          },
        ])}
      />,
    );
    expect(container.querySelector("dl")).toHaveClass("grid-cols-[130px_minmax(0,1fr)]");
  });
});

describe("EntityItemAuditTrail", () => {
  it("renders the timeline on its own", () => {
    const item = makeItem([], {
      modifiedBy: {
        value: new EntityItemAttributePlain("modifiedBy", "joe@example.com"),
        profileAttribute: makeProfileAttribute({ name: "modifiedBy", isModifiedBy: true }),
      },
    });
    expect(hasAuditTrail(item)).toBe(true);
    render(<EntityItemAuditTrail item={item} />);
    expect(screen.getByText("Attr: joe@example.com")).toBeInTheDocument();
  });

  it("renders nothing for an item without audit attributes", () => {
    const item = makeItem([]);
    expect(hasAuditTrail(item)).toBe(false);
    const { container } = render(<EntityItemAuditTrail item={item} />);
    expect(container).toBeEmptyDOMElement();
  });
});
