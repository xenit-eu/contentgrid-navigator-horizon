import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ProblemDisplayModel, ProfileRelation } from "@contentgrid/navigator-data";
import { RelationVersionConflictAlert } from "./relation-version-conflict-alert";

const model: Extract<ProblemDisplayModel, { kind: "unsatisfiedVersion" }> = {
  kind: "unsatisfiedVersion",
  status: 412,
  title: "Precondition Failed",
};

function relation(title: string | undefined, name = "supplier") {
  return { name, title } as unknown as ProfileRelation;
}

describe("RelationVersionConflictAlert", () => {
  it("names the link that was changed by someone else, and says what to do", () => {
    render(<RelationVersionConflictAlert model={model} relation={relation("Supplier")} />);

    expect(screen.getByText("The supplier link was changed by someone else")).toBeInTheDocument();
    expect(
      screen.getByText("Your change wasn't saved. Check the current link and try again."),
    ).toBeInTheDocument();
  });

  it("falls back to the relation name without a title, and to 'this link' without a relation", () => {
    const { rerender } = render(
      <RelationVersionConflictAlert model={model} relation={relation(undefined, "owner")} />,
    );
    expect(screen.getByText("The owner link was changed by someone else")).toBeInTheDocument();

    rerender(<RelationVersionConflictAlert model={model} />);
    expect(screen.getByText("This link was changed by someone else")).toBeInTheDocument();
  });

  it("offers no Reload latest: the relation is already refetched", () => {
    render(<RelationVersionConflictAlert model={model} relation={relation("Supplier")} />);
    expect(screen.queryByRole("button", { name: "Reload latest" })).not.toBeInTheDocument();
  });

  it("fires onClose from the dismiss button", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <RelationVersionConflictAlert
        model={model}
        relation={relation("Supplier")}
        onClose={onClose}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Dismiss" }));

    expect(onClose).toHaveBeenCalledOnce();
  });
});
