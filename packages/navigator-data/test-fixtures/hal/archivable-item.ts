import { HalObject, type Link } from "@contentgrid/hal";
import { EntityItem } from "../../src/accessors/entity-item";
import ProfileEntity from "../../src/accessors/entity-profile";
import type { EntityItemShape, ProfileEntityShape } from "../../src/shapes";

/**
 * An archivable entity (`archived` boolean + `retention_period` with allowed values), shaped like
 * the telecom demo's operational record, and items of it — for the archiving tests.
 */
const BASE = "https://api.example.contentgrid.com";
export const ARCHIVABLE_PROFILE_URL = `${BASE}/profile/operational-records`;
export const ARCHIVABLE_ITEM_URL = `${BASE}/operational-records/rec-1`;

// Alphabetical, as the platform sends them.
export const RETENTION_PERIODS = ["1 year", "30 days", "5 years", "6 months", "indefinitely"];

function attribute(name: string, type: string, constraints: unknown[] = [], searchable = false) {
  return {
    name,
    type,
    title: name.replace("_", " ").replace(/^./, (c) => c.toUpperCase()),
    description: null,
    readOnly: false,
    required: name === "title",
    _embedded: {
      "blueprint:constraint": constraints,
      "blueprint:search-param": searchable ? [{ name, title: name, type: "exact-match" }] : [],
      "blueprint:attribute": [],
    },
  };
}

export const archivableProfileJson = {
  name: "operational-record",
  title: "Operational record",
  description: "A record concerning day-to-day business operations.",
  _links: {
    self: { href: ARCHIVABLE_PROFILE_URL },
    describes: [
      { href: `${BASE}/operational-records`, name: "collection" },
      { href: `${BASE}/operational-records/{id}`, name: "item", templated: true },
    ],
    curies: [
      { href: "https://contentgrid.cloud/rels/contentgrid/{rel}", name: "cg", templated: true },
      {
        href: "https://contentgrid.cloud/rels/blueprint/{rel}",
        name: "blueprint",
        templated: true,
      },
    ],
  },
  _embedded: {
    "blueprint:attribute": [
      { ...attribute("id", "string"), readOnly: true },
      { ...attribute("last_modified_at", "datetime", [{ type: "modified-date" }]), readOnly: true },
      { ...attribute("last_modified_by", "string", [{ type: "modified-by" }]), readOnly: true },
      attribute("archived", "boolean", [], true),
      attribute("title", "string", [{ type: "required" }], true),
      attribute("retention_period", "string", [
        { type: "allowed-values", values: RETENTION_PERIODS },
      ]),
    ],
    "blueprint:relation": [],
  },
  _templates: {
    "create-form": {
      method: "POST",
      target: `${BASE}/operational-records`,
      contentType: "multipart/form-data",
      properties: [
        { name: "archived", prompt: "Archived", type: "checkbox" },
        { name: "title", prompt: "Title", required: true, type: "text" },
        {
          name: "retention_period",
          prompt: "Retention period",
          type: "text",
          options: { inline: RETENTION_PERIODS, maxItems: 1, minItems: 0 },
        },
      ],
    },
  },
};

/** The item body: an active record with update and delete templates, `values` replacing fields. */
export function archivableItemBody(values: Record<string, unknown> = {}): EntityItemShape {
  return {
    id: "rec-1",
    archived: false,
    title: "Quarterly report",
    retention_period: null,
    last_modified_at: "2026-03-12T09:30:00Z",
    last_modified_by: "Sam Peeters",
    _links: {
      self: { href: ARCHIVABLE_ITEM_URL, title: "Operational record" },
      curies: archivableProfileJson._links.curies,
    },
    // The server keeps these on an archived item too (for admins).
    _templates: {
      default: {
        method: "PUT",
        contentType: "application/json",
        properties: [
          { name: "archived", prompt: "Archived", type: "checkbox" },
          { name: "title", prompt: "Title", required: true, type: "text" },
          {
            name: "retention_period",
            prompt: "Retention period",
            type: "text",
            options: { inline: RETENTION_PERIODS, maxItems: 1, minItems: 0 },
          },
        ],
      },
      delete: { method: "DELETE", properties: [] },
    },
    ...values,
  } as unknown as EntityItemShape;
}

export function makeArchivableProfile(): ProfileEntity {
  const link = {
    href: ARCHIVABLE_PROFILE_URL,
    name: "operational-record",
    title: "Operational record",
  } as unknown as Link;
  return new ProfileEntity(
    link,
    new HalObject(
      archivableProfileJson as unknown as ProfileEntityShape,
    ) as HalObject<ProfileEntityShape>,
  );
}

/** An item of the archivable entity as an `EntityItem`, with its profile. */
export function makeArchivableItem(
  values: Record<string, unknown> = {},
  etag: string | null = '"v1"',
): EntityItem {
  return new EntityItem(new HalObject(archivableItemBody(values)), makeArchivableProfile(), etag);
}
