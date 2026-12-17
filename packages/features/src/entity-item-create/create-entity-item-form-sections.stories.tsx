import { type ReactNode, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NavigatorDataProvider, type TypedFetch } from "@contentgrid/navigator-data";
import { makeProfileEntity } from "@contentgrid/navigator-data/test-fixtures/hal/profile-entity";
import { CreateEntityItemContainer } from "./create-entity-item-container";

const API_URL = "https://api.example.com";
const PROFILE_URL = `${API_URL}/profile`;
const INVOICE_COLLECTION_URL = `${API_URL}/invoices`;
const SUPPLIER_PROFILE_URL = `${PROFILE_URL}/suppliers`;
const LINE_ITEM_PROFILE_URL = `${PROFILE_URL}/line-items`;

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
    _embedded: {
      "blueprint:attribute": [],
      "blueprint:relation": [
        {
          name: "supplier",
          title: "Supplier",
          description: "",
          many_source_per_target: true,
          many_target_per_source: false,
          required: true,
          _links: { "blueprint:target-entity": { href: SUPPLIER_PROFILE_URL } },
        },
        {
          name: "line_items",
          title: "Line items",
          description: "",
          many_source_per_target: false,
          many_target_per_source: true,
          required: false,
          _links: { "blueprint:target-entity": { href: LINE_ITEM_PROFILE_URL } },
        },
      ],
    },
    _templates: {
      "create-form": {
        method: "POST",
        target: INVOICE_COLLECTION_URL,
        contentType: "multipart/form-data",
        properties: [
          { name: "reference", prompt: "Reference", type: "text", required: true },
          { name: "amount", prompt: "Amount", type: "number" },
          {
            name: "supplier",
            type: "url",
            required: true,
            options: { link: { href: `${API_URL}/suppliers` }, maxItems: 1 },
          },
          {
            name: "line_items",
            type: "url",
            options: { link: { href: `${API_URL}/line-items` }, minItems: 0 },
          },
          { name: "document", prompt: "Document", type: "file" },
        ],
      },
    },
  },
  `${PROFILE_URL}/invoices`,
  "invoice",
);

/** A related entity type: just enough of its profile for a relation field to find it. */
function relationTargetProfileBody(
  name: string,
  title: string,
  profileUrl: string,
  collectionUrl: string,
) {
  return {
    name,
    title,
    _links: {
      self: { href: profileUrl },
      describes: [
        { href: collectionUrl, name: "collection" },
        { href: `${collectionUrl}/{id}`, name: "item", templated: true },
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
    _templates: {},
  };
}

/** The bodies the form loads, by URL: the entity types for its relation fields. Nothing is sent. */
const RESPONSE_BODIES: Readonly<Record<string, unknown>> = {
  [PROFILE_URL]: {
    _links: {
      self: { href: PROFILE_URL },
      "cg:entity": [
        { href: SUPPLIER_PROFILE_URL, name: "supplier", title: "Supplier" },
        { href: LINE_ITEM_PROFILE_URL, name: "line-item", title: "Line item" },
      ],
      curies: [
        { href: "https://contentgrid.cloud/rels/contentgrid/{rel}", name: "cg", templated: true },
      ],
    },
  },
  [SUPPLIER_PROFILE_URL]: relationTargetProfileBody(
    "supplier",
    "Supplier",
    SUPPLIER_PROFILE_URL,
    `${API_URL}/suppliers`,
  ),
  [LINE_ITEM_PROFILE_URL]: relationTargetProfileBody(
    "line-item",
    "Line item",
    LINE_ITEM_PROFILE_URL,
    `${API_URL}/line-items`,
  ),
};

const fixtureFetch = (async (input: Request | string | URL) => {
  const url = input instanceof Request ? input.url : String(input);
  const body = RESPONSE_BODIES[url];
  return body
    ? new Response(JSON.stringify(body), { headers: { "Content-Type": "application/hal+json" } })
    : new Response(null, { status: 404 });
}) as unknown as TypedFetch;
const fixtureContentFetch = Object.assign(fixtureFetch, { withUploadProgress: () => fixtureFetch });

function Providers({ children }: Readonly<{ children: ReactNode }>) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <NavigatorDataProvider
        apiFetch={fixtureFetch}
        contentFetch={fixtureContentFetch}
        profileUrl={PROFILE_URL}
      >
        {children}
      </NavigatorDataProvider>
    </QueryClientProvider>
  );
}

/**
 * A create form with attributes, relations and a file field, too narrow for the file preview
 * beside it (ADR-009). The fields sit in one card with an "Attributes", "Relations" and "Content"
 * section; the first header says what `*` means and the relations end with a footnote.
 */
const meta = {
  title: "Features/EntityItemCreate/CreateEntityItemFormSections",
  component: CreateEntityItemContainer,
  parameters: { layout: "padded" },
  args: { profile: invoiceProfile, onCancel: () => {} },
  render: (args) => (
    <Providers>
      <div style={{ width: 640 }}>
        <CreateEntityItemContainer {...args} />
      </div>
    </Providers>
  ),
} satisfies Meta<typeof CreateEntityItemContainer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
