import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { CreateEntityItemFilePreview } from "./create-entity-item-file-preview";

const meta = {
  title: "Features/EntityItemCreate/CreateEntityItemFilePreview",
  component: CreateEntityItemFilePreview,
  tags: ["autodocs"],
  render: (args) => (
    <div style={{ height: 500, width: 700 }}>
      <CreateEntityItemFilePreview {...args} />
    </div>
  ),
} satisfies Meta<typeof CreateEntityItemFilePreview>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A picked file: the toolbar starts with its name and says it is not uploaded yet. A type with
 * no preview keeps the story free of the PDF engine. */
export const FilePicked: Story = {
  args: {
    fieldLabel: "Document",
    file: new File(["a,b"], "invoice-lines.csv", { type: "text/csv" }),
  },
};

/** No file picked: the preview is a drop zone and the toolbar names the field it fills. */
export const NoFilePicked: Story = {
  args: {
    fieldLabel: "Document",
    file: undefined,
    onFileChange: fn(),
  },
};
