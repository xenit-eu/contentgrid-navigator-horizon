import type { ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { EntityItem } from "@contentgrid/navigator-data";
import { EntityItemSideBySide } from "./entity-item-side-by-side";

vi.mock("@contentgrid/navigator-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@contentgrid/navigator-data")>()),
  useLoadedProfileEntities: () => ({ profiles: [], isLoading: false }),
}));

vi.mock("../../entity-item-sections", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../entity-item-sections")>();
  return {
    ...actual,
    EntityItemSections: ({
      show = "all",
      relationVariant = "row",
      openRelationsWithItems = false,
    }: {
      show?: string;
      relationVariant?: string;
      openRelationsWithItems?: boolean;
    }) => (
      <div
        data-open-with-items={openRelationsWithItems}
      >{`sections ${show} ${relationVariant}`}</div>
    ),
  };
});

vi.mock("../item-card/entity-item-header", () => ({
  EntityItemHeader: ({ actions }: { actions?: ReactNode }) => (
    <div>
      reference
      {actions}
    </div>
  ),
}));

function renderVariation(relations: string[]) {
  const item = {
    id: "item-1",
    selfLink: { href: "https://api.example.com/invoices/item-1" },
    toOneRelations: relations.map((name) => ({ name })),
    toManyRelations: [],
  } as unknown as EntityItem;

  render(<EntityItemSideBySide item={item} />);
}

describe("EntityItemSideBySide", () => {
  it("moves the relations to a column of boxes next to the attributes", () => {
    renderVariation(["customer"]);

    expect(screen.getByText("sections details compact")).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Relations" })).getByText(
        "sections relations compact",
      ),
    ).toBeInTheDocument();
  });

  it("opens the relations that hold items, in both panes", () => {
    renderVariation(["customer"]);

    expect(screen.getByText("sections details compact")).toHaveAttribute(
      "data-open-with-items",
      "true",
    );
    expect(screen.getByText("sections relations compact")).toHaveAttribute(
      "data-open-with-items",
      "true",
    );
  });

  it("keeps the single column for an item without relations", () => {
    renderVariation([]);

    expect(screen.getByText("sections details compact")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Relations" })).not.toBeInTheDocument();
  });

  it("puts a plain Relations heading over the relation boxes", () => {
    renderVariation(["customer"]);

    expect(
      within(screen.getByRole("region", { name: "Relations" })).getByRole("heading", {
        name: "Relations",
      }),
    ).toBeInTheDocument();
  });

  it("shows no relation summary under the item's title", () => {
    renderVariation(["customer"]);

    expect(screen.queryByRole("list", { name: "Relation summary" })).not.toBeInTheDocument();
  });
});
