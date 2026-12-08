// @vitest-environment-options {"url": "https://api.example.com/"}
// msw 3 runs XHR through jsdom's CORS-enforcing implementation; the page must share the mocked API's origin.
/**
 * Tests for `ContentPreviewPanel`: real `useContentPreview`/`useDownloadContent` hooks against
 * MSW (per ADR-014), with `@contentgrid/ui`'s PDFium-backed `PdfViewer`/`PdfEngineProvider`
 * mocked — the engine cannot run in jsdom (`packages/navigator-data/CLAUDE.md`'s testing note,
 * `research.md` §8.8). `PdfViewerErrorBoundary` is left real: it is a plain React error boundary
 * with no engine dependency, so mounting it for real exercises the panel's actual fallback
 * wiring.
 *
 * `entityItem` is a duck-typed stub (`as unknown as EntityItem`), not a real `HalObject`-backed
 * instance — `@contentgrid/hal` is a forbidden import in `packages/features`
 * (`packages/features/CLAUDE.md`). The stub implements exactly the members the real hooks touch
 * (`attributes`, `findAttribute`, `etag`, `contentLink`, `downloadContentRequest`) and reuses the
 * real `EntityItem.prototype.canUploadContent`/`uploadContentRequest`, built from real navigator-data value classes
 * (`EntityItemAttributeContent`) — the same pattern `entity-item/attributes/
 * entity-item-attributes.test.tsx` already established for this package.
 */
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type AuthenticationTokenSupplier,
  EntityItem,
  EntityItemAttributeContent,
  NavigatorDataProvider,
  createApiClient,
  createContentClient,
} from "@contentgrid/navigator-data";
import {
  createContentDownloadHandler,
  createRenditionHandlers,
} from "@contentgrid/navigator-data/test-fixtures/msw/handlers";
import { server } from "../../../../../test-setup";
import { ContentPreviewPanel } from "./content-preview-panel";

const API_URL = "https://api.example.com";
const CONTENT_URL = `${API_URL}/orders/1/document`;
const PHOTO_CONTENT_URL = `${API_URL}/orders/1/photo`;
const RENDITION_URI_TEMPLATE = `${API_URL}/renditions/get/pdf{?url}`;
const RENDITION_REQUEST_URL = `${API_URL}/renditions/get/pdf`;
const JOB_URL = `${API_URL}/renditions/jobs/job-1`;

const noopSupplier: AuthenticationTokenSupplier = async () => null;

// `vi.hoisted` because `vi.mock` factories are hoisted above imports — tests toggle
// `viewerRenderControl.shouldThrow` to simulate a "throws.pdf" render exception going away by
// the time the user retries (PdfViewerErrorBoundary.reset test below), without changing what
// `createContentDownloadHandler` serves.
const viewerRenderControl = vi.hoisted(() => ({ shouldThrow: true }));

// ---- PDFium can't run in jsdom — mock @contentgrid/ui's viewer/engine, keep the plain React
// error boundary real (it has no engine dependency of its own). ----
vi.mock("@contentgrid/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@contentgrid/ui")>();
  return {
    ...actual,
    PdfEngineProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
    PdfViewer: (props: {
      bytes: ArrayBuffer;
      filename: string;
      toolbar?: { start?: ReactNode; end?: ReactNode };
      onDownload?: () => void;
      onLoadError?: (error: { kind: "invalid" | "engine" }) => void;
    }) => {
      if (props.filename === "throws.pdf" && viewerRenderControl.shouldThrow) {
        throw new Error("simulated viewer render failure");
      }
      return (
        <div>
          <div>PDF viewer: {props.filename}</div>
          <div>toolbar-start: {props.toolbar?.start}</div>
          <div>toolbar-end: {props.toolbar?.end}</div>
          <button onClick={props.onDownload}>viewer download</button>
          <button onClick={() => props.onLoadError?.({ kind: "invalid" })}>simulate invalid</button>
          <button onClick={() => props.onLoadError?.({ kind: "engine" })}>simulate engine</button>
        </div>
      );
    },
  };
});

