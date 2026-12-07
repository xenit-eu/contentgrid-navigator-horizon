import type { ReactNode } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SEARCH_BAR_PROFILE_ROOT_URL,
  makeSearchBarProfiles,
  searchBarHandlers,
} from "@contentgrid/navigator-data/test-fixtures/msw/search-bar-fixtures";
import { server } from "../../test-setup";
import { useEntityDisplayPreferencesStore } from "../preferences/entity-display-preferences-store";
import { makeSearchBarWrapper } from "../test-utils/search-bar-wrapper";
import { EntitySearchBar } from "./entity-search-bar";

const { searchBar } = makeSearchBarProfiles();
const SEARCH_INPUT = `Search ${searchBar.title}`;

function renderBar(
  filters: Record<string, string> = {},
  actions?: ReactNode,
  hideClearAll?: boolean,
) {
  const onFiltersChange = vi.fn();
  const Wrapper = makeSearchBarWrapper();
  render(
    <Wrapper>
      <EntitySearchBar
        profileEntity={searchBar}
        filters={filters}
        onFiltersChange={onFiltersChange}
        actions={actions}
        hideClearAll={hideClearAll}
      />
    </Wrapper>,
  );
  return { onFiltersChange };
}

const quickFilters = () => screen.getByRole("toolbar", { name: "Quick filters" });
const toneOf = (button: HTMLElement) =>
  button.closest("[data-slot='filter-button']")?.getAttribute("data-tone");

