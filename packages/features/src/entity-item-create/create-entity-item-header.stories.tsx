import { type ReactNode, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  NavigatorDataProvider,
  type TypedFetch,
  useLoadedProfileEntities,
} from "@contentgrid/navigator-data";
import type { RequiredFieldsProgress } from "./create-entity-item-container";
import { CreateEntityItemHeader } from "./create-entity-item-header";

const API_URL = "https://api.example.com";
const PROFILE_URL = `${API_URL}/profile`;

/** A profile for `plural`, with a create form when `creatable`. */
function profileBody(name: string, title: string, plural: string, creatable: boolean) {
  const collectionUrl = `${API_URL}/${plural}`;
  return {
    name,
    title,
    _links: {
      self: { href: `${PROFILE_URL}/${plural}` },
      describes: [
        { href: collectionUrl, name: "collection" },
        { href: `${collectionUrl}/{id}`, name: "item", templated: true },
      ],
    },
    _embedded: { "blueprint:attribute": [], "blueprint:relation": [] },
    _templates: creatable
      ? { "create-form": { method: "POST", target: collectionUrl, properties: [] } }
      : {},
  };
}

/** Serves a profile root with an invoice and a customer; the customer is creatable when asked. */
function profilesFetch(customerCreatable: boolean) {
  const bodies: Record<string, unknown> = {
    [PROFILE_URL]: {
      _links: {
        self: { href: PROFILE_URL },
        curies: [
          { name: "cg", href: "https://contentgrid.cloud/rels/contentgrid/{rel}", templated: true },
        ],
        "cg:entity": [
          { href: `${PROFILE_URL}/invoices`, name: "invoice", title: "Invoice" },
          { href: `${PROFILE_URL}/customers`, name: "customer", title: "Customer" },
        ],
      },
    },
    [`${PROFILE_URL}/invoices`]: profileBody("invoice", "Invoice", "invoices", true),
    [`${PROFILE_URL}/customers`]: profileBody(
      "customer",
      "Customer",
      "customers",
      customerCreatable,
    ),
  };
  return (async (input: Request | string | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    const body = bodies[url];
    return body
      ? new Response(JSON.stringify(body), {
          headers: { "Content-Type": "application/hal+json" },
        })
      : new Response(null, { status: 404 });
  }) as unknown as TypedFetch;
}

function Providers({
  customerCreatable,
  children,
}: Readonly<{ customerCreatable: boolean; children: ReactNode }>) {
  const [queryClient] = useState(() => new QueryClient());
  // One fake fetch answers both clients; the header never uploads anything.
  const [apiFetch] = useState(() => {
    const fetch = profilesFetch(customerCreatable);
    return Object.assign(fetch, { withUploadProgress: () => fetch });
  });
  return (
    <QueryClientProvider client={queryClient}>
      <NavigatorDataProvider apiFetch={apiFetch} contentFetch={apiFetch} profileUrl={PROFILE_URL}>
        {children}
      </NavigatorDataProvider>
    </QueryClientProvider>
  );
}

/** The invoice's header, drawn once every profile is loaded so the Type dropdown is settled. */
function InvoiceHeader({
  requiredFieldsProgress,
}: Readonly<{ requiredFieldsProgress?: RequiredFieldsProgress }>) {
  const { profiles, isLoading } = useLoadedProfileEntities();
  const invoice = profiles.find(({ name }) => name === "invoice");
  if (isLoading || !invoice) return null;
  return (
    // `data-story-ready`: the visual suite waits for it (`pending-state`).
    <div data-story-ready="" className="p-6" style={{ width: 640 }}>
      <CreateEntityItemHeader
        profile={invoice}
        onProfileChange={() => {}}
        requiredFieldsProgress={requiredFieldsProgress}
      />
    </div>
  );
}

interface HeaderStoryArgs {
  readonly customerCreatable: boolean;
  readonly requiredFieldsProgress?: RequiredFieldsProgress;
}

/** The create page's header: title, the Type dropdown and the required-fields counter. */
const meta = {
  title: "Features/EntityItemCreate/CreateEntityItemHeader",
  tags: ["autodocs", "pending-state"],
  parameters: { layout: "centered" },
  render: ({ customerCreatable, requiredFieldsProgress }) => (
    // Keyed, so changing `customerCreatable` in the controls loads the profiles again.
    <Providers key={String(customerCreatable)} customerCreatable={customerCreatable}>
      <InvoiceHeader requiredFieldsProgress={requiredFieldsProgress} />
    </Providers>
  ),
} satisfies Meta<HeaderStoryArgs>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Only the invoice can be created: no Type dropdown; one segment per required field. */
export const RequiredFieldsLeft: Story = {
  args: { customerCreatable: false, requiredFieldsProgress: { filled: 1, total: 3 } },
};

/** Another entity can be created: the Type dropdown and its hint; every required field filled. */
export const WithTypeDropdown: Story = {
  args: { customerCreatable: true, requiredFieldsProgress: { filled: 2, total: 2 } },
};

/** More required fields than segments fit: one continuous bar. */
export const ManyRequiredFields: Story = {
  args: { customerCreatable: true, requiredFieldsProgress: { filled: 4, total: 12 } },
};

/** A form without required fields: no counter and no bar. */
export const NoRequiredFields: Story = {
  args: { customerCreatable: false, requiredFieldsProgress: { filled: 0, total: 0 } },
};
