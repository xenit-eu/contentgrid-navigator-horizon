import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makeProfileEntity } from "@contentgrid/navigator-data/test-fixtures/hal/profile-entity";
import { PermissionAlert } from "./permission-alert";

function invoiceProfile() {
  return makeProfileEntity(
    { name: "invoice", title: "Invoice", description: "" },
    "https://example.com/profile/invoices",
    "invoice",
  );
}

describe("PermissionAlert", () => {
  it("names the refused action and the entity", () => {
    render(<PermissionAlert profile={invoiceProfile()} action="edit" />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "You don't have permission to do this" +
        `Ask an administrator if you need to edit ${invoiceProfile().pluralName}.`,
    );
  });

  it("asks for access in general when the action isn't known", () => {
    render(<PermissionAlert profile={invoiceProfile()} />);

    expect(screen.getByText("Ask an administrator if you need access.")).toBeInTheDocument();
  });
});