describe("EntitySearchBar", () => {
  beforeEach(() => {
    server.use(...searchBarHandlers());
  });
  afterEach(() => {
    useEntityDisplayPreferencesStore.setState({ overrides: {} });
  });

  it("renders the selector + input, the quick filters and the chips", () => {
    renderBar({ "title~prefix": "Al" });
    expect(screen.getByRole("list", { name: "Active filters" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Search in" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: SEARCH_INPUT })).toBeInTheDocument();
    expect(quickFilters()).toBeInTheDocument();
  });

  it("names the input after the entity it searches, apart from the Apply search button", () => {
    renderBar();
    expect(searchBar.title).toBeTruthy();
    expect(screen.getByRole("combobox", { name: SEARCH_INPUT })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply search" })).toBeInTheDocument();
  });

  it("switches search off when no attribute is included, but keeps the active filters", () => {
    useEntityDisplayPreferencesStore
      .getState()
      .setOverride(SEARCH_BAR_PROFILE_ROOT_URL, "search-bar", { searchAttributes: [] });
    renderBar({ "customer.name~prefix": "Ac" });

    expect(screen.getByRole("list", { name: "Active filters" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Search in" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: SEARCH_INPUT })).not.toBeInTheDocument();
    expect(screen.queryByRole("toolbar", { name: "Quick filters" })).not.toBeInTheDocument();
  });

  it("takes no space for the chip row when nothing is filtered", () => {
    renderBar();
    expect(screen.queryByRole("list", { name: "Active filters" })).not.toBeInTheDocument();
  });

  it("shows a filter key the search form does not know as a warning chip that can be removed", async () => {
    const user = userEvent.setup();
    const { onFiltersChange } = renderBar({ foo: "bar", "title~prefix": "Al" });

    const list = screen.getByRole("list", { name: "Active filters" });
    const [known, unknown] = within(list).getAllByRole("listitem");
    expect(known!.querySelector("[data-slot='chip']")).toHaveAttribute("data-tone", "applied");
    const chip = unknown!.querySelector("[data-slot='chip']");
    expect(chip).toHaveAttribute("data-tone", "warning");
    expect(chip).toHaveAttribute("title", "Not applied by this search form");

    await user.click(within(unknown!).getByRole("button", { name: "Remove filter foo is bar" }));
    expect(onFiltersChange).toHaveBeenCalledWith({ "title~prefix": "Al" });
  });

  it("shows a filter set elsewhere (e.g. the advanced dialog) as an active quick filter with an ×", async () => {
    const user = userEvent.setup();
    const { onFiltersChange } = renderBar({ "received_at~from": "2026-10-01T00:00:00.000Z" });

    const receivedAt = within(quickFilters()).getByRole("button", { name: "Received at" });
    expect(toneOf(receivedAt)).toBe("active");

    await user.click(
      within(quickFilters()).getByRole("button", { name: "Clear Received at filter" }),
    );
    expect(onFiltersChange).toHaveBeenCalledWith({});
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it.each([
    [{ "quantity~gte": "3" }, "Quantity"],
    [{ status: "approved" }, "Status: approved"],
  ])("marks the quick filter active for %j", (filters, name) => {
    renderBar(filters);
    expect(toneOf(within(quickFilters()).getByRole("button", { name }))).toBe("active");
  });

  it("keeps the boolean quick filter's green / red tone instead of blue", () => {
    renderBar({ urgent: "false" });
    expect(toneOf(within(quickFilters()).getByRole("button", { name: /Urgent: false/ }))).toBe(
      "negative",
    );
  });

  it("removes a filter at once when its chip is closed", async () => {
    const user = userEvent.setup();
    const { onFiltersChange } = renderBar({ "title~prefix": "Al", urgent: "true" });
    await user.click(screen.getByRole("button", { name: "Remove filter Title starts with Al" }));
    expect(onFiltersChange).toHaveBeenCalledWith({ urgent: "true" });
  });

  it("offers Clear all from two chips, and it clears every filter at once", async () => {
    const user = userEvent.setup();
    const { onFiltersChange } = renderBar({ "title~prefix": "Al", urgent: "true" });
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(onFiltersChange).toHaveBeenCalledWith({});
  });

  it("leaves Clear all out from two chips when the host hides it", () => {
    renderBar({ "title~prefix": "Al", urgent: "true" }, undefined, true);
    expect(screen.queryByRole("button", { name: "Clear all" })).not.toBeInTheDocument();
  });

  it("moves focus to the search input after Clear all", async () => {
    const user = userEvent.setup();
    renderBar({ "title~prefix": "Al", urgent: "true" });
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(screen.getByRole("combobox", { name: SEARCH_INPUT })).toHaveFocus();
  });

  it("leaves Clear all out for a single chip, even a range covering two parameters", () => {
    renderBar({ "quantity~gte": "3", "quantity~lte": "9" });
    expect(screen.queryByRole("button", { name: "Clear all" })).not.toBeInTheDocument();
  });

  it("closes a range chip by clearing both bounds", async () => {
    const user = userEvent.setup();
    const { onFiltersChange } = renderBar({
      "quantity~gte": "3",
      "quantity~lte": "9",
      urgent: "true",
    });
    await user.click(screen.getByRole("button", { name: /Remove filter Quantity between/ }));
    expect(onFiltersChange).toHaveBeenCalledWith({ urgent: "true" });
  });

  it("loads a clicked chip into the bar and replaces the filter on Enter", async () => {
    const user = userEvent.setup();
    const { onFiltersChange } = renderBar({ "title~prefix": "Al", urgent: "true" });
    await user.click(
      screen.getByRole("button", { name: /^Edit filter\s*Title:\s*starts with\s*Al$/ }),
    );
    const input = screen.getByRole("combobox", { name: SEARCH_INPUT });
    expect(input).toHaveValue("Al");
    expect(input).toHaveFocus();
    expect(screen.getByRole("combobox", { name: "Search in" })).toHaveTextContent("Title");
    expect(onFiltersChange).not.toHaveBeenCalled();
    await user.type(input, "pha{Enter}");
    expect(onFiltersChange).toHaveBeenCalledWith({ "title~prefix": "Alpha", urgent: "true" });
  });

  it("loads an allowed-values chip into the bar", async () => {
    const user = userEvent.setup();
    renderBar({ status: "approved" });
    await user.click(screen.getByRole("button", { name: /^Edit filter\s*Status/ }));
    expect(screen.getByRole("combobox", { name: SEARCH_INPUT })).toHaveValue("approved");
    expect(screen.getByRole("combobox", { name: "Search in" })).toHaveTextContent("Status");
  });

  it("opens the quick filter of a clicked range chip, starting from its values", async () => {
    const user = userEvent.setup();
    renderBar({ "quantity~gte": "3", "quantity~lte": "9" });
    await user.click(screen.getByRole("button", { name: /^Edit filter\s*Quantity:\s*between/ }));
    const form = await screen.findByRole("form", { name: "Quantity filter" });
    expect(
      within(form)
        .getAllByRole("spinbutton")
        .map((i) => (i as HTMLInputElement).value),
    ).toEqual(expect.arrayContaining(["3", "9"]));
  });

  it("opens the date quick filter of a clicked date chip", async () => {
    const user = userEvent.setup();
    const { onFiltersChange } = renderBar({ "due_date~from": "2026-10-01" });
    await user.click(screen.getByRole("button", { name: /^Edit filter\s*Due date/ }));
    await user.click(await screen.findByRole("button", { name: "Clear" }));
    expect(onFiltersChange).toHaveBeenCalledWith({});
  });

  it("does not make a boolean chip clickable: its quick filter has no popover", () => {
    renderBar({ urgent: "true" });
    expect(screen.queryByRole("button", { name: /^Edit filter/ })).toBeNull();
  });

  it("applies the typed value with the Search button, like Enter", async () => {
    const user = userEvent.setup();
    const { onFiltersChange } = renderBar({ "title~prefix": "Al" });
    const search = screen.getByRole("button", { name: "Apply search" });
    expect(search).toBeDisabled();
    await user.click(
      screen.getByRole("button", { name: /^Edit filter\s*Title:\s*starts with\s*Al$/ }),
    );
    await user.type(screen.getByRole("combobox", { name: SEARCH_INPUT }), "pha");
    await user.click(search);
    expect(onFiltersChange).toHaveBeenCalledWith({ "title~prefix": "Alpha" });
  });

  it("explains the Search button in a tooltip, also while it is disabled", async () => {
    const user = userEvent.setup();
    renderBar();
    await user.hover(screen.getByRole("button", { name: "Apply search" }).parentElement!);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Apply current value as filter");
  });

  it("returns to All on a second Escape without reopening the suggestions", async () => {
    const user = userEvent.setup();
    renderBar({ "title~prefix": "Al" });
    await user.click(
      screen.getByRole("button", { name: /^Edit filter\s*Title:\s*starts with\s*Al$/ }),
    );
    const input = screen.getByRole("combobox", { name: SEARCH_INPUT });
    await user.keyboard("{Escape}");
    expect(screen.getByRole("combobox", { name: "Search in" })).toHaveTextContent("All");
    expect(input).toHaveAttribute("aria-expanded", "false");
  });

  it("applies a suggestion picked from the popover", async () => {
    const user = userEvent.setup();
    const { onFiltersChange } = renderBar();
    await user.type(screen.getByRole("combobox", { name: SEARCH_INPUT }), "Al");
    const option = await screen.findByRole("option", { name: "Alpha invoice" }, { timeout: 3000 });
    await user.click(option);
    await waitFor(() =>
      expect(onFiltersChange).toHaveBeenCalledWith({ "title~prefix": "Alpha invoice" }),
    );
    expect(screen.getByRole("combobox", { name: SEARCH_INPUT })).toHaveValue("");
  });

  it("puts the page's actions right of the quick filters, outside the scrolling toolbar", () => {
    renderBar({}, <button type="button">Columns</button>);
    const columns = screen.getByRole("button", { name: "Columns" });
    expect(
      within(quickFilters()).queryByRole("button", { name: "Columns" }),
    ).not.toBeInTheDocument();
    expect(quickFilters()).toHaveClass("overflow-x-auto");
    expect(columns.closest("[data-slot='quick-filter-row']")).toBe(
      quickFilters().closest("[data-slot='quick-filter-row']"),
    );
  });
});
