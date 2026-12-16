import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it, vi } from "vitest";
import {
  type AuthenticationTokenSupplier,
  type EntityItem,
  NavigatorDataProvider,
  createApiClient,
  createContentClient,
} from "@contentgrid/navigator-data";
import {
  ARCHIVABLE_ITEM_URL,
  makeArchivableItem,
} from "@contentgrid/navigator-data/test-fixtures/hal/archivable-item";
import { Toaster } from "@contentgrid/ui";
import { server } from "../../test-setup";
import { ArchiveEntityItemButton } from "./archive-entity-item-button";
import { ArchivedItemNotice } from "./archived-item-notice";
import { UnarchiveEntityItemButton } from "./unarchive-entity-item-button";

const noopSupplier: AuthenticationTokenSupplier = async () => null;
const PROFILE_URL = "https://api.example.contentgrid.com/profile";

function renderButton(item: EntityItem) {
  const onArchived = vi.fn();
  const onRefresh = vi.fn();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <NavigatorDataProvider
        apiFetch={createApiClient(noopSupplier)}
        contentFetch={createContentClient(noopSupplier)}
        profileUrl={PROFILE_URL}
      >
        <ArchiveEntityItemButton item={item} onArchived={onArchived} onRefresh={onRefresh} />
        <Toaster />
      </NavigatorDataProvider>
    </QueryClientProvider>,
  );
  return { onArchived, onRefresh };
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Mark as archived" }));
  return screen.findByRole("dialog");
}

function recordPuts(response: () => Response = () => new HttpResponse(null, { status: 204 })) {
  const puts: { body: unknown; ifMatch: string | null }[] = [];
  server.use(
    http.put(ARCHIVABLE_ITEM_URL, async ({ request }) => {
      puts.push({ body: await request.json(), ifMatch: request.headers.get("If-Match") });
      return response();
    }),
  );
  return puts;
}

describe("ArchiveEntityItemButton", () => {
  it("is hidden for an archived item, even though it still has an update template", () => {
    renderButton(makeArchivableItem({ archived: true, retention_period: "1 year" }));
    expect(screen.queryByRole("button", { name: "Mark as archived" })).not.toBeInTheDocument();
  });

  it("is hidden when the user may not update the item", () => {
    renderButton(makeArchivableItem({ _templates: {} }));
    expect(screen.queryByRole("button", { name: "Mark as archived" })).not.toBeInTheDocument();
  });

  it("lists the five retention periods, shortest first, and needs one before archiving", async () => {
    const user = userEvent.setup();
    const puts = recordPuts();
    renderButton(makeArchivableItem());

    const dialog = await openDialog(user);

    expect(
      within(dialog)
        .getAllByRole("radio")
        .map((radio) => radio.getAttribute("value")),
    ).toEqual(["30 days", "6 months", "1 year", "5 years", "indefinitely"]);
    const archive = within(dialog).getByRole("button", { name: "Archive" });
    expect(archive).toBeDisabled();
    await user.click(archive);
    expect(puts).toHaveLength(0);
  });

  it("sends archived = true and the chosen retention period, with the item's other values and ETag", async () => {
    const user = userEvent.setup();
    const puts = recordPuts();
    const { onArchived } = renderButton(makeArchivableItem());

    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "6 months" }));
    await user.click(within(dialog).getByRole("button", { name: "Archive" }));

    await waitFor(() => expect(onArchived).toHaveBeenCalledOnce());
    expect(puts).toEqual([
      {
        body: { archived: true, title: "Quarterly report", retention_period: "6 months" },
        ifMatch: '"v1"',
      },
    ]);
    expect(
      await screen.findByText("The operational record has been archived."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("changes nothing when cancelled", async () => {
    const user = userEvent.setup();
    const puts = recordPuts();
    const { onArchived } = renderButton(makeArchivableItem());

    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "1 year" }));
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(puts).toHaveLength(0);
    expect(onArchived).not.toHaveBeenCalled();
  });

  it("keeps the dialog open with the problem when the update is refused", async () => {
    const user = userEvent.setup();
    recordPuts(() =>
      HttpResponse.json(
        { title: "Forbidden", status: 403 },
        { status: 403, headers: { "Content-Type": "application/problem+json" } },
      ),
    );
    const { onArchived } = renderButton(makeArchivableItem());

    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "30 days" }));
    await user.click(within(dialog).getByRole("button", { name: "Archive" }));

    expect(
      await within(dialog).findByText("You don't have permission to do this"),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Archive" })).toBeEnabled();
    expect(onArchived).not.toHaveBeenCalled();
  });

  it("on a version conflict, closes the dialog and reloads the item", async () => {
    const user = userEvent.setup();
    recordPuts(() =>
      HttpResponse.json(
        { title: "Precondition Failed", status: 412 },
        { status: 412, headers: { "Content-Type": "application/problem+json" } },
      ),
    );
    const { onRefresh } = renderButton(makeArchivableItem());

    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "5 years" }));
    await user.click(within(dialog).getByRole("button", { name: "Archive" }));

    expect(
      await screen.findByText("This operational record was changed by someone else."),
    ).toBeInTheDocument();
    expect(onRefresh).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

