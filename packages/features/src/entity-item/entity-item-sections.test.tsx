import { type Ref, useImperativeHandle } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AttributeKind, type EntityItem } from "@contentgrid/navigator-data";
import {
  EntityItemSections,
  type EntityItemSectionsProps,
  hasEntityItemRelations,
} from "./entity-item-sections";
import { useEntityItemContext } from "./use-entity-item-context";

const cancelEditForm = vi.fn();

function MockEditableEntityItemAttributes({
  item,
  isEditing,
  editFormRef,
}: {
  item: EntityItem;
  isEditing: boolean;
  editFormRef?: Ref<{ cancel: () => void }>;
}) {
  useImperativeHandle(editFormRef, () => ({ cancel: cancelEditForm }));
  return <div>{isEditing ? `editing ${item.id}` : `attributes ${item.id}`}</div>;
}

vi.mock("./attributes/editable-entity-item-attributes", () => ({
  EditableEntityItemAttributes: MockEditableEntityItemAttributes,
}));

vi.mock("./attributes/entity-item-attributes", () => ({
  hasAuditTrail: (item: { audit?: boolean }) => item.audit === true,
  EntityItemAuditTrail: () => <div>audit trail</div>,
}));

vi.mock("./edit/edit-entity-item-button", () => ({
  EditEntityItemButton: ({ isEditing, onEdit }: { isEditing: boolean; onEdit: () => void }) =>
    isEditing ? null : (
      <button type="button" onClick={onEdit}>
        Edit
      </button>
    ),
  CancelEditEntityItemButton: ({ onCancel }: { onCancel: () => void }) => (
    <button type="button" onClick={onCancel}>
      Cancel edit
    </button>
  ),
}));

vi.mock("./relations/relation-to-one-section", () => ({
  RelationToOneSection: ({
    relation,
    open,
    variant,
  }: {
    relation: { name: string };
    open: boolean;
    variant: string;
  }) => <div data-variant={variant}>{`to-one ${relation.name} ${open ? "open" : "closed"}`}</div>,
}));

vi.mock("./relations/relation-to-many-section", () => ({
  RelationToManySection: ({
    relation,
    open,
    variant,
    openWhenItems,
    onOpenChange,
  }: {
    relation: { name: string };
    open: boolean;
    variant: string;
    openWhenItems?: boolean;
    onOpenChange: (open: boolean) => void;
  }) => (
    <div data-variant={variant}>
      {`to-many ${relation.name} ${open ? "open" : "closed"}${openWhenItems ? " with-items" : ""}`}
      <button type="button" onClick={() => onOpenChange(!open)}>{`toggle ${relation.name}`}</button>
    </div>
  ),
}));

function makeItem(
  overrides: Partial<{
    id: string;
    toOne: string[];
    toMany: string[];
    audit: boolean;
    modifiedAt: string;
  }> = {},
): EntityItem {
  return {
    id: overrides.id ?? "item-1",
    selfLink: { href: `https://api.example.com/items/${overrides.id ?? "item-1"}` },
    audit: overrides.audit ?? false,
    modifiedDate: overrides.modifiedAt
      ? { value: { kind: AttributeKind.PLAIN, value: overrides.modifiedAt } }
      : undefined,
    toOneRelations: (overrides.toOne ?? []).map((name) => ({
      name,
      profileRelation: { isToOne: true },
    })),
    toManyRelations: (overrides.toMany ?? []).map((name) => ({
      name,
      profileRelation: { isToOne: false },
    })),
  } as unknown as EntityItem;
}

function Harness(props: Partial<Omit<EntityItemSectionsProps, "state">> & { item: EntityItem }) {
  const state = useEntityItemContext(props.item).sections;
  return (
    <EntityItemSections
      profiles={[]}
      state={state}
      editedItem={null}
      onEditingChange={vi.fn()}
      onRefresh={vi.fn()}
      pendingContent={new Map()}
      onPendingContentChange={vi.fn()}
      contentFailures={new Map()}
      onContentFailuresChange={() => {}}
      isSaving={false}
      onSavingChange={vi.fn()}
      {...props}
    />
  );
}

