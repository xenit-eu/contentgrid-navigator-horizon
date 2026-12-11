import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { textField } from "./test-fixtures";
import { TextRenderer } from "./text-renderer";

describe("TextRenderer", () => {
  it("renders label and value", () => {
    render(<TextRenderer {...textField()} value="Acme Corp" onChange={vi.fn()} />);
    expect(screen.getByText("Name")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("Acme Corp");
  });

  it("falls back to an empty string for a non-string value", () => {
    render(<TextRenderer {...textField()} value={undefined} onChange={vi.fn()} />);
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it("calls onChange with the raw input string", () => {
    const onChange = vi.fn();
    render(<TextRenderer {...textField()} value="" onChange={onChange} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Acme" } });
    expect(onChange).toHaveBeenCalledWith("Acme");
  });

  it("marks the input read-only when the field is read-only", () => {
    render(<TextRenderer {...textField({ readOnly: true })} value="" onChange={vi.fn()} />);
    expect(screen.getByRole("textbox")).toHaveAttribute("readonly");
  });

  // Required-marker and description/error display are FieldShell's own logic — see field-shell.test.tsx.
  it("marks the input aria-invalid when there is an error", () => {
    render(<TextRenderer {...textField()} value="" onChange={vi.fn()} error="Name is required" />);
    expect(screen.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
  });

  it('sets the native input type to "email" when format is "email"', () => {
    render(<TextRenderer {...textField({ format: "email" })} value="" onChange={vi.fn()} />);
    expect(screen.getByRole("textbox")).toHaveAttribute("type", "email");
  });

  it('defaults the native input type to "text" when no format is given', () => {
    render(<TextRenderer {...textField()} value="" onChange={vi.fn()} />);
    expect(screen.getByRole("textbox")).toHaveAttribute("type", "text");
  });
});
