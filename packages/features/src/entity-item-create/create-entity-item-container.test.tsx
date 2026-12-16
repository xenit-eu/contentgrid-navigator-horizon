import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type AuthenticationTokenSupplier,
  NavigatorDataProvider,
  createApiClient,
  createContentClient,
  useProfileEntity,
} from "@contentgrid/navigator-data";
import { Toaster } from "@contentgrid/ui";
import { server } from "../../test-setup";
import {
  CreateEntityItemContainer,
  type RequiredFieldsProgress,
} from "./create-entity-item-container";
import { useCreateEntityItemState } from "./state/create-entity-item-state";

const API_URL = "https://api.example.com";
const PROFILE_URL = `${API_URL}/profile`;

const noopSupplier: AuthenticationTokenSupplier = async () => null;

function profileRootHandler() {
  return http.get(PROFILE_URL, () =>
    HttpResponse.json({
      _links: {
        self: { href: PROFILE_URL },
        curies: [
          { name: "cg", href: "https://contentgrid.cloud/rels/contentgrid/{rel}", templated: true },
        ],
        "cg:entity": [{ href: `${PROFILE_URL}/invoices`, name: "invoice", title: "Invoice" }],
      },
    }),
  );
}

function invoiceProfileHandler(createForm: Record<string, unknown> | null = DEFAULT_CREATE_FORM) {
  return http.get(`${PROFILE_URL}/invoices`, () =>
    HttpResponse.json({
      name: "invoice",
      title: "Invoice",
      _links: {
        self: { href: `${PROFILE_URL}/invoices` },
        describes: [
          { href: `${API_URL}/invoices`, name: "collection", title: "Invoices" },
          { href: `${API_URL}/invoices/{id}`, name: "item", templated: true },
        ],
        curies: [
          {
            href: "https://contentgrid.cloud/rels/blueprint/{rel}",
            name: "blueprint",
            templated: true,
          },
        ],
      },
      _embedded: { "blueprint:attribute": [], "blueprint:relation": [] },
      _templates: createForm ? { "create-form": createForm } : {},
    }),
  );
}

const DEFAULT_CREATE_FORM = {
  method: "POST",
  target: `${API_URL}/invoices`,
  contentType: "application/json",
  properties: [
    { name: "invoice_number", type: "text", required: true },
    { name: "is_recurring", type: "checkbox" },
  ],
};

/** MSW handler for a successful create POST. `extra` merges into the response body — e.g. an
 * `status` value for a test exercising the allowed-values field. */
function createdInvoiceHandler(extra: Record<string, unknown> = {}) {
  return http.post(`${API_URL}/invoices`, () =>
    HttpResponse.json(
      {
        id: "1",
        invoice_number: "INV-1",
        _links: { self: { href: `${API_URL}/invoices/1` } },
        ...extra,
      },
      { status: 201 },
    ),
  );
}

/** An `input/validation` problem response with these field validation errors. */
function validationProblemResponse(errors: Record<string, unknown>[]) {
  return HttpResponse.json(
    {
      type: "https://contentgrid.cloud/problems/input/validation",
      title: "Validation failed",
      status: 400,
      errors,
    },
    { status: 400, headers: { "Content-Type": "application/problem+json" } },
  );
}

/** MSW handler for a create POST the server rejects with these field validation errors. */
function validationErrorHandler(...errors: Record<string, unknown>[]) {
  return http.post(`${API_URL}/invoices`, () => validationProblemResponse(errors));
}

function LoadInvoiceProfileAndRenderCreateForm({
  onCreated,
  onCancel,
  onDirtyChange,
  onRequiredFieldsProgressChange,
}: Readonly<{
  onCreated?: (item: { id: string }) => void;
  onCancel?: () => void;
  onDirtyChange?: (isDirty: boolean) => void;
  onRequiredFieldsProgressChange?: (progress: RequiredFieldsProgress) => void;
}>) {
  const { data: profile } = useProfileEntity({ name: "invoice" });
  if (!profile) return <p>Loading…</p>;
  return (
    <CreateEntityItemContainer
      profile={profile}
      onCreated={onCreated}
      onCancel={onCancel}
      onDirtyChange={onDirtyChange}
      onRequiredFieldsProgressChange={onRequiredFieldsProgressChange}
    />
  );
}

function renderForm(props: Parameters<typeof LoadInvoiceProfileAndRenderCreateForm>[0] = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const apiFetch = createApiClient(noopSupplier);
  const contentFetch = createContentClient(noopSupplier);

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <NavigatorDataProvider
          apiFetch={apiFetch}
          contentFetch={contentFetch}
          profileUrl={PROFILE_URL}
        >
          {children}
          <Toaster />
        </NavigatorDataProvider>
      </QueryClientProvider>
    );
  }

  return render(<LoadInvoiceProfileAndRenderCreateForm {...props} />, { wrapper: Wrapper });
}

