import { type ReactNode, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { NavigatorDataProvider, type TypedFetch } from "@contentgrid/navigator-data";
import { makeProfileEntity } from "@contentgrid/navigator-data/test-fixtures/hal/profile-entity";
import { CreateEntityItemContainer } from "./create-entity-item-container";

const API_URL = "https://api.example.com";
const PROFILE_URL = `${API_URL}/profile`;
const INVOICE_COLLECTION_URL = `${API_URL}/invoices`;

const createForm = {
  method: "POST",
  target: INVOICE_COLLECTION_URL,
  contentType: "application/json",
  properties: [
    { name: "invoice_number", type: "text", required: true },
    { name: "is_recurring", type: "checkbox" },
  ],
};

function invoiceProfile(creatable: boolean, form: Record<string, unknown> = createForm) {
  return makeProfileEntity(
    {
      name: "invoice",
      title: "Invoice",
      _links: {
        self: { href: `${PROFILE_URL}/invoices` },
        describes: [
          { href: INVOICE_COLLECTION_URL, name: "collection", title: "Invoices" },
          { href: `${INVOICE_COLLECTION_URL}/{id}`, name: "item", templated: true },
        ],
      },
      _embedded: { "blueprint:attribute": [], "blueprint:relation": [] },
      _templates: creatable ? { "create-form": form } : {},
    },
    `${PROFILE_URL}/invoices`,
    "invoice",
    "Invoice",
  );
}

/** The server rejects every create: two errors on one field, one on another, one on no field. */
const createRejectedFetch = (async () =>
  new Response(
    JSON.stringify({
      type: "https://contentgrid.cloud/problems/input/validation",
      title: "Validation failed",
      status: 400,
      errors: [
        {
          type: "https://contentgrid.cloud/problems/input/validation/duplicate",
          title: "Already in use",
          field: "invoice_number",
          conflicting_item: `${INVOICE_COLLECTION_URL}/existing`,
        },
        {
          type: "https://contentgrid.cloud/problems/input/validation/pattern",
          title: "Must start with INV-",
          field: "invoice_number",
        },
        {
          type: "https://contentgrid.cloud/problems/input/validation/required",
          title: "Is required",
          field: "is_recurring",
        },
        {
          type: "https://contentgrid.cloud/problems/input/validation/required",
          title: "A reference or an amount is required",
        },
      ],
    }),
    { status: 400, headers: { "Content-Type": "application/problem+json" } },
  )) as unknown as TypedFetch;

/** The server accepts every create. */
const createAcceptedFetch = (async () =>
  new Response(
    JSON.stringify({
      id: "1",
      invoice_number: "INV-1",
      _links: { self: { href: `${INVOICE_COLLECTION_URL}/1` } },
    }),
    { status: 201, headers: { "Content-Type": "application/hal+json" } },
  )) as unknown as TypedFetch;

function Providers({
  apiFetch = createRejectedFetch,
  children,
}: Readonly<{ apiFetch?: TypedFetch; children: ReactNode }>) {
  const [queryClient] = useState(() => new QueryClient());
  const contentFetch = Object.assign(apiFetch, { withUploadProgress: () => apiFetch });
  return (
    <QueryClientProvider client={queryClient}>
      <NavigatorDataProvider
        apiFetch={apiFetch}
        contentFetch={contentFetch}
        profileUrl={PROFILE_URL}
      >
        {children}
      </NavigatorDataProvider>
    </QueryClientProvider>
  );
}

/**
 * The create form's own states, in a fixed-size box (ADR-009). The form is the container's
 * `<form>`; the page around it comes from the view.
 */
const meta = {
  title: "Features/EntityItemCreate/CreateEntityItemContainer",
  component: CreateEntityItemContainer,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: { profile: invoiceProfile(true), onCancel: () => {} },
  // "Create another" is remembered for the session: every story starts with it off.
  beforeEach: () => window.sessionStorage.clear(),
  render: (args) => (
    <Providers>
      <div className="overflow-hidden p-4" style={{ width: 720, height: 560 }}>
        <CreateEntityItemContainer {...args} />
      </div>
    </Providers>
  ),
} satisfies Meta<typeof CreateEntityItemContainer>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The summary above the form after the server rejects a create: each field once in the count,
 * by its label as a link, and an error without a field in the list but not in the count.
 */
export const FieldsNeedAttention: Story = {
  // `pending-state`: the visual suite waits for `data-story-ready`, set once the summary shows.
  tags: ["pending-state"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(await canvas.findByLabelText(/Invoice Number/), "INV-1");
    await userEvent.click(canvas.getByRole("button", { name: "Create Invoice" }));
    const alert = await canvas.findByRole("alert");
    await expect(within(alert).getByText("2 fields need attention")).toBeInTheDocument();
    // No focus ring in the snapshot.
    (document.activeElement as HTMLElement | null)?.blur();
    canvasElement.dataset.storyReady = "";
  },
};

/** Without a create form in the profile, the user can't create the entity: no form is shown. */
export const CannotCreate: Story = {
  args: { profile: invoiceProfile(false) },
};

/** A create form without fields: a card says the item is created as is, with the action bar in it. */
export const NoFields: Story = {
  args: { profile: invoiceProfile(true, { ...createForm, properties: [] }) },
  // `pending-state`: the visual suite waits for `data-story-ready`, set once the card shows.
  tags: ["pending-state"],
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText(/has no fields/);
    canvasElement.dataset.storyReady = "";
  },
};

/**
 * "Create another" on, after two creates in a row: the switch's pill counts them, and the form is
 * empty again for the next one.
 */
export const CreatedInARow: Story = {
  // `pending-state`: the visual suite waits for `data-story-ready`, set once the count shows.
  tags: ["pending-state"],
  render: (args) => (
    <Providers apiFetch={createAcceptedFetch}>
      <div className="overflow-hidden p-4" style={{ width: 720, height: 560 }}>
        <CreateEntityItemContainer {...args} />
      </div>
    </Providers>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const toggle = await canvas.findByRole("switch", { name: "Create another" });
    await userEvent.click(toggle);
    const input = canvas.getByLabelText(/Invoice Number/);
    for (const number of ["INV-1", "INV-2"]) {
      await userEvent.type(input, number);
      await userEvent.click(canvas.getByRole("button", { name: "Create Invoice" }));
      await waitFor(() => expect(input).toHaveValue(""));
    }
    const pill = toggle.closest("label")!;
    await expect(within(pill).getByText("2")).toBeInTheDocument();
    // Focus stays in the first field, ready for the next item: blurring it would show its
    // "required" error.
    canvasElement.dataset.storyReady = "";
  },
};
