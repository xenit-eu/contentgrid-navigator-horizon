import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ProblemDisplayModel } from "@contentgrid/navigator-data";
import { makeProfileEntity } from "@contentgrid/navigator-data/test-fixtures/hal/profile-entity";
import { VersionConflictAlert } from "./version-conflict-alert";

function invoiceProfile() {
  return makeProfileEntity(
    { name: "invoice", title: "Invoice", description: "" },
    "https://example.com/profile/invoices",
    "invoice",
  );
}

describe("VersionConflictAlert", () => {
  const model: Extract<ProblemDisplayModel, { kind: "unsatisfiedVersion" }> = {
    kind: "unsatisfiedVersion",
    status: 412,
    title: "Version conflict",
    actualVersion: 'W/"2"',
  };

  it("names the entity that was changed by someone else", () => {
    render(<VersionConflictAlert model={model} profile={invoiceProfile()} />);
    expect(screen.getByText("This invoice was changed by someone else")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Your changes weren't saved. Reload to see the latest version, then make your changes again.",
      ),
    ).toBeInTheDocument();
  });

  it("speaks of an item when the entity isn't known", () => {
    render(<VersionConflictAlert model={model} />);
    expect(screen.getByText("This item was changed by someone else")).toBeInTheDocument();
  });

  it("offers Reload latest only when the caller can reload", () => {
    const { rerender } = render(<VersionConflictAlert model={model} />);
    expect(screen.queryByRole("button", { name: "Reload latest" })).not.toBeInTheDocument();

    rerender(<VersionConflictAlert model={model} onReloadLatest={() => {}} />);
    expect(screen.getByRole("button", { name: "Reload latest" })).toBeInTheDocument();
  });

  it("offers Keep my text to copy it in place of the dismiss button only when the caller asks", () => {
    const { rerender } = render(<VersionConflictAlert model={model} />);
    expect(screen.getByRole("button", { name: "Dismiss" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Keep my text to copy it" }),
    ).not.toBeInTheDocument();

    rerender(<VersionConflictAlert model={model} onKeepMyText={() => {}} />);
    expect(screen.getByRole("button", { name: "Keep my text to copy it" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dismiss" })).not.toBeInTheDocument();
  });
});