describe("EntityItemSections", () => {
  it("stacks attributes, relations and audit, with to-one open and to-many collapsed", () => {
    render(<Harness item={makeItem({ toOne: ["customer"], toMany: ["invoices"], audit: true })} />);

    expect(screen.getByText("attributes item-1")).toBeInTheDocument();
    expect(screen.getByText("to-one customer open")).toBeInTheDocument();
    expect(screen.getByText("to-many invoices closed")).toBeInTheDocument();
    expect(screen.getByText("audit trail")).toBeInTheDocument();
  });

  it("openRelationsWithItems tells every to-many section to open when it holds items", () => {
    render(
      <Harness
        item={makeItem({ toOne: ["customer"], toMany: ["invoices"], audit: true })}
        openRelationsWithItems
      />,
    );

    expect(screen.getByText("to-one customer open")).toBeInTheDocument();
    expect(screen.getByText("to-many invoices closed with-items")).toBeInTheDocument();
  });

  it("stops asking a to-many section to open on its own once the user has toggled it", async () => {
    const user = userEvent.setup();
    render(<Harness item={makeItem({ toMany: ["invoices"] })} openRelationsWithItems />);

    await user.click(screen.getByRole("button", { name: "toggle invoices" }));

    expect(screen.getByText("to-many invoices open")).toBeInTheDocument();
  });

  it("leaves out the audit section when the item has no audit trail", () => {
    render(<Harness item={makeItem()} />);

    expect(screen.queryByText("History")).not.toBeInTheDocument();
  });

  it("collapses a section when its row is clicked", async () => {
    const user = userEvent.setup();
    render(<Harness item={makeItem()} />);

    await user.click(screen.getByRole("button", { name: "Attributes" }));
    expect(screen.queryByText("attributes item-1")).not.toBeInTheDocument();
  });

  it("Edit expands the attributes section and starts editing", async () => {
    const user = userEvent.setup();
    const onEditingChange = vi.fn();
    render(<Harness item={makeItem()} onEditingChange={onEditingChange} />);

    await user.click(screen.getByRole("button", { name: "Attributes" }));
    await user.click(screen.getByRole("button", { name: "Edit" }));

    expect(onEditingChange).toHaveBeenCalledWith(true);
    expect(screen.getByText("attributes item-1")).toBeInTheDocument();
  });

  it("keeps the attributes section open while editing", async () => {
    const user = userEvent.setup();
    render(<Harness item={makeItem()} editedItem={makeItem({ id: "item-1-v1" })} />);

    await user.click(screen.getByRole("button", { name: "Attributes" }));

    expect(screen.getByText("editing item-1-v1")).toBeInTheDocument();
  });

  it("keeps a relation's open state apart from a built-in section of the same name", async () => {
    const user = userEvent.setup();
    render(<Harness item={makeItem({ toOne: ["attributes"] })} />);

    await user.click(screen.getByRole("button", { name: "Attributes" }));

    expect(screen.queryByText("attributes item-1")).not.toBeInTheDocument();
    expect(screen.getByText("to-one attributes open")).toBeInTheDocument();
  });

  it("shows the edited version while editing", () => {
    render(<Harness item={makeItem()} editedItem={makeItem({ id: "item-1-v1" })} />);

    expect(screen.getByText("editing item-1-v1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("puts a cancel button in the Edit button's place, which cancels the update form", async () => {
    const user = userEvent.setup();
    cancelEditForm.mockClear();
    render(<Harness item={makeItem()} editedItem={makeItem({ id: "item-1-v1" })} />);

    await user.click(screen.getByRole("button", { name: "Cancel edit" }));

    expect(cancelEditForm).toHaveBeenCalledOnce();
  });

  it("draws no Edit or Cancel edit button when the caller controls edit mode", () => {
    const { rerender } = render(<Harness item={makeItem()} externalEditControl />);
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();

    rerender(
      <Harness item={makeItem()} editedItem={makeItem({ id: "item-1-v1" })} externalEditControl />,
    );
    expect(screen.getByText("editing item-1-v1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel edit" })).not.toBeInTheDocument();
  });

  it("show=details renders only the attributes and audit trail", () => {
    render(<Harness item={makeItem({ toOne: ["customer"], audit: true })} show="details" />);

    expect(screen.getByText("attributes item-1")).toBeInTheDocument();
    expect(screen.getByText("audit trail")).toBeInTheDocument();
    expect(screen.queryByText("to-one customer open")).not.toBeInTheDocument();
  });

  it("renders relations as rows by default, or as cards of their own", () => {
    const { rerender } = render(<Harness item={makeItem({ toOne: ["customer"] })} />);
    expect(screen.getByText("to-one customer open")).toHaveAttribute("data-variant", "row");

    rerender(
      <Harness item={makeItem({ toOne: ["customer"] })} show="relations" relationVariant="card" />,
    );
    expect(screen.getByText("to-one customer open")).toHaveAttribute("data-variant", "card");
  });

  it("box variant gives every section a box of its own, 18px apart", () => {
    const { container } = render(
      <Harness item={makeItem({ toOne: ["customer"], audit: true })} relationVariant="box" />,
    );

    expect(screen.getByText("to-one customer open")).toHaveAttribute("data-variant", "box");
    expect(container.firstElementChild).toHaveClass("flex", "flex-col", "gap-[18px]");
    // The Attributes box has no list icon next to its title.
    expect(screen.getByText("Attributes").querySelector("svg")).toBeNull();
  });

  describe("History header", () => {
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();

    it("says when the item was last modified once the panel's section is closed", async () => {
      const user = userEvent.setup();
      render(<Harness item={makeItem({ audit: true, modifiedAt: twoDaysAgo })} show="details" />);

      expect(screen.queryByText(/^Modified /)).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "History" }));
      expect(screen.getByText("Modified 2 days ago")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "History" }));
      expect(screen.queryByText(/^Modified /)).not.toBeInTheDocument();
    });

    it("says nothing without a modified date, and not in the boxes", async () => {
      const user = userEvent.setup();
      const { rerender } = render(<Harness item={makeItem({ audit: true })} show="details" />);
      await user.click(screen.getByRole("button", { name: "History" }));
      expect(screen.queryByText(/^Modified /)).not.toBeInTheDocument();

      rerender(
        <Harness
          item={makeItem({ audit: true, modifiedAt: twoDaysAgo })}
          show="details"
          relationVariant="box"
        />,
      );
      // Still closed from the click above.
      expect(screen.queryByText(/^Modified /)).not.toBeInTheDocument();
    });
  });

  describe("compact variant (side by side)", () => {
    it("shows the attributes under a plain heading, with no collapsible header", () => {
      render(<Harness item={makeItem({ audit: true })} show="details" relationVariant="compact" />);

      expect(screen.getByRole("heading", { name: "Attributes" })).toBeInTheDocument();
      expect(screen.getByRole("region", { name: "Attributes" })).toHaveTextContent(
        "attributes item-1",
      );
      // History keeps its collapsible header.
      expect(screen.queryByRole("button", { name: "Attributes" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "History" })).toBeInTheDocument();
    });

    it("keeps Edit reachable next to the heading when the caller draws no Edit button", async () => {
      const user = userEvent.setup();
      const onEditingChange = vi.fn();
      render(
        <Harness
          item={makeItem()}
          show="details"
          relationVariant="compact"
          onEditingChange={onEditingChange}
        />,
      );

      await user.click(screen.getByRole("button", { name: "Edit" }));

      expect(onEditingChange).toHaveBeenCalledWith(true);
    });

    it("draws no Edit button when the caller controls edit mode", () => {
      render(
        <Harness item={makeItem()} show="details" relationVariant="compact" externalEditControl />,
      );

      expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    });

    it("never collapses the attributes: they stay while editing", () => {
      render(
        <Harness
          item={makeItem()}
          editedItem={makeItem({ id: "item-1-v1" })}
          show="details"
          relationVariant="compact"
        />,
      );

      expect(screen.getByText("editing item-1-v1")).toBeInTheDocument();
    });
  });

  describe("required-fields note", () => {
    const note = () => screen.queryByText(/Fields marked/);

    it("shows in the Attributes header of the boxes and of the side-by-side layout while editing", () => {
      const edited = makeItem({ id: "item-1-v1" });
      const { rerender } = render(
        <Harness item={makeItem()} editedItem={edited} relationVariant="box" />,
      );
      expect(note()).toHaveTextContent("Fields marked * are required");

      rerender(
        <Harness item={makeItem()} editedItem={edited} show="details" relationVariant="compact" />,
      );
      expect(note()).toHaveTextContent("Fields marked * are required");
    });

    it("is not there while the attributes are only read", () => {
      const { rerender } = render(<Harness item={makeItem()} relationVariant="box" />);
      expect(note()).not.toBeInTheDocument();

      rerender(<Harness item={makeItem()} show="details" relationVariant="compact" />);
      expect(note()).not.toBeInTheDocument();
    });

    it("sits next to the header's Cancel edit button, which stays", () => {
      render(
        <Harness
          item={makeItem()}
          editedItem={makeItem({ id: "item-1-v1" })}
          relationVariant="box"
        />,
      );

      expect(note()).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Cancel edit" })).toBeInTheDocument();
    });
  });

  describe("linking note", () => {
    const note = () => screen.queryByText(/Linking and unlinking apply straight away/);
    const edited = () => makeItem({ id: "item-1-v1", toMany: ["invoices"] });

    it("shows above the first relation while editing: stacked and in the relations column", () => {
      const { rerender } = render(
        <Harness
          item={makeItem({ toOne: ["customer"] })}
          editedItem={edited()}
          relationVariant="box"
        />,
      );
      expect(note()).toHaveTextContent(
        "Linking and unlinking apply straight away. They are not part of Save changes.",
      );
      expect(
        note()?.nextElementSibling ?? note()?.parentElement?.nextElementSibling,
      ).toHaveTextContent("to-one customer");

      rerender(
        <Harness
          item={makeItem({ toMany: ["invoices"] })}
          editedItem={edited()}
          show="relations"
          relationVariant="compact"
        />,
      );
      expect(note()).toBeInTheDocument();
    });

    it("is not there while the item is only read", () => {
      render(<Harness item={makeItem({ toMany: ["invoices"] })} relationVariant="box" />);

      expect(note()).not.toBeInTheDocument();
    });

    it("is not there without relations, or next to the attributes", () => {
      const { rerender } = render(
        <Harness
          item={makeItem()}
          editedItem={makeItem({ id: "item-1-v1" })}
          relationVariant="box"
        />,
      );
      expect(note()).not.toBeInTheDocument();

      rerender(
        <Harness
          item={makeItem({ toMany: ["invoices"] })}
          editedItem={edited()}
          show="details"
          relationVariant="compact"
        />,
      );
      expect(note()).not.toBeInTheDocument();
    });
  });

  it("show=relations renders only the relations", () => {
    render(
      <Harness
        item={makeItem({ toOne: ["customer"], toMany: ["invoices"], audit: true })}
        show="relations"
      />,
    );

    expect(screen.getByText("to-one customer open")).toBeInTheDocument();
    expect(screen.getByText("to-many invoices closed")).toBeInTheDocument();
    expect(screen.queryByText("attributes item-1")).not.toBeInTheDocument();
    expect(screen.queryByText("audit trail")).not.toBeInTheDocument();
  });
});

describe("hasEntityItemRelations", () => {
  it("is true when the item has a to-one or to-many relation", () => {
    expect(hasEntityItemRelations(makeItem())).toBe(false);
    expect(hasEntityItemRelations(makeItem({ toOne: ["customer"] }))).toBe(true);
    expect(hasEntityItemRelations(makeItem({ toMany: ["invoices"] }))).toBe(true);
  });
});
