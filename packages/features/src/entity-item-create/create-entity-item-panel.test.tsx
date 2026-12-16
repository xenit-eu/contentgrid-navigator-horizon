import { useState } from "react";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { useLoadedProfileEntities } from "@contentgrid/navigator-data";
import {
  customerProfileHandler,
  invoiceProfileHandler,
  profileRootWithTwoEntitiesHandler,
} from "@contentgrid/navigator-data/test-fixtures/msw/entity-browser-fixtures";
import { server } from "../../test-setup";
import { makeEntityBrowserWrapper } from "../test-utils/entity-browser-wrapper";
import { CreateEntityItemPanel } from "./create-entity-item-panel";

/** Opens the picked entity's create form in place, as the view does. */
function CreatePage({ initialEntityName }: Readonly<{ initialEntityName: string }>) {
  const { profiles } = useLoadedProfileEntities();
  const [entityName, setEntityName] = useState(initialEntityName);
  const profile = profiles.find(({ name }) => name === entityName);
  return profile ? (
    <CreateEntityItemPanel profile={profile} onProfileChange={(next) => setEntityName(next.name)} />
  ) : null;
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
}

async function pickType(user: ReturnType<typeof userEvent.setup>, title: string) {
  await user.click(screen.getByRole("combobox", { name: "Type" }));
  await user.click(await screen.findByRole("option", { name: new RegExp(title) }));
}

describe("CreateEntityItemPanel", () => {
  it("starts an empty form on another type, keeping focus on the Type dropdown", async () => {
    const user = userEvent.setup();
    renderCreatePage();
    await user.type(await screen.findByLabelText(/Invoice Number/), "INV-1");

    await pickType(user, "Customer");

    expect(await screen.findByRole("heading", { level: 1, name: "New Customer" })).toBeVisible();
    expect(screen.getByRole("combobox", { name: "Type" })).toHaveFocus();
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
    // The customer's create form has no fields, so nothing is left to count.
    expect(await screen.findByRole("heading", { level: 1, name: "New Customer" })).toBeVisible();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    await pickType(user, "Invoice");
    expect(await screen.findByRole("status")).toHaveTextContent("1 required field left");
  });

  it("shows no create header for an entity the user can't create", async () => {
    renderCreatePage({ entityName: "customer", customerCreatable: false });

    expect(await screen.findByText(/You can't create/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });
});
