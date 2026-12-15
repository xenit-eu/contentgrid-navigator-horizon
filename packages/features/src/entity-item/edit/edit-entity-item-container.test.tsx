// @vitest-environment-options {"url": "https://api.example.contentgrid.com/"}
// msw 3 runs XHR through jsdom's CORS-enforcing implementation; the page must share the mocked API's origin.
import { createRef, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from "@tanstack/react-router";
import { act, render, screen, waitFor } from "@testing-library/react";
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
  ALL_ATTRIBUTE_ITEM_URL,
  allAttributeItemBodyWith,
  makeAllAttributeItem,
} from "@contentgrid/navigator-data/test-fixtures/hal/all-attribute-item";
import {
  ARCHIVABLE_ITEM_URL,
  archivableItemBody,
  makeArchivableItem,
} from "@contentgrid/navigator-data/test-fixtures/hal/archivable-item";
import {
  ORDER_ITEM_URL,
  makeOrderItem,
} from "@contentgrid/navigator-data/test-fixtures/hal/order-item";
import { Toaster } from "@contentgrid/ui";
import { server } from "../../../test-setup";
import { useEntityItemContext } from "../use-entity-item-context";
import {
  EditEntityItemContainer,
  type EditEntityItemFormHandle,
} from "./edit-entity-item-container";
import type { EditableEntityItem } from "./editable-entity-item";

const noopSupplier: AuthenticationTokenSupplier = async () => null;

function problem(status: number, body: Record<string, unknown>) {
  return HttpResponse.json(
    { status, ...body },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
}

/** Renders inside a router, which the form's unsaved-changes guard needs. */
async function renderForm(
  item: EntityItem,
  {
    onClose = vi.fn(),
    onRefresh = vi.fn(),
    onPreview,
    previewedContentAttributeName,
    onSavingChange,
    remountOnRefresh = false,
    ref,
  }: {
    onClose?: () => void;
    onRefresh?: () => void;
    onPreview?: (attributeName: string) => void;
    previewedContentAttributeName?: string;
    onSavingChange?: (isSaving: boolean) => void;
    /** Remounts the form on Refresh, as the item pages do when the refetched item has a new ETag. */
    remountOnRefresh?: boolean;
    ref?: React.Ref<EditEntityItemFormHandle>;
  } = {},
) {
  // Holds the file changes and their failures like the item pages do.
  function Form() {
    const context = useEntityItemContext(item);
    const [version, setVersion] = useState(0);
    return (
      <EditEntityItemContainer
        key={version}
        item={item as EditableEntityItem}
        onClose={onClose}
        onRefresh={() => {
          onRefresh();
          if (remountOnRefresh) setVersion((current) => current + 1);
        }}
        pendingContent={context.pendingContent}
        onPendingContentChange={context.setPendingContent}
        contentFailures={context.contentFailures}
        onContentFailuresChange={context.setContentFailures}
        onPreview={onPreview}
        previewedContentAttributeName={previewedContentAttributeName}
        onSavingChange={onSavingChange}
        ref={ref}
      />
    );
  }
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree: createRootRoute({ component: Form }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <NavigatorDataProvider
        apiFetch={createApiClient(noopSupplier)}
        contentFetch={createContentClient(noopSupplier)}
        profileUrl="https://api.example.contentgrid.com/profile"
      >
        <RouterProvider router={router} />
        <Toaster />
      </NavigatorDataProvider>
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: "Save changes" });
}

/** Answers the reload that follows a successful PUT. */
const reloadHandler = http.get(ALL_ATTRIBUTE_ITEM_URL, () =>
  HttpResponse.json(allAttributeItemBodyWith(), { headers: { ETag: '"v2"' } }),
);

