import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Chip } from "./chip";

describe("Chip", () => {
  it("renders label text", () => {
    render(<Chip label="Finance" />);
    expect(screen.getByText("Finance")).toBeInTheDocument();
  });

  it("renders field prefix when field prop is provided", () => {
    render(<Chip label="Active" field="Status" />);
    expect(screen.getByText(/Status:/)).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
  });

  it("shows remove button when removable is true and onRemove is provided", () => {
    render(<Chip label="Finance" removable onRemove={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Remove Finance filter" })).toBeInTheDocument();
  });

  it("does not show remove button when removable is false", () => {
    render(<Chip label="Finance" />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("clicking remove button calls onRemove", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    render(<Chip label="Finance" removable onRemove={onRemove} />);
    await user.click(screen.getByRole("button", { name: "Remove Finance filter" }));
    expect(onRemove).toHaveBeenCalledOnce();
  });

  it("renders with neutral tone by default without throwing", () => {
    const { container } = render(<Chip label="Tag" />);
    expect(container.querySelector("[data-slot='chip']")).toBeInTheDocument();
  });

  it("renders with applied tone without throwing", () => {
    const { container } = render(<Chip label="Tag" tone="applied" />);
    expect(container.querySelector("[data-slot='chip']")).toBeInTheDocument();
  });
});

describe("Chip with a search mode", () => {
  it("renders the mode as its own segment between field and value", () => {
    const { container } = render(
      <Chip
        field="Title"
        mode="starts with"
        label="Alpha"
        modeIcon={<span data-testid="mode-icon" />}
      />,
    );
    const chip = container.querySelector("[data-slot='chip']")!;
    expect(chip).toHaveTextContent("Title: starts withAlpha");
    expect(container.querySelector("[data-slot='chip-mode']")).toHaveTextContent("starts with");
    expect(screen.getByTestId("mode-icon")).toBeInTheDocument();
  });

  it("renders a value icon next to the value", () => {
    render(<Chip field="Urgent" label="True" valueIcon={<span data-testid="value-icon" />} />);
    expect(screen.getByTestId("value-icon")).toBeInTheDocument();
  });

  it("names the remove button after field and value by default", () => {
    render(<Chip field="Status" label="Approved" removable onRemove={vi.fn()} />);
    expect(
      screen.getByRole("button", { name: "Remove Status Approved filter" }),
    ).toBeInTheDocument();
  });

  it("uses a custom remove label", () => {
    render(<Chip label="Approved" removable onRemove={vi.fn()} removeLabel="Clear status" />);
    expect(screen.getByRole("button", { name: "Clear status" })).toBeInTheDocument();
  });

  it("shows a long value in full as a tooltip", () => {
    render(<Chip label="A very long value that will be truncated" />);
    expect(screen.getByText("A very long value that will be truncated")).toHaveAttribute(
      "title",
      "A very long value that will be truncated",
    );
  });

  it("makes the body a button when onClick is set, separate from remove", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const onRemove = vi.fn();
    render(
      <Chip
        field="Title"
        label="Alpha"
        removable
        onRemove={onRemove}
        onClick={onClick}
        clickLabel="Edit filter"
      />,
    );
    await user.click(screen.getByRole("button", { name: /^Edit filter\s*Title:\s*Alpha$/ }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onRemove).not.toHaveBeenCalled();
  });

  it("names the body button from its visible text, behind the hidden prefix", () => {
    render(
      <Chip
        field="Title"
        mode="starts with"
        label="Alpha"
        onClick={() => {}}
        clickLabel="Edit filter"
      />,
    );
    const body = screen.getByRole("button", {
      name: /^Edit filter\s*Title:\s*starts with\s*Alpha$/,
    });
    expect(body).not.toHaveAttribute("aria-label");
  });

  it("announces the description of a clickable warning chip as the button's description", () => {
    render(
      <Chip
        tone="warning"
        field="Title"
        label="Alpha"
        description="Not applied by this search form"
        onClick={() => {}}
        clickLabel="Edit filter"
      />,
    );
    const body = screen.getByRole("button", { name: /^Edit filter\s*Title:\s*Alpha$/ });
    expect(body).toHaveAccessibleDescription("Not applied by this search form");
  });

  it("reads the description once when a clickable chip has no clickLabel", () => {
    render(<Chip tone="warning" label="Alpha" description="Not applied" onClick={() => {}} />);
    const body = screen.getByRole("button", { name: "Alpha" });
    expect(body).toHaveAccessibleDescription("Not applied");
  });
});
