import { type ReactNode, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type AuthenticationTokenSupplier,
  ContentGridProblemType,
  type EntityItem,
  EntityItemAttributePlain,
  type EntityItemToOneRelation,
  NavigatorDataProvider,
  ProblemDetailError,
  ToOneRelationSlot,
  createApiClient,
  createContentClient,
  useClearRelation,
  useEntityItemToOneRelation,
  useSetToOneRelation,
} from "@contentgrid/navigator-data";
import { makeProfileEntity } from "@contentgrid/navigator-data/test-fixtures/hal/profile-entity";
import { relationLayoutForPane, useRelationLayout } from "./relation-layout";
import { RelationToOneSection } from "./relation-to-one-section";

vi.mock("@contentgrid/navigator-data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@contentgrid/navigator-data")>();
  return {
    ...actual,
    useEntityItemToOneRelation: vi.fn(),
    useClearRelation: vi.fn(),
    useSetToOneRelation: vi.fn(),
  };
});

/** Stand-in for the search dialog: while open, "Pick" selects an item with a fixed self link. */
vi.mock("./relation-item-search-dialog", () => ({
  RelationItemSearchDialog: ({
    open,
    onSelect,
  }: {
    open: boolean;
    onSelect: (item: { selfLink: { href: string } }) => void;
  }) =>
    open ? (
      <div role="dialog">
        <button
          type="button"
          onClick={() => onSelect({ selfLink: { href: "https://api.example.com/customers/c-2" } })}
        >
          Pick
        </button>
      </div>
    ) : null,
}));

vi.mock("./relation-layout", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./relation-layout")>();
  return { ...actual, useRelationLayout: vi.fn() };
});

const API_URL = "https://api.example.com";
const PROFILE_URL = `${API_URL}/profile`;
const noopSupplier: AuthenticationTokenSupplier = async () => null;

function stringAttribute(name: string, title: string) {
  return {
    name,
    title,
    type: "string",
    readOnly: false,
    _embedded: { "blueprint:constraint": [], "blueprint:search-param": [] },
    _links: {},
  };
}

/** Customers: `name` becomes the reference title (the first string attribute, by default). */
const CUSTOMER_PROFILE = makeProfileEntity(
  {
    name: "customer",
    title: "Customers",
    _links: {
      self: { href: `${PROFILE_URL}/customers` },
      describes: [
        { href: `${API_URL}/customers`, name: "collection", title: "Customers" },
        { href: `${API_URL}/customers/{id}`, name: "item", title: "Customers", templated: true },
      ],
      curies: [
        {
          name: "blueprint",
          href: "https://contentgrid.cloud/rels/blueprint/{rel}",
          templated: true,
        },
      ],
    },
    _embedded: {
      "blueprint:attribute": [
        stringAttribute("name", "Name"),
        stringAttribute("email", "Email"),
        stringAttribute("city", "City"),
      ],
      "blueprint:relation": [],
    },
    _templates: {},
  },
  `${PROFILE_URL}/customers`,
  "customer",
);

function makeCustomer(): EntityItem {
  const values = { name: "Acme Corp", email: "info@acme.test", city: "Ghent" };
  const attributes = Object.entries(values).map(([name, value]) => ({
    value: new EntityItemAttributePlain(name, value),
    profileAttribute: CUSTOMER_PROFILE.getAttribute(name),
  }));
  return {
    id: "c-1",
    profileEntity: CUSTOMER_PROFILE,
    userDefinedAttributes: attributes,
    findAttribute: (name: string) => attributes.find((attr) => attr.value.name === name),
  } as unknown as EntityItem;
}

function makeRelation({ canSet = true, canClear = true } = {}): EntityItemToOneRelation {
  return {
    name: "customer",
    canSet,
    canClear,
    profileRelation: { title: "Customer", getTargetProfile: () => CUSTOMER_PROFILE },
    source: { profileEntity: CUSTOMER_PROFILE },
  } as unknown as EntityItemToOneRelation;
}

