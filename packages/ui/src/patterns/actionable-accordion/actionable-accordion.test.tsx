import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ActionableAccordion } from "./actionable-accordion";

function renderAccordion(overrides: Partial<Parameters<typeof ActionableAccordion>[0]> = {}) {
  return render(
    <ActionableAccordion title="Invoices" {...overrides}>
      {overrides.children ?? <p>Invoice list</p>}
    </ActionableAccordion>,
  );
}

describe("ActionableAccordion", () => {
  it("renders the title and children", () => {
    renderAccordion();
    expect(screen.getByText("Invoices")).toBeInTheDocument();
    expect(screen.getByText("Invoice list")).toBeInTheDocument();
  });

  it("renders a composite title (e.g. title + badge) as given, with no opinion on its shape", () => {
    renderAccordion({
      title: (
        <>
          Invoices <span data-testid="badge">3</span>
        </>
      ),
    });
    expect(screen.getByText("Invoices")).toBeInTheDocument();
    expect(screen.getByTestId("badge")).toBeInTheDocument();
  });

  it("row variant: an 18px side inset, and it toggles", async () => {
    const user = userEvent.setup();
    renderAccordion({ variant: "row" });
    const trigger = screen.getByRole("button", { name: "Invoices" });
    expect(trigger.parentElement?.parentElement).toHaveClass("px-[18px]");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("renders caller-supplied actions in the header", () => {
    renderAccordion({ actions: <button type="button">Link Invoices</button> });
    expect(screen.getByRole("button", { name: "Link Invoices" })).toBeInTheDocument();
  });

  it("renders no button besides the accordion trigger when actions is omitted", () => {
    renderAccordion();
    // The only button present should be the trigger itself, not an empty actions wrapper's content
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("clicking the trigger toggles the content without affecting actions", async () => {
    const user = userEvent.setup();
    renderAccordion({ actions: <button type="button">Link Invoices</button> });
    expect(screen.getByText("Invoice list")).toBeVisible();
    await user.click(screen.getByRole("button", { name: /^invoices/i }));
    expect(screen.queryByText("Invoice list")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Link Invoices" })).toBeInTheDocument();
  });

  it("keeps the chevron after the title in the card variant", () => {
    renderAccordion({ variant: "card" });
    expect(screen.getByRole("button", { name: "Invoices" })).not.toHaveClass("flex-row-reverse");
  });

  it.each(["row", "box", "compact"] as const)(
    "puts the chevron before the title (%s variant)",
    (variant) => {
      renderAccordion({ variant });
      const trigger = screen.getByRole("button", { name: "Invoices" });
      // The chevron is last in the DOM and drawn first: the trigger lays out in reverse.
      expect(trigger).toHaveClass("flex-row-reverse");
      expect(trigger.querySelector("svg")).not.toBeNull();
    },
  );

  it.each([
    ["box", "rounded-xl"],
    ["compact", "rounded-[10px]"],
  ] as const)("the %s variant is a bordered box of its own", (variant, radius) => {
    const { container } = renderAccordion({ variant });
    const item = container.querySelector("[data-slot=accordion-item]");
    expect(item).toHaveClass("border", radius);
  });

  it("the box variants draw the line under the header only while open", async () => {
    const user = userEvent.setup();
    renderAccordion({ variant: "box" });
    expect(screen.getByText("Invoice list").parentElement).toHaveClass("border-t");

    await user.click(screen.getByRole("button", { name: /^invoices/i }));
    expect(screen.queryByText("Invoice list")).not.toBeInTheDocument();
  });
});
