import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  type EntityItem,
  type ProblemDisplayModel,
  type ProfileEntity,
  type ProfileRelation,
  useEntityItem,
} from "@contentgrid/navigator-data";
import { RelationConflictAlert } from "./relation-conflict-alert";

vi.mock("@contentgrid/navigator-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@contentgrid/navigator-data")>()),
  useEntityItem: vi.fn(() => ({ data: undefined })),
  useLoadedProfileEntities: () => ({ profiles: [] }),
}));
// The heading follows the entity's display settings; here only its title matters.
vi.mock("../entity-item/variations/item-reference/use-entity-item-heading", () => ({
  useEntityItemHeading: () => ({ title: "INV-0042" }),
}));

const EXISTING_ITEM = "https://app/invoices/42";
const overwrite: Extract<ProblemDisplayModel, { kind: "blindRelationOverwrite" }> = {
  kind: "blindRelationOverwrite",
  status: 409,
  title: "Would overwrite",
  existingItem: EXISTING_ITEM,
};

function loadExistingItem(item: EntityItem | undefined) {
  vi.mocked(useEntityItem).mockReturnValue({ data: item } as ReturnType<typeof useEntityItem>);
}

describe("RelationConflictAlert", () => {
  it("names the item that holds the link once it has loaded, and opens it", async () => {
    const item = { id: "42" } as EntityItem;
    loadExistingItem(item);
    const onViewLinkedItem = vi.fn();
    const contractProfile = { singularName: "Contract" } as ProfileEntity;
    const contract = { getTargetProfile: () => contractProfile } as unknown as ProfileRelation;
    render(
      <RelationConflictAlert
        model={overwrite}
        relation={contract}
        onViewLinkedItem={onViewLinkedItem}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "This Contract is already linked" +
        "It's linked to INV-0042. Unlink it first, then link it here.",
    );
    expect(useEntityItem).toHaveBeenCalledWith(
      { url: EXISTING_ITEM },
      { queryOptionsOverride: { retry: false } },
    );
    await userEvent.click(screen.getByRole("button", { name: "View INV-0042" }));
    expect(onViewLinkedItem).toHaveBeenCalledWith(item);
  });

  it("leaves the name out while the item can't be shown", () => {
    loadExistingItem(undefined);
    render(<RelationConflictAlert model={overwrite} onViewLinkedItem={vi.fn()} />);

    expect(
      screen.getByText("It's linked to another item. Unlink it first, then link it here."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^View/ })).not.toBeInTheDocument();
  });

  it("loads nothing when the problem doesn't say which item holds the link", () => {
    vi.mocked(useEntityItem).mockClear();
    render(<RelationConflictAlert model={{ ...overwrite, existingItem: undefined }} />);

    expect(useEntityItem).not.toHaveBeenCalled();
    expect(screen.getByText(/It's linked to another item/)).toBeInTheDocument();
  });

  it("fires onRequiredRelationClick with the affected relation", async () => {
    const onRequiredRelationClick = vi.fn();
    render(
      <RelationConflictAlert
        model={{
          kind: "requiredRelation",
          status: 409,
          title: "Relation is required",
          affectedRelation: "https://app/orders/1/customer",
        }}
        onRequiredRelationClick={onRequiredRelationClick}
      />,
    );

    expect(screen.getByText("This item is still needed")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "View affected relation" }));
    expect(onRequiredRelationClick).toHaveBeenCalledWith("https://app/orders/1/customer");
  });
});
