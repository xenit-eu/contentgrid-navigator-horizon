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

  it("shows the description when there is no error", () => {
    render(
      <FieldShell name="due_date" label="Due date" required={false} description="When this is due">
        <input id="due_date" />
      </FieldShell>,
    );
    expect(screen.getByText("When this is due")).toBeInTheDocument();
  });

  it("shows the error instead of the description", () => {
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
    expect(screen.getByText("Due date is required")).toBeInTheDocument();
    expect(screen.queryByText("When this is due")).not.toBeInTheDocument();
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

  describe("modified", () => {
    it("tags the label as Modified, beside it, and gives the controls an amber border", () => {
      const { container } = render(
        <FieldShell name="due_date" label="Due date" required modified>
          <input id="due_date" />
        </FieldShell>,
      );

      expect(screen.getByText("Modified")).toBeInTheDocument();
      // The tag is not part of the label, so the control's name stays the label's text.
      expect(screen.getByLabelText(/^Due date\*$/)).toBeInTheDocument();
      expect(container.firstElementChild?.className).toContain(
        "[&_:where(.border-input)]:border-warning",
      );
    });

    it("renders exactly as before when not modified", () => {
      const { container } = render(
        <FieldShell name="due_date" label="Due date" required>
          <input id="due_date" />
        </FieldShell>,
      );

      expect(screen.queryByText("Modified")).not.toBeInTheDocument();
      expect(container.firstElementChild?.className).toBe("space-y-1.5");
    });

    it("keeps a visually hidden label free of the tag", () => {
      render(
        <FieldShell name="due_date" label="Due date" required={false} hideLabel modified>
          <input id="due_date" />
        </FieldShell>,
      );

      expect(screen.queryByText("Modified")).not.toBeInTheDocument();
    });
  });
});
