import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FieldShell } from "./field-shell";

describe("FieldShell", () => {
  it("shows a required marker when required", () => {
    render(
      <FieldShell name="due_date" label="Due date" required>
        <input id="due_date" />
      </FieldShell>,
    );
    expect(screen.getByText("*")).toBeInTheDocument();
  });

  it("keeps the description when there is an error", () => {
    render(
      <FieldShell
        name="due_date"
        label="Due date"
        required={false}
        description="When this is due"
        error="Due date is required"
      >
        <input id="due_date" />
      </FieldShell>,
    );
    expect(screen.getByText("When this is due")).toBeInTheDocument();
    expect(screen.getByText("Due date is required")).toBeInTheDocument();
  });

  it("keeps a hidden label as the control's accessible name, but visually hidden", () => {
    render(
      <FieldShell name="due_date" label="Due date" required={false} hideLabel>
        <input id="due_date" />
      </FieldShell>,
    );
    expect(screen.getByRole("textbox", { name: "Due date" })).toBeInTheDocument();
    expect(screen.getByText("Due date")).toHaveClass("sr-only");
  });
});
