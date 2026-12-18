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
import type { RequiredFieldsProgress } from "./create-entity-item-container";
import { CreateEntityItemHeader } from "./create-entity-item-header";

const TYPE_HINT = "Switching the type starts a new, empty form.";

function InvoiceHeader({
  requiredFieldsProgress,
}: {
  requiredFieldsProgress?: RequiredFieldsProgress;
}) {
  const { profiles } = useLoadedProfileEntities();
  const invoice = profiles.find(({ name }) => name === "invoice");
  return invoice ? (
    <CreateEntityItemHeader
      profile={invoice}
      onProfileChange={vi.fn()}
      requiredFieldsProgress={requiredFieldsProgress}
    />
  ) : null;
}

function renderInvoiceHeader({
  customerCreatable,
  requiredFieldsProgress,
}: {
  customerCreatable: boolean;
  requiredFieldsProgress?: RequiredFieldsProgress;
}) {
  server.use(
    profileRootWithTwoEntitiesHandler(),
    invoiceProfileHandler(),
    customerProfileHandler({ creatable: customerCreatable }),
  );
  render(<InvoiceHeader requiredFieldsProgress={requiredFieldsProgress} />, {
    wrapper: makeEntityBrowserWrapper(),
  });
}

describe("CreateEntityItemHeader", () => {
  it("titles the page after the entity and shows it selected in the Type dropdown", async () => {
    renderInvoiceHeader({ customerCreatable: true });

    expect(
      await screen.findByRole("heading", { level: 1, name: "New Invoice" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Type" })).toHaveTextContent(/^Invoice$/);
  });

  it("lists another creatable entity and explains what changing the type does", async () => {
    const user = userEvent.setup();
    renderInvoiceHeader({ customerCreatable: true });

    await user.click(await screen.findByRole("combobox", { name: "Type" }));

    expect(await screen.findByRole("option", { name: /Customer/ })).toBeInTheDocument();
    expect(screen.getByText(TYPE_HINT)).toBeInTheDocument();
  });

  it("shows no Type dropdown and no hint when no other entity can be created", async () => {
    renderInvoiceHeader({ customerCreatable: false });

    expect(await screen.findByRole("heading", { level: 1, name: "New Invoice" })).toBeVisible();
    expect(screen.queryByRole("combobox", { name: "Type" })).not.toBeInTheDocument();
    expect(screen.queryByText(TYPE_HINT)).not.toBeInTheDocument();
  });

  it("counts the required fields still empty, one segment per field", async () => {
    renderInvoiceHeader({
      customerCreatable: true,
      requiredFieldsProgress: { filled: 1, total: 3 },
    });

    expect(await screen.findByText("2 required fields left")).toBeInTheDocument();
    const progressBar = screen.getByRole("progressbar", { name: "Required fields filled" });
    expect(progressBar).toHaveAttribute("aria-valuenow", "1");
    expect(progressBar.children).toHaveLength(3);
  });

  it("draws one continuous bar when there are too many required fields for segments", async () => {
    renderInvoiceHeader({
      customerCreatable: true,
      requiredFieldsProgress: { filled: 4, total: 10 },
    });

    const progressBar = await screen.findByRole("progressbar", { name: "Required fields filled" });
    expect(progressBar.children).toHaveLength(1);
  });

  it("says when every required field is filled", async () => {
    renderInvoiceHeader({
      customerCreatable: true,
      requiredFieldsProgress: { filled: 2, total: 2 },
    });

    expect(await screen.findByText("All required fields filled")).toBeInTheDocument();
  });
});
