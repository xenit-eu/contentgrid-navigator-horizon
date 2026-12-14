import { describe, expect, it } from "vitest";
import { makeProfileEntity } from "@contentgrid/navigator-data/test-fixtures/hal/profile-entity";
import { createEntityItemPadding } from "./create-entity-item-padding";

const PROFILE_URL = "https://api.example.com/profile/invoices";

function invoiceProfile(createFormProperties: Array<{ name: string; type: string }> | null) {
  return makeProfileEntity(
    {
      name: "invoice",
      _embedded: { "blueprint:attribute": [], "blueprint:relation": [] },
      _templates: createFormProperties
        ? {
            "create-form": {
              method: "POST",
              target: "https://api.example.com/invoices",
              contentType: "multipart/form-data",
              properties: createFormProperties,
            },
          }
        : {},
    },
    PROFILE_URL,
    "invoice",
  );
}

describe("createEntityItemPadding", () => {
  it("drops the page padding when the create form has a file field", () => {
    const profile = invoiceProfile([
      { name: "reference", type: "text" },
      { name: "document", type: "file" },
    ]);

    expect(createEntityItemPadding(profile)).toBe(false);
  });

  it("keeps the page padding for a create form without a file field", () => {
    const profile = invoiceProfile([{ name: "reference", type: "text" }]);

    expect(createEntityItemPadding(profile)).toBe(true);
  });

  it("keeps the page padding without a create form or before the profile is known", () => {
    expect(createEntityItemPadding(invoiceProfile(null))).toBe(true);
    expect(createEntityItemPadding(undefined)).toBe(true);
  });
});
