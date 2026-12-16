import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  type EntityItem,
  type EntityItemAttribute,
  EntityItemAttributePlain,
  type ProfileAttribute,
  ProfileAttributeType,
} from "@contentgrid/navigator-data";
import { EntityItemHeader } from "./entity-item-header";

vi.mock("../item-reference/use-entity-item-heading", () => ({
  useEntityItemHeading: () => ({
    preferences: { color: "#336699" },
    Icon: (props: object) => <svg data-testid="entity-icon" {...props} />,
    title: "Northwind Logistics",
    subtitle: undefined,
  }),
}));

function flag(name: string, value: boolean | null): EntityItemAttribute {
  return {
    value: new EntityItemAttributePlain(name, value),
    profileAttribute: { name, type: ProfileAttributeType.boolean } as unknown as ProfileAttribute,
  };
}

function makeItem(attributes: EntityItemAttribute[], archivedAttributeName?: string): EntityItem {
  return {
    userDefinedAttributes: attributes,
    profileEntity: {
      singularName: "Supplier",
      archiveAttributes: archivedAttributeName ? { archivedAttributeName } : null,
      attributes: [
        { name: "active", title: "Active" },
        { name: "preferred", title: "Preferred" },
        { name: "audited", title: "Audited" },
        { name: "archived", title: "Archived" },
      ],
    },
  } as unknown as EntityItem;
}

const pillOf = (name: string) => screen.getByText(name).closest('[data-slot="status-pill"]');

describe("EntityItemHeader", () => {
  it("reads Editing and the singular name, in amber, while the item is edited", () => {
    render(<EntityItemHeader item={makeItem([])} editing />);

    expect(screen.getByText("Editing Supplier")).toHaveClass("uppercase", "text-warning");
    expect(screen.queryByText("Supplier")).not.toBeInTheDocument();
  });

  it("shows the entity's singular name, the entity's tile and the title as the page's h1", () => {
    render(<EntityItemHeader item={makeItem([])} />);

    expect(screen.getByText("Supplier")).toHaveClass("uppercase", "text-eyebrow");
    expect(screen.getByRole("heading", { level: 1, name: "Northwind Logistics" })).toHaveClass(
      "text-[26px]",
    );
    expect(screen.getByTestId("entity-icon").closest('[data-slot="icon-badge"]')).toHaveClass(
      "size-8",
    );
  });

  it("draws one pill per true/false attribute: check for true, cross for false, dash for not set", () => {
    render(
      <EntityItemHeader
        item={makeItem([flag("active", true), flag("preferred", false), flag("audited", null)])}
      />,
    );

    expect(pillOf("Active")).toHaveClass("text-(--green)");
    expect(pillOf("Preferred")).toHaveClass("text-(--danger)");
    expect(pillOf("Audited")).toHaveClass("text-(--text-dim)");
    expect(pillOf("Active")?.querySelector("path")?.getAttribute("d")).not.toBe(
      pillOf("Preferred")?.querySelector("path")?.getAttribute("d"),
    );
    expect(screen.getAllByText(/^(Active|Preferred|Audited)$/)).toHaveLength(3);
  });

  it("shows the archive flag only while it is true, with its check", () => {
    const { unmount } = render(
      <EntityItemHeader
        item={makeItem([flag("archived", false), flag("active", false)], "archived")}
      />,
    );
    expect(screen.queryByText("Archived")).not.toBeInTheDocument();
    // Other false flags keep their cross.
    expect(pillOf("Active")).toHaveClass("text-(--danger)");
    unmount();

    render(<EntityItemHeader item={makeItem([flag("archived", true)], "archived")} />);
    expect(pillOf("Archived")).toHaveClass("text-(--green)");
  });

  it("draws no pills for an item without true/false attributes", () => {
    const { container } = render(<EntityItemHeader item={makeItem([])} />);

    expect(container.querySelector('[data-slot="item-flag-pills"]')).toBeNull();
  });

  it("draws the actions at the right of the header", () => {
    render(
      <EntityItemHeader item={makeItem([])} actions={<button type="button">Delete</button>} />,
    );

    expect(screen.getByRole("button", { name: "Delete" }).parentElement).toHaveAttribute(
      "data-slot",
      "item-actions",
    );
  });

  it("passes the h1's size on to the title's own wrapper, which would otherwise set its own", () => {
    render(<EntityItemHeader item={makeItem([])} />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveClass(
      "[&_*]:text-[length:inherit]",
      "[&_*]:leading-[inherit]",
    );
  });

  it("the panel size has a 26px tile and a 19px title", () => {
    render(<EntityItemHeader item={makeItem([])} size="panel" />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveClass("text-[19px]");
    expect(screen.getByTestId("entity-icon").closest('[data-slot="icon-badge"]')).toHaveClass(
      "size-[26px]",
    );
  });
});
