import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { IconBadge } from "./icon-badge";

describe("IconBadge", () => {
  it("renders the icon", () => {
    render(<IconBadge icon={<span data-testid="icon" />} />);
    expect(screen.getByTestId("icon")).toBeInTheDocument();
  });

  it("renders as a span when no onClick is given", () => {
    const { container } = render(<IconBadge icon={<span />} />);
    const badge = container.querySelector('[data-slot="icon-badge"]');
    expect(badge?.tagName).toBe("SPAN");
  });

  it("renders as a button and calls onClick when given", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<IconBadge icon={<span />} onClick={onClick} aria-label="Change icon" />);

    const button = screen.getByRole("button", { name: "Change icon" });
    await user.click(button);

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("defaults to the default variant", () => {
    const { container } = render(<IconBadge icon={<span />} />);
    expect(container.querySelector('[data-slot="icon-badge"]')).toHaveAttribute(
      "data-variant",
      "default",
    );
  });

  it("reflects an explicit variant", () => {
    const { container } = render(<IconBadge icon={<span />} variant="lg" />);
    expect(container.querySelector('[data-slot="icon-badge"]')).toHaveAttribute(
      "data-variant",
      "lg",
    );
  });

  it("mixes the given color into the background", () => {
    const { container } = render(<IconBadge icon={<span />} color="oklch(0.55 0.17 155)" />);
    const badge = container.querySelector('[data-slot="icon-badge"]') as HTMLElement;
    expect(badge.style.backgroundColor).toBe(
      "color-mix(in oklch, oklch(0.55 0.17 155) 65%, transparent 35%)",
    );
  });

  it("falls back to the theme's muted-foreground color when no color is given", () => {
    const { container } = render(<IconBadge icon={<span />} />);
    const badge = container.querySelector('[data-slot="icon-badge"]') as HTMLElement;
    expect(badge.style.backgroundColor).toBe(
      "color-mix(in oklch, var(--muted-foreground) 65%, transparent)",
    );
  });

  it("uses a lighter color-mix percentage when muted", () => {
    const { container } = render(<IconBadge icon={<span />} color="oklch(0.55 0.17 155)" muted />);
    const badge = container.querySelector('[data-slot="icon-badge"]') as HTMLElement;
    expect(badge.style.backgroundColor).toBe(
      "color-mix(in oklch, oklch(0.55 0.17 155) 30%, transparent 70%)",
    );
  });

  it("switches the icon to white text when not muted", () => {
    const { container } = render(<IconBadge icon={<span />} />);
    expect(container.querySelector('[data-slot="icon-badge"]')).toHaveClass("text-white");
  });

  it("does not force white text when muted", () => {
    const { container } = render(<IconBadge icon={<span />} muted />);
    expect(container.querySelector('[data-slot="icon-badge"]')).not.toHaveClass("text-white");
  });

  it("uses a transparent background with a border and text in the given color when outlined", () => {
    const { container } = render(
      <IconBadge icon={<span />} color="oklch(0.55 0.17 155)" outlined />,
    );
    const badge = container.querySelector('[data-slot="icon-badge"]') as HTMLElement;
    expect(badge).toHaveClass("border");
    expect(badge).not.toHaveClass("text-white");
    expect(badge.style.backgroundColor).toBe("transparent");
    expect(badge.style.borderColor).toBe("oklch(0.55 0.17 155)");
    expect(badge.style.color).toBe("oklch(0.55 0.17 155)");
  });

  it("falls back to the theme's muted-foreground color when outlined with no color given", () => {
    const { container } = render(<IconBadge icon={<span />} outlined />);
    const badge = container.querySelector('[data-slot="icon-badge"]') as HTMLElement;
    expect(badge.style.borderColor).toBe("var(--muted-foreground)");
    expect(badge.style.color).toBe("var(--muted-foreground)");
  });

  it("combines with muted: keeps the soft fill, adds a full-color border and icon", () => {
    const { container } = render(
      <IconBadge icon={<span />} color="oklch(0.55 0.17 155)" muted outlined />,
    );
    const badge = container.querySelector('[data-slot="icon-badge"]') as HTMLElement;
    expect(badge).toHaveClass("border");
    expect(badge).not.toHaveClass("text-white");
    expect(badge.style.backgroundColor).toBe(
      "color-mix(in oklch, oklch(0.55 0.17 155) 30%, transparent 70%)",
    );
    expect(badge.style.borderColor).toBe("oklch(0.55 0.17 155)");
    expect(badge.style.color).toBe("oklch(0.55 0.17 155)");
  });

  it("puts the icon in the given color on a soft tint of it, without a border, when tinted", () => {
    const { container } = render(
      <IconBadge icon={<span />} color="oklch(0.55 0.17 155)" tinted outlined />,
    );
    const badge = container.querySelector('[data-slot="icon-badge"]') as HTMLElement;
    expect(badge.style.getPropertyValue("--badge-color")).toBe("oklch(0.55 0.17 155)");
    expect(badge).toHaveClass("bg-(--badge-color)/15", "text-(--badge-color)");
    expect(badge).not.toHaveClass("border");
    expect(badge).not.toHaveClass("text-white");
  });

  it("only renders as a hoverable button when clickable", () => {
    const { container: withoutClick } = render(<IconBadge icon={<span />} />);
    const plain = withoutClick.querySelector('[data-slot="icon-badge"]');
    expect(plain?.tagName).toBe("SPAN");
    expect(plain).not.toHaveClass("hover:bg-accent");

    const { container: withClick } = render(<IconBadge icon={<span />} onClick={vi.fn()} />);
    const clickable = withClick.querySelector('[data-slot="icon-badge"]');
    expect(clickable?.tagName).toBe("BUTTON");
    expect(clickable).toHaveClass("hover:bg-accent");
  });
});