function makeStubEntityItem(options: {
  attributeName: string;
  metadata: { filename: string | null; mimetype: string; length: number } | null;
  etag?: string | null;
  canUpload?: boolean;
}): EntityItem {
  const { attributeName, metadata, etag = '"v1"', canUpload = true } = options;
  const attributes = [
    {
      value: new EntityItemAttributeContent(attributeName, metadata, {
        href: CONTENT_URL,
      } as never),
    },
  ];
  return {
    id: "item-1",
    attributes,
    // `getContentAttributeMetadata` calls the real `EntityItem.findAttribute` — mirror its
    // lookup here instead of hand-rolling a `.attributes.find(...)` in the stub.
    findAttribute: (name: string) => attributes.find((attr) => attr.value.name === name),
    etag,
    // No cg:content link means no upload, as on a real item.
    contentLink: () => (canUpload ? { href: CONTENT_URL } : null),
    canUploadContent: EntityItem.prototype.canUploadContent,
    uploadContentRequest: EntityItem.prototype.uploadContentRequest,
    downloadContentRequest: (
      _attrName: string,
      opts?: { range?: { start: number; end?: number } },
    ) => {
      const headers: Record<string, string> = {};
      if (opts?.range) {
        headers.Range =
          opts.range.end === undefined
            ? `bytes=${opts.range.start}-`
            : `bytes=${opts.range.start}-${opts.range.end}`;
      }
      return new Request(CONTENT_URL, { method: "GET", headers });
    },
  } as unknown as EntityItem;
}

/**
 * Two-attribute variant of `makeStubEntityItem` — needed only by the FR-006/FR-021 tests below,
 * which switch `attributeName` on an already-mounted panel and must route
 * `downloadContentRequest` to whichever attribute's URL is current, unlike the single-attribute
 * stub above (which always targets `CONTENT_URL`).
 */
function makeStubEntityItemWithAttributes(
  attrs: readonly {
    name: string;
    metadata: { filename: string | null; mimetype: string; length: number } | null;
    url: string;
  }[],
  etag: string | null = '"v1"',
): EntityItem {
  const attributes = attrs.map((attr) => ({
    value: new EntityItemAttributeContent(attr.name, attr.metadata, { href: attr.url } as never),
  }));
  return {
    attributes,
    // See the matching comment in `makeStubEntityItem` above.
    findAttribute: (name: string) => attributes.find((attr) => attr.value.name === name),
    etag,
    contentLink: (name: string) => {
      const match = attrs.find((attr) => attr.name === name);
      return match ? { href: match.url } : null;
    },
    canUploadContent: EntityItem.prototype.canUploadContent,
    uploadContentRequest: EntityItem.prototype.uploadContentRequest,
    downloadContentRequest: (
      attrName: string,
      opts?: { range?: { start: number; end?: number } },
    ) => {
      const match = attrs.find((attr) => attr.name === attrName);
      const url = match?.url ?? attrs[0].url;
      const headers: Record<string, string> = {};
      if (opts?.range) {
        headers.Range =
          opts.range.end === undefined
            ? `bytes=${opts.range.start}-`
            : `bytes=${opts.range.start}-${opts.range.end}`;
      }
      return new Request(url, { method: "GET", headers });
    },
  } as unknown as EntityItem;
}

function makeWrapper(renditionUriTemplate?: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const apiFetch = createApiClient(noopSupplier);
  const contentFetch = createContentClient(noopSupplier);
  const renditionPolling = renditionUriTemplate ? { intervalMs: 5, timeoutMs: 200 } : undefined;

  return function Wrapper({ children }: Readonly<{ children: ReactNode }>) {
    return (
      <QueryClientProvider client={queryClient}>
        <NavigatorDataProvider
          apiFetch={apiFetch}
          contentFetch={contentFetch}
          profileUrl={`${API_URL}/profile`}
          renditionUriTemplate={renditionUriTemplate}
          renditionPolling={renditionPolling}
        >
          {children}
        </NavigatorDataProvider>
      </QueryClientProvider>
    );
  };
}

beforeEach(() => {
  // jsdom doesn't implement Blob URLs — assign directly (not vi.spyOn, which requires the
  // property to already exist) rather than replacing the whole `URL` global, which would also
  // break the real `new URL(...)` constructor other code in this tree depends on.
  URL.createObjectURL = vi.fn(() => "blob:mock-url");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  viewerRenderControl.shouldThrow = true;
  // @ts-expect-error -- removing the jsdom-absent methods stubbed above, not a spy.
  delete URL.createObjectURL;
  // @ts-expect-error -- see above.
  delete URL.revokeObjectURL;
});