describe("CreateEntityItemContainer", () => {
  // The continuous-create toggle is persisted in sessionStorage (see
  // create-entity-item-container.tsx's CONTINUOUS_CREATE_KEY) — clear it between tests so one
  // test's toggle state can't leak into the next.
  afterEach(() => {
    window.sessionStorage.clear();
    useCreateEntityItemState.getState().setInitialFile(null);
  });

  it("renders one field per create-form property", async () => {
    server.use(profileRootHandler(), invoiceProfileHandler());
    renderForm();

    expect(await screen.findByLabelText(/Invoice Number/)).toBeInTheDocument();
    expect(screen.getByLabelText("Is Recurring")).toBeInTheDocument();
  });

  it("says the user can't create the entity, in place of the form, without a create-form template", async () => {
    server.use(profileRootHandler(), invoiceProfileHandler(null));
    renderForm();

    expect(await screen.findByText("You can't create invoices.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create Invoice" })).not.toBeInTheDocument();
  });

  it("blocks submission and shows a client error when a required field is empty", async () => {
    const user = userEvent.setup();
    server.use(profileRootHandler(), invoiceProfileHandler());
    renderForm();

    await screen.findByLabelText(/Invoice Number/);
    await user.click(screen.getByRole("button", { name: "Create Invoice" }));

    expect(await screen.findByText("Invoice Number is required")).toBeInTheDocument();
  });

  it("shows a required field's error on blur, before any submit attempt", async () => {
    const user = userEvent.setup();
    server.use(profileRootHandler(), invoiceProfileHandler());
    renderForm();

    const input = await screen.findByLabelText(/Invoice Number/);
    expect(screen.queryByText("Invoice Number is required")).not.toBeInTheDocument();

    await user.click(input);
    await user.tab();

    expect(await screen.findByText("Invoice Number is required")).toBeInTheDocument();
  });

  it("submits the entered values and calls onCreated on success", async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    server.use(profileRootHandler(), invoiceProfileHandler(), createdInvoiceHandler());
    renderForm({ onCreated });

    const input = await screen.findByLabelText(/Invoice Number/);
    await user.type(input, "INV-1");
    await user.click(screen.getByRole("button", { name: "Create Invoice" }));

    await vi.waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
  });

  it("defaults the continuous-create toggle to unchecked, and persists it across a remount via sessionStorage", async () => {
    const user = userEvent.setup();
    server.use(profileRootHandler(), invoiceProfileHandler());
    const { unmount } = renderForm();

    const toggle = await screen.findByRole("switch", { name: "Create another" });
    expect(toggle).not.toBeChecked();

    await user.click(toggle);
    expect(toggle).toBeChecked();
    unmount();

    server.use(profileRootHandler(), invoiceProfileHandler());
    renderForm();
    expect(await screen.findByRole("switch", { name: "Create another" })).toBeChecked();
  });

  it("with continuous-create on, resets the form and shows a toast instead of calling onCreated", async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    server.use(profileRootHandler(), invoiceProfileHandler(), createdInvoiceHandler());
    renderForm({ onCreated });

    await user.click(await screen.findByRole("switch", { name: "Create another" }));

    const input = screen.getByLabelText(/Invoice Number/);
    await user.type(input, "INV-1");
    await user.click(screen.getByRole("button", { name: "Create Invoice" }));

    expect(await screen.findByText("Invoice has been successfully created!")).toBeInTheDocument();
    await vi.waitFor(() => expect(input).toHaveValue(""));
    expect(onCreated).not.toHaveBeenCalled();
  });

  it("with continuous-create on, counts the items created in a row until it is turned off", async () => {
    const user = userEvent.setup();
    server.use(profileRootHandler(), invoiceProfileHandler(), createdInvoiceHandler());
    renderForm();

    const toggle = await screen.findByRole("switch", { name: "Create another" });
    await user.click(toggle);
    // The count shows in the toggle's pill, which is the switch's label.
    const pill = toggle.closest("label")!;
    const input = screen.getByLabelText(/Invoice Number/);

    await user.type(input, "INV-1");
    await user.click(screen.getByRole("button", { name: "Create Invoice" }));
    expect(await within(pill).findByText("1")).toBeInTheDocument();

    await vi.waitFor(() => expect(input).toHaveValue(""));
    await user.type(input, "INV-2");
    await user.click(screen.getByRole("button", { name: "Create Invoice" }));
    expect(await within(pill).findByText("2")).toBeInTheDocument();

    // Turning the toggle off ends the run: on again, the count starts over.
    await user.click(toggle);
    await user.click(toggle);
    expect(within(pill).queryByText("2")).not.toBeInTheDocument();
  });

  it("submits with Ctrl+Enter", async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    server.use(profileRootHandler(), invoiceProfileHandler(), createdInvoiceHandler());
    renderForm({ onCreated });

    await user.type(await screen.findByLabelText(/Invoice Number/), "INV-1");
    await user.keyboard("{Control>}{Enter}{/Control}");

    await vi.waitFor(() => expect(onCreated).toHaveBeenCalledOnce());
  });

  it("with continuous-create on, moves focus back to the first field after a reset", async () => {
    // Guards create-entity-item-container.tsx's `continuousCreateCount` effect: it looks the first field up
    // through `fieldsRef`, so if the ref ever stops being attached, focus silently stays
    // on the Create button instead.
    const user = userEvent.setup();
    server.use(profileRootHandler(), invoiceProfileHandler(), createdInvoiceHandler());
    renderForm();

    await user.click(await screen.findByRole("switch", { name: "Create another" }));

    const input = screen.getByLabelText(/Invoice Number/);
    await user.type(input, "INV-1");
    await user.click(screen.getByRole("button", { name: "Create Invoice" }));

    await screen.findByText("Invoice has been successfully created!");
    await vi.waitFor(() => expect(input).toHaveFocus());
  });

  it("navigates to the created item via the success toast's action, even mid continuous-create", async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    server.use(profileRootHandler(), invoiceProfileHandler(), createdInvoiceHandler());
    renderForm({ onCreated });

    await user.click(await screen.findByRole("switch", { name: "Create another" }));
    await user.type(screen.getByLabelText(/Invoice Number/), "INV-1");
    await user.click(screen.getByRole("button", { name: "Create Invoice" }));
    await screen.findByText("Invoice has been successfully created!");

    await user.click(screen.getByRole("button", { name: "View" }));

    expect(onCreated).toHaveBeenCalledTimes(1);
    expect(onCreated).toHaveBeenCalledWith(expect.objectContaining({ id: "1" }));
  });

  it("omits the toast's action when the caller supplies no onCreated to navigate with", async () => {
    const user = userEvent.setup();
    server.use(profileRootHandler(), invoiceProfileHandler(), createdInvoiceHandler());
    renderForm();

    await user.type(await screen.findByLabelText(/Invoice Number/), "INV-1");
    await user.click(screen.getByRole("button", { name: "Create Invoice" }));

    expect(await screen.findByText("Invoice has been successfully created!")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "View" })).not.toBeInTheDocument();
  });

  it("resets an allowed-values field's select display after a continuous-create reset", async () => {
    // End-to-end coverage (real create-form pipeline, not just the isolated EnumRenderer unit
    // test) for a regression where the trigger kept showing the previously selected option
    // after the form reset — see enum-renderer.tsx's `selected` doc comment. The allowed-values
    // field is listed FIRST so the reset's auto-refocus (create-entity-item-container.tsx's
    // `continuousCreateCount` effect, which focuses the first focusable field) lands on the Select's
    // own trigger, not some unrelated field.
    const user = userEvent.setup();
    server.use(
      profileRootHandler(),
      invoiceProfileHandler({
        method: "POST",
        target: `${API_URL}/invoices`,
        contentType: "application/json",
        properties: [
          { name: "status", type: "text", options: { maxItems: 1, inline: ["draft", "sent"] } },
          { name: "invoice_number", type: "text", required: true },
        ],
      }),
      createdInvoiceHandler({ status: "draft" }),
    );
    renderForm();

    await user.click(await screen.findByRole("switch", { name: "Create another" }));

    const statusTrigger = screen.getByRole("combobox", { name: "Status" });
    await user.click(statusTrigger);
    await user.click(await screen.findByRole("option", { name: "draft" }));
    expect(statusTrigger).toHaveTextContent("draft");

    await user.type(screen.getByLabelText(/Invoice Number/), "INV-1");
    await user.click(screen.getByRole("button", { name: "Create Invoice" }));
    await screen.findByText("Invoice has been successfully created!");

    await vi.waitFor(() => expect(screen.getByLabelText(/Invoice Number/)).toHaveValue(""));
    expect(statusTrigger).toHaveTextContent("Select…");
  });

  it("reports dirty state via onDirtyChange as the user edits and after a successful create", async () => {
    // This form has no router/navigation-guard knowledge of its own (see
    // packages/features/src/unsaved-changes-guard) — a caller that wants to warn on
    // navigating away with unsaved changes tracks this signal itself.
    const user = userEvent.setup();
    const onDirtyChange = vi.fn();
    server.use(profileRootHandler(), invoiceProfileHandler(), createdInvoiceHandler());
    renderForm({ onDirtyChange });

    const input = await screen.findByLabelText(/Invoice Number/);
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);

    await user.type(input, "INV-1");
    await vi.waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(true));

    await user.click(screen.getByRole("button", { name: "Create Invoice" }));
    await vi.waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(false));
  });

  describe("required fields progress", () => {
    it("counts False, 0 and a picked file as filled, and an untouched True/False field as empty", async () => {
      const user = userEvent.setup();
      const onProgress = vi.fn();
      server.use(
        profileRootHandler(),
        invoiceProfileHandler({
          method: "POST",
          target: `${API_URL}/invoices`,
          contentType: "multipart/form-data",
          properties: [
            { name: "is_paid", type: "checkbox", required: true },
            { name: "amount", type: "number", required: true },
            { name: "document", type: "file", required: true },
            { name: "note", type: "text" },
          ],
        }),
      );
      renderForm({ onRequiredFieldsProgressChange: onProgress });

      await vi.waitFor(() => expect(onProgress).toHaveBeenLastCalledWith({ filled: 0, total: 3 }));

      await user.click(screen.getByRole("radio", { name: "False" }));
      expect(onProgress).toHaveBeenLastCalledWith({ filled: 1, total: 3 });

      await user.type(screen.getByLabelText(/Amount/), "0");
      expect(onProgress).toHaveBeenLastCalledWith({ filled: 2, total: 3 });

      const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
      await user.upload(fileInput!, new File(["%PDF"], "invoice.pdf", { type: "application/pdf" }));
      expect(onProgress).toHaveBeenLastCalledWith({ filled: 3, total: 3 });
    });

    it("reports no required fields for a form without any", async () => {
      const onProgress = vi.fn();
      server.use(
        profileRootHandler(),
        invoiceProfileHandler({
          ...DEFAULT_CREATE_FORM,
          properties: [{ name: "invoice_number", type: "text" }],
        }),
      );
      renderForm({ onRequiredFieldsProgressChange: onProgress });

      await vi.waitFor(() => expect(onProgress).toHaveBeenLastCalledWith({ filled: 0, total: 0 }));
    });
  });

  it("maps a server-side validation error onto the offending field and lists it above the form", async () => {
    const user = userEvent.setup();
    let createRequestCount = 0;
    server.use(
      profileRootHandler(),
      invoiceProfileHandler(),
      http.post(`${API_URL}/invoices`, () => {
        createRequestCount += 1;
        return validationProblemResponse([
          {
            type: "https://contentgrid.cloud/problems/input/validation/duplicate",
            title: "Already in use",
            field: "invoice_number",
            conflicting_item: `${API_URL}/invoices/existing`,
          },
        ]);
      }),
    );
    renderForm();

    const input = await screen.findByLabelText(/Invoice Number/);
    await user.type(input, "INV-1");
    await user.click(screen.getByRole("button", { name: "Create Invoice" }));

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("1 field needs attention")).toBeInTheDocument();
    expect(within(alert).getByText(/Already in use/)).toBeInTheDocument();
    expect(input).toHaveAccessibleDescription("Already in use");

    await user.click(within(alert).getByRole("button", { name: "Invoice Number" }));
    expect(input).toHaveFocus();
    // The alert sits inside the form: its field link must not submit the form again.
    expect(createRequestCount).toBe(1);
  });

  it("lists a validation error without a field in the summary, outside the field count", async () => {
    const user = userEvent.setup();
    server.use(
      profileRootHandler(),
      invoiceProfileHandler(),
      validationErrorHandler(
        {
          type: "https://contentgrid.cloud/problems/input/validation/required",
          title: "Is required",
          field: "invoice_number",
        },
        {
          type: "https://contentgrid.cloud/problems/input/validation/required",
          title: "A reference or an amount is required",
        },
      ),
    );
    renderForm();

    await user.type(await screen.findByLabelText(/Invoice Number/), "INV-1");
    await user.click(screen.getByRole("button", { name: "Create Invoice" }));

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("1 field needs attention")).toBeInTheDocument();
    expect(within(alert).getByText("A reference or an amount is required")).toBeInTheDocument();
  });

  it("shows the server's text in the summary when a validation problem lists no errors", async () => {
    const user = userEvent.setup();
    server.use(profileRootHandler(), invoiceProfileHandler(), validationErrorHandler());
    renderForm();

    await user.type(await screen.findByLabelText(/Invoice Number/), "INV-1");
    await user.click(screen.getByRole("button", { name: "Create Invoice" }));

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Some fields need attention")).toBeInTheDocument();
    expect(within(alert).getByText("Validation failed")).toBeInTheDocument();
  });

  it("moves focus to a True/False field's first button from the summary", async () => {
    const user = userEvent.setup();
    server.use(
      profileRootHandler(),
      invoiceProfileHandler(),
      validationErrorHandler({
        type: "https://contentgrid.cloud/problems/input/validation/required",
        title: "Is required",
        field: "is_recurring",
      }),
    );
    renderForm();

    await user.type(await screen.findByLabelText(/Invoice Number/), "INV-1");
    await user.click(screen.getByRole("button", { name: "Create Invoice" }));
    const alert = await screen.findByRole("alert");
    await user.click(within(alert).getByRole("button", { name: "Is Recurring" }));

    expect(screen.getByRole("radio", { name: "True" })).toHaveFocus();
  });

  it("clears a stale server error alert when a resubmit is blocked by client-side validation", async () => {
    const user = userEvent.setup();
    server.use(
      profileRootHandler(),
      invoiceProfileHandler(),
      http.post(`${API_URL}/invoices`, () =>
        HttpResponse.json(
          {
            type: "https://contentgrid.cloud/problems/integrity/blind-relation-overwrite",
            title: "Relation already set",
            status: 409,
          },
          { status: 409, headers: { "Content-Type": "application/problem+json" } },
        ),
      ),
    );
    renderForm();

    const input = await screen.findByLabelText(/Invoice Number/);
    await user.type(input, "INV-1");
    await user.click(screen.getByRole("button", { name: "Create Invoice" }));
    expect(await screen.findByText("This item is already linked")).toBeInTheDocument();

    // Clearing the required field blocks the resubmit client-side, before the mutation ever
    // fires again — the alert from the LAST server round-trip must not linger alongside the new,
    // unrelated client-side "required" error.
    await user.clear(input);
    await user.click(screen.getByRole("button", { name: "Create Invoice" }));

    expect(screen.queryByText("This item is already linked")).not.toBeInTheDocument();
    expect(await screen.findByText("Invoice Number is required")).toBeInTheDocument();
  });

  describe("file field", () => {
    const FILE_CREATE_FORM = {
      method: "POST",
      target: `${API_URL}/invoices`,
      contentType: "multipart/form-data",
      properties: [
        { name: "invoice_number", type: "text", required: true },
        { name: "document", type: "file" },
      ],
    };

    async function fillAndPickFile(user: ReturnType<typeof userEvent.setup>) {
      await user.type(await screen.findByLabelText(/Invoice Number/), "INV-1");
      const input = document.querySelector<HTMLInputElement>('input[type="file"]');
      await user.upload(input!, new File(["%PDF"], "invoice.pdf", { type: "application/pdf" }));
    }

    it("sends the picked file in the multipart create request", async () => {
      const user = userEvent.setup();
      let body: string | undefined;
      server.use(
        profileRootHandler(),
        invoiceProfileHandler(FILE_CREATE_FORM),
        http.post(`${API_URL}/invoices`, async ({ request }) => {
          // Read as text: `request.formData()` rebuilds file parts with the global `File`, which
          // jsdom replaces with one undici's parser rejects.
          body = await request.text();
          return HttpResponse.json(
            { id: "1", _links: { self: { href: `${API_URL}/invoices/1` } } },
            { status: 201 },
          );
        }),
      );
      renderForm();

      await fillAndPickFile(user);
      await user.click(screen.getByRole("button", { name: "Create Invoice" }));

      await vi.waitFor(() => expect(body).toBeDefined());
      // jsdom's File isn't undici's, so only the part's type survives the test transport — enough
      // to tell a file part from a stringified value.
      expect(body).toMatch(
        /name="document"; filename="[^"]*"\r\nContent-Type: application\/pdf\r\n/,
      );
      expect(body).toMatch(/name="invoice_number"\r\n\r\nINV-1\r\n/);
    });

    it("omits a removed file from the create request", async () => {
      const user = userEvent.setup();
      let body: FormData | undefined;
      server.use(
        profileRootHandler(),
        invoiceProfileHandler(FILE_CREATE_FORM),
        http.post(`${API_URL}/invoices`, async ({ request }) => {
          body = await request.formData();
          return HttpResponse.json(
            { id: "1", _links: { self: { href: `${API_URL}/invoices/1` } } },
            { status: 201 },
          );
        }),
      );
      renderForm();

      await fillAndPickFile(user);
      await user.click(screen.getByRole("button", { name: /remove file/i }));
      await user.click(screen.getByRole("button", { name: "Create Invoice" }));

      await vi.waitFor(() => expect(body).toBeDefined());
      expect(body!.has("document")).toBe(false);
    });
  });

  describe("file preview", () => {
    const TWO_FILES_CREATE_FORM = {
      method: "POST",
      target: `${API_URL}/invoices`,
      contentType: "multipart/form-data",
      properties: [
        { name: "document", type: "file", prompt: "Document" },
        { name: "attachment", type: "file", prompt: "Attachment" },
      ],
    };

    // A type without a pre-save preview, so the test doesn't load the PDF engine.
    const textFile = () => new File(["notes"], "notes.txt", { type: "text/plain" });

    // The hidden file inputs, in form order; the field labels point at the drop zones instead.
    function fileInput(index: number) {
      return document.querySelectorAll<HTMLInputElement>('input[type="file"]')[index]!;
    }

    function previewFieldSelector(container: HTMLElement) {
      return within(container).getByRole("combobox");
    }

    // Beside the form, the status that tells screen readers which file field the preview shows.
    function previewedFieldStatus(preview: HTMLElement) {
      return within(preview).getByText(/^Previewing /);
    }

    // jsdom lays nothing out, so every element is 0 px wide and the view is narrow. This makes the
    // view `wide` (at least `--container-side-by-side`) or not, and `resize` changes it the way
    // resizing the window or closing the sidebar would.
    function stubViewWidth(wide: boolean) {
      let width = wide ? 880 : 879;
      const callbacks = new Set<ResizeObserverCallback>();
      vi.stubGlobal(
        "ResizeObserver",
        class {
          constructor(private readonly callback: ResizeObserverCallback) {}
          observe() {
            callbacks.add(this.callback);
          }
          unobserve() {}
          disconnect() {
            callbacks.delete(this.callback);
          }
        },
      );
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => width);
      // jsdom has no default font size in pixels, as a browser has.
      document.documentElement.style.fontSize = "16px";
      document.documentElement.style.setProperty("--container-side-by-side", "55rem");
      return {
        resize(toWide: boolean) {
          width = toWide ? 880 : 879;
          act(() => callbacks.forEach((callback) => callback([], {} as ResizeObserver)));
        },
      };
    }

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
      document.documentElement.style.removeProperty("font-size");
      document.documentElement.style.removeProperty("--container-side-by-side");
    });

    it("switches the preview to the file field the user picks a file in", async () => {
      const user = userEvent.setup();
      stubViewWidth(true);
      server.use(profileRootHandler(), invoiceProfileHandler(TWO_FILES_CREATE_FORM));
      renderForm();

      const preview = await screen.findByRole("complementary", { name: "File preview" });
      expect(previewedFieldStatus(preview)).toHaveTextContent("Document");

      await user.upload(fileInput(1), textFile());

      expect(previewedFieldStatus(preview)).toHaveTextContent("Attachment");
      expect(
        within(preview).getByText("Preview isn't available for text/plain files."),
      ).toBeInTheDocument();
    });

    it("shows a PDF that can no longer be read as a file that can't be displayed", async () => {
      const user = userEvent.setup();
      stubViewWidth(true);
      server.use(profileRootHandler(), invoiceProfileHandler(TWO_FILES_CREATE_FORM));
      renderForm();

      const preview = await screen.findByRole("complementary", { name: "File preview" });
      const unreadablePdf = new File(["%PDF"], "invoice.pdf", { type: "application/pdf" });
      unreadablePdf.arrayBuffer = () => Promise.reject(new Error("The file could not be read."));
      await user.upload(fileInput(0), unreadablePdf);

      expect(await within(preview).findByText("This file can't be displayed.")).toBeInTheDocument();
    });

    it("previews the first file field again after a continuous-create reset", async () => {
      const user = userEvent.setup();
      stubViewWidth(true);
      server.use(
        profileRootHandler(),
        invoiceProfileHandler(TWO_FILES_CREATE_FORM),
        createdInvoiceHandler(),
      );
      renderForm();

      const preview = await screen.findByRole("complementary", { name: "File preview" });
      await user.click(screen.getByRole("switch", { name: "Create another" }));
      await user.upload(fileInput(1), textFile());
      expect(previewedFieldStatus(preview)).toHaveTextContent("Attachment");

      await user.click(screen.getByRole("button", { name: "Create Invoice" }));

      expect(await screen.findByText("Invoice has been successfully created!")).toBeInTheDocument();
      expect(previewedFieldStatus(preview)).toHaveTextContent("Document");
    });

    it("switches the preview to the file field whose file the user clicks, with no selector beside the form", async () => {
      const user = userEvent.setup();
      stubViewWidth(true);
      server.use(profileRootHandler(), invoiceProfileHandler(TWO_FILES_CREATE_FORM));
      renderForm();

      const preview = await screen.findByRole("complementary", { name: "File preview" });
      // A field with a picked file has no file input left, so fill the second field first.
      await user.upload(fileInput(1), new File(["b"], "annex.txt", { type: "text/plain" }));
      await user.upload(fileInput(0), new File(["a"], "contract.txt", { type: "text/plain" }));
      expect(previewedFieldStatus(preview)).toHaveTextContent("Document");

      await user.click(screen.getByRole("button", { name: /annex\.txt/ }));

      expect(previewedFieldStatus(preview)).toHaveTextContent("Attachment");
      expect(within(preview).getByText("Attachment")).toBeInTheDocument();
      expect(within(preview).queryByRole("combobox")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: /annex\.txt/ })).toHaveAttribute(
        "aria-current",
        "true",
      );
      expect(screen.getByRole("button", { name: /contract\.txt/ })).not.toHaveAttribute(
        "aria-current",
      );
    });

    it("offers Preview on the other file fields' files beside the form, not on the previewed one", async () => {
      const user = userEvent.setup();
      stubViewWidth(true);
      server.use(profileRootHandler(), invoiceProfileHandler(TWO_FILES_CREATE_FORM));
      renderForm();

      const preview = await screen.findByRole("complementary", { name: "File preview" });
      await user.upload(fileInput(1), new File(["b"], "annex.txt", { type: "text/plain" }));
      await user.upload(fileInput(0), new File(["a"], "contract.txt", { type: "text/plain" }));
      expect(previewedFieldStatus(preview)).toHaveTextContent("Document");
      expect(screen.getAllByRole("button", { name: "Preview file" })).toHaveLength(1);

      await user.click(screen.getByRole("button", { name: "Preview file" }));

      expect(previewedFieldStatus(preview)).toHaveTextContent("Attachment");
      // Now the Document field's file is the one not shown, so it has the only Preview button.
      expect(screen.getAllByRole("button", { name: "Preview file" })).toHaveLength(1);
      await user.click(screen.getByRole("button", { name: "Preview file" }));
      expect(previewedFieldStatus(preview)).toHaveTextContent("Document");
    });

    it("switches the preview to the file field the user focuses", async () => {
      const user = userEvent.setup();
      stubViewWidth(true);
      server.use(profileRootHandler(), invoiceProfileHandler(TWO_FILES_CREATE_FORM));
      renderForm();

      const preview = await screen.findByRole("complementary", { name: "File preview" });
      await user.click(screen.getByLabelText("Attachment"));

      expect(previewedFieldStatus(preview)).toHaveTextContent("Attachment");
    });

    it("highlights the previewed one of several file fields", async () => {
      stubViewWidth(true);
      server.use(profileRootHandler(), invoiceProfileHandler(TWO_FILES_CREATE_FORM));
      renderForm();

      expect(await screen.findByLabelText("Document")).toHaveAttribute("aria-current", "true");
      expect(screen.getByLabelText("Attachment")).not.toHaveAttribute("aria-current");
    });

    it("doesn't highlight a form's only file field, nor make its picked file a button", async () => {
      const user = userEvent.setup();
      stubViewWidth(true);
      server.use(
        profileRootHandler(),
        invoiceProfileHandler({
          ...TWO_FILES_CREATE_FORM,
          properties: [{ name: "document", type: "file", prompt: "Document" }],
        }),
      );
      renderForm();

      expect(await screen.findByLabelText("Document")).not.toHaveAttribute("aria-current");

      await user.upload(fileInput(0), textFile());
      // It is always the one previewed, so clicking it would change nothing.
      expect(screen.queryByRole("button", { name: /notes\.txt/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Preview file" })).not.toBeInTheDocument();
    });

    it("shows a read-only file field's empty preview without a drop zone", async () => {
      stubViewWidth(true);
      server.use(
        profileRootHandler(),
        invoiceProfileHandler({
          ...TWO_FILES_CREATE_FORM,
          properties: [{ name: "document", type: "file", prompt: "Document", readOnly: true }],
        }),
      );
      renderForm();

      const preview = await screen.findByRole("complementary", { name: "File preview" });
      expect(within(preview).getByText("No file uploaded yet")).toBeInTheDocument();
      expect(within(preview).queryByText(/Drop a file here/)).not.toBeInTheDocument();
    });

    it("opens the preview dialog on the file field whose preview button was clicked", async () => {
      const user = userEvent.setup();
      stubViewWidth(false);
      server.use(profileRootHandler(), invoiceProfileHandler(TWO_FILES_CREATE_FORM));
      renderForm();

      await screen.findByLabelText("Attachment");
      // In a narrow view the preview is only in the dialog, not also hidden beside the form.
      expect(screen.queryByRole("complementary", { name: "File preview" })).not.toBeInTheDocument();
      await user.upload(fileInput(1), textFile());
      await user.click(screen.getByRole("button", { name: "Preview file" }));

      const dialog = screen.getByRole("dialog", { name: "Preview file" });
      expect(previewFieldSelector(dialog)).toHaveTextContent("Attachment");
      // The dialog covers the form, so its selector is the way to switch fields.
      expect(previewFieldSelector(dialog)).toBeEnabled();
      expect(
        within(dialog).getByText("Preview isn't available for text/plain files."),
      ).toBeInTheDocument();
    });

    it("opens the preview dialog when the user clicks a picked file", async () => {
      const user = userEvent.setup();
      stubViewWidth(false);
      server.use(profileRootHandler(), invoiceProfileHandler(TWO_FILES_CREATE_FORM));
      renderForm();

      await screen.findByLabelText("Attachment");
      await user.upload(fileInput(1), textFile());
      await user.click(screen.getByRole("button", { name: /notes\.txt/ }));

      const dialog = screen.getByRole("dialog", { name: "Preview file" });
      expect(previewFieldSelector(dialog)).toHaveTextContent("Attachment");
    });

    it("names a form's only file field in the preview dialog, with no selector", async () => {
      const user = userEvent.setup();
      stubViewWidth(false);
      server.use(
        profileRootHandler(),
        invoiceProfileHandler({
          ...TWO_FILES_CREATE_FORM,
          properties: [{ name: "document", type: "file", prompt: "Document" }],
        }),
      );
      renderForm();

      await screen.findByLabelText("Document");
      await user.upload(fileInput(0), textFile());
      await user.click(screen.getByRole("button", { name: "Preview file" }));

      const dialog = screen.getByRole("dialog", { name: "Preview file" });
      expect(within(dialog).getByText("Document")).toBeInTheDocument();
      expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();
    });

    it("closes the preview dialog when the view widens, and doesn't reopen it on narrowing", async () => {
      const user = userEvent.setup();
      const viewWidth = stubViewWidth(false);
      server.use(profileRootHandler(), invoiceProfileHandler(TWO_FILES_CREATE_FORM));
      renderForm();

      await screen.findByLabelText("Attachment");
      await user.upload(fileInput(1), textFile());
      await user.click(screen.getByRole("button", { name: "Preview file" }));
      expect(screen.getByRole("dialog", { name: "Preview file" })).toBeInTheDocument();

      viewWidth.resize(true);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByRole("complementary", { name: "File preview" })).toBeInTheDocument();

      viewWidth.resize(false);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  describe("initial file from the Create Item page", () => {
    const FILE_CREATE_FORM = {
      method: "POST",
      target: `${API_URL}/invoices`,
      contentType: "multipart/form-data",
      properties: [
        { name: "invoice_number", type: "text", required: true },
        { name: "document", type: "file" },
      ],
    };

    it("prefills the first file field, sends it, and clears it once the item is created", async () => {
      const user = userEvent.setup();
      let body: string | undefined;
      useCreateEntityItemState
        .getState()
        .setInitialFile(new File(["%PDF"], "invoice.pdf", { type: "application/pdf" }));
      server.use(
        profileRootHandler(),
        invoiceProfileHandler(FILE_CREATE_FORM),
        http.post(`${API_URL}/invoices`, async ({ request }) => {
          // Read as text: `request.formData()` rebuilds file parts with the global `File`, which
          // jsdom replaces with one undici's parser rejects.
          body = await request.text();
          return HttpResponse.json(
            { id: "1", _links: { self: { href: `${API_URL}/invoices/1` } } },
            { status: 201 },
          );
        }),
      );
      renderForm();

      await user.type(await screen.findByLabelText(/Invoice Number/), "INV-1");
      await user.click(screen.getByRole("button", { name: "Create Invoice" }));

      await vi.waitFor(() => expect(body).toBeDefined());
      expect(body).toMatch(
        /name="document"; filename="[^"]*"\r\nContent-Type: application\/pdf\r\n/,
      );
      await vi.waitFor(() => expect(useCreateEntityItemState.getState().initialFile).toBeNull());
    });

    it("clears the initial file when the user removes it from the form", async () => {
      const user = userEvent.setup();
      useCreateEntityItemState
        .getState()
        .setInitialFile(new File(["%PDF"], "invoice.pdf", { type: "application/pdf" }));
      server.use(profileRootHandler(), invoiceProfileHandler(FILE_CREATE_FORM));
      renderForm();

      await user.click(await screen.findByRole("button", { name: /remove file/i }));

      expect(useCreateEntityItemState.getState().initialFile).toBeNull();
    });

    it("keeps the initial file for a later form when this form has no file field", async () => {
      const initialFile = new File(["%PDF"], "invoice.pdf", { type: "application/pdf" });
      useCreateEntityItemState.getState().setInitialFile(initialFile);
      server.use(profileRootHandler(), invoiceProfileHandler());
      renderForm();

      await screen.findByLabelText(/Invoice Number/);
      expect(useCreateEntityItemState.getState().initialFile).toBe(initialFile);
    });
  });
});
