/**
 * Sample data for the preview pane's and the collection browser's stories: an `invoice` with a
 * file, a second content attribute, flags, tags, audit attributes and two relations (a to-one
 * `supplier` and a to-many `lineItems`), and a `supplier` entity without content attributes.
 * Neutral sample data only. `createPreviewPaneFetch` answers the profiles, the list, the items, the
 * relations and the file.
 */
export const API = "https://api.example.com";
export const PREVIEW_PROFILE_URL = `${API}/profile`;
const INVOICE_PROFILE_URL = `${API}/profile/invoices`;
const SUPPLIER_PROFILE_URL = `${API}/profile/suppliers`;
const LINE_ITEM_PROFILE_URL = `${API}/profile/line-items`;
export const INVOICE_COLLECTION_URL = `${API}/invoices`;
export const SUPPLIER_COLLECTION_URL = `${API}/suppliers`;
const LINE_ITEM_COLLECTION_URL = `${API}/line-items`;

const curies = [
  { name: "cg", href: "https://contentgrid.cloud/rels/contentgrid/{rel}", templated: true },
  { name: "blueprint", href: "https://contentgrid.cloud/rels/blueprint/{rel}", templated: true },
];

const attribute = (
  name: string,
  title: string,
  type: string,
  options: { nested?: unknown[]; constraint?: string } = {},
) => ({
  name,
  title,
  type,
  description: null,
  readOnly: false,
  required: false,
  _embedded: {
    "blueprint:constraint": options.constraint ? [{ type: options.constraint }] : [],
    "blueprint:search-param": [],
    "blueprint:attribute": options.nested ?? [],
  },
  _links: {},
});

const contentParts = [
  attribute("filename", "Filename", "string"),
  attribute("mimetype", "Mimetype", "string"),
  attribute("length", "Size", "long"),
];

const relation = (name: string, title: string, target: string, toMany: boolean) => ({
  name,
  title,
  description: null,
  required: false,
  many_source_per_target: !toMany,
  many_target_per_source: toMany,
  _links: { "blueprint:target-entity": { href: target } },
});

const profile = (
  name: string,
  title: string,
  profileUrl: string,
  collectionUrl: string,
  attributes: unknown[],
  relations: unknown[] = [],
) => ({
  name,
  title,
  description: null,
  _embedded: { "blueprint:attribute": attributes, "blueprint:relation": relations },
  _links: {
    self: { href: profileUrl, title },
    describes: [
      { href: collectionUrl, title: `${title}s`, name: "collection" },
      { href: `${collectionUrl}/{id}`, name: "item", templated: true },
    ],
    curies,
  },
  _templates: { search: { method: "GET", target: collectionUrl, properties: [] } },
});

const invoiceProfile = profile(
  "invoice",
  "Invoice",
  INVOICE_PROFILE_URL,
  INVOICE_COLLECTION_URL,
  [
    attribute("id", "id", "string"),
    attribute("reference", "Invoice", "string"),
    attribute("supplier_name", "Supplier name", "string"),
    attribute("amount", "Amount", "double"),
    attribute("issued", "Issue date", "date"),
    attribute("paid", "Paid", "boolean"),
    attribute("approved", "Approved", "boolean"),
    attribute("disputed", "Disputed", "boolean"),
    attribute("tags", "Tags", "string_set"),
    attribute("remarks", "Remarks", "string"),
    attribute("document", "Document", "object", { nested: contentParts }),
    attribute("annex", "Annex", "object", { nested: contentParts }),
    attribute("created_by", "Created by", "string", { constraint: "created-by" }),
    attribute("created_date", "Created", "datetime", { constraint: "created-date" }),
    attribute("modified_by", "Modified by", "string", { constraint: "modified-by" }),
    attribute("modified_date", "Modified", "datetime", { constraint: "modified-date" }),
  ],
  [
    relation("supplier", "Supplier", SUPPLIER_PROFILE_URL, false),
    relation("lineItems", "Line items", LINE_ITEM_PROFILE_URL, true),
  ],
);

const supplierProfile = profile(
  "supplier",
  "Supplier",
  SUPPLIER_PROFILE_URL,
  SUPPLIER_COLLECTION_URL,
  [
    attribute("id", "id", "string"),
    attribute("name", "Name", "string"),
    attribute("city", "City", "string"),
    attribute("active", "Active", "boolean"),
  ],
);

const lineItemProfile = profile(
  "lineItem",
  "Line item",
  LINE_ITEM_PROFILE_URL,
  LINE_ITEM_COLLECTION_URL,
  [attribute("id", "id", "string"), attribute("description", "Description", "string")],
);

