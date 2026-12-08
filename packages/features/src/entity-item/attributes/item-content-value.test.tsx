import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type EntityItem,
  type EntityItemAttribute,
  EntityItemAttributeContent,
} from "@contentgrid/navigator-data";
import { ItemContentValue } from "./item-content-value";

const mutate = vi.fn();
let isPending = false;
const saveBlobAsFile = vi.fn();

vi.mock("@contentgrid/navigator-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@contentgrid/navigator-data")>()),
  useDownloadContent: () => ({ mutate, isPending }),
}));
vi.mock("../variations/content-focus/components/save-blob-as-file", () => ({
  saveBlobAsFile: (...args: unknown[]) => saveBlobAsFile(...args),
}));

function makeAttr(metadata: { filename: string | null; length: number } | null) {
  return {
    value: new EntityItemAttributeContent("agreement", metadata as never, {} as never),
  } as unknown as EntityItemAttribute;
}

function makeItem(): EntityItem {
  return {} as unknown as EntityItem;
}

describe("ItemContentValue", () => {
  beforeEach(() => {
    mutate.mockReset();
    isPending = false;
    saveBlobAsFile.mockReset();
  });

  it("shows the file, its size and a Download button named after the visible text", () => {
    render(
      <ItemContentValue
        item={makeItem()}
        attr={makeAttr({ filename: "agreement-2025.pdf", length: 1.2 * 1024 * 1024 })}
      />,
    );
    expect(screen.getByText(/^agreement-2025\.pdf · 1[.,]2 MB$/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download agreement-2025.pdf" })).toBeVisible();
  });

  it("saves the downloaded blob under the response's file name", async () => {
    mutate.mockImplementation((_vars, options) =>
      options.onSuccess({ blob: new Blob(["x"]), filename: "from-server.pdf" }),
    );
    render(
      <ItemContentValue
        item={makeItem()}
        attr={makeAttr({ filename: "agreement-2025.pdf", length: 2048 })}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /Download/ }));
    expect(saveBlobAsFile).toHaveBeenCalledWith(expect.any(Blob), "from-server.pdf");
  });

  it("disables the Download button while the download is in flight", () => {
    isPending = true;
    render(
      <ItemContentValue
        item={makeItem()}
        attr={makeAttr({ filename: "agreement-2025.pdf", length: 2048 })}
      />,
    );
    expect(screen.getByRole("button", { name: /Download/ })).toBeDisabled();
  });

  it("shows a dash and no Download when no file is stored", () => {
    render(<ItemContentValue item={makeItem()} attr={makeAttr(null)} />);
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the text alone in the panel", () => {
    render(
      <ItemContentValue
        panel
        item={makeItem()}
        attr={makeAttr({ filename: "document.pdf", length: 412 * 1024 })}
      />,
    );
    expect(screen.getByText("document.pdf · 412 KB")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