function renderUnarchive(item: EntityItem) {
  const onUnarchived = vi.fn();
  const onRefresh = vi.fn();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <NavigatorDataProvider
        apiFetch={createApiClient(noopSupplier)}
        contentFetch={createContentClient(noopSupplier)}
        profileUrl={PROFILE_URL}
      >
        <UnarchiveEntityItemButton item={item} onUnarchived={onUnarchived} onRefresh={onRefresh} />
        <Toaster />
      </NavigatorDataProvider>
    </QueryClientProvider>,
  );
  return { onUnarchived, onRefresh };
}

describe("UnarchiveEntityItemButton", () => {
  const archived = () => makeArchivableItem({ archived: true, retention_period: "1 year" });

  it("is hidden for an active item", () => {
    renderUnarchive(makeArchivableItem());
    expect(screen.queryByRole("button", { name: "Unarchive" })).not.toBeInTheDocument();
  });

  it("is hidden when the server offers no update form (a user who is not an admin)", () => {
    renderUnarchive(makeArchivableItem({ archived: true, _templates: {} }));
    expect(screen.queryByRole("button", { name: "Unarchive" })).not.toBeInTheDocument();
  });

  it("after confirming, sends archived = false without the retention period, with the ETag", async () => {
    const user = userEvent.setup();
    const puts = recordPuts();
    const { onUnarchived } = renderUnarchive(archived());

    await user.click(screen.getByRole("button", { name: "Unarchive" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Its retention period (1 year) is cleared.");
    await user.click(within(dialog).getByRole("button", { name: "Unarchive" }));

    await waitFor(() => expect(onUnarchived).toHaveBeenCalledOnce());
    expect(puts).toEqual([
      { body: { archived: false, title: "Quarterly report" }, ifMatch: '"v1"' },
    ]);
    expect(
      await screen.findByText("The operational record has been unarchived."),
    ).toBeInTheDocument();
  });

  it("changes nothing when cancelled", async () => {
    const user = userEvent.setup();
    const puts = recordPuts();
    renderUnarchive(archived());

    await user.click(screen.getByRole("button", { name: "Unarchive" }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancel" }),
    );

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(puts).toHaveLength(0);
  });

  it("shows the problem in the dialog when the update is refused", async () => {
    const user = userEvent.setup();
    recordPuts(() =>
      HttpResponse.json(
        { title: "Forbidden", status: 403 },
        { status: 403, headers: { "Content-Type": "application/problem+json" } },
      ),
    );
    const { onUnarchived } = renderUnarchive(archived());

    await user.click(screen.getByRole("button", { name: "Unarchive" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Unarchive" }));

    expect(
      await within(dialog).findByText("You don't have permission to do this"),
    ).toBeInTheDocument();
    expect(onUnarchived).not.toHaveBeenCalled();
  });
});

describe("ArchivedItemNotice", () => {
  it("says an archived item is read-only and shows its retention period", () => {
    render(
      <ArchivedItemNotice
        item={makeArchivableItem({ archived: true, retention_period: "indefinitely" })}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      /^This operational record was marked as archived .*2026, by Sam Peeters, and can no longer be changed\. Retention period: indefinitely\.$/,
    );
  });

  it("renders nothing for an active item", () => {
    const { container } = render(<ArchivedItemNotice item={makeArchivableItem()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