/** The line item with the extra attributes `richLineItems` gives it. */
const richLineItemProfile = profile(
  "lineItem",
  "Line item",
  LINE_ITEM_PROFILE_URL,
  LINE_ITEM_COLLECTION_URL,
  [
    attribute("id", "id", "string"),
    attribute("description", "Description", "string"),
    attribute("amount", "Amount", "double"),
    attribute("quantity", "Quantity", "long"),
    attribute("taxable", "Taxable", "boolean"),
    attribute("note", "Note", "string"),
  ],
);

const rootBody = {
  _links: {
    self: { href: PREVIEW_PROFILE_URL },
    "cg:entity": [
      { href: INVOICE_PROFILE_URL, name: "invoice", title: "Invoice" },
      { href: SUPPLIER_PROFILE_URL, name: "supplier", title: "Supplier" },
      { href: LINE_ITEM_PROFILE_URL, name: "lineItem", title: "Line item" },
    ],
    curies,
  },
  _templates: {},
};

type SampleFile = { filename: string; mimetype: string; length: number };

export interface PreviewPaneFixtureOptions {
  /** `false` gives an invoice whose `document` holds no file. */
  readonly withFile?: boolean;
  /**
   * `"empty"` gives an invoice with no supplier and no line items; `"pending"` leaves every
   * relation request unanswered, so its count never arrives.
   */
  readonly relations?: "linked" | "empty" | "pending";
  /**
   * `false` leaves the content links out: the accessor then takes the `document` and `annex`
   * attributes for plain nested ones, so the page shows no file rows.
   */
  readonly contentLinks?: boolean;
  /** `"dates"` leaves the creator and modifier empty, `"users"` the created and modified dates. */
  readonly audit?: "dates" | "users";
  /**
   * `true` gives the line items an amount, a quantity, a taxable flag and a note, and gives the
   * invoice seven of them (the default has four, with only a description).
   */
  readonly richLineItems?: boolean;
  /** `true` gives the invoice an update form and a delete template, so Edit and Delete show. */
  readonly withTemplates?: boolean;
  /**
   * With `withTemplates`: an update form that lists the invoice's text, number, date and true/false
   * attributes, the reference being required (default: the reference alone).
   */
  readonly fullUpdateForm?: boolean;
}

export const INVOICE_ITEM_URL = `${INVOICE_COLLECTION_URL}/inv-001`;
export const SUPPLIER_ITEM_URL = `${SUPPLIER_COLLECTION_URL}/sup-001`;
/** A line item has no true/false attribute, no relation and no audit attributes. */
export const LINE_ITEM_ITEM_URL = `${LINE_ITEM_COLLECTION_URL}/line-001`;

const DAY = 24 * 3600 * 1000;

function invoiceBody(id: string, reference: string, options: PreviewPaneFixtureOptions) {
  const { withFile = true } = options;
  const href = `${INVOICE_COLLECTION_URL}/${id}`;
  const file: SampleFile | null = withFile
    ? { filename: "scan.png", mimetype: "image/png", length: 2615 }
    : null;
  return {
    id,
    reference,
    supplier_name: "Northwind Logistics",
    amount: 24800,
    issued: "2026-05-14",
    paid: true,
    approved: false,
    disputed: null,
    tags: ["recurring", "eu", "priority"],
    remarks:
      "Delivered in two batches; the second batch was confirmed by the warehouse on the following Monday.",
    document: file,
    annex: null,
    created_by: options.audit === "dates" ? null : "Agent Smith",
    created_date: options.audit === "users" ? null : "2026-05-15T09:12:00Z",
    modified_by: options.audit === "dates" ? null : "Sam Peeters",
    // Evaluated when a story renders, relative to the clock then.
    modified_date: options.audit === "users" ? null : new Date(Date.now() - 2 * DAY).toISOString(),
    _links: {
      self: { href },
      ...(options.contentLinks === false
        ? {}
        : {
            "cg:content": [
              { href: `${href}/document`, name: "document" },
              { href: `${href}/annex`, name: "annex" },
            ],
          }),
      "cg:relation": [
        { href: `${href}/supplier`, name: "supplier" },
        { href: `${href}/lineItems`, name: "lineItems" },
      ],
      curies,
    },
    _templates: options.withTemplates
      ? {
          default: {
            method: "PUT",
            target: href,
            contentType: "application/json",
            properties: options.fullUpdateForm
              ? [
                  { name: "reference", prompt: "Reference", type: "text", required: true },
                  { name: "supplier_name", prompt: "Supplier name", type: "text" },
                  { name: "amount", prompt: "Amount", type: "number" },
                  { name: "issued", prompt: "Issued", type: "date" },
                  { name: "paid", prompt: "Paid", type: "checkbox" },
                ]
              : [{ name: "reference", type: "text" }],
          },
          delete: { method: "DELETE", target: href, properties: [] },
        }
      : {},
  };
}

