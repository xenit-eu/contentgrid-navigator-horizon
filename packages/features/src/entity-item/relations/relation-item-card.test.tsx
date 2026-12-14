import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  type EntityItem,
  EntityItemAttributePlain,
  ProfileAttributeType,
} from "@contentgrid/navigator-data";
import { RelationItemCard } from "./relation-item-card";

vi.mock("../../preferences", async (importOriginal) => {
  // buildColumns stays real: the card takes its value order from it.
  const actual = await importOriginal<typeof import("../../preferences")>();
  return {
    ...actual,
    useEntityDisplayPreferences: () => ({ nameAttribute: { name: "description" } }),
    useColumnVisibility: () => ({
      visibleColumns: [],
      isVisible: (name: string) => ["description", "amount", "quantity", "taxable"].includes(name),
    }),
  };
});
vi.mock("../variations/item-reference/use-entity-item-heading", () => ({
  useEntityItemHeading: () => ({ title: "24/7 support" }),
}));

function attr(name: string, value: string | number | boolean | null, type: ProfileAttributeType) {
  return {
    value: new EntityItemAttributePlain(name, value),
    profileAttribute: { name, title: name === "taxable" ? "Taxable" : name, type },
  };
}

function makeItem(taxable: boolean | null): EntityItem {
  const attributes: Record<string, ReturnType<typeof attr>> = {
    description: attr("description", "24/7 support", ProfileAttributeType.string),
    amount: attr("amount", 4800, ProfileAttributeType.double),
    quantity: attr("quantity", 1, ProfileAttributeType.long),
    taxable: attr("taxable", taxable, ProfileAttributeType.boolean),
  };
  return {
    id: "l-1",
    profileEntity: {
      userDefinedAttributes: Object.keys(attributes).map((name) => ({ name })),
      auditAttributes: [],
    },
    findAttribute: (name: string) => attributes[name],
  } as unknown as EntityItem;
}

describe("RelationItemCard", () => {
  it("shows the title, the formatted values and a 'Title: True' pill", () => {
    render(<RelationItemCard item={makeItem(true)} />);
    expect(screen.getByText("24/7 support")).toBeInTheDocument();
    expect(screen.getByText("4,800")).toBeInTheDocument();
    expect(screen.getByText("Taxable: True")).toBeInTheDocument();
  });

  it("shows 'Title: False', and no pill for an unset boolean", () => {
    const { unmount } = render(<RelationItemCard item={makeItem(false)} />);
    expect(screen.getByText("Taxable: False")).toBeInTheDocument();
    unmount();
    render(<RelationItemCard item={makeItem(null)} />);
    expect(screen.queryByText(/Taxable/)).not.toBeInTheDocument();
  });

  it("draws the actions in the card, outside the open button", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <RelationItemCard
        item={makeItem(true)}
        onClick={onClick}
        actions={<button type="button">Unlink</button>}
      />,
    );
    const open = screen.getByRole("button", { name: "24/7 support" });
    const unlink = screen.getByRole("button", { name: "Unlink" });
    expect(open).not.toContainElement(unlink);
    await user.click(unlink);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("is a button that opens the item on click, Enter and Space; plain without a handler", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { unmount } = render(<RelationItemCard item={makeItem(true)} onClick={onClick} />);
    const card = screen.getByRole("button");
    await user.click(card);
    card.focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(onClick).toHaveBeenCalledTimes(3);
    unmount();
    render(<RelationItemCard item={makeItem(true)} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
