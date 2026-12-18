import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ProblemDisplayModel } from "@contentgrid/navigator-data";
import { ContentPreviewFrame } from "./content-preview-frame";

const genericProblem: ProblemDisplayModel = {
  kind: "unknown",
  status: 500,
  title: "Internal Server Error",
  detail: "Something broke.",
};

describe("ContentPreviewFrame", () => {
  it("renders the drop zone and caption for noFile, with no Download or Retry button", () => {
    render(
      <ContentPreviewFrame
        state="noFile"
        onFileChange={vi.fn()}
        onDownload={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.queryByText("No file uploaded yet")).not.toBeInTheDocument();
    expect(screen.getByText(/Drop a file here/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Download" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("renders only the caption for noFile when no upload handler is given", () => {
    render(<ContentPreviewFrame state="noFile" />);

    expect(screen.getByText("No file uploaded yet")).toBeInTheDocument();
    expect(screen.queryByText(/Drag & drop a file/)).not.toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).not.toBeInTheDocument();
  });

  it("holds the uploading percentage at 99% until the server has confirmed the upload", () => {
    const { rerender } = render(<ContentPreviewFrame state="uploading" uploadProgress={40} />);
    expect(screen.getByText("Uploading… 40%")).toBeInTheDocument();

    rerender(<ContentPreviewFrame state="uploading" uploadProgress={100} />);
    expect(screen.getByText("Uploading… 99%")).toBeInTheDocument();
  });

  it("renders a skeleton and caption for loading, with Download but no Retry", () => {
    const onDownload = vi.fn();
    render(<ContentPreviewFrame state="loading" onDownload={onDownload} onRetry={vi.fn()} />);

    expect(screen.getByText("Loading preview…")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    screen.getByRole("button", { name: "Download" }).click();
    expect(onDownload).toHaveBeenCalledOnce();
  });

  it("renders the preparing-preview caption distinctly from loading", () => {
    render(<ContentPreviewFrame state="preparingPreview" />);
    expect(screen.getByText("Preparing preview…")).toBeInTheDocument();
  });

  it("renders children for ready", () => {
    render(
      <ContentPreviewFrame state="ready">
        <div>the viewer</div>
      </ContentPreviewFrame>,
    );
    expect(screen.getByText("the viewer")).toBeInTheDocument();
  });

  it("renders the default message with Download but no Retry for previewUnavailable", () => {
    render(
      <ContentPreviewFrame state="previewUnavailable" onDownload={vi.fn()} onRetry={vi.fn()} />,
    );

    expect(screen.getByText(/Preview isn't available/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("renders a ProblemAlert instead of the default message when a problem is given", () => {
    render(<ContentPreviewFrame state="couldNotPrepare" problem={genericProblem} />);

    expect(screen.getByText(/couldn't complete the request \(500\)/)).toBeInTheDocument();
    expect(screen.queryByText(/Couldn't prepare a preview/)).not.toBeInTheDocument();
  });

  it("renders Retry for couldNotPrepare, couldNotRetrieve and viewerFailure when supplied", () => {
    for (const state of ["couldNotPrepare", "couldNotRetrieve", "viewerFailure"] as const) {
      const { unmount } = render(<ContentPreviewFrame state={state} onRetry={vi.fn()} />);
      expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
      unmount();
    }
  });

  it("never renders Retry for cannotDisplay, even when onRetry is supplied", () => {
    render(<ContentPreviewFrame state="cannotDisplay" onRetry={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("omits Retry entirely when onRetry is not supplied, even for a retryable state", () => {
    render(<ContentPreviewFrame state="viewerFailure" />);
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("supports custom labels (FR-031)", () => {
    render(<ContentPreviewFrame state="noFile" labels={{ noFileCaption: "Geen bestand" }} />);
    expect(screen.getByText("Geen bestand")).toBeInTheDocument();
  });

  it("renders toolbarStart in a header bar for every non-ready state, so the attribute selector stays usable", () => {
    for (const state of [
      "noFile",
      "loading",
      "preparingPreview",
      "previewUnavailable",
      "couldNotPrepare",
      "couldNotRetrieve",
      "cannotDisplay",
      "viewerFailure",
    ] as const) {
      const { unmount } = render(
        <ContentPreviewFrame state={state} toolbarStart={<span>attribute selector</span>} />,
      );
      expect(screen.getByText("attribute selector")).toBeInTheDocument();
      unmount();
    }
  });

  it("renders the header bar for toolbarEnd alone", () => {
    render(<ContentPreviewFrame state="loading" toolbarEnd={<span>Not uploaded yet</span>} />);
    expect(screen.getByText("Not uploaded yet")).toBeInTheDocument();
    expect(screen.getByText("Loading preview…")).toBeInTheDocument();
  });

  it("never renders the toolbarStart header bar for ready — the mounted viewer's own toolbar already carries it", () => {
    render(
      <ContentPreviewFrame state="ready" toolbarStart={<span>attribute selector</span>}>
        <div>the viewer</div>
      </ContentPreviewFrame>,
    );
    expect(screen.getByText("the viewer")).toBeInTheDocument();
    expect(screen.queryByText("attribute selector")).not.toBeInTheDocument();
  });

  it("omits the header bar entirely when toolbarStart is not supplied, leaving markup unchanged", () => {
    render(<ContentPreviewFrame state="noFile" />);
    expect(screen.queryByText("attribute selector")).not.toBeInTheDocument();
  });
});
