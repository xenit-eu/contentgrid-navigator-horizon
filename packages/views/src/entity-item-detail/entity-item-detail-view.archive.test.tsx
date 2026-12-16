import { render, screen } from "@testing-library/react";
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

const profileRootBody = {
  _links: {
    self: { href: PROFILE_URL },
    "cg:entity": [
      { href: ARCHIVABLE_PROFILE_URL, name: "operational-record", title: "Operational record" },
    ],
    curies: [
      { href: "https://contentgrid.cloud/rels/contentgrid/{rel}", name: "cg", templated: true },
    ],
  },
  _templates: {},
};

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { "Content-Type": "application/hal+json" } });

/** Serves the archivable entity's profile and one item with these values. */
function fetchWithItem(values: Record<string, unknown>) {
  return async (input: Request) => {
    if (input.url === PROFILE_URL) return json(profileRootBody);
    if (input.url === ARCHIVABLE_PROFILE_URL) return json(archivableProfileJson);
    if (input.url === ARCHIVABLE_ITEM_URL) return json(archivableItemBody(values));
    return new Response(JSON.stringify({ title: "Not found", status: 404 }), {
      status: 404,
      headers: { "Content-Type": "application/problem+json" },
    });
  };
}

function renderItem(values: Record<string, unknown>, toolbar?: false) {
  const { Wrapper } = createItemDetailTestHarness({ fetchFn: fetchWithItem(values) });
  render(
    <EntityItemDetailView entityName="operational-record" itemId="rec-1" toolbar={toolbar} />,
    { wrapper: Wrapper },
  );
}

const findTitle = async () => (await screen.findAllByText("Quarterly report"))[0];

describe("EntityItemDetailView — archiving", () => {
  it("offers Edit and Mark as record, in Delete's place, on an active record", async () => {
    renderItem({});
    await findTitle();

    const archive = screen.getByRole("button", { name: "Mark as record" });
    expect(archive).toHaveAttribute("data-variant", "destructive-outline");
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    expect(screen.queryByText(/is archived/)).not.toBeInTheDocument();
  });

  it("shows an archived record read-only with its retention period, though it carries update and delete templates", async () => {
    renderItem({ archived: true, retention_period: "5 years" });
    await findTitle();

    expect(
      screen.getByText(
        /^This operational record was marked as archived .*2026, by Sam Peeters, and can no longer be changed\. Retention period: 5 years\.$/,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark as record" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    // The server still offers the update form (an admin): only Unarchive uses it.
    expect(screen.getByRole("button", { name: "Unarchive" })).toBeInTheDocument();
  });

  it("offers no Unarchive on an archived record the user may not update", async () => {
    renderItem({ archived: true, retention_period: "5 years", _templates: {} });
    await findTitle();

    expect(
      screen.getByText(/was marked as archived .* and can no longer be changed/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Unarchive" })).not.toBeInTheDocument();
  });

  it("offers no Unarchive on an active record", async () => {
    renderItem({});
    await findTitle();
    expect(screen.queryByRole("button", { name: "Unarchive" })).not.toBeInTheDocument();
  });

  it("draws no Edit, Delete or archive in the item itself either when the toolbar is hidden", async () => {
    renderItem({ archived: true, retention_period: "30 days" }, false);
    await findTitle();

    expect(screen.getByText(/Retention period: 30 days\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /edit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /delete/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark as archived" })).not.toBeInTheDocument();
  });
});
