import type { ReactElement, ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as renderBare, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AttributeKind,
  type AuthenticationTokenSupplier,
  type EntityItem,
  type EntityItemAttribute,
  type EntityItemToManyRelation,
  type EntityItemToOneRelation,
  NavigatorDataProvider,
  createApiClient,
  createContentClient,
} from "@contentgrid/navigator-data";
import { makeAllAttributeItem } from "@contentgrid/navigator-data/test-fixtures/hal/all-attribute-item";
import { EntityItemPreviewDetails } from "./entity-item-preview-details";

const hooks = vi.hoisted(() => ({
  toOne: vi.fn(),
  toMany: vi.fn(),
}));

vi.mock("@contentgrid/navigator-data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@contentgrid/navigator-data")>();
  return {
    ...actual,
    useEntityItemToOneRelation: hooks.toOne,
    useEntityItemToManyRelation: hooks.toMany,
    useLoadedProfileEntities: () => ({ profiles: [] }),
  };
});

const noopSupplier: AuthenticationTokenSupplier = async () => null;

function Wrapper({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <NavigatorDataProvider
        apiFetch={createApiClient(noopSupplier)}
        contentFetch={createContentClient(noopSupplier)}
        profileUrl="https://api.example.com/profile"
      >
        {children}
      </NavigatorDataProvider>
    </QueryClientProvider>
  );
}

function render(ui: ReactElement) {
  return renderBare(ui, { wrapper: Wrapper });
}

function fakeAttribute(name: string, value: string): EntityItemAttribute {
  return { value: { kind: AttributeKind.PLAIN, name, value } } as unknown as EntityItemAttribute;
}

/** An item with its four audit attributes, which the fixture only has nested. */
function auditedItem() {
  const item = makeAllAttributeItem();
  vi.spyOn(item, "createdDate", "get").mockReturnValue(fakeAttribute("cd", "2026-05-15T10:00:00Z"));
  vi.spyOn(item, "createdBy", "get").mockReturnValue(fakeAttribute("cb", "Agent LLM"));
  vi.spyOn(item, "modifiedDate", "get").mockReturnValue(
    fakeAttribute("md", new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString()),
  );
  vi.spyOn(item, "modifiedBy", "get").mockReturnValue(fakeAttribute("mb", "Sam Peeters"));
  return item;
}

afterEach(() => {
  vi.restoreAllMocks();
  hooks.toOne.mockReset();
  hooks.toMany.mockReset();
});

/** The relation as far as the details look at it: a name, a title and a target profile. */
function fakeRelation(name: string, title: string, hasTarget = true) {
  return {
    name,
    profileRelation: { title, getTargetProfile: () => (hasTarget ? {} : undefined) },
  };
}

function withRelations(
  item: EntityItem,
  toOne: ReturnType<typeof fakeRelation>[],
  toMany: ReturnType<typeof fakeRelation>[],
) {
  vi.spyOn(item, "toOneRelations", "get").mockReturnValue(
    toOne as unknown as EntityItemToOneRelation[],
  );
  vi.spyOn(item, "toManyRelations", "get").mockReturnValue(
    toMany as unknown as EntityItemToManyRelation[],
  );
  return item;
}

function linked(id: string, text: string) {
  const item = makeAllAttributeItem({ text });
  vi.spyOn(item, "id", "get").mockReturnValue(id);
  return item;
}

/** A to-one read that links `linked(id, text)`. */
function linkedSlot(id: string, text: string) {
  return {
    resource: { targetUri: `https://api.example.com/suppliers/${id}`, etag: null },
    target: linked(id, text),
  };
}

const EMPTY_SLOT = { resource: { targetUri: null, etag: null }, target: null };

function rowPill(container: HTMLElement, term: string): Element | null | undefined {
  const dt = Array.from(container.querySelectorAll("dt")).find((el) => el.textContent === term);
  return dt?.nextElementSibling?.querySelector('[data-slot="status-pill"]');
}

