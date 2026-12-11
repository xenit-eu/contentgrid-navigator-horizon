import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  invoiceProfileHandler,
  invoiceProfileHandlerNoCreate,
  profileRootHandler,
} from "@contentgrid/navigator-data/test-fixtures/msw/entity-browser-fixtures";
import { server } from "../../test-setup";
import { makeEntityBrowserWrapper } from "../test-utils/entity-browser-wrapper";
import { ClassifyCreateEntityItemPanel } from "./classify-create-entity-item-panel";

function renderPanel(onSelect = vi.fn()) {
  render(<ClassifyCreateEntityItemPanel onSelect={onSelect} onCancel={vi.fn()} />, {
    wrapper: makeEntityBrowserWrapper(),
  });
}

describe("ClassifyCreateEntityItemPanel", () => {
  it("enables Continue once an entity is chosen and passes that entity on", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    server.use(profileRootHandler(), invoiceProfileHandler());
    renderPanel(onSelect);

    const continueButton = await screen.findByRole("button", { name: "Continue" });
    expect(continueButton).toBeDisabled();

    await user.click(await screen.findByRole("radio", { name: /Invoice/ }));
    await user.click(continueButton);

    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ name: "invoice" }));
  });

  it("says there is nothing to create when no entity has a create form", async () => {
    server.use(profileRootHandler(), invoiceProfileHandlerNoCreate());
    renderPanel();

    expect(await screen.findByText("There is nothing you can create.")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });
});