describe("EditEntityItemContainer", () => {
  it("prefills every field from the item and saves with a PUT carrying the item's ETag", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    let sent: { ifMatch: string | null; body: unknown } | undefined;
    server.use(
      reloadHandler,
      http.put(ALL_ATTRIBUTE_ITEM_URL, async ({ request }) => {
        sent = { ifMatch: request.headers.get("If-Match"), body: await request.json() };
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderForm(makeAllAttributeItem({}, '"v1"'), { onClose });

    const text = screen.getByLabelText("Text");
    expect(text).toHaveValue("Test string");
    expect(screen.getByLabelText("Content: Filename")).toHaveValue("Bob.pdf");

    await user.clear(text);
    await user.type(text, "Changed");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sent?.ifMatch).toBe('"v1"');
    expect(sent?.body).toMatchObject({
      text: "Changed",
      long: 0,
      constrained_text: "Constraint A",
      content: { filename: "Bob.pdf", mimetype: "application/pdf" },
    });
    expect(
      await screen.findByText("All-attribute has been successfully updated!"),
    ).toBeInTheDocument();
  });

  it("leaves out the archive fields, and saves their stored values unchanged", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    let body: unknown;
    server.use(
      http.get(ARCHIVABLE_ITEM_URL, () =>
        HttpResponse.json(archivableItemBody(), { headers: { ETag: '"v2"' } }),
      ),
      http.put(ARCHIVABLE_ITEM_URL, async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderForm(makeArchivableItem({ retention_period: "1 year" }), { onClose });

    expect(screen.getByLabelText(/Title/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Archived/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Retention period/)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Title/), " v2");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(body).toEqual({
      archived: false,
      title: "Quarterly report v2",
      retention_period: "1 year",
    });
  });

  it("shows a server validation error on its field and stays open", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    server.use(
      http.put(ALL_ATTRIBUTE_ITEM_URL, () =>
        problem(400, {
          type: "https://contentgrid.cloud/problems/input/validation",
          title: "Validation failed",
          errors: [
            {
              type: "https://contentgrid.cloud/problems/input/validation/duplicate",
              title: "Already in use",
              field: "text",
              conflicting_item: "https://api.example.contentgrid.com/all-attributes/other",
            },
          ],
        }),
      ),
    );
    await renderForm(makeAllAttributeItem({}, '"v1"'), { onClose });

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Already in use")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  describe("on 412", () => {
    function refuseSaveAsChangedBySomeoneElse() {
      server.use(
        http.put(ALL_ATTRIBUTE_ITEM_URL, () =>
          problem(412, {
            type: "https://contentgrid.cloud/problems/unsatisfied-version",
            title: "Unsatisfied version",
          }),
        ),
      );
    }

    it("blocks saving and offers Reload latest, which asks the caller to reload the item", async () => {
      const user = userEvent.setup();
      const onRefresh = vi.fn();
      refuseSaveAsChangedBySomeoneElse();
      await renderForm(makeAllAttributeItem({}, '"v1"'), { onRefresh });

      await user.click(screen.getByRole("button", { name: "Save changes" }));
      await user.click(await screen.findByRole("button", { name: "Reload latest" }));

      expect(onRefresh).toHaveBeenCalledOnce();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });

    it("keeps the input on Keep my text, closes the alert, focuses the first field and keeps Save disabled", async () => {
      const user = userEvent.setup();
      refuseSaveAsChangedBySomeoneElse();
      await renderForm(makeAllAttributeItem({}, '"v1"'));
      await user.type(screen.getByLabelText("Text"), " changed");

      await user.click(screen.getByRole("button", { name: "Save changes" }));
      await user.click(await screen.findByRole("button", { name: "Keep my text to copy it" }));

      expect(screen.queryByText(/was changed by someone else/)).not.toBeInTheDocument();
      expect(screen.getByLabelText("Text")).toHaveValue("Test string changed");
      expect(screen.getAllByRole("textbox")[0]).toHaveFocus();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });

    it("moves Reload latest next to Save once the alert is closed, with a line on how to go on", async () => {
      const user = userEvent.setup();
      const onRefresh = vi.fn();
      refuseSaveAsChangedBySomeoneElse();
      await renderForm(makeAllAttributeItem({}, '"v1"'), { onRefresh });

      await user.click(screen.getByRole("button", { name: "Save changes" }));
      await screen.findByText(/was changed by someone else/);
      expect(screen.queryByText(/or cancel to continue/)).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Keep my text to copy it" }));
      expect(screen.getByText(/or cancel to continue/)).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Reload latest" }));
      expect(onRefresh).toHaveBeenCalledOnce();
    });
  });

  it("reports an item that no longer exists without offering to save again", async () => {
    const user = userEvent.setup();
    server.use(
      http.put(ALL_ATTRIBUTE_ITEM_URL, () =>
        problem(404, {
          type: "https://contentgrid.cloud/problems/not-found/entity-item",
          title: "Entity item not found",
        }),
      ),
    );
    await renderForm(makeAllAttributeItem({}, '"v1"'));

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Not found")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("cancel() closes an unchanged form straight away", async () => {
    const onClose = vi.fn();
    const ref = createRef<EditEntityItemFormHandle>();
    await renderForm(makeAllAttributeItem({}, '"v1"'), { onClose, ref });

    act(() => ref.current?.cancel());

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("cancel() asks for confirmation when there are unsaved changes", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const ref = createRef<EditEntityItemFormHandle>();
    await renderForm(makeAllAttributeItem({}, '"v1"'), { onClose, ref });

    await user.type(screen.getByLabelText("Text"), " changed");
    act(() => ref.current?.cancel());

    expect(await screen.findByText("Leave without saving?")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("cancel() does nothing while Save runs", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const ref = createRef<EditEntityItemFormHandle>();
    let releaseSave: () => void = () => {};
    const saveHeld = new Promise<void>((resolve) => (releaseSave = resolve));
    server.use(
      http.put(ALL_ATTRIBUTE_ITEM_URL, async () => {
        await saveHeld;
        return new HttpResponse(null, { status: 204 });
      }),
      reloadHandler,
    );
    await renderForm(makeAllAttributeItem({}, '"v1"'), { onClose, ref });

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled());
    act(() => ref.current?.cancel());
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByText("Leave without saving?")).not.toBeInTheDocument();

    releaseSave();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  describe("file changes", () => {
    const CONTENT_URL = `${ALL_ATTRIBUTE_ITEM_URL}/content`;
    const contentHead = http.head(
      CONTENT_URL,
      () => new HttpResponse(null, { status: 200, headers: { ETag: '"content-v1"' } }),
    );
    const itemSaved = http.put(
      ALL_ATTRIBUTE_ITEM_URL,
      () => new HttpResponse(null, { status: 204 }),
    );

    function pickFile(user: ReturnType<typeof userEvent.setup>, file: File) {
      return user.upload(document.querySelector<HTMLInputElement>('input[type="file"]')!, file);
    }

    it("removes the stored file only on Save, after the metadata, then closes", async () => {
      const user = userEvent.setup();
      const onClose = vi.fn();
      const requests: string[] = [];
      let metadataBody: unknown;
      server.use(
        contentHead,
        http.put(ALL_ATTRIBUTE_ITEM_URL, async ({ request }) => {
          requests.push("PUT item");
          metadataBody = await request.json();
          return new HttpResponse(null, { status: 204 });
        }),
        http.delete(CONTENT_URL, () => {
          requests.push("DELETE content");
          return new HttpResponse(null, { status: 204 });
        }),
      );
      await renderForm(makeAllAttributeItem({}, '"v1"'), { onClose });

      expect(screen.getByLabelText("Content: Filename")).toHaveValue("Bob.pdf");
      expect(screen.getByLabelText("Content: Mimetype")).toHaveValue("application/pdf");
      await user.click(screen.getByRole("button", { name: "Remove file" }));
      // No file left, so no filename or mimetype to edit.
      expect(screen.queryByLabelText("Content: Filename")).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Content: Mimetype")).not.toBeInTheDocument();
      expect(requests).toEqual([]);

      await user.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(requests).toEqual(["PUT item", "DELETE content"]);
      // The DELETE clears the file's metadata; until then the stored values stay.
      expect(metadataBody).toMatchObject({
        content: { filename: "Bob.pdf", mimetype: "application/pdf" },
      });
    });

    it("names a file that was not saved and moves onto the latest item instead of closing", async () => {
      const user = userEvent.setup();
      const onClose = vi.fn();
      const onRefresh = vi.fn();
      server.use(
        contentHead,
        itemSaved,
        http.delete(CONTENT_URL, () =>
          problem(412, {
            type: "https://contentgrid.cloud/problems/unsatisfied-version",
            title: "Unsatisfied version",
          }),
        ),
      );
      await renderForm(makeAllAttributeItem({}, '"v1"'), { onClose, onRefresh });

      await user.click(screen.getByRole("button", { name: "Remove file" }));
      await user.click(screen.getByRole("button", { name: "Save changes" }));

      expect(
        await screen.findByText(
          "Changes saved, but the file of Content was not: Unsatisfied version",
        ),
      ).toBeInTheDocument();
      expect(onRefresh).toHaveBeenCalledOnce();
      expect(onClose).not.toHaveBeenCalled();
      // The failed removal still waits, so Save tries it again.
      expect(screen.queryByLabelText("Content: Filename")).not.toBeInTheDocument();
    });

    it("stores a picked file under the name edited in its filename field", async () => {
      const user = userEvent.setup();
      const onClose = vi.fn();
      server.use(
        itemSaved,
        http.head(CONTENT_URL, () => new HttpResponse(null, { status: 404 })),
        http.put(CONTENT_URL, () => new HttpResponse(null, { status: 204 })),
      );
      // Spy rather than read the body back: jsdom loses a File's name in a multipart body.
      const appendSpy = vi.spyOn(FormData.prototype, "append");
      await renderForm(makeAllAttributeItem({ content: null }, '"v1"'), { onClose });

      const picked = new File(["new"], "new.txt", { type: "text/plain" });
      await pickFile(user, picked);
      const filename = screen.getByLabelText("Content: Filename");
      await user.clear(filename);
      await user.type(filename, "renamed.txt");
      await user.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(appendSpy).toHaveBeenCalledWith("file", picked, "renamed.txt");
      appendSpy.mockRestore();
    });

    it("stores a picked file under the media type edited in its mimetype field", async () => {
      const user = userEvent.setup();
      const onClose = vi.fn();
      server.use(
        itemSaved,
        http.head(CONTENT_URL, () => new HttpResponse(null, { status: 404 })),
        http.put(CONTENT_URL, () => new HttpResponse(null, { status: 204 })),
      );
      // Read the part off the spy: undici can't parse a multipart body back into jsdom Files.
      const appendSpy = vi.spyOn(FormData.prototype, "append");
      await renderForm(makeAllAttributeItem({ content: null }, '"v1"'), { onClose });

      await pickFile(user, new File(["new"], "new.txt", { type: "text/plain" }));
      const mimetype = screen.getByLabelText("Content: Mimetype");
      await user.clear(mimetype);
      await user.type(mimetype, "text/markdown");
      await user.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      const part = appendSpy.mock.calls.find(([field]) => field === "file")?.[1] as File;
      expect(part.type).toBe("text/markdown");
      appendSpy.mockRestore();
    });

    it("keeps the file fields read-only while Save runs", async () => {
      const user = userEvent.setup();
      let releaseSave: () => void = () => {};
      const saveHeld = new Promise<void>((resolve) => (releaseSave = resolve));
      const onSavingChange = vi.fn();
      server.use(
        contentHead,
        http.put(ALL_ATTRIBUTE_ITEM_URL, async () => {
          await saveHeld;
          return new HttpResponse(null, { status: 204 });
        }),
        http.delete(CONTENT_URL, () => new HttpResponse(null, { status: 204 })),
      );
      await renderForm(makeAllAttributeItem({}, '"v1"'), { onSavingChange });

      expect(screen.getByRole("button", { name: "Remove file" })).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() =>
        expect(screen.queryByRole("button", { name: "Remove file" })).not.toBeInTheDocument(),
      );
      expect(onSavingChange).toHaveBeenLastCalledWith(true);
      releaseSave();
      await waitFor(() => expect(onSavingChange).toHaveBeenLastCalledWith(false));
    });

    it("brings a picked file into the preview, but not a removal", async () => {
      const user = userEvent.setup();
      const onPreview = vi.fn();
      await renderForm(makeAllAttributeItem({}, '"v1"'), { onPreview });

      await user.click(screen.getByRole("button", { name: "Remove file" }));
      expect(onPreview).not.toHaveBeenCalled();

      await pickFile(user, new File(["new"], "new.txt", { type: "text/plain" }));
      expect(onPreview).toHaveBeenCalledWith("content");
    });

    it("with several files, previews the file the user clicks or offers Preview on", async () => {
      const user = userEvent.setup();
      const onPreview = vi.fn();
      await renderForm(makeOrderItem({}, '"v1"'), {
        onPreview,
        previewedContentAttributeName: "document",
      });

      // Only the previewed file shows its filename and mimetype fields.
      expect(screen.getByLabelText("Document: Filename")).toBeInTheDocument();
      expect(screen.queryByLabelText("Receipt: Filename")).not.toBeInTheDocument();

      // The previewed file is already shown, so only the other one offers Preview.
      await user.click(screen.getByRole("button", { name: "Preview file" }));
      expect(onPreview).toHaveBeenLastCalledWith("receipt");

      await user.click(screen.getByRole("button", { name: /order_typeB\.pdf/ }));
      expect(onPreview).toHaveBeenLastCalledWith("document");
      await user.click(screen.getByRole("button", { name: /metadata\.png/ }));
      expect(onPreview).toHaveBeenLastCalledWith("receipt");
    });

    it("removing a file picked for an attribute without a stored file sends no file request", async () => {
      const user = userEvent.setup();
      const onClose = vi.fn();
      // Any HEAD/PUT/DELETE on the content link would be an unhandled request and fail the test.
      server.use(itemSaved);
      await renderForm(makeAllAttributeItem({ content: null }, '"v1"'), { onClose });

      await pickFile(user, new File(["new"], "new.txt", { type: "text/plain" }));
      await user.click(screen.getByRole("button", { name: "Remove file" }));
      await user.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
    });
    it("removing a file picked for an attribute without a stored file leaves the form clean", async () => {
      const user = userEvent.setup();
      const onClose = vi.fn();
      const ref = createRef<EditEntityItemFormHandle>();
      await renderForm(makeAllAttributeItem({ content: null }, '"v1"'), { onClose, ref });

      await pickFile(user, new File(["new"], "new.txt", { type: "text/plain" }));
      await user.click(screen.getByRole("button", { name: "Remove file" }));
      act(() => ref.current?.cancel());

      expect(onClose).toHaveBeenCalledOnce();
      expect(screen.queryByText("Leave without saving?")).not.toBeInTheDocument();
    });

    it("on retry sends only the file change that failed", async () => {
      const user = userEvent.setup();
      const onClose = vi.fn();
      const DOCUMENT_URL = `${ORDER_ITEM_URL}/document`;
      const RECEIPT_URL = `${ORDER_ITEM_URL}/receipt`;
      const requests: string[] = [];
      let failReceipt = true;
      server.use(
        http.put(ORDER_ITEM_URL, () => new HttpResponse(null, { status: 204 })),
        http.head(DOCUMENT_URL, () => {
          requests.push("HEAD document");
          return new HttpResponse(null, { status: 200, headers: { ETag: '"d1"' } });
        }),
        http.delete(DOCUMENT_URL, () => {
          requests.push("DELETE document");
          return new HttpResponse(null, { status: 204 });
        }),
        http.head(RECEIPT_URL, () => {
          requests.push("HEAD receipt");
          return new HttpResponse(null, { status: 200, headers: { ETag: '"r1"' } });
        }),
        http.delete(RECEIPT_URL, () => {
          requests.push("DELETE receipt");
          return failReceipt
            ? problem(412, {
                type: "https://contentgrid.cloud/problems/unsatisfied-version",
                title: "Unsatisfied version",
              })
            : new HttpResponse(null, { status: 204 });
        }),
      );
      await renderForm(makeOrderItem({}, '"v1"'), { onClose, remountOnRefresh: true });

      const removeButtons = screen.getAllByRole("button", { name: "Remove file" });
      expect(removeButtons).toHaveLength(2);
      await user.click(removeButtons[0]);
      await user.click(screen.getAllByRole("button", { name: "Remove file" })[0]);
      await user.click(screen.getByRole("button", { name: "Save changes" }));

      expect(
        await screen.findByText("This file was not saved: Unsatisfied version. Save to try again."),
      ).toBeInTheDocument();
      expect(requests).toContain("DELETE document");
      expect(requests).toContain("DELETE receipt");

      requests.length = 0;
      failReceipt = false;
      await user.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(requests.filter((request) => request.endsWith("document"))).toEqual([]);
      expect(requests).toContain("DELETE receipt");
    });

    it("sends no file request, shows the conflict and keeps the change when the metadata save gets a 412", async () => {
      const user = userEvent.setup();
      const onClose = vi.fn();
      const fileRequests: string[] = [];
      server.use(
        http.put(ALL_ATTRIBUTE_ITEM_URL, () =>
          problem(412, {
            type: "https://contentgrid.cloud/problems/unsatisfied-version",
            title: "Unsatisfied version",
          }),
        ),
        http.head(CONTENT_URL, () => {
          fileRequests.push("HEAD");
          return new HttpResponse(null, { status: 200, headers: { ETag: '"content-v1"' } });
        }),
        http.put(CONTENT_URL, () => {
          fileRequests.push("PUT");
          return new HttpResponse(null, { status: 204 });
        }),
        http.delete(CONTENT_URL, () => {
          fileRequests.push("DELETE");
          return new HttpResponse(null, { status: 204 });
        }),
      );
      await renderForm(makeAllAttributeItem({}, '"v1"'), { onClose });

      await user.click(screen.getByRole("button", { name: "Remove file" }));
      await user.click(screen.getByRole("button", { name: "Save changes" }));

      expect(await screen.findByRole("button", { name: "Reload latest" })).toBeInTheDocument();
      expect(fileRequests).toEqual([]);
      expect(onClose).not.toHaveBeenCalled();
      // The removal still waits.
      expect(screen.queryByLabelText("Content: Filename")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });

    describe("after a file change failed", () => {
      const failedMessage = "This file was not saved: Unsatisfied version. Save to try again.";
      const conflict = () =>
        problem(412, {
          type: "https://contentgrid.cloud/problems/unsatisfied-version",
          title: "Unsatisfied version",
        });

      it("shows the failure on its card until another file is picked", async () => {
        const user = userEvent.setup();
        server.use(
          contentHead,
          itemSaved,
          http.delete(CONTENT_URL, () => conflict()),
        );
        await renderForm(makeAllAttributeItem({}, '"v1"'), { remountOnRefresh: true });

        await user.click(screen.getByRole("button", { name: "Remove file" }));
        await user.click(screen.getByRole("button", { name: "Save changes" }));

        expect(await screen.findByText(failedMessage)).toBeInTheDocument();

        await pickFile(user, new File(["new"], "new.txt", { type: "text/plain" }));
        expect(screen.queryByText(failedMessage)).not.toBeInTheDocument();
      });

      it("keeps the filename the user typed, and the retry stores the file under it", async () => {
        const user = userEvent.setup();
        const onClose = vi.fn();
        let failPut = true;
        server.use(
          itemSaved,
          http.head(CONTENT_URL, () => new HttpResponse(null, { status: 404 })),
          http.put(CONTENT_URL, () =>
            failPut ? conflict() : new HttpResponse(null, { status: 204 }),
          ),
        );
        const appendSpy = vi.spyOn(FormData.prototype, "append");
        await renderForm(makeAllAttributeItem({ content: null }, '"v1"'), {
          onClose,
          remountOnRefresh: true,
        });

        const picked = new File(["new"], "new.txt", { type: "text/plain" });
        await pickFile(user, picked);
        const filename = screen.getByLabelText("Content: Filename");
        await user.clear(filename);
        await user.type(filename, "renamed.txt");
        await user.click(screen.getByRole("button", { name: "Save changes" }));

        expect(await screen.findByText(failedMessage)).toBeInTheDocument();
        expect(screen.getByLabelText("Content: Filename")).toHaveValue("renamed.txt");

        failPut = false;
        appendSpy.mockClear();
        await user.click(screen.getByRole("button", { name: "Save changes" }));

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        const part = appendSpy.mock.calls.find(([field]) => field === "file");
        expect(part?.[2]).toBe("renamed.txt");
        appendSpy.mockRestore();
      });
    });
  });
});

describe("EditEntityItemContainer action bar", () => {
  const status = () => document.querySelector('[data-slot="edit-status"]');

  it("shows no status line while nothing has changed or fails", async () => {
    await renderForm(makeAllAttributeItem({}, '"v1"'));

    expect(status()).toBeEmptyDOMElement();
  });

  it("counts the changed fields, and drops one that is typed back to its loaded value", async () => {
    const user = userEvent.setup();
    await renderForm(makeAllAttributeItem({}, '"v1"'));

    await user.type(screen.getByLabelText("Text"), "!");
    expect(status()).toHaveTextContent(/^1 field changed$/);

    await user.type(screen.getByLabelText("Content: Filename"), "x");
    expect(status()).toHaveTextContent(/^2 fields changed$/);

    await user.type(screen.getByLabelText("Text"), "{Backspace}");
    expect(status()).toHaveTextContent(/^1 field changed$/);
  });

  it("counts a picked file once, not again through its filename and mimetype fields", async () => {
    const user = userEvent.setup();
    await renderForm(makeAllAttributeItem({ content: null }, '"v1"'));

    await user.upload(
      document.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(["x"], "new.pdf", { type: "application/pdf" }),
    );

    await waitFor(() => expect(status()).toHaveTextContent(/^1 field changed$/));
  });

  it("tags no more fields Modified after picking a file than the count says changed", async () => {
    const user = userEvent.setup();
    await renderForm(makeAllAttributeItem({ content: null }, '"v1"'));

    await user.upload(
      document.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(["x"], "new.pdf", { type: "application/pdf" }),
    );

    await waitFor(() => expect(status()).toHaveTextContent(/^1 field changed$/));
    expect(screen.queryAllByText("Modified")).toHaveLength(0);
  });

  it("counts the fields that show an error, next to the changed ones", async () => {
    const user = userEvent.setup();
    server.use(
      http.put(ALL_ATTRIBUTE_ITEM_URL, () =>
        problem(400, {
          type: "https://contentgrid.cloud/problems/input/validation",
          title: "Validation failed",
          errors: [
            {
              type: "https://contentgrid.cloud/problems/input/validation/duplicate",
              title: "Already in use",
              field: "text",
              conflicting_item: "https://api.example.contentgrid.com/all-attributes/other",
            },
          ],
        }),
      ),
    );
    await renderForm(makeAllAttributeItem({}, '"v1"'));

    await user.type(screen.getByLabelText("Text"), "!");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(status()).toHaveTextContent(/^1 field changed · 1 to fix$/));
  });
});

describe("EditEntityItemContainer modified fields", () => {
  it("marks a changed field Modified with an amber border, and unmarks it when typed back", async () => {
    const user = userEvent.setup();
    await renderForm(makeAllAttributeItem({}, '"v1"'));
    expect(screen.queryByText("Modified")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Text"), "!");
    expect(screen.getAllByText("Modified")).toHaveLength(1);
    expect(screen.getByLabelText("Text").closest("div")?.className).toContain(
      "[&_:where(.border-input)]:border-warning",
    );

    await user.type(screen.getByLabelText("Text"), "{Backspace}");
    expect(screen.queryByText("Modified")).not.toBeInTheDocument();
  });

  it("keeps the tag on a changed field that also shows an error", async () => {
    const user = userEvent.setup();
    server.use(
      http.put(ALL_ATTRIBUTE_ITEM_URL, () =>
        problem(400, {
          type: "https://contentgrid.cloud/problems/input/validation",
          title: "Validation failed",
          errors: [
            {
              type: "https://contentgrid.cloud/problems/input/validation/duplicate",
              title: "Already in use",
              field: "text",
              conflicting_item: "https://api.example.contentgrid.com/all-attributes/other",
            },
          ],
        }),
      ),
    );
    await renderForm(makeAllAttributeItem({}, '"v1"'));

    await user.type(screen.getByLabelText("Text"), "!");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByLabelText("Text")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getAllByText("Modified")).toHaveLength(1);
  });
});
