import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ProblemDisplayModel, ProfileRelation } from "@contentgrid/navigator-data";
import { ProblemAlert } from "./problem-alert";

describe("ProblemAlert (dispatcher)", () => {
  it("dispatches a validation model to ValidationAlert and forwards its callbacks", async () => {
    const user = userEvent.setup();
    const onConflictingItemClick = vi.fn();
    const model: ProblemDisplayModel = {
      kind: "validation",
      status: 400,
      title: "Validation error",
      fields: [
        {
          kind: "duplicate",
          field: "product_code",
          message: "Duplicate",
          conflictingItem: "https://app/products/1",
        },
      ],
    };
    render(<ProblemAlert model={model} onConflictingItemClick={onConflictingItemClick} />);
    await user.click(screen.getByRole("button", { name: "View conflicting item" }));
    expect(onConflictingItemClick).toHaveBeenCalledWith("https://app/products/1", "product_code");
  });

  it("dispatches blindRelationOverwrite/requiredRelation models to RelationConflictAlert", async () => {
    const user = userEvent.setup();
    const onRequiredRelationClick = vi.fn();
    const model: ProblemDisplayModel = {
      kind: "requiredRelation",
      status: 409,
      title: "Relation is required",
      affectedRelation: "https://app/orders/1/customer",
    };
    render(<ProblemAlert model={model} onRequiredRelationClick={onRequiredRelationClick} />);
    await user.click(screen.getByRole("button", { name: "View affected relation" }));
    expect(onRequiredRelationClick).toHaveBeenCalledWith("https://app/orders/1/customer");
  });

  it("dispatches an unsatisfiedVersion model to VersionConflictAlert", async () => {
    const user = userEvent.setup();
    const onReloadLatest = vi.fn();
    const model: ProblemDisplayModel = {
      kind: "unsatisfiedVersion",
      status: 412,
      title: "Version conflict",
    };
    render(<ProblemAlert model={model} onReloadLatest={onReloadLatest} />);
    await user.click(screen.getByRole("button", { name: "Reload latest" }));
    expect(onReloadLatest).toHaveBeenCalledOnce();
  });

  it("dispatches an unsatisfiedVersion model with a relation to RelationVersionConflictAlert", () => {
    const model: ProblemDisplayModel = {
      kind: "unsatisfiedVersion",
      status: 412,
      title: "Version conflict",
    };
    const relation = { name: "supplier", title: "Supplier" } as unknown as ProfileRelation;
    render(<ProblemAlert model={model} relation={relation} onReloadLatest={vi.fn()} />);
    expect(screen.getByText("The supplier link was changed by someone else")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reload latest" })).not.toBeInTheDocument();
  });

  it("dispatches every other kind to GenericProblemAlert", () => {
    const model: ProblemDisplayModel = { kind: "unknown", status: 500, title: "Internal error" };
    render(<ProblemAlert model={model} />);
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
  });

  it("shows the no-permission message for a refused request (403)", () => {
    render(<ProblemAlert model={{ kind: "unknown", status: 403, title: "Forbidden" }} />);
    expect(screen.getByText("You don't have permission to do this")).toBeInTheDocument();
  });
});
