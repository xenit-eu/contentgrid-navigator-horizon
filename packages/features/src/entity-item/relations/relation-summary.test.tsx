import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type EntityItem,
  type EntityItemToManyRelation,
  type EntityItemToOneRelation,
  useEntityItemToManyRelation,
  useEntityItemToOneRelation,
} from "@contentgrid/navigator-data";
import { EntityItemRelationSummary } from "./relation-summary";

vi.mock("@contentgrid/navigator-data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@contentgrid/navigator-data")>();
  return {
    ...actual,
    useEntityItemToOneRelation: vi.fn(),
    useEntityItemToManyRelation: vi.fn(),
  };
});

function makeRelation<T>(name: string, title?: string): T {
  return { name, profileRelation: { title } } as unknown as T;
}

function makeItem(
  toOneRelations: EntityItemToOneRelation[],
  toManyRelations: EntityItemToManyRelation[] = [],
): EntityItem {
  return { toOneRelations, toManyRelations } as unknown as EntityItem;
}

function mockToOne(state: Partial<{ isPending: boolean; isSuccess: boolean; data: unknown }>) {
  vi.mocked(useEntityItemToOneRelation).mockReturnValue({
    isPending: false,
    isSuccess: false,
    data: undefined,
    ...state,
  } as unknown as ReturnType<typeof useEntityItemToOneRelation>);
}

function mockToMany(state: Partial<{ isPending: boolean; data: unknown }>) {
  vi.mocked(useEntityItemToManyRelation).mockReturnValue({
    isPending: false,
    data: undefined,
    ...state,
  } as unknown as ReturnType<typeof useEntityItemToManyRelation>);
}

afterEach(() => {
  vi.mocked(useEntityItemToOneRelation).mockReset();
  vi.mocked(useEntityItemToManyRelation).mockReset();
});

describe("EntityItemRelationSummary", () => {
  it("renders nothing for an item without relations", () => {
    const { container } = render(<EntityItemRelationSummary item={makeItem([])} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("counts a linked to-one relation as 1 and an empty one as 0", () => {
    vi.mocked(useEntityItemToOneRelation).mockImplementation(
      (relation) =>
        ({
          isPending: false,
          isSuccess: true,
          // The linked customer is not readable (target null), but the slot is filled: it counts.
          data: {
            resource: {
              targetUri:
                relation?.name === "customer" ? "https://api.example.com/customers/c-1" : null,
              etag: null,
            },
            target: null,
          },
        }) as unknown as ReturnType<typeof useEntityItemToOneRelation>,
    );
    render(
      <EntityItemRelationSummary
        item={makeItem([
          makeRelation("customer", "Customer"),
          makeRelation("supplier", "Supplier"),
        ])}
      />,
    );

    // The count chip also carries a screen-reader description ("1 result").
    const entries = screen.getAllByRole("listitem");
    expect(entries[0]).toHaveTextContent(/^Customer11 result$/);
    expect(entries[1]).toHaveTextContent(/^Supplier00 results$/);
  });

  it("shows a to-many relation's total and falls back to the relation name without a title", () => {
    mockToMany({ data: { totalItems: { count: 12, isEstimated: false } } });
    render(
      <EntityItemRelationSummary item={makeItem([], [makeRelation("invoices", undefined)])} />,
    );

    expect(screen.getByRole("listitem")).toHaveTextContent(/^invoices1212 results$/);
  });

  it("shows a loading count while a relation is pending", () => {
    mockToOne({ isPending: true });
    mockToMany({ isPending: true });
    render(
      <EntityItemRelationSummary
        item={makeItem(
          [makeRelation("customer", "Customer")],
          [makeRelation("invoices", "Invoices")],
        )}
      />,
    );

    expect(screen.getAllByText("Loading count")).toHaveLength(2);
  });

  it("labels the row 'Jump to', puts the name before the count and mutes a zero count", () => {
    mockToOne({
      isSuccess: true,
      data: { resource: { targetUri: null, etag: null }, target: null },
    });
    mockToMany({ data: { totalItems: { count: 3, isEstimated: true } } });
    render(
      <EntityItemRelationSummary
        item={makeItem(
          [makeRelation("customer", "Customer")],
          [makeRelation("invoices", "Invoices")],
        )}
      />,
    );

    expect(screen.getByText("Jump to")).toBeInTheDocument();
    const [zero, estimated] = screen.getAllByRole("listitem");
    expect(zero.querySelector('[data-slot="relation-count"]')).toHaveClass("text-muted-foreground");
    expect(estimated).toHaveTextContent(/^Invoices3~about 3 results$/);
  });

  it("fades a chip while its count loads and leaves the pill off a count that is not available", () => {
    mockToOne({ isPending: true });
    mockToMany({ isPending: false, data: undefined });
    render(
      <EntityItemRelationSummary
        item={makeItem(
          [makeRelation("customer", "Customer")],
          [makeRelation("invoices", "Invoices")],
        )}
        onRelationClick={vi.fn()}
      />,
    );

    const loading = screen.getByRole("button", { name: /Customer/ });
    expect(loading).toHaveClass("opacity-45", "cursor-not-allowed");
    expect(loading).toBeDisabled();
    const unavailable = screen.getByRole("button", { name: "Invoices" });
    expect(unavailable).not.toHaveClass("opacity-45");
    expect(unavailable).toBeEnabled();
    expect(unavailable.querySelector('[data-slot="relation-count"]')).toBeNull();
  });

  it("does not call onRelationClick for a chip whose count is still loading", async () => {
    const user = userEvent.setup();
    const onRelationClick = vi.fn();
    mockToOne({ isPending: true });
    render(
      <EntityItemRelationSummary
        item={makeItem([makeRelation("customer", "Customer")])}
        onRelationClick={onRelationClick}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Customer/ }));

    expect(onRelationClick).not.toHaveBeenCalled();
  });

  it("renders plain entries without a click handler", () => {
    mockToOne({
      isSuccess: true,
      data: { resource: { targetUri: null, etag: null }, target: null },
    });
    render(<EntityItemRelationSummary item={makeItem([makeRelation("customer", "Customer")])} />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("Customer")).toBeInTheDocument();
  });

  it("calls onRelationClick with the relation's name", async () => {
    const user = userEvent.setup();
    const onRelationClick = vi.fn();
    mockToOne({
      isSuccess: true,
      data: { resource: { targetUri: null, etag: null }, target: null },
    });
    mockToMany({ data: { totalItems: { count: 3, isEstimated: true } } });
    render(
      <EntityItemRelationSummary
        item={makeItem(
          [makeRelation("customer", "Customer")],
          [makeRelation("invoices", "Invoices")],
        )}
        onRelationClick={onRelationClick}
        className="extra"
      />,
    );

    expect(screen.getByRole("list", { name: "Relation summary" })).toHaveClass("extra");
    await user.click(screen.getByRole("button", { name: /Customer/ }));
    await user.click(screen.getByRole("button", { name: /Invoices/ }));
    expect(onRelationClick.mock.calls).toEqual([["customer"], ["invoices"]]);
  });
});
