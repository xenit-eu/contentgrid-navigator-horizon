import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../../primitives/accordion";
import { Card, CardContent, CardHeader } from "../../primitives/card";

export interface ActionableAccordionProps {
  /** Header title, rendered as the accordion trigger's label — pass a fragment to include a badge/marker next to it. */
  title: ReactNode;
  /** Shown right after the title but outside the trigger, for something with its own click
   *  (e.g. an info button); a button can't sit inside the trigger button. */
  titleAddon?: ReactNode;
  /** Extra content rendered in the header, right-aligned, outside the collapsible trigger — e.g. Link/Unlink-all buttons. The caller owns these actions entirely; this component has no opinion on what they are. */
  actions?: ReactNode;
  /** The section's own content (table, list, loading/error state), shown when expanded */
  children: ReactNode;
  /** Controls expanded state. Omit to let the accordion manage its own state, expanded by default. */
  open?: boolean;
  /** Called with the new expanded state on trigger click. Required when `open` is provided. */
  onOpenChange?: (open: boolean) => void;
  /**
   * `"card"` (default) wraps the section in its own `Card`. `"row"` drops the card chrome and
   * renders a flat, full-width row with a top border, for stacking several sections as a
   * collapsible list inside one surrounding card. `"box"` is a box of its own with a bold header
   * (the item page's stacked sections), and `"compact"` a smaller one with a 10px radius (the
   * item page's relations beside the attributes). The box variants divide header and body with a
   * line only while open. `"row"`, `"box"` and `"compact"` put the chevron before the title;
   * `"card"` keeps it after the title.
   */
  variant?: "card" | "row" | "box" | "compact";
}

/**
 * Generic "collapsible card" wrapper: a `Card` containing a single-item `Accordion` (title +
 * expand/collapse) with an optional header actions slot. Deliberately just chrome — like `Card`
 * itself, it has no domain knowledge of relations, permissions, or mutations. Callers compose
 * their own header content (counts, badges) into `title` and their own buttons/dialogs into
 * `actions`, so this stays a simple, reusable import wherever a collapsible section is needed,
 * instead of every caller re-implementing the Card+Accordion boilerplate from scratch.
 */
export function ActionableAccordion({
  title,
  titleAddon,
  actions,
  children,
  open,
  onOpenChange,
  variant = "card",
}: Readonly<ActionableAccordionProps>) {
  const controlledProps =
    open === undefined
      ? { defaultValue: "section" }
      : {
          value: open ? "section" : "",
          onValueChange: (value: string) => onOpenChange?.(value === "section"),
        };
  if (variant === "box" || variant === "compact") {
    const isBox = variant === "box";
    return (
      <Accordion type="single" collapsible {...controlledProps}>
        <AccordionItem
          value="section"
          className={cn(
            "bg-background border last:border-b",
            isBox ? "rounded-xl" : "rounded-[10px]",
          )}
        >
          {/* As in the row variant: the trigger's overlay makes the whole header toggle, and the
              actions sit above it. */}
          <div
            className={cn(
              "relative flex items-center justify-between gap-2",
              isBox ? "px-[18px] py-3.5" : "px-3 py-2.5",
            )}
          >
            <AccordionTrigger className="flex-1 flex-row-reverse items-center justify-end gap-2.5 py-0 hover:no-underline after:absolute after:inset-0 [&>svg]:translate-y-0">
              <span
                className={cn(
                  "flex items-center",
                  isBox ? "text-sm font-bold" : "text-[13.5px] font-semibold",
                )}
              >
                {title}
              </span>
            </AccordionTrigger>
            {actions && <div className="relative z-10 flex items-center gap-2">{actions}</div>}
          </div>
          <AccordionContent
            className={cn("border-t", isBox ? "px-[18px] pt-1.5 pb-3" : "px-3 py-2 pb-3")}
          >
            {children}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    );
  }
  if (variant === "row") {
    return (
      <Accordion type="single" collapsible {...controlledProps}>
        <AccordionItem value="section" className="border-t border-b-0">
          {/* The trigger's `after:` overlay stretches its hit area over the whole row, so a click
              anywhere toggles it; the actions sit above the overlay (`relative z-10`) so they keep
              their own clicks. */}
          <div className="relative flex items-center justify-between gap-2 px-[18px] hover:bg-hover">
            <AccordionTrigger className="flex-1 flex-row-reverse items-center justify-end gap-2.5 py-3 hover:no-underline after:absolute after:inset-0 [&>svg]:translate-y-0">
              <span className="text-[13.5px] font-semibold">{title}</span>
            </AccordionTrigger>
            {titleAddon && <div className="relative z-10 flex items-center">{titleAddon}</div>}
            {actions && <div className="relative z-10 flex items-center gap-2">{actions}</div>}
          </div>
          <AccordionContent className="px-[18px] pt-0 pb-3">{children}</AccordionContent>
        </AccordionItem>
      </Accordion>
    );
  }
  return (
    <Card className="py-4 gap-4">
      <Accordion type="single" collapsible {...controlledProps}>
        <AccordionItem value="section" className="border-none">
          <CardHeader className="pb-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <AccordionTrigger className="flex-none gap-2 p-0 hover:no-underline [&_svg]:size-4 [&_svg]:box-content [&_svg]:rounded-full [&_svg]:p-1 [&_svg]:-m-1 [&_svg]:transition-colors [&:hover_svg]:bg-accent">
                  <span className="text-sm font-semibold">{title}</span>
                </AccordionTrigger>
                {titleAddon}
              </div>
              {actions && <div className="flex items-center gap-2">{actions}</div>}
            </div>
          </CardHeader>
          <AccordionContent>
            <CardContent>{children}</CardContent>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </Card>
  );
}
