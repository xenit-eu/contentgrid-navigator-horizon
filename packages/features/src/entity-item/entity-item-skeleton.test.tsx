import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EntityItemSkeleton } from "./entity-item-skeleton";

describe("EntityItemSkeleton", () => {
  it("is announced as a busy status with hidden text", () => {
    render(<EntityItemSkeleton />);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveTextContent("Loading…");
  });

  it("draws bars for the eyebrow and title, and a box with four rows of two bars", () => {
    const { container } = render(<EntityItemSkeleton />);
    const bars = [...container.querySelectorAll<HTMLElement>('[data-slot="skeleton"]')];
    expect(bars).toHaveLength(2 + 4 * 2);
    expect(bars.slice(0, 2).map((bar) => bar.style.width)).toEqual(["70px", "260px"]);
    expect(bars.slice(2).map((bar) => bar.style.width)).toEqual([
      "110px",
      "200px",
      "90px",
      "150px",
      "120px",
      "180px",
      "80px",
      "120px",
    ]);
    for (const bar of bars) expect(bar).toHaveClass("animate-none", "bg-[#dfe8f0]");
  });
});
