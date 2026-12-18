import { type ReactNode, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NavigatorDataProvider, type TypedFetch } from "@contentgrid/navigator-data";
import { makeProfileEntity } from "@contentgrid/navigator-data/test-fixtures/hal/profile-entity";
import { CreateEntityItemContainer } from "./create-entity-item-container";
import { CreateEntityItemHeader } from "./create-entity-item-header";

const API_URL = "https://api.example.com";
const PROFILE_URL = `${API_URL}/profile`;
const INVOICE_COLLECTION_URL = `${API_URL}/invoices`;

const invoiceProfile = makeProfileEntity(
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
    _templates: {
      "create-form": {
        method: "POST",
        target: INVOICE_COLLECTION_URL,
        contentType: "multipart/form-data",
        properties: [
          { name: "reference", prompt: "Reference", type: "text", required: true },
          { name: "amount", prompt: "Amount", type: "number" },
          { name: "document", prompt: "Document", type: "file" },
        ],
      },
    },
  },
  `${PROFILE_URL}/invoices`,
  "invoice",
);

/** Nothing is sent: the story only shows the layout. */
const unusedFetch = (async () => new Response(null, { status: 204 })) as unknown as TypedFetch;
const unusedContentFetch = Object.assign(unusedFetch, { withUploadProgress: () => unusedFetch });

function Providers({ children }: Readonly<{ children: ReactNode }>) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <NavigatorDataProvider
        apiFetch={unusedFetch}
        contentFetch={unusedContentFetch}
        profileUrl={PROFILE_URL}
      >
        {children}
      </NavigatorDataProvider>
    </QueryClientProvider>
  );
}

/**
 * A create form with a file field, wide enough to show the file preview beside the form, in a
 * fixed-size box without padding, as the create page gives it (ADR-009). The header sits at the top
 * of the form column; the preview is a mist panel that runs to the box's top, right and bottom
 * edge, separated from the form by a 1px line. No entity list is served, so the header has no
 * "Type" dropdown.
 */
const meta = {
  title: "Features/EntityItemCreate/CreateEntityItemFilePreviewLayout",
  component: CreateEntityItemContainer,
  parameters: { layout: "fullscreen" },
  args: {
    profile: invoiceProfile,
    onCancel: () => {},
    header: <CreateEntityItemHeader profile={invoiceProfile} onProfileChange={() => {}} />,
  },
  render: (args) => (
    <Providers>
      <div className="overflow-hidden" style={{ width: 1200, height: 640 }}>
        <CreateEntityItemContainer {...args} />
      </div>
    </Providers>
  ),
} satisfies Meta<typeof CreateEntityItemContainer>;

export default meta;
type Story = StoryObj<typeof meta>;

/** No file picked yet: the preview panel offers a drop zone. */
export const PreviewBesideForm: Story = {};