describe("ContentPreviewPanel", () => {
  it("renders the drop zone when the attribute holds no file", () => {
    const entityItem = makeStubEntityItem({ attributeName: "document", metadata: null });
    render(<ContentPreviewPanel entityItem={entityItem} attributeName="document" />, {
      wrapper: makeWrapper(),
    });

    expect(screen.getByText(/Drop a file here/)).toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).toBeInTheDocument();
  });

  it("shows only the no-file caption, without a drop zone, when the user may not upload", () => {
    const entityItem = makeStubEntityItem({
      attributeName: "document",
      metadata: null,
      canUpload: false,
    });
    render(<ContentPreviewPanel entityItem={entityItem} attributeName="document" />, {
      wrapper: makeWrapper(),
    });

    expect(screen.getByText("No file uploaded yet")).toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).not.toBeInTheDocument();
  });

  it("uploads a dropped file into the empty attribute, showing the uploading state", async () => {
    const user = userEvent.setup();
    let uploadRequests = 0;
    server.use(
      http.put(CONTENT_URL, () => {
        uploadRequests++;
        // Never settles: keeps the panel in its uploading state for the assertion.
        return new Promise<Response>(() => {});
      }),
    );
    const entityItem = makeStubEntityItem({ attributeName: "document", metadata: null });
    render(<ContentPreviewPanel entityItem={entityItem} attributeName="document" />, {
      wrapper: makeWrapper(),
    });

    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    await user.upload(input!, new File(["%PDF-1.7"], "invoice.pdf", { type: "application/pdf" }));

    expect(await screen.findByText("Uploading… 0%")).toBeInTheDocument();
    expect(uploadRequests).toBe(1);
  });

  it("shows the problem and offers the drop zone again when the upload fails", async () => {
    const user = userEvent.setup();
    server.use(
      http.put(CONTENT_URL, () =>
        HttpResponse.json(
          { status: 415, title: "Unsupported Media Type" },
          { status: 415, headers: { "Content-Type": "application/problem+json" } },
        ),
      ),
    );
    const entityItem = makeStubEntityItem({ attributeName: "document", metadata: null });
    render(<ContentPreviewPanel entityItem={entityItem} attributeName="document" />, {
      wrapper: makeWrapper(),
    });

    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    await user.upload(input!, new File(["x"], "notes.bin", { type: "application/octet-stream" }));

    expect(await screen.findByText(/wasn't accepted \(415\)/)).toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).toBeInTheDocument();
  });

  it("shows the uploading state only on the attribute being uploaded to, with no second drop zone", async () => {
    const user = userEvent.setup();
    server.use(http.put(CONTENT_URL, () => new Promise<Response>(() => {})));
    const entityItem = makeStubEntityItemWithAttributes([
      { name: "document", metadata: null, url: CONTENT_URL },
      { name: "photo", metadata: null, url: PHOTO_CONTENT_URL },
    ]);
    const { rerender } = render(
      <ContentPreviewPanel entityItem={entityItem} attributeName="document" />,
      { wrapper: makeWrapper() },
    );

    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    await user.upload(input!, new File(["%PDF-1.7"], "invoice.pdf", { type: "application/pdf" }));
    expect(await screen.findByText("Uploading… 0%")).toBeInTheDocument();

    rerender(<ContentPreviewPanel entityItem={entityItem} attributeName="photo" />);

    expect(screen.queryByText(/Uploading…/)).not.toBeInTheDocument();
    expect(screen.getByText("No file uploaded yet")).toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).not.toBeInTheDocument();
  });

  it("no longer shows a failed upload's problem after the user switches away and back", async () => {
    const user = userEvent.setup();
    server.use(
      http.put(CONTENT_URL, () =>
        HttpResponse.json(
          { status: 415, title: "Unsupported Media Type" },
          { status: 415, headers: { "Content-Type": "application/problem+json" } },
        ),
      ),
    );
    const entityItem = makeStubEntityItemWithAttributes([
      { name: "document", metadata: null, url: CONTENT_URL },
      { name: "photo", metadata: null, url: PHOTO_CONTENT_URL },
    ]);
    const { rerender } = render(
      <ContentPreviewPanel entityItem={entityItem} attributeName="document" />,
      { wrapper: makeWrapper() },
    );

    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    await user.upload(input!, new File(["x"], "notes.bin", { type: "application/octet-stream" }));
    expect(await screen.findByText(/wasn't accepted \(415\)/)).toBeInTheDocument();

    rerender(<ContentPreviewPanel entityItem={entityItem} attributeName="photo" />);
    rerender(<ContentPreviewPanel entityItem={entityItem} attributeName="document" />);

    expect(screen.queryByText(/wasn't accepted \(415\)/)).not.toBeInTheDocument();
    expect(screen.getByText(/Drop a file here/)).toBeInTheDocument();
  });

  it("renders the stored PDF once the download resolves, and downloads it on demand", async () => {
    server.use(
      createContentDownloadHandler({
        url: CONTENT_URL,
        body: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
        contentType: "application/pdf",
        filename: "server-name.pdf",
      }),
    );
    const entityItem = makeStubEntityItem({
      attributeName: "document",
      metadata: { filename: "order.pdf", mimetype: "application/pdf", length: 4 },
    });
    render(<ContentPreviewPanel entityItem={entityItem} attributeName="document" />, {
      wrapper: makeWrapper(),
    });

    await screen.findByText("PDF viewer: order.pdf");

    screen.getByRole("button", { name: "viewer download" }).click();

    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
    const anchorClick = vi.mocked(HTMLAnchorElement.prototype.click);
    expect(anchorClick).toHaveBeenCalledOnce();
  });

  it.each([
    { filename: "photo.png", mimetype: "image/png", element: "img" },
    { filename: "dashcam.mp4", mimetype: "video/mp4", element: "video" },
  ])(
    "shows a stored $mimetype file as it is, under the attribute selector",
    async ({ filename, mimetype, element }) => {
      server.use(
        createContentDownloadHandler({
          url: CONTENT_URL,
          body: new Uint8Array([0x00, 0x01]),
          contentType: mimetype,
        }),
      );
      const entityItem = makeStubEntityItem({
        attributeName: "media",
        metadata: { filename, mimetype, length: 2 },
      });
      const { container } = render(
        <ContentPreviewPanel
          entityItem={entityItem}
          attributeName="media"
          toolbarStart={<span>attribute selector</span>}
        />,
        { wrapper: makeWrapper() },
      );

      await waitFor(() => expect(container.querySelector(element)).not.toBeNull());
      expect(screen.getByText("attribute selector")).toBeInTheDocument();
    },
  );

  it("shows cannotDisplay with Download, and no Retry, when the browser cannot play the file", async () => {
    server.use(
      createContentDownloadHandler({
        url: CONTENT_URL,
        body: new Uint8Array([0x00]),
        contentType: "video/x-msvideo",
      }),
    );
    const entityItem = makeStubEntityItem({
      attributeName: "recording",
      metadata: { filename: "old.avi", mimetype: "video/x-msvideo", length: 1 },
    });
    const { container } = render(
      <ContentPreviewPanel entityItem={entityItem} attributeName="recording" />,
      { wrapper: makeWrapper() },
    );

    await waitFor(() => expect(container.querySelector("video")).not.toBeNull());
    fireEvent.error(container.querySelector("video")!);

    expect(
      await screen.findByText("Your browser can't open this video. You can download it instead."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("shows previewUnavailable for a document with no rendition endpoint configured", async () => {
    const entityItem = makeStubEntityItem({
      attributeName: "document",
      metadata: { filename: "report.docx", mimetype: "application/msword", length: 100 },
    });
    render(<ContentPreviewPanel entityItem={entityItem} attributeName="document" />, {
      wrapper: makeWrapper(),
    });

    expect(await screen.findByText(/Preview isn't available/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("shows couldNotRetrieve with Retry on a stored-PDF download failure, and refetches", async () => {
    let requestCount = 0;
    server.use(
      http.get(CONTENT_URL, () => {
        requestCount += 1;
        return HttpResponse.json(
          { status: 500, title: "Internal Server Error" },
          { status: 500, headers: { "Content-Type": "application/problem+json" } },
        );
      }),
    );
    const entityItem = makeStubEntityItem({
      attributeName: "document",
      metadata: { filename: "order.pdf", mimetype: "application/pdf", length: 4 },
    });
    render(<ContentPreviewPanel entityItem={entityItem} attributeName="document" />, {
      wrapper: makeWrapper(),
    });

    // A real caught error means the frame renders the real ProblemAlert (title/detail from the
    // response) rather than its own generic "Couldn't retrieve this file" default message.
    expect(await screen.findByText(/couldn't complete the request \(500\)/)).toBeInTheDocument();
    const retryButton = screen.getByRole("button", { name: "Retry" });

    await waitFor(() => expect(requestCount).toBe(1));
    retryButton.click();
    await waitFor(() => expect(requestCount).toBe(2));
  });

  it("shows a converted-preview badge for a rendition-backed non-PDF file", async () => {
    server.use(
      ...createRenditionHandlers({
        url: RENDITION_REQUEST_URL,
        jobUrl: JOB_URL,
        pendingPolls: 0,
        outcome: "ready",
      }),
    );
    const entityItem = makeStubEntityItem({
      attributeName: "photo",
      metadata: { filename: "photo.docx", mimetype: "application/msword", length: 100 },
    });
    render(<ContentPreviewPanel entityItem={entityItem} attributeName="photo" />, {
      wrapper: makeWrapper(RENDITION_URI_TEMPLATE),
    });

    await screen.findByText(/PDF viewer:/);
    expect(screen.getByText("Converted preview")).toBeInTheDocument();
  });

  it("renders the toolbarStart slot once the viewer mounts", async () => {
    server.use(
      createContentDownloadHandler({
        url: CONTENT_URL,
        body: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
        contentType: "application/pdf",
      }),
    );
    const entityItem = makeStubEntityItem({
      attributeName: "document",
      metadata: { filename: "order.pdf", mimetype: "application/pdf", length: 4 },
    });
    render(
      <ContentPreviewPanel
        entityItem={entityItem}
        attributeName="document"
        toolbarStart={<span>attribute selector</span>}
      />,
      { wrapper: makeWrapper() },
    );

    expect(await screen.findByText("attribute selector")).toBeInTheDocument();
  });

  // Round-2 review: the selector must stay visible/usable no matter what state the current
  // attribute is in — not only once a PDF viewer actually mounts — so a user can always switch
  // away from an attribute that can't be opened or still needs a file uploaded.
  it("renders the toolbarStart slot for the noFile state (an attribute that still needs a file uploaded)", () => {
    const entityItem = makeStubEntityItem({ attributeName: "document", metadata: null });
    render(
      <ContentPreviewPanel
        entityItem={entityItem}
        attributeName="document"
        toolbarStart={<span>attribute selector</span>}
      />,
      { wrapper: makeWrapper() },
    );

    expect(screen.getByText(/Drop a file here/)).toBeInTheDocument();
    expect(screen.getByText("attribute selector")).toBeInTheDocument();
  });

  it("renders the toolbarStart slot for an error state (an attribute that can't be opened)", async () => {
    server.use(
      http.get(CONTENT_URL, () =>
        HttpResponse.json(
          { status: 500, title: "Internal Server Error" },
          { status: 500, headers: { "Content-Type": "application/problem+json" } },
        ),
      ),
    );
    const entityItem = makeStubEntityItem({
      attributeName: "document",
      metadata: { filename: "order.pdf", mimetype: "application/pdf", length: 4 },
    });
    render(
      <ContentPreviewPanel
        entityItem={entityItem}
        attributeName="document"
        toolbarStart={<span>attribute selector</span>}
      />,
      { wrapper: makeWrapper() },
    );

    await screen.findByText(/couldn't complete the request \(500\)/);
    expect(screen.getByText("attribute selector")).toBeInTheDocument();
  });

  it("keeps a working attribute selector reachable when switching away from an errored attribute", async () => {
    server.use(
      http.get(CONTENT_URL, () =>
        HttpResponse.json(
          { status: 500, title: "Internal Server Error" },
          { status: 500, headers: { "Content-Type": "application/problem+json" } },
        ),
      ),
      createContentDownloadHandler({
        url: PHOTO_CONTENT_URL,
        body: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
        contentType: "application/pdf",
        filename: "photo.pdf",
      }),
    );
    const entityItem = makeStubEntityItemWithAttributes([
      {
        name: "document",
        metadata: { filename: "order.pdf", mimetype: "application/pdf", length: 4 },
        url: CONTENT_URL,
      },
      {
        name: "photo",
        metadata: { filename: "photo.pdf", mimetype: "application/pdf", length: 4 },
        url: PHOTO_CONTENT_URL,
      },
    ]);

    const { rerender } = render(
      <ContentPreviewPanel
        entityItem={entityItem}
        attributeName="document"
        toolbarStart={<button type="button">switch to photo</button>}
      />,
      { wrapper: makeWrapper() },
    );

    // The errored attribute's own panel still offers the switch control — this is the whole
    // point: it must be there to click, not just present once a working attribute is selected.
    await screen.findByText(/couldn't complete the request \(500\)/);
    expect(screen.getByRole("button", { name: "switch to photo" })).toBeInTheDocument();

    rerender(
      <ContentPreviewPanel
        entityItem={entityItem}
        attributeName="photo"
        toolbarStart={<button type="button">switch to photo</button>}
      />,
    );

    expect(await screen.findByText("PDF viewer: photo.pdf")).toBeInTheDocument();
  });

  it("keeps a working attribute selector reachable when switching away from an empty (needs upload) attribute", async () => {
    server.use(
      createContentDownloadHandler({
        url: PHOTO_CONTENT_URL,
        body: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
        contentType: "application/pdf",
        filename: "photo.pdf",
      }),
    );
    const entityItem = makeStubEntityItemWithAttributes([
      { name: "document", metadata: null, url: CONTENT_URL },
      {
        name: "photo",
        metadata: { filename: "photo.pdf", mimetype: "application/pdf", length: 4 },
        url: PHOTO_CONTENT_URL,
      },
    ]);

    const { rerender } = render(
      <ContentPreviewPanel
        entityItem={entityItem}
        attributeName="document"
        toolbarStart={<button type="button">switch to photo</button>}
      />,
      { wrapper: makeWrapper() },
    );

    expect(screen.getByText(/Drop a file here/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "switch to photo" })).toBeInTheDocument();

    rerender(
      <ContentPreviewPanel
        entityItem={entityItem}
        attributeName="photo"
        toolbarStart={<button type="button">switch to photo</button>}
      />,
    );

    expect(await screen.findByText("PDF viewer: photo.pdf")).toBeInTheDocument();
  });

  it("shows a viewer-reported invalid PDF as corrupted, with no Retry button", async () => {
    server.use(
      createContentDownloadHandler({
        url: CONTENT_URL,
        body: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
        contentType: "application/pdf",
      }),
    );
    const entityItem = makeStubEntityItem({
      attributeName: "document",
      metadata: { filename: "order.pdf", mimetype: "application/pdf", length: 4 },
    });
    render(<ContentPreviewPanel entityItem={entityItem} attributeName="document" />, {
      wrapper: makeWrapper(),
    });

    await screen.findByText("PDF viewer: order.pdf");
    screen.getByRole("button", { name: "simulate invalid" }).click();
    expect(await screen.findByText("The document is invalid or corrupted")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("keeps a viewer error when the same content arrives as a new item object", async () => {
    server.use(
      createContentDownloadHandler({
        url: CONTENT_URL,
        body: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
        contentType: "application/pdf",
      }),
    );
    const options = {
      attributeName: "document",
      metadata: { filename: "order.pdf", mimetype: "application/pdf", length: 4 },
      // As an item from a collection page: no ETag, so the content metadata is the version.
      etag: null,
    };
    const { rerender } = render(
      <ContentPreviewPanel entityItem={makeStubEntityItem(options)} attributeName="document" />,
      { wrapper: makeWrapper() },
    );

    await screen.findByText("PDF viewer: order.pdf");
    screen.getByRole("button", { name: "simulate invalid" }).click();
    expect(await screen.findByText("The document is invalid or corrupted")).toBeInTheDocument();

    // A list refetch hands over a new, equal item object.
    rerender(
      <ContentPreviewPanel entityItem={makeStubEntityItem(options)} attributeName="document" />,
    );
    expect(screen.getByText("The document is invalid or corrupted")).toBeInTheDocument();
  });

  it("maps a caught render exception (PdfViewerErrorBoundary) to viewerFailure, with a working Retry and the selector still reachable", async () => {
    server.use(
      createContentDownloadHandler({
        url: CONTENT_URL,
        body: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
        contentType: "application/pdf",
        filename: "throws.pdf",
      }),
    );
    const entityItem = makeStubEntityItem({
      attributeName: "document",
      // metadata.filename flows into PreviewSource.filename for the stored path, and the mocked
      // PdfViewer throws when it receives exactly this filename.
      metadata: { filename: "throws.pdf", mimetype: "application/pdf", length: 4 },
    });
    render(
      <ContentPreviewPanel
        entityItem={entityItem}
        attributeName="document"
        toolbarStart={<span>attribute selector</span>}
      />,
      { wrapper: makeWrapper() },
    );

    // The boundary's fallback attaches the real caught error as `problem`, so the frame renders
    // the ProblemAlert (the exception's own message) rather than its generic default text.
    expect(await screen.findByText("simulated viewer render failure")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    // Round-2 review: the selector must survive a caught render exception too, not only the
    // panel-level error states derived from `deriveContentPreviewState`.
    expect(screen.getByText("attribute selector")).toBeInTheDocument();
  });

  it("actually recovers after Retry once the underlying problem is gone, instead of staying stuck on the fallback forever", async () => {
    server.use(
      createContentDownloadHandler({
        url: CONTENT_URL,
        body: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
        contentType: "application/pdf",
        filename: "throws.pdf",
      }),
    );
    const entityItem = makeStubEntityItem({
      attributeName: "document",
      metadata: { filename: "throws.pdf", mimetype: "application/pdf", length: 4 },
    });
    render(<ContentPreviewPanel entityItem={entityItem} attributeName="document" />, {
      wrapper: makeWrapper(),
    });

    expect(await screen.findByText("simulated viewer render failure")).toBeInTheDocument();

    // Simulate the transient problem being gone by the time the user retries.
    viewerRenderControl.shouldThrow = false;
    screen.getByRole("button", { name: "Retry" }).click();

    // Without calling the boundary's own `reset()` (not just remounting the subtree underneath
    // it via a bumped `PdfEngineProvider` key), `PdfViewerErrorBoundary.render()` checks its own
    // still-set caught-error state before ever reaching fresh children — the fallback would stay
    // showing forever no matter how many times the subtree underneath it remounts.
    expect(await screen.findByText("PDF viewer: throws.pdf")).toBeInTheDocument();
  });

  it("shows previewUnavailable naming the mimetype when the rendition service reports invalid-conversion", async () => {
    server.use(
      ...createRenditionHandlers({
        url: RENDITION_REQUEST_URL,
        jobUrl: JOB_URL,
        pendingPolls: 0,
        outcome: "invalid-conversion",
      }),
    );
    const entityItem = makeStubEntityItem({
      attributeName: "document",
      metadata: { filename: "data.mdb", mimetype: "application/x-msaccess", length: 100 },
    });
    render(<ContentPreviewPanel entityItem={entityItem} attributeName="document" />, {
      wrapper: makeWrapper(RENDITION_URI_TEMPLATE),
    });

    expect(
      await screen.findByText("Preview isn't available for application/x-msaccess files."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("shows couldNotPrepare when the rendition job never reaches a terminal state (timeout)", async () => {
    server.use(
      ...createRenditionHandlers({
        url: RENDITION_REQUEST_URL,
        jobUrl: JOB_URL,
        pendingPolls: 0,
        outcome: "never",
      }),
    );
    const entityItem = makeStubEntityItem({
      attributeName: "photo",
      metadata: { filename: "photo.docx", mimetype: "application/msword", length: 100 },
    });
    render(<ContentPreviewPanel entityItem={entityItem} attributeName="photo" />, {
      wrapper: makeWrapper(RENDITION_URI_TEMPLATE),
    });

    // The wrapper's renditionPolling ceiling is 200ms — `RenditionTimeoutError` is a plain Error,
    // so `toProblemDisplayModel` maps it to the generic "Something went wrong" title, not a typed
    // problem's own title (packages/navigator-data/src/api/problem-details/display-model.ts).
    expect(await screen.findByText("Something went wrong")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("shows couldNotPrepare with the problem on a generic rendition failure", async () => {
    server.use(
      ...createRenditionHandlers({
        url: RENDITION_REQUEST_URL,
        jobUrl: JOB_URL,
        pendingPolls: 0,
        outcome: "error",
      }),
    );
    const entityItem = makeStubEntityItem({
      attributeName: "photo",
      metadata: { filename: "photo.docx", mimetype: "application/msword", length: 100 },
    });
    render(<ContentPreviewPanel entityItem={entityItem} attributeName="photo" />, {
      wrapper: makeWrapper(RENDITION_URI_TEMPLATE),
    });

    expect(await screen.findByText(/couldn't complete the request \(500\)/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("never shows the previous attribute's viewer while the new selection is still loading (FR-006)", async () => {
    server.use(
      createContentDownloadHandler({
        url: CONTENT_URL,
        body: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
        contentType: "application/pdf",
      }),
      // The rendition job for "photo" never reaches a terminal state (`outcome: "never"`) — this
      // test only cares about the instant right after switching, not about how the new
      // attribute's own state eventually settles.
      ...createRenditionHandlers({
        url: RENDITION_REQUEST_URL,
        jobUrl: `${JOB_URL}-photo`,
        pendingPolls: 0,
        outcome: "never",
      }),
    );
    const entityItem = makeStubEntityItemWithAttributes([
      {
        name: "document",
        metadata: { filename: "order.pdf", mimetype: "application/pdf", length: 4 },
        url: CONTENT_URL,
      },
      {
        name: "photo",
        metadata: { filename: "photo.docx", mimetype: "application/msword", length: 100 },
        url: PHOTO_CONTENT_URL,
      },
    ]);

    const { rerender } = render(
      <ContentPreviewPanel entityItem={entityItem} attributeName="document" />,
      { wrapper: makeWrapper(RENDITION_URI_TEMPLATE) },
    );
    await screen.findByText("PDF viewer: order.pdf");

    rerender(<ContentPreviewPanel entityItem={entityItem} attributeName="photo" />);

    // Synchronously after the switch — TanStack Query resets to its pending state on a query-key
    // change with no `keepPreviousData` — the old attribute's viewer must already be gone, never
    // shown together with (or in place of) the new attribute's own preparing state.
    expect(screen.queryByText("PDF viewer: order.pdf")).not.toBeInTheDocument();
    expect(await screen.findByText("Preparing preview…")).toBeInTheDocument();
  });

  it("aborts the in-flight rendition poll when the attribute switches away mid-poll (FR-021)", async () => {
    let photoPollCount = 0;
    server.use(
      createContentDownloadHandler({
        url: CONTENT_URL,
        body: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
        contentType: "application/pdf",
      }),
      http.get(
        RENDITION_REQUEST_URL,
        () => new HttpResponse(null, { status: 202, headers: { Location: JOB_URL } }),
      ),
      http.get(JOB_URL, () => {
        photoPollCount += 1;
        // Never resolves — every poll is counted, so the assertion below can prove the loop
        // really stopped (a frozen count) rather than merely not-yet-having-fired-again.
        return new HttpResponse(null, { status: 202, headers: { Location: JOB_URL } });
      }),
    );
    const entityItem = makeStubEntityItemWithAttributes([
      {
        name: "document",
        metadata: { filename: "order.pdf", mimetype: "application/pdf", length: 4 },
        url: CONTENT_URL,
      },
      {
        name: "photo",
        metadata: { filename: "photo.docx", mimetype: "application/msword", length: 100 },
        url: PHOTO_CONTENT_URL,
      },
    ]);

    const { rerender } = render(
      <ContentPreviewPanel entityItem={entityItem} attributeName="photo" />,
      { wrapper: makeWrapper(RENDITION_URI_TEMPLATE) },
    );
    await screen.findByText("Preparing preview…");
    await waitFor(() => expect(photoPollCount).toBeGreaterThan(0));
    const countAtSwitch = photoPollCount;

    rerender(<ContentPreviewPanel entityItem={entityItem} attributeName="document" />);
    await screen.findByText("PDF viewer: order.pdf");

    // The wrapper's poll interval is 5ms — give any not-actually-aborted poll loop several
    // intervals' worth of time to (incorrectly) fire again before asserting it never did.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(photoPollCount).toBe(countAtSwitch);
  });
});