describe("EntityItemPreviewDetails", () => {
  it("shows a true/false attribute with a value as a pill, and every attribute as a label/value list", () => {
    const { container } = render(
      <EntityItemPreviewDetails item={makeAllAttributeItem({ boolean: true })} />,
    );

    const pill = container.querySelector('[data-slot="status-pill"]');
    expect(pill).toHaveTextContent("Boolean");
    // Not colour alone: the pill carries an icon and a hidden "yes".
    expect(pill?.querySelector("svg")).not.toBeNull();
    expect(pill?.parentElement).toHaveTextContent("Boolean: yes");
    expect(pill?.className).toContain("266B49");
    // The row shows a green True pill.
    expect(rowPill(container, "Boolean")).toHaveTextContent("True");
    expect(rowPill(container, "Boolean")?.className).toContain("266B49");
    // The same attribute stays in the list.
    const labels = Array.from(container.querySelectorAll("dt")).map((dt) => dt.textContent);
    expect(labels).toContain("Boolean");
    expect(labels).toContain("Text");
    expect(screen.getByText("Test string")).toBeInTheDocument();
    // The last row has no divider.
    const cells = container.querySelectorAll("dt, dd");
    expect(cells[cells.length - 1].closest("dl")).toHaveClass(
      "[&>:nth-last-child(-n+2)]:border-b-0",
    );
  });

  it("tells a false pill from a true one without colour, and lists it as False", () => {
    const { container } = render(
      <EntityItemPreviewDetails item={makeAllAttributeItem({ boolean: false })} />,
    );

    const pill = container.querySelector('[data-slot="status-pill"]');
    expect(pill).toHaveTextContent("Boolean");
    expect(pill?.parentElement).toHaveTextContent("Boolean: no");
    expect(pill?.parentElement).not.toHaveTextContent("Boolean: yes");
    // False is red (the danger status), under the title and in the list.
    expect(pill?.className).toContain("B3261E");
    expect(rowPill(container, "Boolean")).toHaveTextContent("False");
    expect(rowPill(container, "Boolean")?.className).toContain("B3261E");
  });

  it("keeps a true/false attribute without a value in the list as a Not set pill, with no pill under the title", () => {
    const { container } = render(
      <EntityItemPreviewDetails item={makeAllAttributeItem({ boolean: null })} />,
    );

    const titlePills = Array.from(container.querySelectorAll('[data-slot="status-pill"]')).filter(
      (pill) => pill.closest("dd") === null,
    );
    expect(titlePills).toHaveLength(0);
    expect(rowPill(container, "Boolean")).toHaveTextContent("Not set");
    expect(Array.from(container.querySelectorAll("dt")).map((dt) => dt.textContent)).toContain(
      "Boolean",
    );
  });

  it("shows one history line from the audit attributes, leaving out parts without a value", () => {
    const { container, rerender } = render(<EntityItemPreviewDetails item={auditedItem()} />);
    expect(container.querySelector("p")?.textContent).toBe(
      `Created ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date("2026-05-15T10:00:00Z"))} by Agent LLM · Last modified 2 days ago by Sam Peeters`,
    );

    const modifiedOnly = auditedItem();
    vi.spyOn(modifiedOnly, "createdDate", "get").mockReturnValue(undefined);
    vi.spyOn(modifiedOnly, "createdBy", "get").mockReturnValue(undefined);
    rerender(<EntityItemPreviewDetails item={modifiedOnly} />);
    expect(container.querySelector("p")?.textContent).toBe(
      "Last modified 2 days ago by Sam Peeters",
    );

    // The fixture has no audit attributes of its own at this level: no line.
    rerender(<EntityItemPreviewDetails item={makeAllAttributeItem()} />);
    expect(container.querySelector("p")).toBeNull();
  });

  it("has no Relations heading without relations", () => {
    render(<EntityItemPreviewDetails item={makeAllAttributeItem()} />);
    expect(screen.queryByText("Relations")).not.toBeInTheDocument();
  });

  it("shows a to-one relation with its title, 'one item' and the linked item's name", () => {
    hooks.toOne.mockReturnValue({
      isPending: false,
      isError: false,
      isSuccess: true,
      data: linkedSlot("s1", "Northwind"),
    });
    render(
      <EntityItemPreviewDetails
        item={withRelations(makeAllAttributeItem(), [fakeRelation("supplier", "Supplier")], [])}
      />,
    );

    expect(screen.getByText("Relations")).toBeInTheDocument();
    expect(screen.getByText("Supplier")).toBeInTheDocument();
    expect(screen.getByText("one item")).toBeInTheDocument();
    expect(screen.getAllByText("Northwind").length).toBeGreaterThan(0);
  });

  it("says so when a to-one relation's linked item cannot be read", () => {
    hooks.toOne.mockReturnValue({
      isPending: false,
      isError: false,
      isSuccess: true,
      data: {
        resource: { targetUri: "https://api.example.com/suppliers/s1", etag: null },
        target: null,
      },
    });
    render(
      <EntityItemPreviewDetails
        item={withRelations(makeAllAttributeItem(), [fakeRelation("supplier", "Supplier")], [])}
      />,
    );

    expect(screen.getByText("Linked item is not accessible")).toBeInTheDocument();
    expect(screen.queryByText("No item linked")).not.toBeInTheDocument();
  });

  it("says so when a to-one relation links nothing, and while it loads", () => {
    hooks.toOne.mockReturnValue({
      isPending: false,
      isError: false,
      isSuccess: true,
      data: EMPTY_SLOT,
    });
    const { rerender, container } = render(
      <EntityItemPreviewDetails
        item={withRelations(makeAllAttributeItem(), [fakeRelation("supplier", "Supplier")], [])}
      />,
    );
    expect(screen.getByText("No item linked")).toBeInTheDocument();

    hooks.toOne.mockReturnValue({ isPending: true, isError: false, isSuccess: false });
    rerender(
      <EntityItemPreviewDetails
        item={withRelations(makeAllAttributeItem(), [fakeRelation("supplier", "Supplier")], [])}
      />,
    );
    expect(container.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
  });

  it("shows a to-many relation with its count, the first two items and 'and N more'", () => {
    hooks.toMany.mockReturnValue({
      isPending: false,
      isError: false,
      isSuccess: true,
      data: {
        isEmpty: false,
        totalItems: { count: 4, isEstimated: false },
        items: [linked("a", "Widget"), linked("b", "Gadget"), linked("c", "Gizmo")],
      },
    });
    render(
      <EntityItemPreviewDetails
        item={withRelations(makeAllAttributeItem(), [], [fakeRelation("lineItems", "Line items")])}
      />,
    );

    const box = screen.getByText("Line items").closest("div")!.parentElement!;
    expect(within(box).getByText("4")).toBeInTheDocument();
    expect(within(box).getByText("Widget")).toBeInTheDocument();
    expect(within(box).getByText("Gadget")).toBeInTheDocument();
    expect(within(box).queryByText("Gizmo")).not.toBeInTheDocument();
    expect(within(box).getByText("and 2 more")).toBeInTheDocument();
  });

  it("marks an estimated total, and shows an empty to-many relation with a 0", () => {
    hooks.toMany.mockReturnValue({
      isPending: false,
      isError: false,
      isSuccess: true,
      data: {
        isEmpty: false,
        totalItems: { count: 40, isEstimated: true },
        items: [linked("a", "Widget"), linked("b", "Gadget")],
      },
    });
    const { rerender } = render(
      <EntityItemPreviewDetails
        item={withRelations(makeAllAttributeItem(), [], [fakeRelation("lineItems", "Line items")])}
      />,
    );
    expect(screen.getByText("~40")).toBeInTheDocument();
    expect(screen.getByText("and about 38 more")).toBeInTheDocument();

    hooks.toMany.mockReturnValue({
      isPending: false,
      isError: false,
      isSuccess: true,
      data: { isEmpty: true, totalItems: { count: 0, isEstimated: false }, items: [] },
    });
    rerender(
      <EntityItemPreviewDetails
        item={withRelations(makeAllAttributeItem(), [], [fakeRelation("lineItems", "Line items")])}
      />,
    );
    const box = screen.getByText("Line items").closest("div")!.parentElement!;
    expect(within(box).getByText("0")).toBeInTheDocument();
    expect(screen.getByText("No items linked")).toBeInTheDocument();
  });

  it("says when the linked entity's profile is unavailable", () => {
    hooks.toMany.mockReturnValue({
      isPending: false,
      isError: false,
      isSuccess: true,
      data: {
        isEmpty: false,
        totalItems: { count: 1, isEstimated: false },
        items: [linked("a", "W")],
      },
    });
    render(
      <EntityItemPreviewDetails
        item={withRelations(
          makeAllAttributeItem(),
          [],
          [fakeRelation("approvals", "Approvals", false)],
        )}
      />,
    );
    expect(screen.getByText(/can't be shown/)).toBeInTheDocument();
  });
});
