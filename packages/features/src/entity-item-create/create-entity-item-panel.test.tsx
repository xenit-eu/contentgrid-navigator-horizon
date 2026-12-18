import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
  useNavigate,
  useSearch,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useLoadedProfileEntities } from "@contentgrid/navigator-data";
import {
  customerProfileHandler,
  invoiceProfileHandler,
  profileRootWithTwoEntitiesHandler,
} from "@contentgrid/navigator-data/test-fixtures/msw/entity-browser-fixtures";
import { server } from "../../test-setup";
import { makeEntityBrowserWrapper } from "../test-utils/entity-browser-wrapper";
import { CreateEntityItemPanel } from "./create-entity-item-panel";

/**
 * Opens the picked entity's create form in place by navigating, as the view does, so the
 * unsaved-changes guard sees each switch. "Open Customer" stands in for another way to the customer's
 * create form, such as the sidebar.
 */
function CreatePage({ initialEntityName }: Readonly<{ initialEntityName: string }>) {
  const { profiles } = useLoadedProfileEntities();
  const { entity = initialEntityName } = useSearch({ strict: false }) as { entity?: string };
  const navigate = useNavigate();
  const openCreateForm = (entityName: string) =>
    void navigate({ to: "/", search: { entity: entityName } });
  const profile = profiles.find(({ name }) => name === entity);
  return (
    <>
      <button onClick={() => openCreateForm("customer")}>Open Customer</button>
      {profile && (
        <CreateEntityItemPanel
          profile={profile}
          onProfileChange={(next) => openCreateForm(next.name)}
        />
      )}
    </>
  );
}

function renderCreatePage({
  entityName = "invoice",
  customerCreatable = true,
  numberRequired = false,
} = {}) {
  server.use(
    profileRootWithTwoEntitiesHandler(),
    invoiceProfileHandler({ numberRequired }),
    customerProfileHandler({ creatable: customerCreatable }),
  );
  // The unsaved-changes guard needs a router.
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => <CreatePage initialEntityName={entityName} />,
    }),
    history: createMemoryHistory(),
  });
  render(<RouterProvider router={router} />, { wrapper: makeEntityBrowserWrapper() });
  return router;
}

async function pickType(user: ReturnType<typeof userEvent.setup>, title: string) {
  await user.click(await screen.findByRole("combobox", { name: "Type" }));
  await user.click(await screen.findByRole("option", { name: new RegExp(title) }));
}

describe("CreateEntityItemPanel", () => {
  it("puts focus back on the Type dropdown after switching the type", async () => {
    const user = userEvent.setup();
    renderCreatePage();

    await pickType(user, "Customer");

    expect(await screen.findByRole("heading", { level: 1, name: "New Customer" })).toBeVisible();
    expect(screen.getByRole("combobox", { name: "Type" })).toHaveFocus();
  });

  it("starts an empty form on another type after leaving unsaved changes, focus on the Type dropdown", async () => {
    const user = userEvent.setup();
    renderCreatePage();
    await user.type(await screen.findByLabelText(/Invoice Number/), "INV-1");

    await pickType(user, "Customer");
    await user.click(await screen.findByRole("button", { name: "Leave" }));

    expect(await screen.findByRole("heading", { level: 1, name: "New Customer" })).toBeVisible();
    await vi.waitFor(() => expect(screen.getByRole("combobox", { name: "Type" })).toHaveFocus());
    // The customer's create form has no fields.
    expect(screen.getByText(/has no fields/)).toHaveTextContent("Customer has no fields");
    expect(screen.getByRole("button", { name: "Create Customer" })).toBeInTheDocument();

    await pickType(user, "Invoice");

    expect(await screen.findByLabelText(/Invoice Number/)).toHaveValue("");
  });

  it("tells the user when every required field is filled", async () => {
    const user = userEvent.setup();
    renderCreatePage({ numberRequired: true });
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("1 required field left");

    await user.type(screen.getByLabelText(/Invoice Number/), "INV-1");

    expect(status).toHaveTextContent("All required fields filled");
  });

  it("counts the required fields of the new form after switching the type", async () => {
    const user = userEvent.setup();
    renderCreatePage({ numberRequired: true });
    await user.type(await screen.findByLabelText(/Invoice Number/), "INV-1");

    await pickType(user, "Customer");
    await user.click(await screen.findByRole("button", { name: "Leave" }));
    // The customer's create form has no fields, so nothing is left to count.
    expect(await screen.findByRole("heading", { level: 1, name: "New Customer" })).toBeVisible();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    await pickType(user, "Invoice");
    expect(await screen.findByRole("status")).toHaveTextContent("1 required field left");
  });

  it("leaves focus alone when a form opens some other way, even the type picked before", async () => {
    const user = userEvent.setup();
    const router = renderCreatePage({ entityName: "customer" });
    await pickType(user, "Invoice");
    expect(await screen.findByRole("heading", { level: 1, name: "New Invoice" })).toBeVisible();

    const openCustomer = screen.getByRole("button", { name: "Open Customer" });
    await user.click(openCustomer);
    expect(await screen.findByRole("heading", { level: 1, name: "New Customer" })).toBeVisible();
    expect(openCustomer).toHaveFocus();

    router.history.back();

    expect(await screen.findByRole("heading", { level: 1, name: "New Invoice" })).toBeVisible();
    expect(openCustomer).toHaveFocus();
  });

  it("leaves the Type dropdown alone when leaving the picked type's form some other way", async () => {
    const user = userEvent.setup();
    renderCreatePage({ entityName: "customer" });
    await pickType(user, "Invoice");
    await user.type(await screen.findByLabelText(/Invoice Number/), "INV-1");

    await user.click(screen.getByRole("button", { name: "Open Customer" }));
    await user.click(await screen.findByRole("button", { name: "Leave" }));

    expect(await screen.findByRole("heading", { level: 1, name: "New Customer" })).toBeVisible();
    await vi.waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByRole("combobox", { name: "Type" })).not.toHaveFocus();
  });

  it("leaves focus alone when the picked type's form opens some other way after Stay", async () => {
    const user = userEvent.setup();
    renderCreatePage();
    await user.type(await screen.findByLabelText(/Invoice Number/), "INV-1");
    await pickType(user, "Customer");
    await user.click(await screen.findByRole("button", { name: "Stay" }));

    const openCustomer = screen.getByRole("button", { name: "Open Customer" });
    await user.click(openCustomer);
    await user.click(await screen.findByRole("button", { name: "Leave" }));

    expect(await screen.findByRole("heading", { level: 1, name: "New Customer" })).toBeVisible();
    await vi.waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByRole("combobox", { name: "Type" })).not.toHaveFocus();
  });

  it("shows no create header for an entity the user can't create", async () => {
    renderCreatePage({ entityName: "customer", customerCreatable: false });

    expect(await screen.findByText(/You can't create/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });
});
