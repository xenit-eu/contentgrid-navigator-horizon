import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Calendar } from "./calendar";

describe("Calendar", () => {
  it("renders without throwing", () => {
    const { container } = render(<Calendar />);
    expect(container.querySelector("[data-slot='calendar']")).toBeInTheDocument();
  });

  it("renders Phosphor navigation icons (svg) for prev/next chevrons", () => {
    const { container } = render(<Calendar />);
    // Calendar nav renders SVGs for CaretLeft, CaretRight (navigation arrows)
    const svgs = container.querySelectorAll("svg");
    expect(svgs.length).toBeGreaterThan(0);
  });

  it("names a day button after the number it shows, then the full date", () => {
    render(<Calendar mode="single" defaultMonth={new Date(2026, 10, 1)} showOutsideDays={false} />);
    const day = screen.getByRole("button", { name: /^29 November 2026, Sunday/ });
    expect(day).toHaveTextContent("29");
    expect(day.getAttribute("aria-label")).toMatch(/^29 /);
  });

  it("adds the selected state after the date", () => {
    render(
      <Calendar
        mode="single"
        selected={new Date(2026, 10, 29)}
        defaultMonth={new Date(2026, 10)}
      />,
    );
    expect(
      screen.getByRole("button", { name: "29 November 2026, Sunday, selected" }),
    ).toBeVisible();
  });

  it("renders with captionLayout=dropdown-years without throwing", () => {
    const { container } = render(<Calendar captionLayout="dropdown-years" />);
    expect(container.querySelector("[data-slot='calendar']")).toBeInTheDocument();
  });
});
