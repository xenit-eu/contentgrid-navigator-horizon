import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ProblemDisplayModel } from "@contentgrid/navigator-data";
import { GenericProblemAlert } from "./generic-problem-alert";

describe("GenericProblemAlert", () => {
  it("says the server failed, with its status, and to try again in a moment", () => {
    const model: ProblemDisplayModel = { kind: "unknown", status: 500, title: "Internal error" };
    render(<GenericProblemAlert model={model} />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Something went wrong" +
        "The server couldn't complete the request (500). Try again in a moment.",
    );
    expect(screen.queryByText("Internal error")).not.toBeInTheDocument();
  });

  it("says a rejected request (4xx) wasn't accepted, and keeps the parameter in the details", async () => {
    const model: ProblemDisplayModel = {
      kind: "queryParameter",
      status: 400,
      title: "Bad filter",
      parameter: "total~gt",
      message: "not a decimal",
    };
    render(<GenericProblemAlert model={model} />);

    expect(screen.getByText("The request wasn't accepted (400).")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show technical details" }));
    expect(screen.getByText("total~gt: not a decimal")).toBeInTheDocument();
  });

  it("says what a not-found answer means", () => {
    const model: ProblemDisplayModel = { kind: "notFound", status: 404, title: "Not Found" };
    render(<GenericProblemAlert model={model} />);

    expect(
      screen.getByText("It may have been deleted, or you don't have access to it."),
    ).toBeInTheDocument();
  });

  it("shows the app's own message when there was no server answer", () => {
    const model: ProblemDisplayModel = {
      kind: "unknown",
      title: "Something went wrong",
      detail: 'No profile for entity "invoice"',
    };
    render(<GenericProblemAlert model={model} />);

    expect(screen.getByText('No profile for entity "invoice"')).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /technical details/ })).not.toBeInTheDocument();
  });

  it("points at the connection when a request got no answer", () => {
    // The model toProblemDisplayModel builds for a fetch that got no answer.
    const model: ProblemDisplayModel = {
      kind: "network",
      title: "Something went wrong",
      detail: "Failed to fetch",
    };
    render(<GenericProblemAlert model={model} />);

    expect(screen.getByText("Check your connection and try again.")).toBeInTheDocument();
    expect(screen.queryByText("Failed to fetch")).not.toBeInTheDocument();
  });
});
