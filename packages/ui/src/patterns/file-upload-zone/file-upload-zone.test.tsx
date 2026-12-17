import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { FileUploadZone } from "./file-upload-zone";

// jsdom doesn't implement URL.createObjectURL; stub it out
beforeAll(() => {
  Object.defineProperty(URL, "createObjectURL", {
    writable: true,
    value: vi.fn(() => "blob:mock-url"),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    writable: true,
    value: vi.fn(),
  });
});

function makeFile(name: string, type: string, size = 1024): File {
  const file = new File(["x".repeat(size)], name, { type });
  return file;
}

describe("FileUploadZone — drop-zone view (no file)", () => {
  it("renders the drop-zone prompt text", () => {
    render(<FileUploadZone file={null} onFileChange={vi.fn()} />);
    expect(screen.getByText(/drop a file here/i)).toBeInTheDocument();
  });

  it("renders a role=button for the drop zone", () => {
    render(<FileUploadZone file={null} onFileChange={vi.fn()} />);
    expect(screen.getByRole("button")).toBeInTheDocument();
  });

  it("changes text to 'Release to attach' on dragover", () => {
    render(<FileUploadZone file={null} onFileChange={vi.fn()} />);
    const zone = screen.getByRole("button");
    fireEvent.dragOver(zone, { preventDefault: () => {} });
    expect(screen.getByText(/release to attach/i)).toBeInTheDocument();
  });

  it("restores original text on dragleave", () => {
    render(<FileUploadZone file={null} onFileChange={vi.fn()} />);
    const zone = screen.getByRole("button");
    fireEvent.dragOver(zone);
    fireEvent.dragLeave(zone);
    expect(screen.getByText(/drop a file here/i)).toBeInTheDocument();
  });

  it("calls onFileChange when a file is dropped", () => {
    const onFileChange = vi.fn();
    render(<FileUploadZone file={null} onFileChange={onFileChange} />);
    const zone = screen.getByRole("button");
    const file = makeFile("test.pdf", "application/pdf");
    fireEvent.drop(zone, {
      dataTransfer: { files: [file] },
    });
    expect(onFileChange).toHaveBeenCalledWith(file);
  });

  it("does not call onFileChange when drop has no files", () => {
    const onFileChange = vi.fn();
    render(<FileUploadZone file={null} onFileChange={onFileChange} />);
    const zone = screen.getByRole("button");
    fireEvent.drop(zone, { dataTransfer: { files: [] } });
    expect(onFileChange).not.toHaveBeenCalled();
  });

  it("opens the file input when the drop-zone button is clicked", async () => {
    const user = userEvent.setup();
    render(<FileUploadZone file={null} onFileChange={vi.fn()} />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const clickSpy = vi.spyOn(input, "click");
    await user.click(screen.getByRole("button"));
    expect(clickSpy).toHaveBeenCalled();
  });

  it("activates the file input via native Enter key on the focused button", async () => {
    const user = userEvent.setup();
    render(<FileUploadZone file={null} onFileChange={vi.fn()} />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const clickSpy = vi.spyOn(input, "click");
    screen.getByRole("button").focus();
    await user.keyboard("{Enter}");
    expect(clickSpy).toHaveBeenCalled();
  });

  it("activates the file input via native Space key on the focused button", async () => {
    const user = userEvent.setup();
    render(<FileUploadZone file={null} onFileChange={vi.fn()} />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const clickSpy = vi.spyOn(input, "click");
    screen.getByRole("button").focus();
    await user.keyboard(" ");
    expect(clickSpy).toHaveBeenCalled();
  });

  it("passes accept string to the hidden input", () => {
    render(
      <FileUploadZone
        file={null}
        onFileChange={vi.fn()}
        accept={{ "application/pdf": [".pdf"], "image/png": [".png"] }}
      />,
    );
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input.accept).toContain("application/pdf");
    expect(input.accept).toContain("image/png");
  });

  it("no accept attribute when accept prop is omitted", () => {
    render(<FileUploadZone file={null} onFileChange={vi.fn()} />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input.accept).toBe("");
  });

  it("calls onFileChange when a file is selected via input change", () => {
    const onFileChange = vi.fn();
    render(<FileUploadZone file={null} onFileChange={onFileChange} />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = makeFile("doc.txt", "text/plain");
    Object.defineProperty(input, "files", { value: [file] });
    fireEvent.change(input);
    expect(onFileChange).toHaveBeenCalledWith(file);
  });
});

describe("FileUploadZone — file selected view", () => {
  it("renders file name", () => {
    const file = makeFile("report.pdf", "application/pdf", 2048);
    render(<FileUploadZone file={file} onFileChange={vi.fn()} />);
    expect(screen.getByText("report.pdf")).toBeInTheDocument();
  });

  it("renders formatted file size", () => {
    const file = makeFile("report.pdf", "application/pdf", 2048);
    render(<FileUploadZone file={file} onFileChange={vi.fn()} />);
    expect(screen.getByText("2.0 KB")).toBeInTheDocument();
  });

  it("renders the MIME type badge", () => {
    const file = makeFile("report.pdf", "application/pdf");
    render(<FileUploadZone file={file} onFileChange={vi.fn()} />);
    expect(screen.getByText("application/pdf")).toBeInTheDocument();
  });

  it("renders a remove button and calls onFileChange(null) when clicked", async () => {
    const user = userEvent.setup();
    const onFileChange = vi.fn();
    const file = makeFile("report.pdf", "application/pdf");
    render(<FileUploadZone file={file} onFileChange={onFileChange} />);
    await user.click(screen.getByRole("button", { name: /remove file/i }));
    expect(onFileChange).toHaveBeenCalledWith(null);
  });

  it("shows the upload progress in place of the size, and no remove button, while uploading", () => {
    const file = makeFile("report.pdf", "application/pdf", 2048);
    render(<FileUploadZone file={file} onFileChange={vi.fn()} uploadProgress={42} />);
    expect(screen.getByText("Uploading… 42%")).toBeInTheDocument();
    expect(screen.queryByText("2.0 KB")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /remove file/i })).not.toBeInTheDocument();
  });

  it("exposes the upload progress as a progress bar, in the full and the compact card", () => {
    const file = makeFile("report.pdf", "application/pdf");
    const { rerender } = render(
      <FileUploadZone file={file} onFileChange={vi.fn()} uploadProgress={42} />,
    );
    const progressbar = screen.getByRole("progressbar", { name: "Uploading report.pdf" });
    expect(progressbar).toHaveAttribute("aria-valuenow", "42");
    expect(progressbar).toHaveAttribute("aria-valuemin", "0");
    expect(progressbar).toHaveAttribute("aria-valuemax", "100");

    rerender(<FileUploadZone file={file} onFileChange={vi.fn()} compact uploadProgress={100} />);
    expect(screen.getByRole("progressbar", { name: "Uploading report.pdf" })).toHaveAttribute(
      "aria-valuenow",
      "99",
    );
  });

  it("stops the upload progress at 99% until the upload is confirmed", () => {
    const file = makeFile("report.pdf", "application/pdf");
    render(<FileUploadZone file={file} onFileChange={vi.fn()} uploadProgress={100} />);
    expect(screen.getByText("Uploading… 99%")).toBeInTheDocument();
  });

  it("shows the compact card's size and type, its previewed caption, and the upload progress while uploading", () => {
    const file = makeFile("report.pdf", "application/pdf", 2048);
    const { rerender } = render(<FileUploadZone file={file} onFileChange={vi.fn()} compact />);
    expect(screen.getByText("2.0 KB")).toBeInTheDocument();
    expect(screen.getByText("· application/pdf")).toBeInTheDocument();

    rerender(
      <FileUploadZone
        file={file}
        onFileChange={vi.fn()}
        compact
        previewed
        previewedCaption="shown on the right"
      />,
    );
    expect(screen.getByText("· shown on the right")).toBeInTheDocument();
    expect(screen.queryByText("· application/pdf")).not.toBeInTheDocument();

    rerender(<FileUploadZone file={file} onFileChange={vi.fn()} compact uploadProgress={42} />);
    expect(screen.getByText("Uploading… 42%")).toBeInTheDocument();
    expect(screen.queryByText("2.0 KB")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /remove file/i })).not.toBeInTheDocument();
  });

  it("replaces the file with the one picked through Replace", async () => {
    const user = userEvent.setup();
    const onFileChange = vi.fn();
    const { container } = render(
      <FileUploadZone
        file={makeFile("old.pdf", "application/pdf")}
        onFileChange={onFileChange}
        textActions
      />,
    );
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const openPicker = vi.spyOn(input, "click");

    await user.click(screen.getByRole("button", { name: "Replace old.pdf" }));
    expect(openPicker).toHaveBeenCalled();

    const newFile = makeFile("new.pdf", "application/pdf");
    await user.upload(input, newFile);
    expect(onFileChange).toHaveBeenCalledWith(newFile);
  });

  it("names each text action after the file, starting with its visible word", () => {
    render(
      <FileUploadZone
        file={makeFile("report.pdf", "application/pdf")}
        onFileChange={vi.fn()}
        onPreview={vi.fn()}
        textActions
      />,
    );
    expect(screen.getByRole("button", { name: "Preview report.pdf" })).toHaveTextContent("Preview");
    expect(screen.getByRole("button", { name: "Replace report.pdf" })).toHaveTextContent("Replace");
    expect(screen.getByRole("button", { name: "Remove report.pdf" })).toHaveTextContent("Remove");
  });

  it.each([
    ["disabled", { disabled: true }],
    ["uploading", { uploadProgress: 42 }],
  ])("keeps Preview but offers no Replace or Remove while %s", (_, props) => {
    render(
      <FileUploadZone
        file={makeFile("report.pdf", "application/pdf")}
        onFileChange={vi.fn()}
        onPreview={vi.fn()}
        textActions
        {...props}
      />,
    );
    expect(screen.getByRole("button", { name: /^Preview / })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Replace / })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Remove / })).not.toBeInTheDocument();
  });

  it("renders image preview for image files", () => {
    const file = makeFile("photo.png", "image/png");
    render(<FileUploadZone file={file} onFileChange={vi.fn()} />);
    expect(screen.getByRole("img", { name: "Preview" })).toBeInTheDocument();
  });

  it("does not render an image preview for a stored image, whose bytes it doesn't have", () => {
    const storedFile = { name: "photo.png", size: 2048, type: "image/png" };
    render(<FileUploadZone file={storedFile} onFileChange={vi.fn()} />);
    expect(screen.getByText("photo.png")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Preview" })).not.toBeInTheDocument();
  });

  it("does not render an image preview for non-image files", () => {
    const file = makeFile("doc.pdf", "application/pdf");
    render(<FileUploadZone file={file} onFileChange={vi.fn()} />);
    expect(screen.queryByRole("img", { name: "Preview" })).not.toBeInTheDocument();
  });

  it("renders '0 B' for a file with size 0", () => {
    const file = makeFile("empty.txt", "text/plain", 0);
    render(<FileUploadZone file={file} onFileChange={vi.fn()} />);
    expect(screen.getByText("0 B")).toBeInTheDocument();
  });

  it("renders GB formatted size for large files", () => {
    const file = makeFile("big.bin", "application/octet-stream", 1);
    Object.defineProperty(file, "size", { value: 1024 * 1024 * 1024 });
    render(<FileUploadZone file={file} onFileChange={vi.fn()} />);
    expect(screen.getByText("1.0 GB")).toBeInTheDocument();
  });

  it("renders MB formatted size", () => {
    const file = makeFile("medium.bin", "application/octet-stream", 1024 * 1024);
    render(<FileUploadZone file={file} onFileChange={vi.fn()} />);
    expect(screen.getByText("1.0 MB")).toBeInTheDocument();
  });
});
