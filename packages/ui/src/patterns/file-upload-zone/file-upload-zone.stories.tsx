import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { FileUploadZone } from "./file-upload-zone";

const meta = {
  title: "Patterns/FileUploadZone",
  component: FileUploadZone,
  tags: ["autodocs"],
} satisfies Meta<typeof FileUploadZone>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: {
    file: null,
    onFileChange: fn(),
  },
};

export const WithPdfAccept: Story = {
  args: {
    file: null,
    onFileChange: fn(),
    accept: { "application/pdf": [".pdf"] },
  },
};

export const FileSelected: Story = {
  args: {
    file: new File(["content"], "invoice.pdf", { type: "application/pdf" }),
    onFileChange: fn(),
  },
};

export const LargeFileSelected: Story = {
  args: {
    file: new File([new ArrayBuffer(5 * 1024 * 1024)], "report.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    onFileChange: fn(),
  },
};

/** A stored file as a two-line card, next to compact empty zones (the update form). */
export const CompactStoredFile: Story = {
  args: {
    file: { name: "baby-duck.jpg", size: 110_100, type: "image/jpeg" },
    onFileChange: fn(),
    compact: true,
  },
};

/** A picked file being stored, as the update form shows it while saving. */
export const CompactUploading: Story = {
  args: {
    file: { name: "baby-duck.jpg", size: 110_100, type: "image/jpeg" },
    onFileChange: fn(),
    compact: true,
    uploadProgress: 42,
  },
};

/** A single-line empty zone. */
export const Compact: Story = {
  args: {
    file: null,
    onFileChange: fn(),
    compact: true,
  },
};

/** A picked file, highlighted as the one a preview shows; clicking the file calls `onFileClick`. */
export const Previewed: Story = {
  args: {
    file: new File(["content"], "invoice.pdf", { type: "application/pdf" }),
    onFileChange: fn(),
    onFileClick: fn(),
    previewed: true,
  },
};

/** The two-line card of the file a preview beside the form shows, with text actions. */
export const CompactPreviewed: Story = {
  args: {
    file: new File(["content"], "invoice.pdf", { type: "application/pdf" }),
    onFileChange: fn(),
    onFileClick: fn(),
    previewed: true,
    previewedCaption: "shown on the right",
    textActions: true,
    compact: true,
  },
};

/** Text actions on a card too narrow for them beside the file: they wrap onto their own line. */
export const TextActionsNarrow: Story = {
  args: {
    file: new File(["content"], "damage-report.pdf", { type: "application/pdf" }),
    onFileChange: fn(),
    onPreview: fn(),
    textActions: true,
  },
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
};

/** A selected file with a "Preview file" button. */
export const WithPreviewButton: Story = {
  args: {
    file: new File(["content"], "invoice.pdf", { type: "application/pdf" }),
    onFileChange: fn(),
    onPreview: fn(),
  },
};

export const WithInteraction: Story = {
  tags: ["no-visual-test"],
  args: {
    file: null,
    onFileChange: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const dropZone = canvas.getByRole("button");
    await expect(dropZone).toBeInTheDocument();
    await expect(dropZone).toBeVisible();
    // Verify the drop zone button is keyboard accessible
    await expect(dropZone).not.toBeDisabled();
    // onFileChange not yet called — no file selected
    await expect(args.onFileChange).not.toHaveBeenCalled();
  },
};

export const RemoveFileInteraction: Story = {
  tags: ["no-visual-test"],
  args: {
    file: new File(["content"], "invoice.pdf", { type: "application/pdf" }),
    onFileChange: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const removeBtn = canvas.getByRole("button", { name: /remove file/i });
    await expect(removeBtn).toBeInTheDocument();
    await expect(removeBtn).toBeVisible();
    // Clicking remove passes null to onFileChange
    await userEvent.click(removeBtn);
    await expect(args.onFileChange).toHaveBeenCalledWith(null);
  },
};