function supplierBody(id: string) {
  return {
    id,
    name: "Northwind Logistics",
    city: "Antwerp",
    active: true,
    _links: { self: { href: `${SUPPLIER_COLLECTION_URL}/${id}` }, curies },
    _templates: {},
  };
}

const LINE_ITEMS = ["Platform renewal", "Support, 24/7", "Onboarding", "Training day"];

/** Seven line items for `richLineItems`: the last two have no taxable flag or amount, one no note. */
const RICH_LINE_ITEMS = [
  {
    description: "Logistics tracking, EU zone",
    amount: 18000,
    quantity: 1,
    taxable: true,
    note: "Annual",
  },
  { description: "24/7 support", amount: 4800, quantity: 1, taxable: true, note: null },
  { description: "Onboarding", amount: 1200, quantity: 2, taxable: false, note: "Remote" },
  { description: "Training day", amount: 950, quantity: 3, taxable: true, note: null },
  { description: "Data migration", amount: 2400, quantity: 1, taxable: null, note: "One-off" },
  { description: "Extra seats", amount: null, quantity: 10, taxable: true, note: null },
  { description: "Custom report", amount: 600, quantity: 1, taxable: false, note: null },
];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": status === 200 ? "application/hal+json" : "application/problem+json",
    },
  });

const PNG_BASE64 =
  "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";

function png() {
  const bytes = Uint8Array.from(atob(PNG_BASE64), (char) => char.charCodeAt(0));
  return new Response(bytes, { headers: { "Content-Type": "image/png" } });
}

/** The collection body the browser stories list: two invoices, with the sample relations. */
export function previewCollectionBody(options: PreviewPaneFixtureOptions = {}) {
  return {
    _embedded: {
      invoice: [
        invoiceBody("inv-001", "INV-2026-04812", options),
        invoiceBody("inv-002", "INV-2026-04811", options),
      ],
    },
    _links: { self: { href: INVOICE_COLLECTION_URL }, curies },
    page: { size: 2, total_items_exact: 2 },
  };
}

/** A fetch that answers the profiles, the invoice list, the relations and the file. */
export function createPreviewPaneFetch(options: PreviewPaneFixtureOptions = {}) {
  const { relations = "linked" } = options;
  return async (input: Request | string | URL): Promise<Response> => {
    const url = input instanceof Request ? input.url : String(input);
    if (url === PREVIEW_PROFILE_URL) return json(rootBody);
    if (url === INVOICE_PROFILE_URL) return json(invoiceProfile);
    if (url === SUPPLIER_PROFILE_URL) return json(supplierProfile);
    if (url === LINE_ITEM_PROFILE_URL) {
      return json(options.richLineItems ? richLineItemProfile : lineItemProfile);
    }
    if (url === INVOICE_COLLECTION_URL || url.startsWith(`${INVOICE_COLLECTION_URL}?`)) {
      return json(previewCollectionBody(options));
    }
    if (url === INVOICE_ITEM_URL) return json(invoiceBody("inv-001", "INV-2026-04812", options));
    if (url === SUPPLIER_ITEM_URL) return json(supplierBody("sup-001"));
    if (url === LINE_ITEM_ITEM_URL) {
      return json({
        id: "line-001",
        description: LINE_ITEMS[0],
        _links: { self: { href: LINE_ITEM_ITEM_URL }, curies },
        _templates: {},
      });
    }
    if (url.endsWith("/document")) return png();
    if (relations === "pending" && (url.endsWith("/supplier") || url.endsWith("/lineItems"))) {
      return new Promise<Response>(() => {});
    }
    if (url.endsWith("/supplier")) {
      if (relations === "empty") return new Response(null, { status: 404 });
      // The to-one relation's own representation (no redirect), as the platform answers it.
      const accept = input instanceof Request ? input.headers.get("Accept") : null;
      if (accept?.includes("text/uri-list")) {
        return new Response(`${SUPPLIER_ITEM_URL}\r\n`, {
          headers: { "Content-Type": "text/uri-list", ETag: '"supplier-rel-1"' },
        });
      }
      return json(supplierBody("sup-001"));
    }
    if (url.endsWith("/lineItems")) {
      const shown =
        relations === "empty"
          ? []
          : options.richLineItems
            ? RICH_LINE_ITEMS
            : LINE_ITEMS.map((description) => ({ description }));
      return json({
        _embedded: {
          item: shown.map((fields, index) => ({
            id: `line-00${index + 1}`,
            ...fields,
            _links: { self: { href: `${LINE_ITEM_COLLECTION_URL}/line-00${index + 1}` } },
          })),
        },
        _links: { self: { href: url } },
        page: { size: 20, total_items_exact: shown.length },
      });
    }
    return new Response(null, { status: 404 });
  };
}
