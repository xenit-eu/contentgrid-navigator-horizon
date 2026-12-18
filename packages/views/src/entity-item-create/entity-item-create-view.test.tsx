import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { EntityItem, ProfileEntity } from "@contentgrid/navigator-data";
import {
  CUSTOMER_COLLECTION_URL,
  CUSTOMER_PROFILE_URL,
  createFixtureFetch,
  customerProfileBody,
} from "../test-fixtures/item-detail";
import { createItemDetailTestHarness } from "../test-fixtures/item-detail-harness";
import { EntityItemCreateView } from "./entity-item-create-view";

// The form needs a router for its unsaved-changes guard; stand-ins expose the callbacks the view wires.
// The real `createFormHasFileField` stays, so the padding tests check the real decision.
vi.mock("@contentgrid/features/entity-item-create", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@contentgrid/features/entity-item-create")>()),
  CreateEntityItemPanel: (props: {
    profile: ProfileEntity;
    onProfileChange: (profile: ProfileEntity) => void;
    onCreated: (item: EntityItem) => void;
    onCancel: () => void;
    onRelationItemClick: (entityName: string, id: string) => void;
    onRelationItemCreateNew: (entityName: string) => void;
    onViewLinkedItem: (item: EntityItem) => void;
  }) => {
    return (
      <div data-testid="create-form" data-entity={props.profile.name}>
        <button onClick={() => props.onProfileChange({ name: "invoice" } as ProfileEntity)}>
          Change type
        </button>
        <button onClick={() => props.onCreated({ id: "cust-042" } as EntityItem)}>Created</button>
        <button onClick={props.onCancel}>Cancel</button>
        <button onClick={() => props.onRelationItemClick("invoice", "inv-1")}>Relation item</button>
        <button onClick={() => props.onRelationItemCreateNew("invoice")}>Relation create</button>
        <button
          onClick={() =>
            props.onViewLinkedItem({ profileEntity: { name: "company" }, id: "c-9" } as EntityItem)
          }
        >
          Already linked item
        </button>
      </div>
    );
  },
}));

function renderView(props: Partial<Parameters<typeof EntityItemCreateView>[0]> = {}) {
  const harness = createItemDetailTestHarness();
  render(<EntityItemCreateView entityName="customer" {...props} />, { wrapper: harness.Wrapper });
  return harness;
}

/** The fixture fetch, with a create form on `customer` holding the given properties. */
function fetchWithCreateForm(properties: Array<{ name: string; type: string }>) {
  const fixture = createFixtureFetch();
  const profileBody = {
    ...customerProfileBody,
    _templates: {
      "create-form": {
        method: "POST",
        target: CUSTOMER_COLLECTION_URL,
        contentType: "multipart/form-data",
        properties,
      },
    },
  };
  return async (input: Request | string | URL): Promise<Response> => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== CUSTOMER_PROFILE_URL) return fixture.fetch(input);
    return new Response(JSON.stringify(profileBody), {
      headers: { "Content-Type": "application/hal+json" },
    });
  };
}

function renderWithCreateForm(
  properties: Array<{ name: string; type: string }>,
  props: Partial<Parameters<typeof EntityItemCreateView>[0]> = {},
) {
  const harness = createItemDetailTestHarness({ fetchFn: fetchWithCreateForm(properties) });
  render(<EntityItemCreateView entityName="customer" {...props} />, { wrapper: harness.Wrapper });
}

describe("EntityItemCreateView", () => {
  it("shows the entity's create form under a Home › collection › New trail", async () => {
    renderView();

    expect(await screen.findByTestId("create-form")).toHaveAttribute("data-entity", "customer");
    expect(screen.getByRole("link", { name: "Home" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Customers" })).toBeInTheDocument();
    expect(document.querySelector("[aria-current='page']")).toHaveTextContent("New Customer");
  });

  it("opens the new item once created, and the collection on Cancel", async () => {
    const { recording } = renderView();

    await userEvent.click(await screen.findByRole("button", { name: "Created" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(recording.calls).toEqual([
      { method: "openItem", args: ["customer", "cust-042"] },
      { method: "openEntityItemCollection", args: ["customer"] },
    ]);
  });

  it("opens a relation's item, its create form and an already linked item in a new tab", async () => {
    const { recording } = renderView();

    await userEvent.click(await screen.findByRole("button", { name: "Relation item" }));
    await userEvent.click(screen.getByRole("button", { name: "Relation create" }));
    await userEvent.click(screen.getByRole("button", { name: "Already linked item" }));

    expect(recording.calls).toEqual([
      { method: "openItem", args: ["invoice", "inv-1", { openInNewTab: true }] },
      { method: "openCreateItem", args: ["invoice", { openInNewTab: true }] },
      { method: "openItem", args: ["company", "c-9", { openInNewTab: true }] },
    ]);
  });

  it("opens another entity's create form when the form's type changes", async () => {
    const { recording } = renderView();

    await userEvent.click(await screen.findByRole("button", { name: "Change type" }));

    expect(recording.calls).toEqual([{ method: "openCreateItem", args: ["invoice"] }]);
  });

  it("goes home and to the collection through the breadcrumbs", async () => {
    const { recording } = renderView();

    await userEvent.click(await screen.findByRole("link", { name: "Customers" }));
    await userEvent.click(screen.getByRole("link", { name: "Home" }));

    expect(recording.calls).toEqual([
      { method: "openEntityItemCollection", args: ["customer"] },
      { method: "openHome", args: [] },
    ]);
  });

  it("draws no toolbar when hidden", async () => {
    renderView({ toolbar: false });

    expect(await screen.findByTestId("create-form")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Home" })).not.toBeInTheDocument();
  });

  it("adds the host's toolbar actions", async () => {
    renderView({ toolbar: { actions: <button>Host action</button> } });

    expect(await screen.findByRole("button", { name: "Host action" })).toBeInTheDocument();
  });

  it("shows an unknown entity as not available, going back home", async () => {
    const { recording } = renderView({ entityName: "nope" });

    expect(await screen.findByText("This nope isn't available")).toBeInTheDocument();
    expect(screen.queryByTestId("create-form")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Back to home" }));
    expect(recording.calls).toEqual([{ method: "openHome", args: [] }]);
  });

  // The page area is the form's direct parent in both page layouts.
  it("drops the page padding when the create form has a file field", async () => {
    renderWithCreateForm([
      { name: "name", type: "text" },
      { name: "document", type: "file" },
    ]);

    expect((await screen.findByTestId("create-form")).parentElement).not.toHaveClass("py-6");
  });

  it("keeps the page padding when the create form has no file field", async () => {
    renderWithCreateForm([{ name: "name", type: "text" }]);

    expect((await screen.findByTestId("create-form")).parentElement).toHaveClass("py-6");
  });

  it("drops the page padding without a toolbar too", async () => {
    renderWithCreateForm([{ name: "document", type: "file" }], { toolbar: false });

    expect((await screen.findByTestId("create-form")).parentElement).not.toHaveClass("py-6");
  });
});
