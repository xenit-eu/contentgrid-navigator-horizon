import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  type EntityItem,
  type EntityItemAttribute,
  EntityItemAttributeContent,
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

  it("leaves the History lines out when auditTrail is off", () => {
    const item = makeItem([], {
      createdBy: {
        value: new EntityItemAttributePlain("createdBy", "Sam Peeters"),
        profileAttribute: makeProfileAttribute({ name: "createdBy", isCreatedBy: true }),
      },
    });
    const { container, rerender } = render(<EntityItemAttributes item={item} />);
    expect(container).toHaveTextContent("Created by Sam Peeters");
    rerender(<EntityItemAttributes item={item} auditTrail={false} />);
    expect(container).not.toHaveTextContent("Created by");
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

  it("shows a file as plain text in the content-focus panel, without Download", () => {
    const item = makeItem(
      [
        {
          value: new EntityItemAttributeContent(
            "agreement",
            { filename: "agreement.pdf", length: 2048, mimetype: "application/pdf" },
            { href: "https://api.example.com/orders/1/agreement" } as never,
          ),
          profileAttribute: makeProfileAttribute({ name: "agreement", isContent: true }),
        },
      ],
      {},
      makeProfile([{ name: "agreement", title: "Agreement" }]),
    );
    render(<EntityItemAttributes panel item={item} />);
    expect(screen.getByText("agreement.pdf · 2 KB")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Download/ })).not.toBeInTheDocument();
  });
});

const DAY = 24 * 3600 * 1000;

function auditAttr(
  name: string,
  value: string,
  flag: "isCreatedDate" | "isCreatedBy" | "isModifiedDate" | "isModifiedBy",
): EntityItemAttribute {
  return {
    value: new EntityItemAttributePlain(name, value),
    profileAttribute: makeProfileAttribute({ name, [flag]: true }),
  };
}

describe("EntityItemAuditTrail", () => {
  it("shows a created line and a last modified line, plain text", () => {
    const item = makeItem([], {
      createdDate: auditAttr("createdAt", "2019-03-12T09:00:00.000Z", "isCreatedDate"),
      createdBy: auditAttr("createdBy", "Sam Peeters", "isCreatedBy"),
      modifiedDate: auditAttr(
        "modifiedAt",
        new Date(Date.now() - 3 * DAY).toISOString(),
        "isModifiedDate",
      ),
      modifiedBy: auditAttr("modifiedBy", "Agent LLM", "isModifiedBy"),
    });
    expect(hasAuditTrail(item)).toBe(true);
    const { container } = render(<EntityItemAuditTrail item={item} />);
    expect(container).toHaveTextContent(/^Created .*2019 by Sam Peeters/);
    expect(container).toHaveTextContent("Last modified 3 days ago by Agent LLM");
    expect(container.querySelector("svg")).toBeNull();
  });

  it("writes an old date out in full and a recent one relatively, with the full date in a tooltip", () => {
    const item = makeItem([], {
      createdDate: auditAttr("createdAt", "2019-03-12T09:00:00.000Z", "isCreatedDate"),
      modifiedDate: auditAttr(
        "modifiedAt",
        new Date(Date.now() - 2 * DAY).toISOString(),
        "isModifiedDate",
      ),
    });
    render(<EntityItemAuditTrail item={item} />);
    const created = screen.getByText(
      new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
        new Date("2019-03-12T09:00:00.000Z"),
      ),
    );
    expect(created).not.toHaveAttribute("title");
    const modified = screen.getByText("2 days ago");
    expect(modified).toHaveAttribute("title");
    expect(modified.tagName).toBe("TIME");
  });

  it("shows only what exists: a date alone, a user alone, or no line", () => {
    const item = makeItem([], {
      createdDate: auditAttr(
        "createdAt",
        new Date(Date.now() - 2 * DAY).toISOString(),
        "isCreatedDate",
      ),
      modifiedBy: auditAttr("modifiedBy", "Agent LLM", "isModifiedBy"),
    });
    const { container } = render(<EntityItemAuditTrail item={item} />);
    expect(container).toHaveTextContent("Created 2 days ago");
    expect(container).not.toHaveTextContent("Created 2 days ago by");
    expect(container).toHaveTextContent("Last modified by Agent LLM");

    const none = render(
      <EntityItemAuditTrail
        item={makeItem([], { createdBy: auditAttr("createdBy", "", "isCreatedBy") })}
      />,
    );
    expect(none.container.querySelectorAll("span")).toHaveLength(0);
  });

  it("renders nothing for an item without audit attributes", () => {
    const item = makeItem([]);
    expect(hasAuditTrail(item)).toBe(false);
    const { container } = render(<EntityItemAuditTrail item={item} />);
    expect(container).toBeEmptyDOMElement();
  });
});