/**
 * Mocks the read: `item` linked, `null` an empty slot, or "inaccessible" — the slot is filled but the
 * linked item cannot be read.
 */
function mockLinkedItem(item: EntityItem | null | "inaccessible") {
  const targetUri = item === null ? null : "https://api.example.com/customers/c-1";
  vi.mocked(useEntityItemToOneRelation).mockReturnValue({
    isPending: false,
    isSuccess: true,
    isError: false,
    data: new ToOneRelationSlot(
      { targetUri, etag: targetUri === null ? null : '"rel-v1"' },
      item === "inaccessible" ? null : item,
    ),
  } as unknown as ReturnType<typeof useEntityItemToOneRelation>);
  vi.mocked(useClearRelation).mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
    error: null,
  } as unknown as ReturnType<typeof useClearRelation>);
  vi.mocked(useSetToOneRelation).mockReturnValue({
    mutate: vi.fn(),
    reset: vi.fn(),
    isPending: false,
    error: null,
  } as unknown as ReturnType<typeof useSetToOneRelation>);
}

function renderSection(
  paneWidth: number | undefined,
  props: Partial<Parameters<typeof RelationToOneSection>[0]> = {},
) {
  vi.mocked(useRelationLayout).mockReturnValue(
    relationLayoutForPane(
      paneWidth === undefined ? undefined : { side: "right", width: paneWidth },
    ),
  );
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  function Wrapper({ children }: Readonly<{ children: ReactNode }>) {
    return (
      <QueryClientProvider client={queryClient}>
        <NavigatorDataProvider
          apiFetch={createApiClient(noopSupplier)}
          contentFetch={createContentClient(noopSupplier)}
          profileUrl={PROFILE_URL}
        >
          {children}
        </NavigatorDataProvider>
      </QueryClientProvider>
    );
  }

  // Unlike the to-many section, a to-one section starts expanded — no click needed.
  return render(
    <RelationToOneSection relation={makeRelation()} profiles={[CUSTOMER_PROFILE]} {...props} />,
    { wrapper: Wrapper },
  );
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("RelationToOneSection", () => {
  it("in a narrow pane, shows only the linked item's reference", () => {
    mockLinkedItem(makeCustomer());
    renderSection(320, { onItemClick: vi.fn() });

    expect(screen.getByRole("button", { name: /acme corp/i })).toBeInTheDocument();
    expect(screen.queryByText("Email")).not.toBeInTheDocument();
    expect(screen.queryByText("Ghent")).not.toBeInTheDocument();
  });

  it("with more width, adds further attributes but not the one the reference already shows", () => {
    mockLinkedItem(makeCustomer());
    renderSection(700);

    expect(screen.getByText("Email")).toBeInTheDocument();
    expect(screen.getByText("info@acme.test")).toBeInTheDocument();
    expect(screen.getByText("Ghent")).toBeInTheDocument();
    // "Name" is the reference's title, so it isn't repeated as an attribute label.
    expect(screen.queryByText("Name")).not.toBeInTheDocument();
  });

  it("outside a resizable pane, shows the attributes too", () => {
    mockLinkedItem(makeCustomer());
    renderSection(undefined);

    expect(screen.getByText("Email")).toBeInTheDocument();
  });

  it("calls onItemClick when the reference is clicked", async () => {
    const user = userEvent.setup();
    const onItemClick = vi.fn();
    mockLinkedItem(makeCustomer());
    renderSection(320, { onItemClick });

    await user.click(screen.getByRole("button", { name: /acme corp/i }));

    expect(onItemClick).toHaveBeenCalledWith("customer", "c-1");
  });

  it("offers Unlink when an item is linked and Link when none is, by default", () => {
    mockLinkedItem(makeCustomer());
    const linked = renderSection(320);
    expect(screen.getByRole("button", { name: "Unlink" })).toBeInTheDocument();
    linked.unmount();

    mockLinkedItem(null);
    renderSection(320);
    expect(screen.getByRole("button", { name: "Link" })).toBeInTheDocument();
  });

  it("offers neither Link nor Unlink on a read-only relation", () => {
    const readOnly = makeRelation({ canSet: false, canClear: false });
    mockLinkedItem(makeCustomer());
    const linked = renderSection(320, { relation: readOnly });
    expect(screen.queryByRole("button", { name: "Unlink" })).not.toBeInTheDocument();
    linked.unmount();

    mockLinkedItem(null);
    renderSection(320, { relation: readOnly });
    expect(screen.getByText("No item linked")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Link" })).not.toBeInTheDocument();
  });

  it("shows the reference as plain text, not a button, without onItemClick", () => {
    mockLinkedItem(makeCustomer());
    renderSection(320);

    expect(screen.getByText("Acme Corp")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /acme corp/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /acme corp/i })).not.toBeInTheDocument();
  });

  it("shows the empty state when nothing is linked", () => {
    mockLinkedItem(null);
    renderSection(320);

    expect(screen.getByText("No item linked")).toBeInTheDocument();
  });

  it("treats a filled slot whose linked item cannot be read as linked", () => {
    mockLinkedItem("inaccessible");
    renderSection(320);

    expect(screen.getByText("Linked item is not accessible")).toBeInTheDocument();
    expect(screen.queryByText("No item linked")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Change" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Link" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unlink" })).toBeInTheDocument();
  });

  describe("when linking fails", () => {
    /** Every link attempt fails with `error`; the hook's `error` follows, as useMutation's does. */
    function failLinkingWith(error: Error) {
      vi.mocked(useSetToOneRelation).mockImplementation(() => {
        const [current, setCurrent] = useState<Error | null>(null);
        return {
          mutate: (_uri: string, options?: { onError?: (error: Error) => void }) => {
            setCurrent(error);
            options?.onError?.(error);
          },
          reset: () => setCurrent(null),
          isPending: false,
          error: current,
        } as unknown as ReturnType<typeof useSetToOneRelation>;
      });
    }

    it("closes the dialog on a 412 and shows the problem in the section until dismissed", async () => {
      const user = userEvent.setup();
      mockLinkedItem(makeCustomer());
      failLinkingWith(
        new ProblemDetailError({
          type: ContentGridProblemType.UNSATISFIED_VERSION,
          title: "Precondition Failed",
          status: 412,
        }),
      );
      renderSection(320);

      await user.click(screen.getByRole("button", { name: "Change" }));
      await user.click(screen.getByRole("button", { name: "Pick" }));

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByText("The customer link was changed by someone else")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Dismiss" }));
      expect(screen.queryByText(/changed by someone else/i)).not.toBeInTheDocument();
    });

    it("clears the section's 412 problem when the dialog is opened again", async () => {
      const user = userEvent.setup();
      mockLinkedItem(makeCustomer());
      failLinkingWith(
        new ProblemDetailError({
          type: ContentGridProblemType.UNSATISFIED_VERSION,
          title: "Precondition Failed",
          status: 412,
        }),
      );
      renderSection(320);
      await user.click(screen.getByRole("button", { name: "Change" }));
      await user.click(screen.getByRole("button", { name: "Pick" }));

      await user.click(screen.getByRole("button", { name: "Change" }));

      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.queryByText(/changed by someone else/i)).not.toBeInTheDocument();
    });

    it("keeps the dialog open on other errors, without a problem in the section", async () => {
      const user = userEvent.setup();
      mockLinkedItem(makeCustomer());
      failLinkingWith(
        new ProblemDetailError({
          type: ContentGridProblemType.INTEGRITY_BLIND_RELATION_OVERWRITE,
          title: "Conflict",
          status: 409,
        }),
      );
      renderSection(320);

      await user.click(screen.getByRole("button", { name: "Change" }));
      await user.click(screen.getByRole("button", { name: "Pick" }));

      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });
});
