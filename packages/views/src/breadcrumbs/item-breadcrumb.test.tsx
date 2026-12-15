import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeAllAttributeItem } from "@contentgrid/navigator-data/test-fixtures/hal/all-attribute-item";
import { Breadcrumb, BreadcrumbList } from "@contentgrid/ui";
import { createItemDetailTestHarness } from "../test-fixtures/item-detail-harness";
import { ItemBreadcrumb } from "./item-breadcrumb";

const LONG_TITLE = "Quarterly maintenance contract for the north warehouse site";

describe("ItemBreadcrumb", () => {
  it("cuts an item title over 40 characters, with the full title on hover", async () => {
    const { Wrapper } = createItemDetailTestHarness();
    render(
      <Breadcrumb>
        <BreadcrumbList>
          <ItemBreadcrumb entityItem={makeAllAttributeItem({ text: LONG_TITLE })} />
        </BreadcrumbList>
      </Breadcrumb>,
      { wrapper: Wrapper },
    );

    await userEvent.hover(screen.getByText("Quarterly maintenance contract for the n…"));
    expect(await screen.findByRole("tooltip")).toHaveTextContent(LONG_TITLE);
  });

  it("is the current page when nothing follows it, and a link to the item when something does", () => {
    const { Wrapper } = createItemDetailTestHarness();
    const item = makeAllAttributeItem({ text: "Northwind" });
    const { rerender } = render(
      <Breadcrumb>
        <BreadcrumbList>
          <ItemBreadcrumb entityItem={item} />
        </BreadcrumbList>
      </Breadcrumb>,
      { wrapper: Wrapper },
    );
    expect(screen.getByRole("link")).toHaveAttribute("aria-current", "page");

    rerender(
      <Breadcrumb>
        <BreadcrumbList>
          <ItemBreadcrumb entityItem={item}>
            <li>next</li>
          </ItemBreadcrumb>
        </BreadcrumbList>
      </Breadcrumb>,
    );
    expect(screen.getByRole("link")).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link")).toHaveAttribute("href");
  });

  it("calls onNavigate instead of opening the item when its link is clicked", async () => {
    const { Wrapper, recording } = createItemDetailTestHarness();
    const onNavigate = vi.fn();
    render(
      <Breadcrumb>
        <BreadcrumbList>
          <ItemBreadcrumb
            entityItem={makeAllAttributeItem({ text: "Northwind" })}
            onNavigate={onNavigate}
          >
            <li>next</li>
          </ItemBreadcrumb>
        </BreadcrumbList>
      </Breadcrumb>,
      { wrapper: Wrapper },
    );

    await userEvent.click(screen.getByRole("link"));

    expect(onNavigate).toHaveBeenCalledOnce();
    expect(recording.calls).toEqual([]);
  });
});
