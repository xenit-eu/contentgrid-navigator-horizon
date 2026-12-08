import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ContentGridProblemType } from "@contentgrid/navigator-data";
import { ProblemAlertFrame } from "./problem-alert-frame";

describe("ProblemAlertFrame", () => {
  it("keeps the technical details collapsed until asked for", async () => {
    render(
      <ProblemAlertFrame
        title="This contract is already linked"
        problem={{
          status: 409,
          type: ContentGridProblemType.INTEGRITY_BLIND_RELATION_OVERWRITE,
          title: "Would overwrite an existing link",
        }}
      />,
    );
    expect(screen.queryByText(/409/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Show technical details" }));

    expect(screen.getByText("409 · integrity/blind-relation-overwrite ·")).toBeInTheDocument();
    expect(screen.getByText("Would overwrite an existing link")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "problem type documentation" })).toHaveAttribute(
      "href",
      ContentGridProblemType.INTEGRITY_BLIND_RELATION_OVERWRITE,
    );
    expect(screen.getByRole("button", { name: "Hide technical details" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("does not link a problem type that isn't a web address", async () => {
    render(
      <ProblemAlertFrame
        title="Something went wrong"
        problem={{ status: 400, type: "javascript:alert(1)", title: "Bad Request" }}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Show technical details" }));

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("400 · javascript:alert(1)")).toBeInTheDocument();
  });

  it("closes the technical details when a different problem comes in", async () => {
    const { rerender } = render(
      <ProblemAlertFrame title="Something went wrong" problem={{ status: 500, title: "A" }} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Show technical details" }));

    rerender(
      <ProblemAlertFrame title="Something went wrong" problem={{ status: 502, title: "B" }} />,
    );

    expect(screen.getByRole("button", { name: "Show technical details" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("offers no technical details when there are none", () => {
    render(<ProblemAlertFrame title="You don't have permission to do this" />);
    expect(screen.queryByRole("button", { name: /technical details/ })).not.toBeInTheDocument();
  });

  it("closes from a labelled button instead of the dismiss button when given a dismiss label", async () => {
    render(<ProblemAlertFrame title="Something went wrong" dismissLabel="Keep my text" />);
    expect(screen.queryByRole("button", { name: "Dismiss" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Keep my text" }));

    expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
  });

  it("moves focus to the next control when the alert is closed from the keyboard", async () => {
    render(
      <>
        <ProblemAlertFrame title="Something went wrong" dismissLabel="Keep my text" />
        <input type="file" tabIndex={-1} aria-hidden="true" />
        <input aria-label="First field" />
      </>,
    );
    screen.getByRole("button", { name: "Keep my text" }).focus();

    await userEvent.keyboard("{Enter}");

    expect(screen.getByLabelText("First field")).toHaveFocus();
  });

  it("offers Try again only when the caller can repeat the request", async () => {
    const onTryAgain = vi.fn();
    const { rerender } = render(<ProblemAlertFrame title="Something went wrong" />);
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();

    rerender(<ProblemAlertFrame title="Something went wrong" onTryAgain={onTryAgain} />);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onTryAgain).toHaveBeenCalledOnce();
  });
});
