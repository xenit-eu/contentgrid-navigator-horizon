import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  ARCHIVABLE_ITEM_URL,
  ARCHIVABLE_PROFILE_URL,
  archivableItemBody,
  archivableProfileJson,
} from "@contentgrid/navigator-data/test-fixtures/hal/archivable-item";
import { PROFILE_URL } from "../test-fixtures/item-detail";
import { createItemDetailTestHarness } from "../test-fixtures/item-detail-harness";
import { EntityItemDetailView } from "./entity-item-detail-view";

const HISTORY_URL = `${ARCHIVABLE_ITEM_URL}/.versions`;
const VERSION_1_URL = `${HISTORY_URL}/1`;
const VERSION_2_URL = `${HISTORY_URL}/2`;
const curies = archivableProfileJson._links.curies;

const profileRootBody = {
  _links: {
    self: { href: PROFILE_URL },
    "cg:entity": [
      { href: ARCHIVABLE_PROFILE_URL, name: "operational-record", title: "Operational record" },
    ],
    curies,
  },
  _templates: {},
};

/** The current item: version 2 of it, with a version history. */
function currentItemBody(withHistory = true) {
  const body = archivableItemBody({ title: "Quarterly report (final)" }) as unknown as {
    _links: Record<string, unknown>;
  };
  if (withHistory) {
    body._links["cg:version-history"] = { href: HISTORY_URL };
    body._links["cg:current-version"] = { href: VERSION_2_URL };
  }
  return body;
}

const historyBody = {
  _embedded: {
    "cg:version": [
      {
        _links: { self: { href: VERSION_2_URL } },
        createdAt: "2026-12-16T09:48:54Z",
        label: "Metadata updated",
        revisionNumber: 2,
      },
      {
        _links: { self: { href: VERSION_1_URL } },
        createdAt: "2026-12-15T15:51:56Z",
        label: "Baseline",
        revisionNumber: 1,
      },
    ],
  },
  _links: { self: { href: HISTORY_URL }, "cg:current-version": { href: VERSION_2_URL }, curies },
  page: { size: 20, total_items_exact: 2 },
};

/** Version 1: no templates and no relation links, its revision under `revision`. */
const version1Body = {
  id: "rec-1",
  archived: false,
  title: "Quarterly report (draft)",
  retention_period: null,
  last_modified_at: "2026-12-15T15:51:56Z",
  last_modified_by: "Sam Peeters",
  revision: { revisionNumber: 1, label: "Baseline", createdAt: "2026-12-15T15:51:56Z" },
  _links: {
    self: { href: VERSION_1_URL },
    "cg:current-item": { href: ARCHIVABLE_ITEM_URL },
    curies,
  },
};

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { "Content-Type": "application/hal+json" } });

function renderItem(withHistory = true) {
  const requested: string[] = [];
  const fetchFn = async (input: Request) => {
    requested.push(input.url);
    if (input.url === PROFILE_URL) return json(profileRootBody);
    if (input.url === ARCHIVABLE_PROFILE_URL) return json(archivableProfileJson);
    if (input.url === ARCHIVABLE_ITEM_URL) return json(currentItemBody(withHistory));
    if (input.url === HISTORY_URL) return json(historyBody);
    if (input.url === VERSION_1_URL) return json(version1Body);
    return new Response(JSON.stringify({ title: "Not found", status: 404 }), {
      status: 404,
      headers: { "Content-Type": "application/problem+json" },
    });
  };
  const { Wrapper } = createItemDetailTestHarness({ fetchFn });
  render(<EntityItemDetailView entityName="operational-record" itemId="rec-1" />, {
    wrapper: Wrapper,
  });
  return { requested };
}

describe("EntityItemDetailView — version history", () => {
  it("shows no version selector for an item without a cg:version-history link", async () => {
    const { requested } = renderItem(false);
    await screen.findAllByText("Quarterly report (final)");

    expect(screen.queryByRole("button", { name: /Version history/ })).not.toBeInTheDocument();
    expect(requested).not.toContain(HISTORY_URL);
  });

  it("names the current version in the toolbar and lists every version, newest first", async () => {
    const user = userEvent.setup();
    renderItem();

    const selector = await screen.findByRole("button", {
      name: "Version history: Version 2 (current)",
    });
    await user.click(selector);

    const options = await screen.findAllByRole("menuitemradio");
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringMatching(/^Version 2Current.*Metadata updated/),
      expect.stringMatching(/^Version 1.*Baseline/),
    ]);
    expect(options[0]).toHaveAttribute("aria-checked", "true");
  });

  it("shows an older version read-only, and goes back to the editable current version", async () => {
    const user = userEvent.setup();
    renderItem();

    await user.click(
      await screen.findByRole("button", { name: "Version history: Version 2 (current)" }),
    );
    await user.click((await screen.findAllByRole("menuitemradio"))[1]!);

    expect((await screen.findAllByText("Quarterly report (draft)"))[0]).toBeInTheDocument();
    const notice = screen.getByRole("status", { name: "" });
    expect(within(notice).getByText(/You are viewing version 1 \(Baseline, /)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Version history: Version 1" })).toBeInTheDocument();
    // Nothing on an older version can be changed.
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark as record" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Back to current version" }));

    await waitFor(() =>
      expect(screen.queryByText("Quarterly report (draft)")).not.toBeInTheDocument(),
    );
    expect(screen.getAllByText("Quarterly report (final)")[0]).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
  });
});
